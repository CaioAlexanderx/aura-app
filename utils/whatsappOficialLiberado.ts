// ============================================================
// AURA. — Trava do WhatsApp oficial (Cloud API da Meta), 18/11/2026
//
// O App Review da Meta (Embedded Signup) ainda não saiu: nenhuma loja
// consegue conectar o número oficial. Mesmo assim o app mostrava ao
// assinante tela, plano, régua e cartões prometendo "WhatsApp automático /
// oficial" que não funcionam — e a pergunta chega todo dia. Decisão do
// Caio: tudo isso some atrás desta trava até a Meta aprovar.
//
// Mesmo desenho de utils/pedidoLiberado.ts: uma constante e uma função que
// os testes ligam pelo argumento.
//
// EXCEÇÃO: loja (ou dojô) que JÁ TEM o número conectado continua vendo tudo
// como hoje — hoje é só o dojô Kondei. "Conectada" vem do GET
// /companies/:id/whatsapp/status (services/waApi.ts, WaStatus) que a tela
// já carrega: connected, ou token_expired (o número está cadastrado e só
// precisa reconectar — esconder o aviso deixaria a loja sem saber). Onde a
// tela não tem o status à mão (menu, planos, Painel, Ótica), desligada
// esconde: o Kondei usa as telas do dojô, que têm o status.
//
// 26/11/2026 — a Meta aprovou o App Review em 25/11. Antes de ligar para
// as lojas, a EQUIPE AURA (is_staff que o backend devolve no usuário, mesmo
// desenho de utils/pedidoLiberado.ts e utils/condicionalLiberada.ts) já vê
// tudo: o Caio conecta o número da própria Aura pela tela do WhatsApp.
// Para o lojista nada muda.
//
// O que NÃO passa por aqui: o WhatsApp manual pelo wa.me (cobrança manual,
// parabéns manual, Chamar sumidos, cupom, suporte) segue igual.
//
// 30/11/2026 — A VIRADA: a constante está em true. A tela nova do WhatsApp (o hub) vale
// para toda loja que o SERVIDOR libera (company.whatsapp_loja, via useVisibleModules); a
// trava deixou de decidir "quem", só mantém o mecanismo. O que segue fechado para a loja:
// as telas do dojô (whatsappOficialDojo*, status da conexão) e tudo que promete envio
// automático (whatsappAutomaticoVisivel: só a equipe Aura, até o servidor ligar
// WA_AUTOMATICAS_ENABLED).
//
// COMO VOLTAR ATRÁS: trocar a constante para false e publicar o app (o menu e a tela voltam a
// valer só para equipe Aura, empresa sandbox e quem já tem o número conectado).
// ============================================================

import { ehEquipeAura } from "@/utils/equipeAura";

export const WHATSAPP_OFICIAL_LIBERADO = true;

/**
 * E11 (30/11/2026) — a tela nova de WhatsApp avisa que está em fase de testes. false = a faixa não renderiza.
 */
export const WHATSAPP_EM_TESTES = true;

/** A faixa de testes aparece? Dojô e federação ficam fora; a conta da Aura é equipe e vê a faixa. */
export function faixaEmTestesVisivel(company: unknown, emTestes: boolean = WHATSAPP_EM_TESTES): boolean {
  if (emTestes !== true) return false;
  const c: any = company || {};
  const v = String(c.vertical_active ?? c.vertical ?? "");
  if (v === "karate_dojo" || v === "karate_federation") return false;
  return true;
}

/**
 * A trava para quem não tem o status da conexão à mão (menu, Planos,
 * Ótica, Reativação): ligada OU equipe Aura.
 * `liberado` existe para os testes ligarem a trava.
 */
export function whatsappOficialLiberadoPara(
  user: unknown,
  liberado: boolean = WHATSAPP_OFICIAL_LIBERADO,
  sandbox: boolean = false,
): boolean {
  if (liberado === true) return true;
  if (sandbox === true) return true;
  return ehEquipeAura(user);
}

/**
 * 26/11/2026 — a empresa de teste (is_sandbox, a conta de QA da Nina) vê a
 * tela, só para ler; conectar o número segue pelo fluxo de sempre. Vale
 * para a empresa ATUAL da sessão: no consolidado (company null) a flag não
 * conta.
 */
export function empresaSandbox(company: unknown, consolidado: boolean = false): boolean {
  if (consolidado === true) return false;
  return !!company && (company as any).is_sandbox === true;
}

/** Recorte do WaStatus que interessa aqui (aceita null: status não veio). */
export interface WaStatusConexao {
  connected?: boolean | null;
  token_expired?: boolean | null;
}

/** A loja já passou pelo Embedded Signup e tem o número oficial ligado. */
export function lojaJaConectada(status: WaStatusConexao | null | undefined): boolean {
  if (!status) return false;
  return status.connected === true || status.token_expired === true;
}

/**
 * Mostra o WhatsApp oficial? Trava ligada, equipe Aura OU loja já conectada.
 * `user` é o do useAuthStore; `liberado` existe para os testes ligarem a trava.
 */
export function whatsappOficialVisivel(
  status: WaStatusConexao | null | undefined,
  user: unknown,
  liberado: boolean = WHATSAPP_OFICIAL_LIBERADO,
  sandbox: boolean = false,
): boolean {
  if (whatsappOficialLiberadoPara(user, liberado, sandbox)) return true;
  return lojaJaConectada(status);
}

/**
 * Dojô (federação): a régua e as abas de WhatsApp do dojô seguem como antes da virada, só com o
 * número já conectado (ou equipe Aura). A virada da loja comum não passa por aqui: a trava entra
 * sempre desligada (liberado = false), seja qual for a constante.
 */
export function whatsappOficialDojoVisivel(
  status: WaStatusConexao | null | undefined,
  user: unknown,
  sandbox: boolean = false,
): boolean {
  return whatsappOficialVisivel(status, user, false, sandbox);
}

/**
 * Promessa de ENVIO AUTOMÁTICO (aviso de OS pronta, lembrete de receita, cobrança que sai sozinha):
 * o servidor mantém WA_AUTOMATICAS_ENABLED desligada, então nada disso aparece para a loja, só para
 * a equipe Aura (que testa). Independe da constante da virada.
 */
export function whatsappAutomaticoVisivel(user: unknown): boolean {
  return whatsappOficialLiberadoPara(user, false, false);
}

/** Chave `mod` da tela WhatsApp no NAV (app/(tabs)/_layout.tsx). */
export const MODULO_WHATSAPP_OFICIAL = "whatsapp";
