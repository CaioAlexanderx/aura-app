// ─── Infraestrutura HTTP ──────────────────────────────────────────────────────
// Este arquivo contém apenas o core de requisições (request, ApiError, auth helpers).
// Cada domínio de API fica em seu próprio arquivo em services/.
// Os re-exports abaixo mantêm compatibilidade com imports existentes de "@/services/api".

// 22/09/2026 (PWA Fase 2): o app instalado se identifica em toda requisicao
// (cabecalho X-Aura-App). Sem react-native em instalarApp.ts, este import
// e seguro aqui, que e carregado antes de tudo.
import { estaInstalado } from "@/services/instalarApp";
// 12/12/2026 (ap-23): o app para PC (desktop/, Electron) se identifica com
// X-Aura-App: desktop/<versao> (Aura-backend#1230). Mesmo cuidado: lib/desktop
// nao importa react-native.
import { cabecalhoDoDesktop } from "@/lib/desktop";
import { empresaParaORefresh, contextoMudou, type EmpresaDoRefresh } from "@/utils/empresaDoRefresh";
import {
  MSG_SEM_CONEXAO, MSG_SEM_CONEXAO_NA_SESSAO, MSG_SESSAO_TERMINOU, MSG_ERRO_NOSSO, MSG_DEMOROU_DEMAIS, MSG_ERRO_SEM_EXPLICACAO,
} from "@/utils/mensagensDoApp";
import { anotarFalhaDeConexao, enviarFalhasPendentes, type FalhaDeConexao } from "@/services/falhasDeConexao";
import { definirEnvioDosTempos, type TempoDaVenda } from "@/services/temposDaVenda";

var BASE_URL =
  (typeof process !== "undefined" && process.env?.EXPO_PUBLIC_API_URL) ||
  "https://aura-backend-production-f805.up.railway.app/api/v1";

export class ApiError extends Error {
  status: number; data: any; isNetworkError: boolean; code: string | null;
  constructor(message: string, status: number, data?: any, isNetworkError = false, code: string | null = null) {
    super(message); this.name = "ApiError"; this.status = status; this.data = data; this.isNetworkError = isNetworkError; this.code = code;
  }
}

var _getToken: (() => string | null) | null = null;
export function setTokenGetter(fn: () => string | null) { _getToken = fn; }
var _onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(fn: () => void) { _onUnauthorized = fn; }
// 09/11/2026: o store de auth se registra aqui (como o setTokenGetter). Sem
// registro, o refresh cai no import dinâmico de antes.
type SessaoDoRefresh = { getState: () => any; setState: (p: any) => void };
var _sessao: SessaoDoRefresh | null = null;
export function setSessaoDoRefresh(s: SessaoDoRefresh) { _sessao = s; }

type RefreshResult = { status: "ok"; token: string } | { status: "invalid" } | { status: "network_error" };
// A3-FE: headers?: Record<string, string> added so callers can pass Idempotency-Key
// without touching the Authorization flow. Spread happens BEFORE the token assignment
// so Authorization always wins (a caller cannot accidentally clobber Bearer).
// 18/12/2026 (Perfumaria, fase 5): `signal` opcional = quem chamou pode
// cancelar (o AbortSignal da queryFn do React Query). Cancelado não é
// timeout nem falha de rede: sai o próprio AbortError, sem nova tentativa e
// sem anotar falha de conexão. Sem `signal`, nada muda.
export type RequestOpts = { method?: string; body?: unknown; token?: string | null; retry?: number; timeout?: number; headers?: Record<string, string>; signal?: AbortSignal };

// ─── Refresh JWT singleton (race-safe) ───────────────────────────────────────
// Múltiplas requisições paralelas que recebem 401 devem compartilhar a MESMA
// promise de refresh. O `finally` block garante cleanup das flags em TODOS os
// caminhos (sucesso, falha terminal, exceção, network error) — caso contrário
// um throw deixaria isRefreshing=true permanentemente, travando a sessão.
var isRefreshing = false;
var refreshPromise: Promise<RefreshResult> | null = null;

// 09/11/2026 (incidente: o app instalado deslogava): localStorage com
// try/catch -- no app nativo ele nao existe, e um throw aqui virava
// "network_error" sem motivo.
function lerLocal(chave: string): string | null {
  try { return typeof localStorage !== "undefined" ? localStorage.getItem(chave) : null; } catch { return null; }
}
function gravarLocal(chave: string, valor: string): void {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(chave, valor); } catch { /* sem storage */ }
}

// Valor do X-Aura-App desta janela, ou null (navegador comum: sem cabecalho
// extra e sem preflight a mais). App para PC primeiro: ele nao e
// display-mode standalone, mas o backend precisa saber que e app instalado
// (sessao de 30 dias) e de qual versao.
export function valorDoXAuraApp(): string | null {
  var desktop = cabecalhoDoDesktop();
  if (desktop) return desktop;
  return estaInstalado() ? "standalone" : null;
}

async function pedirRefresh(refreshToken: string, empresa: EmpresaDoRefresh): Promise<Response> {
  var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timer = controller ? setTimeout(function() { controller!.abort(); }, 8000) : null;
  var headers: Record<string, string> = { "Content-Type": "application/json" };
  // O backend usa o X-Aura-App para dar ao app instalado o prazo deslizante.
  var appInstalado = valorDoXAuraApp();
  if (appInstalado) headers["X-Aura-App"] = appInstalado;
  try {
    return await fetch(BASE_URL + "/auth/refresh", { method: "POST", headers: headers, body: JSON.stringify(corpoDoRefresh(refreshToken, empresa)), signal: controller?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 09/11/2026: a empresa em que a pessoa esta vai junto (id ou "all"), para
// o token novo nao voltar para a empresa padrao depois de 1 h. O backend
// confere o acesso; sem acesso, assina o padrao. Ver utils/empresaDoRefresh.
function corpoDoRefresh(refreshToken: string, empresa: EmpresaDoRefresh): Record<string, string> {
  var corpo: Record<string, string> = { refresh_token: refreshToken };
  if (empresa) corpo.company_id = empresa;
  return corpo;
}

// 09/11/2026: so 401 do /auth/refresh e "sessao terminou" (token invalido,
// expirado, revogado ou usuario desativado -- o backend garante isso desde
// o fix/pwa-sessao). 5xx, 403 de borda, timeout e rede = "network_error":
// a sessao fica, e a proxima requisicao tenta de novo.
async function refreshAccessToken(): Promise<RefreshResult> {
  try {
    var useAuthStore: SessaoDoRefresh = _sessao || (await import("@/stores/auth")).useAuthStore;
    // Abertura a frio: o hydrate pode nao ter posto o refresh no estado
    // ainda. O storage e a fonte de verdade.
    var refreshToken = useAuthStore.getState().refreshToken || lerLocal("aura_refresh_token");
    if (!refreshToken) return { status: "invalid" };
    var estadoAntes = useAuthStore.getState();
    var empresa = empresaParaORefresh(estadoAntes, estadoAntes.token || lerLocal("aura_token"));
    var resp = await pedirRefresh(refreshToken, empresa);
    if (resp.status === 401) {
      // Outra aba (ou o app e o navegador no mesmo aparelho) pode ter
      // gravado um refresh token mais novo: tenta com ele uma vez.
      var maisNovo = lerLocal("aura_refresh_token");
      if (!maisNovo || maisNovo === refreshToken) return { status: "invalid" };
      refreshToken = maisNovo;
      resp = await pedirRefresh(refreshToken, empresa);
      if (resp.status === 401) return { status: "invalid" };
    }
    if (!resp.ok) return { status: "network_error" };
    var data = await resp.json();
    if (!data || typeof data.token !== "string") return { status: "network_error" };
    var patch: Record<string, any> = { token: data.token };
    gravarLocal("aura_token", data.token);
    // App instalado: o backend pode mandar um refresh token novo (prazo
    // deslizante). O antigo continua valendo ate o exp dele, entao perder
    // esta resposta nao desloga.
    if (typeof data.refresh_token === "string" && data.refresh_token) {
      patch.refreshToken = data.refresh_token;
      gravarLocal("aura_refresh_token", data.refresh_token);
    } else if (!useAuthStore.getState().refreshToken) {
      patch.refreshToken = refreshToken;
    }
    useAuthStore.setState(patch);
    // O servidor nao manteve a empresa pedida (a pessoa perdeu o acesso a
    // ela): o estado ainda mostra a antiga. Rele o /me, que segue o token.
    if (contextoMudou(empresa, data)) {
      setTimeout(function() {
        try {
          var reler = useAuthStore.getState().refreshMe;
          if (typeof reler === "function") Promise.resolve(reler()).catch(function() {});
        } catch { /* melhor esforco */ }
      }, 0);
    }
    return { status: "ok", token: data.token };
  } catch { return { status: "network_error" }; }
}

// Wrapper defensivo: garante que isRefreshing/refreshPromise SEMPRE são
// limpos via finally, mesmo se refreshAccessToken lançar exceção inesperada.
// Múltiplas chamadas concorrentes recebem a MESMA promise (singleton).
function ensureRefresh(): Promise<RefreshResult> {
  if (isRefreshing && refreshPromise) return refreshPromise;
  isRefreshing = true;
  refreshPromise = (async function() {
    try {
      return await refreshAccessToken();
    } catch {
      return { status: "network_error" } as RefreshResult;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

// tq-113 (26/10/2026): token novo sob demanda (mesmo singleton do 401).
// Usado ao confirmar o e-mail: a empresa reaberta pelo backend só entra na
// sessão com um JWT novo (utils/empresaAoConfirmar).
export function renovarToken(): Promise<RefreshResult> { return ensureRefresh(); }

// 09/11/2026: o "Sair" nunca avisava o servidor -- audit_log tinha 0
// 'logout' em 14 dias e nenhum refresh token era revogado. Com o prazo
// deslizante do app instalado (30 dias sem uso), o token que sai deste
// aparelho precisa morrer no servidor também. Melhor esforço: sem rede, o
// logout local segue igual.
export function encerrarSessaoNoServidor(refreshToken: string | null | undefined): void {
  if (!refreshToken || typeof fetch === "undefined") return;
  try {
    // 12/12/2026 (ap-23): o app para PC manda o X-Aura-App em toda
    // requisicao (Aura-backend#1230); no navegador e no PWA, igual a antes.
    fetch(BASE_URL + "/auth/logout", {
      method: "POST",
      headers: comDesktop({ "Content-Type": "application/json" }),
      body: JSON.stringify({ refresh_token: refreshToken }),
      keepalive: true,
    } as RequestInit).catch(function() { /* melhor esforço */ });
  } catch { /* melhor esforço */ }
}

// 12/12/2026 (ap-23): fetch próprio (fora do request()) também se
// identifica no app para PC. No navegador e no PWA, os cabeçalhos ficam iguais.
function comDesktop(headers: Record<string, string>): Record<string, string> {
  var desktop = cabecalhoDoDesktop();
  if (desktop) headers["X-Aura-App"] = desktop;
  return headers;
}

// 14/11/2026: falhas de conexão anotadas (services/falhasDeConexao) seguem
// para o servidor por um fetch próprio — nunca pelo request(), para uma
// falha no envio não virar outra falha anotada. Sem token, fica na fila.
function enviarLoteDeFalhas(falhas: FalhaDeConexao[]): Promise<boolean> {
  var token = _getToken?.() || null;
  if (!token || typeof fetch === "undefined") return Promise.resolve(false);
  return fetch(BASE_URL + "/usage/connection-failures", {
    method: "POST",
    headers: comDesktop({ "Content-Type": "application/json", Authorization: "Bearer " + token }),
    body: JSON.stringify({ failures: falhas }),
  }).then(function(r) { return r.ok; }).catch(function() { return false; });
}

// 17/11/2026 (p-152): tempos da venda do Caixa (services/temposDaVenda) —
// mesmo jeito das falhas: fetch próprio, melhor esforço, sem token não manda.
definirEnvioDosTempos(function(lista: TempoDaVenda[]) {
  try {
    var token = _getToken?.() || null;
    if (!token || typeof fetch === "undefined" || !lista.length) return;
    fetch(BASE_URL + "/usage/pdv-timing", {
      method: "POST",
      headers: comDesktop({ "Content-Type": "application/json", Authorization: "Bearer " + token }),
      body: JSON.stringify({ timings: lista }),
      keepalive: true,
    } as RequestInit).catch(function() { /* telemetria */ });
  } catch { /* telemetria */ }
});

function mandarFalhasPendentes(): void {
  enviarFalhasPendentes(enviarLoteDeFalhas).catch(function() { /* telemetria */ });
}

try {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("online", mandarFalhasPendentes);
  }
} catch { /* sem window */ }

// navigator.onLine === false é certeza de que não há rede (true não garante
// nada). Fora do navegador, ou sem a informação: false.
function semRedeNoAparelho(): boolean {
  try { return typeof navigator !== "undefined" && navigator.onLine === false; } catch { return false; }
}

// Quanto um GET pode levar para BAIXAR a resposta depois que o servidor
// começou a responder (ver o comentário de 16/12/2026 no request).
export var PRAZO_DO_CORPO_DO_GET_MS = 60000;

function criarAbortError(): Error {
  var e = new Error("Cancelado");
  e.name = "AbortError";
  return e;
}

export async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  var { method = "GET", body, retry = 2, timeout = 10000 } = opts;
  var explicitToken = opts.token !== undefined;
  var token = explicitToken ? opts.token : _getToken?.() || null;
  var lastError: Error | null = null;
  var jaRenovou = false;

  for (var attempt = 0; attempt <= retry; attempt++) {
    // Re-lê token do store a cada tentativa: após refresh, _getToken() já
    // devolve o token fresco (refreshAccessToken atualiza useAuthStore.setState).
    // Sem isso, o retry usaria o token antigo do closure e geraria 401 de novo.
    if (!explicitToken) token = _getToken?.() || null;
    // A3-FE: spread custom headers first so Authorization always overrides them.
    var headers: HeadersInit = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (token) headers["Authorization"] = "Bearer " + token;
    // 22/09/2026 (PWA Fase 2): quem abriu pelo icone do app instalado avisa o
    // backend, que grava no login (refresh_tokens.app_mode, migration 349)
    // para medir o uso pelo app. So vai quando e standalone: no navegador
    // comum nao ha cabecalho extra nem preflight a mais. DEPENDE do backend
    // aceitar X-Aura-App em allowedHeaders (src/app.js) -- sem isso, o
    // preflight recusa e nada funciona pelo app. Backend primeiro.
    // 12/12/2026 (ap-23): no app para PC vai "desktop/<versao>".
    var appInstalado = valorDoXAuraApp();
    if (appInstalado) (headers as Record<string, string>)["X-Aura-App"] = appInstalado;

    var externo = opts.signal;
    var cancelado = false;
    var aoCancelar: (() => void) | null = null;
    try {
      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      if (externo) {
        if (externo.aborted) { cancelado = true; throw criarAbortError(); }
        aoCancelar = function() { cancelado = true; controller?.abort(); };
        externo.addEventListener("abort", aoCancelar);
      }
      var timer = controller ? setTimeout(function() { controller!.abort(); }, timeout) : null;
      var res = await fetch(BASE_URL + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, signal: controller?.signal });
      // 16/12/2026: o prazo vale também para ler a resposta. A conexão que
      // cai no meio do corpo deixava o res.json() esperando sem fim (o timer
      // já tinha sido limpo). Abortado aqui = timeout, nunca "resposta vazia".
      // Só que consulta (GET) pode trazer corpo grande: o catálogo vem inteiro
      // (/products?limit=20000) com o prazo padrão de 10 s, que até aqui só
      // contava até o servidor começar a responder. Com o MESMO relógio para
      // o corpo, loja grande em internet lenta passava a ficar sem a lista.
      // Então o servidor respondeu = a leitura do GET ganha um prazo próprio
      // (PRAZO_DO_CORPO_DO_GET_MS). Ação (POST/PATCH…) tem resposta pequena e
      // segue no prazo único: a venda não espera mais que o prazo dela.
      if (timer && method === "GET") {
        clearTimeout(timer);
        timer = setTimeout(function() { controller!.abort(); }, Math.max(timeout, PRAZO_DO_CORPO_DO_GET_MS));
      }
      var data: any;
      try {
        data = await res.json().catch(function(e: any) { if (e && e.name === "AbortError") throw e; return {}; });
      } finally {
        if (timer) clearTimeout(timer);
      }

      if (res.status === 401 && !explicitToken) {
        // Um refresh por chamada (antes: só na tentativa 0 -- um 401 depois
        // de uma falha de rede nem tentava renovar). A volta com o token
        // novo não gasta tentativa: com retry 0, o `continue` saía do laço e
        // a tela recebia "sem conexão" com a sessão já renovada.
        if (!jaRenovou) {
          jaRenovou = true;
          var result = await ensureRefresh();
          if (result.status === "ok") {
            attempt--;
            // Token foi atualizado no store por refreshAccessToken; próxima
            // iteração do loop lê via _getToken() e refaz com Authorization fresco.
            continue;
          }
          if (result.status === "invalid") {
            // Falha terminal: refresh token expirado/revogado. Dispara logout
            // imediatamente — não continua pro retry loop (não adianta repetir).
            if (_onUnauthorized) _onUnauthorized();
            throw new ApiError((data as any).error || MSG_SESSAO_TERMINOU, 401, data, false, "session_expired");
          }
          // network_error no refresh: NÃO desloga o user (pode ser internet
          // intermitente). Lança ApiError de rede pro caller saber.
          throw new ApiError(MSG_SEM_CONEXAO_NA_SESSAO, 0, null, true, "network");
        }
        // 09/11/2026: 401 DEPOIS de um refresh que deu certo não é sessão
        // vencida -- o token acabou de ser renovado. É um 401 da rota
        // (permissão, empresa trocada, rota que recusa o token novo). Antes
        // isto deslogava a pessoa; agora a sessão fica e o erro vai para a
        // tela. Sessão vencida de verdade sai pelo "invalid" acima.
        throw new ApiError((data as any).error || "Não autorizado", 401, data, false, "unauthorized");
      }
      if (res.status === 401) throw new ApiError((data as any).error || "Não autorizado", 401, data, false, "unauthorized");
      if (res.status === 429 && attempt < retry) { await new Promise(function(r) { setTimeout(r, 1000 * (attempt + 1)); }); continue; }
      if (res.status >= 500) {
        // Erro do NOSSO servidor (bug, instabilidade, timeout interno etc.) —
        // nunca da conexão do operador. A mensagem não pode sugerir que ele
        // depure a internet dele quando quem falhou fomos nós. Achado de QA
        // (11/08/2026): a tela de aprovação de filiação mostrava "verifique
        // sua conexão" para um 500 real do backend, mandando o operador
        // investigar o lugar errado.
        throw new ApiError((data as any).error || MSG_ERRO_NOSSO, res.status, data, false, "server_error");
      }
      if (!res.ok) {
        // O código HTTP não vai para a lojista: fica em ApiError.status e no console.
        if (!(data as any).error) console.warn("[api] resposta " + res.status + " sem texto em " + path);
        throw new ApiError((data as any).error || MSG_ERRO_SEM_EXPLICACAO, res.status, data);
      }
      // Voltou a responder: manda as falhas anotadas (segundo plano).
      mandarFalhasPendentes();
      return data as T;
    } catch (err: any) {
      lastError = err;
      if (err instanceof ApiError) throw err;
      // Cancelado por quem chamou: não é timeout nem rede.
      if (cancelado) throw err && err.name === "AbortError" ? err : criarAbortError();
      // AbortError = o NOSSO AbortController abortou porque o `timeout`
      // configurado estourou. É um timeout de verdade do lado do cliente
      // (não é um 5xx mal classificado — aquele caminho está tratado acima,
      // antes deste catch, e nunca lança AbortError). Mas isso NÃO significa
      // que a operação falhou: o servidor pode ter recebido a requisição e
      // concluído normalmente depois que desistimos de esperar a resposta.
      // Por isso a mensagem não incentiva repetir sem checar antes —
      // especialmente crítico em ações sem desfazer pela tela.
      if (err && err.name === "AbortError") {
        anotarFalhaDeConexao({ method: method, path: path, code: "timeout", attempts: attempt + 1 });
        throw new ApiError(MSG_DEMOROU_DEMAIS, 0, null, true, "timeout");
      }
      // 16/12/2026: o aparelho diz que está sem rede: não adianta esperar e
      // repetir (eram 2,4 s a mais em cada ação sem internet).
      if (attempt < retry && !semRedeNoAparelho()) { await new Promise(function(r) { setTimeout(r, 800 * (attempt + 1)); }); continue; }
      if (attempt < retry) break;
    } finally {
      if (externo && aoCancelar) externo.removeEventListener("abort", aoCancelar);
    }
  }
  // Só chega aqui quem esgotou as tentativas sem resposta do servidor (o fetch
  // rejeitou: sem internet, DNS, rede bloqueando o backend). Relançar o
  // TypeError cru fazia as telas caírem no texto padrão delas: o login dizia
  // "E-mail ou senha incorretos." para um cliente cuja requisição nem chegou
  // ao backend (17/09/2026). Sai sempre como ApiError de rede.
  if (lastError instanceof ApiError) throw lastError;
  anotarFalhaDeConexao({ method: method, path: path, code: "network", attempts: retry + 1 });
  throw new ApiError(MSG_SEM_CONEXAO, 0, null, true, "network");
}

export { BASE_URL };

// ─── `api`: açúcar verbal sobre request() ────────────────────────────────────
// 17/08/2026 — POR QUE ISSO EXISTE:
// Vários módulos faziam `import { api } from "@/services/api"` e chamavam
// `api.post(...)` / `api.get(...)`. Esse símbolo NUNCA foi exportado daqui.
// Como o Metro não faz type-check no bundle, o import resolvia para `undefined`
// silenciosamente e só estourava em runtime como
//   TypeError: Cannot read properties of undefined (reading 'post')
// — engolido pelo `catch` da tela (virava um toast genérico) ou pelo React Query
// (virava lista vazia). Dois efeitos confirmados:
//   1. Canal Digital: o botão de aprovar/rejeitar Pix nunca funcionou desde
//      03/05/2026. Nenhum pedido na história do produto chegou a `confirmed`.
//   2. hooks/useModules.ts: a query sempre falhava -> `[]` -> hasModule() === false.
// A correção é fazer o contrato virar real, em vez de caçar call sites um a um
// (o Metro não avisaria os que sobrassem).
//
// ATENÇÃO ao editar: `scripts/check-source-integrity.mjs` (o mesmo check do CI)
// parseia TODO arquivo com @babel/parser usando plugins ["typescript", "jsx"] —
// os dois ligados, inclusive em `.ts`. Com o plugin `jsx` ativo, uma arrow
// genérica `<T = any>(...) => ...` é lida como abertura de tag JSX e quebra o
// parse. Por isso estes métodos usam `function <T = any>(...)`, que não é
// ambíguo. Mesma armadilha vale pra qualquer arrow genérica nova no repo.
export const api = {
  get: function <T = any>(path: string, opts: Omit<RequestOpts, "method" | "body"> = {}) {
    return request<T>(path, { ...opts, method: "GET" });
  },
  post: function <T = any>(path: string, body?: unknown, opts: Omit<RequestOpts, "method" | "body"> = {}) {
    return request<T>(path, { ...opts, method: "POST", body });
  },
  put: function <T = any>(path: string, body?: unknown, opts: Omit<RequestOpts, "method" | "body"> = {}) {
    return request<T>(path, { ...opts, method: "PUT", body });
  },
  patch: function <T = any>(path: string, body?: unknown, opts: Omit<RequestOpts, "method" | "body"> = {}) {
    return request<T>(path, { ...opts, method: "PATCH", body });
  },
  delete: function <T = any>(path: string, opts: Omit<RequestOpts, "method" | "body"> = {}) {
    return request<T>(path, { ...opts, method: "DELETE" });
  },
};

// ─── Re-exports de compatibilidade ───────────────────────────────────────────
// Imports existentes de "@/services/api" continuam funcionando sem alteração.
// Novos arquivos devem importar direto do domínio (ex: "@/services/salesApi").

export type { VerticalKey, LoginResponse, RegisterBody, CodeValidation, VerificationResponse, SidebarLayoutItem, SidebarLayout, MenuCurtoGravado, PdvSettings } from "./authApi";
export { authApi, sidebarLayoutApi, pdvSettingsApi } from "./authApi";

export type { SaleStatus, SaleDetailsItem, SaleDetails, RemoveSaleItemResult, SalesListItem, SalesStats, SalesListResponse, SaleDetailFull, SalesFilters, UpdateSellerResponse } from "./salesApi";
export { salesApi, transactionSaleApi } from "./salesApi";

export type { PdvScanResult } from "./pdvApi";
export { pdvApi } from "./pdvApi";

export type { CategoryType, ProductCategoryRow } from "./companiesApi";
export { companiesApi } from "./companiesApi";

export { employeesApi } from "./employeesApi";

export type { TokenizeResponse, SubscribeResponse, KarateGateResponse } from "./billingApi";
export { billingApi } from "./billingApi";

export type { AccessCodeRow, CreateAccessCodeBody } from "./adminApi";
export { adminApi } from "./adminApi";

export { nfeApi } from "./nfeApi";

export type { CouponValidation } from "./couponsApi";
export { couponsApi } from "./couponsApi";

export type { BirthdayCustomer, BirthdayCouponDefaults, BirthdaySettings, BirthdaySentRow } from "./birthdayApi";
export { birthdayApi } from "./birthdayApi";

export { dashboardApi, aiApi } from "./dashboardApi";

export type { InviteDetails } from "./onboardingApi";
export { inviteApi, cnpjApi, onboardingApi, referralsApi } from "./onboardingApi";
