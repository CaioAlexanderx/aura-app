// ============================================================
// Mudança (3.1, 30/12/2026): a importação que chegou, os carnês um por vez, as
// listas de produto e cliente e o desfazer. O servidor daqui guarda a situação
// de cada item, como o de verdade: o que a tela sabe vem dele.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockPush = jest.fn(); const mockReplace = jest.fn(); let mockParams: any = {};
jest.mock("expo-router", () => {
  const { createElement } = jest.requireActual("react");
  return {
    router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: mockPush, replace: mockReplace, canGoBack: () => false }),
    useLocalSearchParams: () => mockParams, Redirect: ({ href }: any) => createElement("i", { "data-testid": "foi-para", "data-href": href }),
  };
});
let mockAuth: any; const mockRefreshMe = jest.fn();
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockModulos: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ ...jest.requireActual("@/hooks/useVisibleModules"), useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true }));
let mockSemCusto = false;
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false, carregando: false, semCusto: mockSemCusto }) }));
jest.mock("@/components/RequireCompanyScope", () => ({
  RequireCompanyScope: ({ children, actionLabel }: any) => (mockAuth.consolidatedView ? jest.requireActual("react").createElement("b", { "data-testid": "pede-a-loja" }, actionLabel) : children),
}));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ children }: any) => children }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MudancaScreen from "@/app/(tabs)/mudanca/index";
import CarnesScreen from "@/app/(tabs)/mudanca/carnes";
import CadastrosScreen from "@/app/(tabs)/mudanca/cadastros";
import { PAUSA_ENTRE_CARNES_MS } from "@/components/mudanca/TelaCarnes";
import { toast } from "@/components/Toast";
import { MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import {
  comoVeio, linhasDoArquivo, linhasNaAura, mesSeguinte, numeroDigitado, quandoMandou, textoDaChegada, textoDoAviso,
} from "@/utils/mudanca";

jest.setTimeout(60000);
const LOTE = "lote-1";

// ── O servidor de mentira ───────────────────────────────────
const parcela = (valor: number, vence_em: string, paga = false) => ({ valor, vence_em, paga, pago_em: paga ? vence_em : null, valor_pago: null });
function carne(n: number, extra: any = {}) {
  return {
    id: "c" + n, tipo: "carne", linha: n, situacao: "em_espera", motivo: null, avisos: [], problemas: [], registro_id: null, conferido_em: null,
    no_arquivo: { cliente: "Cliente " + n, compra_em: "Compra de 12/11", valor: "360,00", parcelas: "6 de 60,00", pagas: "2", proxima: "10/02" },
    na_aura: {
      cliente: { nome: "Cliente " + n, telefone: null, cpf: null, codigo: null, id: null, novo: null }, compra_em: "2026-11-12", valor: 120,
      parcelas: [parcela(60, "2026-12-10", true), parcela(60, "2027-01-10")],
    },
    resumo: { parcelas: 2, valor_da_parcela: 60, pagas: 1, valor_pago: 60, falta_pagar: 60, proxima: "2027-01-10" },
    cliente_na_loja: { situacao: "novo", id: null, nome: "Cliente " + n, telefone: null, opcoes: [] }, ...extra,
  };
}
const produto = (n: number, extra: any = {}) => ({
  id: "p" + n, tipo: "produto", linha: n, situacao: "em_espera", motivo: null, avisos: [], problemas: [], no_arquivo: { nome: "PRODUTO " + n, custo: "10,00" },
  na_aura: { nome: "Produto " + n, preco: 50, custo: 10, estoque: 3, cor: null, tamanho: null }, registro_id: null, conferido_em: null, ...extra,
});
const cliente = (n: number, extra: any = {}) => ({
  id: "k" + n, tipo: "cliente", linha: n, situacao: "em_espera", motivo: null, avisos: [], problemas: [], no_arquivo: {}, na_aura: { nome: "Pessoa " + n, telefone: "11999990000" }, registro_id: null, conferido_em: null, ...extra,
});
class Recusa extends Error { status: number; data: any; isNetworkError: boolean; code: any; constructor(status: number, code: string, error: string, extra: any = {}) { super(error); this.status = status; this.data = { error, code, ...extra }; this.isNetworkError = status === 0; this.code = status ? null : "network"; } }
const SEM_REDE = () => new Recusa(0, "", "Sem conexão");

let srv: { itens: any[]; situacao: string; ligada: boolean; crediario: any; criado_em: string; pagina: number; recusas: Record<string, any[]>; criou: string[]; existe: boolean };
const chamadas: { metodo: string; rota: string; corpo: any }[] = [];
const doTipo = (t: string) => srv.itens.filter((i) => i.tipo === t);
const falta = (i: any) => ["em_espera", "corrigido", "erro"].includes(i.situacao);
const contagem = (t: string) => {
  const l = doTipo(t); if (!l.length) return null;
  const base = { total: l.length, faltam: l.filter(falta).length, pulados: l.filter((i) => i.situacao === "pulado").length };
  const dentro = l.filter((i) => i.situacao === "conferido").length;
  return t === "carne" ? { ...base, conferidos: dentro, com_problema: 0, falta_pagar: 0 }
    : { ...base, trazidos: dentro, ja_existiam: 0, com_erro: 0, incompletos: l.filter((i) => falta(i) && i.problemas.length).length };
};
const lote = () => ({ id: LOTE, origem: "Outro", situacao: srv.situacao, criado_em: srv.criado_em, pronta_em: srv.criado_em, concluida_em: null, produtos: contagem("produto"), clientes: contagem("cliente"), carnes: contagem("carne") });
const comPosicao = (i: any) => { const l = doTipo(i.tipo); return { ...i, posicao: l.indexOf(l.find((x) => x.id === i.id)) + 1, total: l.length }; };
const recontar = () => { if (!srv.itens.some(falta)) srv.situacao = "concluida"; };
const VER: any = { faltam: falta, pulados: (i: any) => i.situacao === "pulado", conferidos: (i: any) => i.situacao === "conferido" };

async function servidor(rota: string, op: any = {}) {
  const metodo = op.method || "GET";
  chamadas.push({ metodo, rota, corpo: op.body });
  if (!srv.existe) throw new Recusa(404, "", "Not found");
  const resto = rota.replace("/companies/loja-1/mudanca", "").split("?")[0];
  const q = new URLSearchParams(rota.split("?")[1] || "");
  const passo = resto.split("/").pop() || "ver";
  const chave = metodo === "PATCH" ? "corrigir" : passo;
  const r = srv.recusas[chave]?.shift();
  if (r === "gravou e caiu") { await atender(metodo, resto, q, op.body); throw SEM_REDE(); }
  if (r) throw r;
  return atender(metodo, resto, q, op.body);
}
async function atender(metodo: string, resto: string, q: URLSearchParams, corpo: any): Promise<any> {
  if (!resto) return { ligada: srv.ligada, mudanca: srv.ligada && srv.situacao !== "desfeita" ? lote() : null, crediario: doTipo("carne").length ? srv.crediario : null };
  if (resto.endsWith("/desfazer")) { const n = (t: string) => doTipo(t).filter((i) => i.situacao === "conferido").length; const s = { ja_desfeita: false, produtos: n("produto"), clientes: n("cliente"), carnes: n("carne") }; srv.situacao = "desfeita"; return s; }
  if (resto.endsWith("/trazer")) {
    const l = doTipo(corpo.tipo).filter((i) => falta(i) && !i.problemas.length).slice(0, 6);
    l.forEach((i) => { i.situacao = "conferido"; i.registro_id = "novo-" + i.id; srv.criou.push(i.id); });
    recontar();
    return { produtos_criados: corpo.tipo === "produto" ? l.length : 0, clientes_criados: corpo.tipo === "cliente" ? l.length : 0, mudanca: lote() };
  }
  const tipo = resto.includes("/carnes") ? "carne" : q.get("tipo")!;
  const id = resto.split("/")[3];
  if (!id) {
    const l = doTipo(tipo).filter(VER[q.get("ver")!]).filter((i) => i.linha > Number(q.get("cursor") || 0));
    const pag = l.slice(0, srv.pagina);
    return { itens: pag.map((i) => comPosicao({ ...i })), proximo_cursor: l.length > pag.length ? String(pag[pag.length - 1].linha) : null };
  }
  const i = doTipo(tipo).find((x) => x.id === id);
  if (resto.endsWith("/conferir")) {
    const antes = i.situacao === "conferido";
    if (!antes) { i.situacao = "conferido"; srv.criou.push(i.id); recontar(); }
    return { ja_conferido: antes, carne: null, cliente: null, saldo_do_cliente: 0, faltam: contagem(tipo)!.faltam, situacao: srv.situacao };
  }
  if (i.situacao === "conferido") throw new Recusa(409, "JA_ENTROU", "Este item já entrou na loja. Mude direto no cadastro.");
  if (resto.endsWith("/pular")) i.situacao = "pulado";
  else {
    i.na_aura = { ...i.na_aura, ...corpo }; i.situacao = "corrigido"; i.problemas = [];
    if (corpo.cliente) i.cliente_na_loja = corpo.cliente.id ? { situacao: "ja_existe", id: corpo.cliente.id, nome: "Ana Um", telefone: "11988887777", opcoes: [] } : { situacao: "novo", id: null, nome: corpo.cliente.nome, telefone: null, opcoes: [] };
    if (corpo.parcelas) i.resumo = { ...i.resumo, parcelas: corpo.parcelas.length };
  }
  recontar();
  return { item: comPosicao({ ...i }), faltam: contagem(tipo)!.faltam, situacao: srv.situacao };
}

// ── A tela ──────────────────────────────────────────────────
let host: HTMLDivElement; let root: any; let qc: QueryClient;
const um = (id: string) => host.querySelector(`[data-testid="${id}"]`) as any;
const tem = (id: string) => !!um(id);
const texto = (id?: string) => ((id ? um(id) : host)?.textContent || "") as string;
// Um act por vez: a tela só redesenha quando ele fecha, e cada resposta abre a pergunta seguinte.
const espera = async (ms = 0) => { for (let i = 0; i < 10; i++) await act(async () => { await new Promise((r) => setTimeout(r, i ? 0 : ms)); }); };
const pausa = () => espera(PAUSA_ENTRE_CARNES_MS + 30);
const clicar = async (id: string) => { await act(async () => { um(id).click(); }); await espera(); };
const parada = (id: string) => um(id)?.getAttribute("aria-disabled") === "true" || !!um(id)?.disabled;
const escrever = (id: string, v: string) => act(async () => {
  const no = um(id); const P = no.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(P.prototype, "value")!.set!.call(no, v);
  no.dispatchEvent(new Event("input", { bubbles: true }));
});
const destino = () => um("foi-para")?.getAttribute("data-href");
async function abrir(Tela: any, params: any = {}) {
  mockParams = params;
  if (root) await act(async () => { root.unmount(); });
  host.innerHTML = ""; root = createRoot(host);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(<QueryClientProvider client={qc}><Tela /></QueryClientProvider>); });
  await espera();
}
const feitas = (metodo: string, trecho: string) => chamadas.filter((c) => c.metodo === metodo && c.rota.includes(trecho));

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks(); chamadas.length = 0; mockSemCusto = false;
  mockRequest.mockImplementation(servidor);
  host = document.createElement("div"); document.body.appendChild(host); root = null;
  mockRefreshMe.mockResolvedValue(undefined);
  mockAuth = { token: "t", company: { id: "loja-1", trade_name: "Loja Teste" }, isDemo: false, consolidatedView: false, refreshMe: mockRefreshMe };
  mockModulos = new Set(["mudanca", "mudanca.carnes", "mudanca.cadastros", "configuracoes", "crediario", "estoque"]);
  srv = { itens: [], situacao: "pronta", ligada: true, crediario: { pode: true, code: null, motivo: null }, criado_em: new Date().toISOString(), pagina: 10, recusas: {}, criou: [], existe: true };
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); host.remove(); });

describe("módulos", () => {
  it("cada tela tem o seu, no plano e na permissão que o servidor confere", () => {
    for (const m of ["mudanca", "mudanca.carnes", "mudanca.cadastros"]) expect(MODULE_PLAN_MAP[m]).toBe("essencial");
    expect(PERM_TO_MODULES.vendas).toEqual(expect.arrayContaining(["mudanca", "mudanca.carnes"]));
    expect(PERM_TO_MODULES.vendas).not.toContain("mudanca.cadastros");
    for (const p of ["estoque", "clientes"]) {
      expect(PERM_TO_MODULES[p]).toEqual(expect.arrayContaining(["mudanca", "mudanca.cadastros"]));
      expect(PERM_TO_MODULES[p]).not.toContain("mudanca.carnes");
    }
    expect(PERM_TO_MODULES.estoque_consulta).not.toContain("mudanca");
  });
  it("refaz o /auth/me antes de decidir", async () => {
    let libera: any; mockRefreshMe.mockReturnValue(new Promise((r) => { libera = r; }));
    srv.itens = [produto(1)]; mockModulos = new Set();
    await abrir(MudancaScreen);
    expect(tem("foi-para") || tem("tela-mudanca")).toBe(false);
    expect(chamadas).toHaveLength(0);
    mockModulos = new Set(["mudanca", "mudanca.cadastros"]);
    await act(async () => { libera(); }); await espera();
    expect(tem("tela-mudanca")).toBe(true);
  });
  it.each([[MudancaScreen], [CarnesScreen], [CadastrosScreen]])("sem o módulo, volta ao Painel sem perguntar nada", async (Tela) => {
    mockModulos = new Set(["pdv"]);
    await abrir(Tela);
    expect(destino()).toBe("/");
    expect(chamadas).toHaveLength(0);
  });
  it("em Todas as lojas, pede a loja", async () => {
    mockAuth.consolidatedView = true;
    await abrir(MudancaScreen);
    expect(texto("pede-a-loja")).toBe("conferir a importação");
    expect(chamadas).toHaveLength(0);
  });
});

describe("a importação que chegou", () => {
  it("os números, o texto e o caminho dos carnês, como no mockup", async () => {
    srv.itens = [...Array.from({ length: 1180 }, (_, i) => cliente(i + 1)), produto(1), produto(2), ...Array.from({ length: 37 }, (_, i) => carne(i + 1))];
    srv.criado_em = new Date(Date.now() - 864e5).toISOString();
    await abrir(MudancaScreen);
    const t = texto();
    for (const f of ["Importação pronta.", "Trouxemos produtos, clientes e carnês do arquivo que você mandou ontem. Confira antes de começar a usar.", "1.180", "37 carnês em aberto",
      "Confira um por um, com o seu arquivo ao lado.", "Conferir os carnês", "Ver os produtos", "Nada entra na loja sem a sua confirmação."]) expect(t).toContain(f);
    expect(t).not.toMatch(/peça/i);
    await clicar("mudanca-conferir-carnes");
    expect(mockPush).toHaveBeenCalledWith("/mudanca/carnes");
    await clicar("mudanca-ver-produto");
    expect(mockPush).toHaveBeenLastCalledWith("/mudanca/cadastros?tipo=produto");
  });
  it("loja sem carnê não vê o bloco, e os produtos viram o próximo passo", async () => {
    srv.itens = [produto(1), cliente(1)];
    await abrir(MudancaScreen);
    expect(texto()).not.toMatch(/carnê/i);
    expect(tem("mudanca-falta-produto")).toBe(true);
    await clicar("mudanca-conferir-cadastros");
    expect(mockPush).toHaveBeenCalledWith("/mudanca/cadastros?tipo=produto");
  });
  it("Crediário desligado: o motivo do servidor e o caminho para ligar", async () => {
    srv.itens = [produto(1), carne(1)];
    srv.crediario = { pode: false, code: "CREDIARIO_DESLIGADO", motivo: "O Crediário está desligado. Ligue em Configurações para conferir os carnês." };
    await abrir(MudancaScreen);
    expect(texto("mudanca-carnes")).toContain("O Crediário está desligado.");
    // Enquanto os carnês não podem entrar, os produtos chamam.
    expect(tem("mudanca-falta-produto")).toBe(true);
    await clicar("mudanca-resolver-crediario");
    expect(mockPush).toHaveBeenCalledWith("/configuracoes/funcoes?foco=crediario");
    mockModulos.delete("configuracoes");
    await abrir(MudancaScreen);
    expect(tem("mudanca-resolver-crediario")).toBe(false);
    expect(texto("mudanca-carnes")).toContain("Peça a quem cuida das configurações da loja.");
  });
  it("plano sem Crediário: leva aos planos", async () => {
    srv.itens = [carne(1)];
    srv.crediario = { pode: false, code: "PLANO_SEM_CREDIARIO", motivo: "O Crediário faz parte dos planos Negócio e Expansão." };
    await abrir(MudancaScreen);
    expect(texto("mudanca-carnes")).toContain("planos Negócio e Expansão");
    await clicar("mudanca-resolver-crediario");
    expect(mockPush).toHaveBeenCalledWith("/planos");
  });
  it.each([
    ["servidor antigo", () => { srv.existe = false; }],
    ["chave desligada", () => { srv.ligada = false; }],
  ])("%s: a tela não existe", async (_n, prepara) => {
    srv.itens = [produto(1)]; prepara();
    await abrir(MudancaScreen);
    expect(destino()).toBe("/");
  });
  it("sem mudança entregue (a equipe ainda prepara, ou foi desfeita): diz e aponta o Painel", async () => {
    srv.itens = [produto(1)]; srv.situacao = "desfeita";
    await abrir(MudancaScreen);
    expect(texto("mudanca-parou")).toContain("Não há importação para conferir.");
    await clicar("mudanca-sair");
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
  it("sem internet: tenta de novo", async () => {
    srv.itens = [produto(1)]; srv.recusas.ver = [SEM_REDE()];
    await abrir(MudancaScreen);
    expect(texto("mudanca-parou")).toContain("Sem resposta agora.");
    await clicar("mudanca-tentar");
    expect(tem("tela-mudanca")).toBe(true);
  });
});

describe("carnês, um por vez", () => {
  it("os dois quadros, lado a lado com o arquivo", async () => {
    srv.itens = [carne(1), carne(2), carne(3)];
    await abrir(CarnesScreen);
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 3");
    expect(texto()).toContain("Confere com o seu arquivo?");
    for (const f of ["No seu arquivo", "Cliente 1", "Compra de 12/11", "R$ 360,00", "6 de R$ 60,00", "10/02"]) expect(texto("carne-no-arquivo")).toContain(f);
    for (const f of ["Na Aura", "Compra de 12/11/2026", "R$ 120,00", "2 de R$ 60,00", "10/01/2027"]) expect(texto("carne-na-aura")).toContain(f);
  });
  it("só avança depois da confirmação, e o fim mostra o que entrou", async () => {
    srv.itens = [carne(1), carne(2)];
    let responde: any;
    mockRequest.mockImplementation((rota: string, op: any) => (rota.endsWith("c1/conferir") ? new Promise((r) => { responde = () => r(servidor(rota, op)); }) : servidor(rota, op)));
    await abrir(CarnesScreen);
    await clicar("carnes-confere");
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
    expect(parada("carnes-confere")).toBe(true);
    await act(async () => { responde(); }); await espera();
    expect(texto("carnes-posicao")).toBe("Carnê 2 de 2");
    await pausa();
    await clicar("carnes-confere"); await espera();
    expect(texto("carnes-fim")).toContain("2 carnês estão no Crediário.");
    expect(srv.criou).toEqual(["c1", "c2"]);
  });
  it("toque duplo confere um só, e não acerta o carnê seguinte", async () => {
    srv.itens = [carne(1), carne(2), carne(3)];
    await abrir(CarnesScreen);
    await act(async () => { um("carnes-confere").click(); um("carnes-confere").click(); });
    while (!texto("carnes-posicao").includes("2 de 3")) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    // Assim que o seguinte aparece, dentro da pausa: o segundo toque do mesmo dedo.
    expect(parada("carnes-confere")).toBe(true);
    await clicar("carnes-confere");
    expect(srv.criou).toEqual(["c1"]);
    await pausa();
    await clicar("carnes-confere");
    expect(srv.criou).toEqual(["c1", "c2"]);
  });
  it("rede caiu depois de gravar: fica no mesmo carnê, e tocar de novo não entra em dobro", async () => {
    srv.itens = [carne(1), carne(2)]; srv.recusas.conferir = ["gravou e caiu"];
    await abrir(CarnesScreen);
    await clicar("carnes-confere");
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
    expect(texto("carnes-recusa")).toContain("Sem resposta agora. Este carnê continua aqui.");
    await pausa(); await clicar("carnes-confere");
    expect(texto("carnes-posicao")).toBe("Carnê 2 de 2");
    expect(srv.criou).toEqual(["c1"]);
  });
  it("parar no meio e voltar, em outro aparelho: continua do que falta", async () => {
    srv.itens = [carne(1), carne(2), carne(3)];
    await abrir(CarnesScreen);
    await clicar("carnes-confere"); await pausa();
    localStorage.clear();
    await abrir(CarnesScreen);
    expect(texto("carnes-posicao")).toBe("Carnê 2 de 3");
  });
  it("mais carnês que uma página: segue até o último", async () => {
    srv.pagina = 2; srv.itens = [1, 2, 3, 4, 5].map((n) => carne(n));
    await abrir(CarnesScreen);
    for (let n = 1; n <= 5; n++) { expect(texto("carnes-posicao")).toBe(`Carnê ${n} de 5`); await clicar("carnes-confere"); await pausa(); }
    expect(tem("carnes-fim")).toBe(true);
    expect(srv.criou).toHaveLength(5);
  });
  it("pular passa ao próximo, e no fim dá para voltar aos pulados", async () => {
    srv.itens = [carne(1), carne(2)];
    await abrir(CarnesScreen);
    await clicar("carnes-pular"); await pausa(); await clicar("carnes-confere"); await espera();
    expect(texto("carnes-fim")).toContain("1 carnê está no Crediário. 1 ficou pulado.");
    await clicar("carnes-ver-pulados");
    expect(mockReplace).toHaveBeenCalledWith("/mudanca/carnes?ver=pulados");
    await abrir(CarnesScreen, { ver: "pulados" });
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
    // Entre os pulados, pular só passa adiante: não fica voltando para o mesmo.
    await clicar("carnes-pular"); await espera();
    expect(tem("carnes-fim")).toBe(true);
    expect(feitas("POST", "/pular")).toHaveLength(1);
    await abrir(CarnesScreen, { ver: "pulados" });
    await clicar("carnes-confere"); await espera();
    expect(srv.criou).toEqual(["c2", "c1"]);
  });
  it("conta que não fecha: o motivo do servidor, e o botão passa a ser corrigir", async () => {
    srv.itens = [carne(1)];
    srv.recusas.conferir = [new Recusa(422, "CARNE_NAO_FECHA", "Este carnê ainda não fecha.", { problemas: ["As parcelas somam R$ 120,00 e a compra é de R$ 130,00."] })];
    await abrir(CarnesScreen);
    await clicar("carnes-confere");
    expect(texto("carnes-problemas")).toContain("As parcelas somam R$ 120,00 e a compra é de R$ 130,00.");
    expect(tem("carnes-confere")).toBe(false);
    expect(tem("carnes-pular")).toBe(true);
    await pausa(); await clicar("carnes-corrigir");
    expect(tem("folha-carne")).toBe(true);
  });
  it("corrigir abre os mesmos campos e manda cliente, dia, valor e cada parcela", async () => {
    srv.itens = [carne(1), carne(2)];
    await abrir(CarnesScreen);
    await clicar("carnes-corrigir");
    expect(um("carne-cliente").value).toBe("Cliente 1");
    expect(um("carne-dia").value).toBe("12/11/2026");
    expect(um("carne-valor").value).toBe("120,00");
    expect(um("parcela-vence-1").value).toBe("10/12/2026");
    await escrever("carne-cliente", "Cliente Corrigido"); await escrever("carne-dia", "13/11/2026"); await escrever("carne-valor", "180,00");
    await clicar("carne-mais-parcela");
    expect(um("parcela-vence-3").value).toBe("10/02/2027");
    expect(texto("carne-soma")).toBe("As parcelas somam R$ 180,00.");
    await escrever("parcela-parte-2", "25,50"); await escrever("parcela-pago-2", "05/01/2027");
    await clicar("carne-salvar");
    expect(feitas("PATCH", "/carnes/c1")[0].corpo).toEqual({
      compra_em: "2026-11-13", valor: 180, cliente: { nome: "Cliente Corrigido", telefone: null, cpf: null },
      parcelas: [
        { valor: 60, vence_em: "2026-12-10", paga: true, pago_em: "2026-12-10", valor_pago: null },
        { valor: 60, vence_em: "2027-01-10", paga: false, pago_em: "2027-01-05", valor_pago: 25.5 },
        { valor: 60, vence_em: "2027-02-10", paga: false, pago_em: null, valor_pago: null },
      ],
    });
    // Corrigir não confere: continua no mesmo carnê, já com o que foi salvo.
    expect(tem("folha-carne")).toBe(false);
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
    expect(texto("carne-na-aura")).toContain("Cliente Corrigido");
    expect(srv.criou).toHaveLength(0);
  });
  it("só o valor mudou: a escolha do cliente não vai junto, e dia inválido não sai da folha", async () => {
    srv.itens = [carne(1)];
    await abrir(CarnesScreen);
    await clicar("carnes-corrigir");
    await escrever("parcela-vence-2", "31/02/2027"); await clicar("carne-salvar");
    expect(texto("carne-erro")).toContain("o vencimento da parcela 2");
    expect(feitas("PATCH", "")).toHaveLength(0);
    await escrever("parcela-vence-2", "28/02/2027"); await clicar("carne-salvar");
    expect(feitas("PATCH", "")[0].corpo.cliente).toBeUndefined();
  });
  it("o que o servidor recusa ao salvar aparece na folha, sem perder o que foi digitado", async () => {
    srv.itens = [carne(1)]; srv.recusas.corrigir = [new Recusa(400, "DADOS_INVALIDOS", "Um carnê vai até 60 parcelas.")];
    await abrir(CarnesScreen);
    await clicar("carnes-corrigir"); await escrever("carne-valor", "200,00"); await clicar("carne-salvar");
    expect(texto("carne-erro")).toBe("Um carnê vai até 60 parcelas.");
    expect(um("carne-valor").value).toBe("200,00");
  });
  it("mais de um cliente parecido: a loja escolhe, e só então dá para confirmar", async () => {
    const opcoes = [{ id: "u1", nome: "Ana Um", telefone: "11988887777" }, { id: "u2", nome: "Ana Um", telefone: null }];
    srv.itens = [carne(1, { cliente_na_loja: { situacao: "escolher", id: null, nome: null, telefone: null, opcoes } })];
    await abrir(CarnesScreen);
    expect(parada("carnes-confere")).toBe(true);
    expect(texto("carne-de-quem")).toContain("(11) 98888-7777");
    await clicar("escolher-u1"); await pausa();
    expect(feitas("PATCH", "/carnes/c1")[0].corpo.cliente).toMatchObject({ nome: "Cliente 1", id: "u1" });
    expect(texto("carne-cliente-na-loja")).toContain("Já é cliente da loja: Ana Um, (11) 98888-7777");
    expect(parada("carnes-confere")).toBe(false);
  });
  it("o servidor pede para escolher na hora de confirmar; ou é outra pessoa", async () => {
    srv.itens = [carne(1)];
    srv.recusas.conferir = [new Recusa(409, "ESCOLHA_O_CLIENTE", "Há mais de um cliente parecido na loja.", { opcoes: [{ id: "u1", nome: "Ana Um", telefone: null }] })];
    await abrir(CarnesScreen);
    await clicar("carnes-confere"); await pausa();
    await clicar("escolher-novo"); await pausa();
    expect(feitas("PATCH", "/carnes/c1")[0].corpo.cliente).toMatchObject({ novo: true });
    await clicar("carnes-confere"); await espera();
    expect(srv.criou).toEqual(["c1"]);
  });
  it.each([
    ["CREDIARIO_DESLIGADO", 409, "O Crediário está desligado.", "/configuracoes/funcoes?foco=crediario"],
    ["PLANO_SEM_CREDIARIO", 409, "O Crediário faz parte dos planos Negócio e Expansão.", "/planos"],
    ["LIMITE_DE_CLIENTES", 403, "Seu plano vai até 1000 clientes.", "/planos"],
  ])("%s ao confirmar: diz e leva a resolver, sem sair do carnê", async (code, status, msg, rota) => {
    srv.itens = [carne(1), carne(2)]; srv.recusas.conferir = [new Recusa(status as number, code, msg)];
    await abrir(CarnesScreen);
    await clicar("carnes-confere");
    expect(texto("carnes-recusa")).toContain(msg);
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
    await clicar("carnes-resolver");
    expect(mockPush).toHaveBeenCalledWith(rota);
  });
  it("Crediário já desligado ao abrir: avisa antes do toque, e ainda dá para corrigir e pular", async () => {
    srv.itens = [carne(1)]; srv.crediario = { pode: false, code: "CREDIARIO_DESLIGADO", motivo: "O Crediário está desligado." };
    await abrir(CarnesScreen);
    expect(tem("carnes-travado")).toBe(true);
    expect(parada("carnes-confere")).toBe(true);
    expect(parada("carnes-corrigir") || parada("carnes-pular")).toBe(false);
  });
  it.each([
    ["CONTA_NAO_BATEU", 409, "O carnê não entrou, porque a conta não fechou."],
    ["ERRO_INTERNO", 500, "Não deu certo agora. Tente de novo."],
  ])("%s: o texto do servidor, no mesmo carnê", async (code, status, msg) => {
    srv.itens = [carne(1), carne(2)]; srv.recusas.conferir = [new Recusa(status as number, code, msg)];
    await abrir(CarnesScreen); await clicar("carnes-confere");
    expect(texto("carnes-recusa")).toContain(msg);
    expect(texto("carnes-posicao")).toBe("Carnê 1 de 2");
  });
  it("cliente escolhido saiu da loja: procura de novo", async () => {
    srv.itens = [carne(1)]; srv.recusas.conferir = [new Recusa(409, "CLIENTE_NAO_ENCONTRADO", "O cliente escolhido não está mais na loja. Escolha de novo.")];
    await abrir(CarnesScreen); await clicar("carnes-confere"); await pausa();
    await clicar("carnes-escolher-de-novo");
    expect(feitas("PATCH", "/carnes/c1")[0].corpo.cliente).toEqual({ nome: "Cliente 1", telefone: null, cpf: null, codigo: null });
    expect(tem("carnes-recusa")).toBe(false);
  });
  it("já entrou por outro aparelho: pular avisa e segue", async () => {
    srv.itens = [carne(1), carne(2)];
    await abrir(CarnesScreen);
    srv.itens[0].situacao = "conferido";
    await clicar("carnes-pular");
    expect(toast.info).toHaveBeenCalledWith("Este carnê já estava na loja.");
    expect(texto("carnes-posicao")).toBe("Carnê 2 de 2");
  });
  it.each([
    ["MUDANCA_DESFEITA", 409, "Esta mudança foi desfeita."],
    ["MUDANCA_NAO_PRONTA", 409, "Ainda estamos preparando a sua mudança."],
    ["SEM_PERMISSAO", 403, "Seu acesso não inclui esta parte."],
  ])("%s no meio: a tela para, com o texto do servidor", async (code, status, msg) => {
    srv.itens = [carne(1)]; srv.recusas.conferir = [new Recusa(status as number, code, msg)];
    await abrir(CarnesScreen); await clicar("carnes-confere");
    expect(texto("mudanca-parou")).toContain(msg);
    await clicar("mudanca-sair");
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
  it("loja sem carnê que abre o endereço volta para a importação", async () => {
    srv.itens = [produto(1)];
    await abrir(CarnesScreen);
    expect(destino()).toBe("/mudanca");
  });
});

describe("produtos e clientes", () => {
  it("lista grande: pagina pelo cursor e traz tudo em voltas, sem repetir", async () => {
    srv.itens = Array.from({ length: 25 }, (_, i) => produto(i + 1));
    await abrir(CadastrosScreen, { tipo: "produto" });
    expect(tem("cadastro-item-10")).toBe(true); expect(tem("cadastro-item-11")).toBe(false);
    await clicar("cadastros-mais");
    expect(feitas("GET", "cursor=10")).toHaveLength(1);
    expect(tem("cadastro-item-20")).toBe(true);
    expect(texto("cadastros-trazer")).toContain("Trazer 25 produtos");
    await act(async () => { um("cadastros-trazer").click(); um("cadastros-trazer").click(); }); await espera(30);
    expect(srv.criou).toHaveLength(25);
    expect(feitas("POST", "/trazer")).toHaveLength(5); // 6 por vez, no servidor daqui
    expect(toast.success).toHaveBeenCalledWith("25 produtos na loja.");
    expect(tem("cadastros-trazer")).toBe(false);
  });
  it("produto sem preço espera; completar o preço põe na fila de trazer", async () => {
    srv.itens = [produto(1), produto(2, { na_aura: { nome: "Produto 2", preco: null, custo: 10, estoque: null }, problemas: ["Falta o preço de venda."] })];
    await abrir(CadastrosScreen, { tipo: "produto" });
    expect(texto("cadastro-item-2")).toContain("falta o preço");
    expect(texto("cadastros-incompletos")).toBe("1 produto sem preço ou sem nome espera aqui.");
    await clicar("cadastros-trazer");
    expect(srv.criou).toEqual(["p1"]);
    expect(texto("cadastros-incompletos")).toContain("Toque para completar.");
    await clicar("cadastro-item-2");
    await escrever("cadastro-preco", "1.234,50"); await clicar("cadastro-salvar");
    expect(feitas("PATCH", "/itens/p2?tipo=produto")[0].corpo).toEqual({ preco: 1234.5 });
    expect(texto("cadastros-trazer")).toContain("Trazer 1 produto");
  });
  it("todos os campos do cliente dão para mudar, e vai só o que mudou", async () => {
    srv.itens = [cliente(1)];
    await abrir(CadastrosScreen, { tipo: "cliente" });
    await clicar("cadastro-item-1");
    for (const c of ["nome", "telefone", "cpf", "nascimento", "instagram", "email", "rua", "cidade", "estado", "cep", "observacoes"]) expect(tem("cadastro-" + c)).toBe(true);
    await escrever("cadastro-nascimento", "05/03/1990"); await clicar("cadastro-salvar");
    expect(feitas("PATCH", "/itens/k1?tipo=cliente")[0].corpo).toEqual({ nascimento: "1990-03-05" });
  });
  it("quem não vê custo não vê o campo nem o que o arquivo dizia dele", async () => {
    srv.itens = [produto(1)]; mockSemCusto = true;
    await abrir(CadastrosScreen, { tipo: "produto" });
    await clicar("cadastro-item-1");
    expect(tem("cadastro-custo")).toBe(false);
    expect(texto("folha-cadastro")).not.toMatch(/custo/i);
  });
  it("não trazer um produto tira da lista, e ele pode voltar", async () => {
    srv.itens = [produto(1), produto(2)];
    await abrir(CadastrosScreen, { tipo: "produto" });
    await clicar("cadastro-item-1"); await clicar("cadastro-pular");
    expect(tem("cadastro-item-1")).toBe(false);
    await clicar("cadastros-pulados"); await clicar("cadastro-item-1"); await clicar("cadastro-salvar");
    expect(srv.itens[0].situacao).toBe("corrigido");
  });
  it("limite do plano: o texto do servidor e o caminho dos planos; nada entra", async () => {
    srv.itens = [produto(1)]; srv.recusas.trazer = [new Recusa(403, "LIMITE_DE_PRODUTOS", "Seu plano vai até 500 produtos. A loja já tem 499 e a mudança traz mais 2.")];
    await abrir(CadastrosScreen, { tipo: "produto" });
    await clicar("cadastros-trazer");
    expect(texto("cadastros-erro")).toContain("Seu plano vai até 500 produtos.");
    await clicar("cadastros-resolver");
    expect(mockPush).toHaveBeenCalledWith("/planos");
    expect(srv.criou).toHaveLength(0);
  });
  it("rede caiu ao trazer: tocar de novo não duplica", async () => {
    srv.itens = [produto(1), produto(2)]; srv.recusas.trazer = ["gravou e caiu"];
    await abrir(CadastrosScreen, { tipo: "produto" });
    await clicar("cadastros-trazer");
    expect(texto("cadastros-erro")).toContain("o que já entrou não entra em dobro");
    expect(srv.criou).toEqual(["p1", "p2"]);
  });
  it("o que já está na loja abre no cadastro de sempre", async () => {
    srv.itens = [produto(1, { situacao: "conferido", registro_id: "prod-9" })];
    await abrir(CadastrosScreen, { tipo: "produto" });
    await clicar("cadastro-item-1");
    expect(mockPush).toHaveBeenCalledWith("/estoque?editar=prod-9");
  });
});

describe("desfazer", () => {
  it("pergunta antes, e depois diz o que saiu", async () => {
    srv.itens = [produto(1, { situacao: "conferido" }), produto(2, { situacao: "conferido" }), carne(1, { situacao: "conferido" }), carne(2)];
    await abrir(MudancaScreen);
    await clicar("mudanca-desfazer");
    expect(feitas("POST", "/desfazer")).toHaveLength(0);
    expect(texto("folha-desfazer")).toContain("Saem da loja os produtos, clientes e carnês que vieram do seu arquivo. O que já estava na loja fica como está.");
    await act(async () => { um("desfazer-confirmar").click(); um("desfazer-confirmar").click(); }); await espera();
    expect(feitas("POST", "/desfazer")).toHaveLength(1);
    expect(texto("mudanca-desfeita")).toContain("Saíram 2 produtos e 1 carnê. O que já estava na loja continua lá.");
  });
  it("em uso: diz o que segura, e nada muda", async () => {
    srv.itens = [produto(1, { situacao: "conferido" })];
    srv.recusas.desfazer = [new Recusa(409, "MUDANCA_EM_USO", "Não dá para desfazer.", { em_uso: [{ tipo: "produto", nome: "Produto 1", motivo: "Já entrou numa venda." }], total_em_uso: 12 })];
    await abrir(MudancaScreen);
    await clicar("mudanca-desfazer"); await clicar("desfazer-confirmar");
    expect(texto("folha-desfazer")).toContain("Não deu para desfazer");
    expect(texto("desfazer-erro")).toContain("Produto 1: já entrou numa venda.");
    expect(texto("desfazer-erro")).toContain("E mais 4.");
    expect(tem("desfazer-confirmar")).toBe(false);
    await clicar("desfazer-entendi");
    expect(tem("tela-mudanca")).toBe(true);
  });
  it("sem permissão ou sem rede: o motivo, com a chance de tentar quando dá", async () => {
    srv.itens = [produto(1)]; srv.recusas.desfazer = [SEM_REDE(), new Recusa(403, "SEM_PERMISSAO", "Seu acesso não inclui esta parte.")];
    await abrir(MudancaScreen);
    await clicar("mudanca-desfazer");
    expect(texto("folha-desfazer")).toContain("Nada do arquivo entrou na loja ainda.");
    await clicar("desfazer-confirmar");
    expect(texto("desfazer-erro")).toContain("Sem resposta agora.");
    await clicar("desfazer-confirmar");
    expect(texto("desfazer-erro")).toBe("Seu acesso não inclui esta parte.");
    expect(tem("desfazer-confirmar")).toBe(false);
  });
});

describe("textos e contas", () => {
  const m = (x: any = {}): any => ({ id: LOTE, situacao: "pronta", criado_em: "2027-01-13T15:00:00-03:00", produtos: null, clientes: null, carnes: null, ...x });
  const cad = (faltam: number, trazidos = 0) => ({ total: faltam + trazidos, faltam, trazidos, ja_existiam: 0, pulados: 0, incompletos: 0, com_erro: 0 });
  it("quando mandou, no dia de São Paulo", () => {
    const agora = new Date("2027-01-14T01:00:00-03:00");
    expect(quandoMandou("2027-01-13T23:30:00-03:00", agora)).toBe(" ontem");
    expect(quandoMandou("2027-01-14T00:10:00-03:00", agora)).toBe(" hoje");
    expect(quandoMandou("2027-01-02T12:00:00-03:00", agora)).toBe(" em 02/01");
    expect(quandoMandou("2026-12-30T12:00:00-03:00", agora)).toBe(" em 30/12/2026");
    expect(textoDaChegada(m({ produtos: cad(1), clientes: cad(2) }), agora)).toBe("Trouxemos produtos e clientes do arquivo que você mandou ontem. Confira antes de começar a usar.");
  });
  it("o aviso do Painel", () => {
    expect(textoDoAviso(null)).toBeNull();
    expect(textoDoAviso(m({ situacao: "concluida", produtos: cad(0, 3) }))).toBeNull();
    expect(textoDoAviso(m({ produtos: cad(412), clientes: cad(1180), carnes: { total: 37, faltam: 37, pulados: 0, conferidos: 0 } }))).toBe("Importação pronta. Confira 412 produtos, 1.180 clientes e 37 carnês.");
    expect(textoDoAviso(m({ produtos: cad(0, 9), carnes: { total: 4, faltam: 1, pulados: 0, conferidos: 3 } }))).toBe("Falta 1 carnê da sua importação.");
    // Só carnê, e o plano não tem Crediário: não vira cobrança todo dia.
    expect(textoDoAviso(m({ carnes: { total: 1, faltam: 1, pulados: 0, conferidos: 0 } }), { pode: false, code: "PLANO_SEM_CREDIARIO", motivo: "x" })).toBeNull();
  });
  it("o arquivo como ele dizia, e o que ele não dizia", () => {
    expect(linhasDoArquivo({ nome: "Ana", compra_em: "2026-11-12", valor: 360, parcelas: "3x", obs_do_caderno: "paga dia 5" })).toEqual({
      nome: "Ana", linhas: [
        { rotulo: "Compra de 12/11/2026", valor: "R$ 360,00" }, { rotulo: "Parcelas", valor: "3x" }, { rotulo: "Pagas", valor: "não dizia" }, { rotulo: "Próxima", valor: "não dizia" },
        { rotulo: "Obs do caderno", valor: "paga dia 5" }],
    });
    expect(comoVeio([{ valor: "60,00", dia: "2027-01-10" }, "x"])).toBe("valor 60,00, dia 10/01/2027 · x");
  });
  it("parcela paga pela metade aparece no quadro da Aura", () => {
    const c: any = carne(1); c.na_aura.parcelas[1].valor_pago = 20; c.resumo.valor_pago = 80;
    expect(linhasNaAura(c)).toContainEqual({ rotulo: "Já pago ao todo", valor: "R$ 80,00" });
    expect(linhasNaAura(carne(1) as any).some((l) => l.rotulo === "Já pago ao todo")).toBe(false);
  });
  it("valores digitados e o mês seguinte", () => {
    expect(["", "1.234,5", "1.234", "12.5", "abc", "-2"].map((v) => numeroDigitado(v))).toEqual([null, 1234.5, 1234, 12.5, undefined, undefined]);
    expect(numeroDigitado("-2,125", 3, true)).toBe(-2.125);
    expect(mesSeguinte("2027-01-31")).toBe("2027-02-28");
    expect(mesSeguinte("2026-12-10")).toBe("2027-01-10");
  });
});
