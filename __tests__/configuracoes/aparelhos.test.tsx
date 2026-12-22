// ============================================================
// Configurações › Aparelhos (ap-35)
//
// Trava:
//   1. estados da lista: carregando, 404 (backend antes do #1224) = vazio sem
//      erro, lista com bloqueado no fim, erro com "Tentar de novo";
//   2. bloquear pede confirmação dentro do cartão e só o "Sim" chama o
//      DELETE; depois a linha vira "Bloqueado"; erro SOMENTE_DONO fica no cartão;
//   3. quem não é dono nem admin não vê "Bloquear";
//   4. consolidado: uma seção por loja;
//   5. "Este computador" no app para PC;
//   6. módulo próprio "aparelhos" nos mapas e o grupo na casca de Configurações;
//   7. as regras puras (último contato, licença, ordem, papel);
//   8. saúde (ap-15): linha de saúde para o dono, fila e pendências; sem
//      `saude` (outros papéis, backend antigo) a linha não aparece.
//   9. série de NFC-e (ap-54a): chip da série em cada computador e o guia do
//      RUDFTO só para loja que emite NFC-e; guia abre no bloco, com o termo
//      e o aviso de fora de SP.
//  10. emissão sem internet (ap-54b): linha do cofre fiscal com a permissão e
//      a validade do A1; dono permite/desliga (PUT .../cofre-fiscal/permissao);
//      erro no cartão; "Neste computador" no app para PC, só com o estado
//      (nunca o segredo); sem `cofre_fiscal` (backend sem a 531) não aparece.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

// Relógio falso: o react-query avisa a tela na hora, sem setTimeout.
notifyManager.setScheduler((cb) => cb());

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; this.isNetworkError = false; this.code = null; }
  }
  return { ApiError, request: (...a: any[]) => mockRequest(...a) };
});

let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

import { BlocoAparelhos } from "@/components/screens/configuracoes/casca/aparelhos";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { buscar, grupoVisivel, gruposVisiveis, resumoDoGrupo, secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import { mostraEscolhaDaLoja } from "@/components/screens/configuracoes/casca/contexto";
import { grupoDaChave } from "@/components/screens/configuracoes/casca/grupos";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { ApiError } from "@/services/api";
import {
  deviceIdDesteComputador, mensagemDoBloqueio, ordenarAparelhos, plataformaDoAparelho, podeBloquear, situacaoDaLicenca, tempoDesde,
  situacaoDaSaude, textoDaFila, textoDasPendencias,
} from "@/utils/aparelhos";

const AGORA = new Date("2026-12-12T15:00:00Z").getTime();
const ID1 = "dev_01JF0000000000000000000001";
const ID2 = "dev_01JF0000000000000000000002";
const ID3 = "dev_01JF0000000000000000000003";
const CAIXA1 = { device_id: ID1, nome: "Caixa 1", plataforma: "windows", app_version: "1.4.0", cadastrado_por: "Marina Alves", criado_em: "2026-12-01T12:00:00Z", visto_em: "2026-12-12T14:59:30Z", licenca_expira_em: "2026-12-19T11:59:30-03:00", bloqueado: false, bloqueado_em: null };
const CAIXA2 = { device_id: ID2, nome: "Caixa 2", plataforma: "windows", app_version: "1.3.2", cadastrado_por: "Bia Rocha", criado_em: "2026-12-01T12:00:00Z", visto_em: "2026-12-09T13:00:00Z", licenca_expira_em: "2026-12-16T10:00:00-03:00", bloqueado: false, bloqueado_em: null };
const VELHO = { device_id: ID3, nome: "Balcão antigo", plataforma: "mac", app_version: "1.2.0", cadastrado_por: null, criado_em: "2026-11-01T12:00:00Z", visto_em: "2026-12-12T13:00:00Z", licenca_expira_em: "2026-12-10T10:00:00-03:00", bloqueado: true, bloqueado_em: "2026-12-05T12:00:00Z" };

const LUME = { id: "c1", name: "Lume Moda", trade_name: "Lume Moda", role: "owner", member_role: "owner" };
const OUTLET = { id: "c2", name: "Lume Outlet", trade_name: "Lume Outlet", role: "owner" };

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("");
// No jest o react-native vira react-native-web: o testID chega ao nó host como data-testid.
const idDe = (n: any) => String(n.props["data-testid"] || n.props.testID || "");
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type === "string" && idDe(n) === id);
/** data-estado do cartão (lido no componente View, antes do react-native-web). */
const estadoDe = (t: renderer.ReactTestRenderer, id: string) => (t.root.findAll((n) => (n.props as any).testID === "aparelho-" + id && (n.props as any)["data-estado"] !== undefined)[0]?.props as any)?.["data-estado"];
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = t.root.findAll((n) => (n.props as any).testID === id).find((n) => typeof (n.props as any).onPress === "function");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await (alvo.props as any).onPress(); });
};
const esperar = async () => { for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); }); };

let qc: QueryClient;
async function montar(opts: { esperar?: boolean } = {}) {
  const valor = { ctx: contextoBase({ modulos: new Set(["aparelhos"]) }), empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/aparelhos" };
  let t!: renderer.ReactTestRenderer;
  await act(async () => {
    t = renderer.create(<QueryClientProvider client={qc}><CascaProvider valor={valor as any}><BlocoAparelhos /></CascaProvider></QueryClientProvider>);
  });
  if (opts.esperar !== false) await esperar();
  return t;
}

/** Responde o GET por loja e o DELETE. */
function backend(porLoja: Record<string, any>, aoBloquear?: (path: string) => any) {
  mockRequest.mockImplementation((path: string, o: any = {}) => {
    if (o.method === "DELETE") return aoBloquear ? aoBloquear(path) : Promise.resolve({ device_id: path.split("/").pop(), bloqueado: true, bloqueado_em: "2026-12-12T15:00:00Z" });
    const loja = path.split("/")[2];
    const r = porLoja[loja];
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve({ aparelhos: r || [] });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: AGORA, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  mockAuth = { token: "t", company: LUME, availableCompanies: [LUME, OUTLET], consolidatedView: false };
  delete (window as any).auraDesktop;
});
afterEach(() => { qc.clear(); jest.useRealTimers(); });

describe("estados da lista", () => {
  test("carregando: o bloco mostra o carregando", async () => {
    mockRequest.mockImplementation(() => new Promise(() => {}));
    const t = await montar({ esperar: false });
    expect(tudo(t)).toContain("Carregando configurações...");
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/devices", expect.anything());
  });

  test("404 do backend antigo vira o vazio, sem erro vermelho", async () => {
    backend({ c1: new (ApiError as any)("Rota nao encontrada", 404, { error: "Rota nao encontrada" }) });
    const t = await montar();
    expect(achar(t, "aparelhos-vazio").length).toBe(1);
    expect(achar(t, "aparelhos-falhou").length).toBe(0);
    expect(tudo(t)).toContain("Ainda não há computadores com o app instalado.");
    expect(tudo(t)).toContain("Baixar o app para PC");
  });

  test("lista: dados de cada computador, bloqueado no fim e esmaecido", async () => {
    backend({ c1: [VELHO, CAIXA2, CAIXA1] });
    const t = await montar();
    const ordem = t.root.findAll((n) => typeof n.type === "string" && /^aparelho-dev_[^-]+$/.test(idDe(n))).map(idDe);
    expect(ordem).toEqual(["aparelho-" + ID1, "aparelho-" + ID2, "aparelho-" + ID3]);
    const txt = tudo(t);
    expect(txt).toContain("Caixa 1");
    expect(txt).toContain("Windows");
    expect(txt).toContain("1.4.0");
    expect(txt).toContain("Marina Alves");
    expect(tudo({ toJSON: () => achar(t, "aparelho-contato-" + ID1)[0] } as any)).toBe("agora");
    expect(tudo({ toJSON: () => achar(t, "aparelho-contato-" + ID2)[0] } as any)).toBe("há 3 dias");
    expect(tudo({ toJSON: () => achar(t, "aparelho-licenca-" + ID1)[0] } as any)).toBe("Válida até 19/12");
    expect(tudo({ toJSON: () => achar(t, "aparelho-licenca-" + ID2)[0] } as any)).toBe("Vence em 3 dias");
    expect(tudo({ toJSON: () => achar(t, "aparelho-licenca-" + ID3)[0] } as any)).toBe("Bloqueado em 05/12");
    expect(estadoDe(t, ID3)).toBe("bloqueado");
    expect(achar(t, "aparelho-bloqueado-" + ID3).length).toBe(1);
    // Bloqueado não tem botão; os outros, sim (dona).
    expect(achar(t, "aparelho-bloquear-" + ID3).length).toBe(0);
    expect(achar(t, "aparelho-bloquear-" + ID1).length).toBe(1);
  });

  test("erro: frase curta e Tentar de novo, que busca de novo", async () => {
    backend({ c1: new (ApiError as any)("Erro nosso", 500, {}) });
    const t = await montar();
    expect(achar(t, "aparelhos-falhou").length).toBe(1);
    expect(tudo(t)).toContain("Não deu para carregar os computadores agora.");
    backend({ c1: [CAIXA1] });
    await apertar(t, "aparelhos-falhou-tentar");
    await esperar();
    expect(achar(t, "aparelho-" + ID1).length).toBe(1);
  });
});

describe("bloquear", () => {
  test("pede confirmação com o efeito; Manter não chama nada; Sim chama o DELETE e a linha vira Bloqueado", async () => {
    backend({ c1: [CAIXA1, CAIXA2] });
    const t = await montar();
    await apertar(t, "aparelho-bloquear-" + ID1);
    expect(tudo(t)).toContain("Bloquear o Caixa 1?");
    expect(tudo(t)).toContain("para de sincronizar na hora e para de vender quando a licença vencer, em até 7 dias");
    await apertar(t, "aparelho-manter-" + ID1);
    expect(achar(t, "aparelho-pergunta-" + ID1).length).toBe(0);
    expect(mockRequest).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: "DELETE" }));

    await apertar(t, "aparelho-bloquear-" + ID1);
    await apertar(t, "aparelho-sim-" + ID1);
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/devices/" + ID1, { method: "DELETE", retry: 0 });
    expect(estadoDe(t, ID1)).toBe("bloqueado");
    // Desce para o fim.
    const ordem = t.root.findAll((n) => typeof n.type === "string" && /^aparelho-dev_[^-]+$/.test(idDe(n))).map(idDe);
    expect(ordem).toEqual(["aparelho-" + ID2, "aparelho-" + ID1]);
  });

  test("SOMENTE_DONO do backend fica no cartão", async () => {
    backend({ c1: [CAIXA1] }, () => Promise.reject(new (ApiError as any)("Só o dono", 403, { code: "SOMENTE_DONO" })));
    const t = await montar();
    await apertar(t, "aparelho-bloquear-" + ID1);
    await apertar(t, "aparelho-sim-" + ID1);
    await esperar();
    expect(tudo({ toJSON: () => achar(t, "aparelho-erro-" + ID1)[0] } as any)).toBe("Só o dono da loja (ou um admin) pode bloquear um computador.");
    expect(estadoDe(t, ID1)).toBe("perguntando");
  });

  test("quem não é dono nem admin vê a lista, sem Bloquear", async () => {
    mockAuth = { ...mockAuth, company: { ...LUME, member_role: "member" } };
    backend({ c1: [CAIXA1] });
    const t = await montar();
    expect(achar(t, "aparelho-" + ID1).length).toBe(1);
    expect(achar(t, "aparelho-bloquear-" + ID1).length).toBe(0);
    expect(achar(t, "aparelhos-so-dono").length).toBe(1);
  });

  test("admin bloqueia", async () => {
    mockAuth = { ...mockAuth, company: { ...LUME, member_role: "admin" } };
    backend({ c1: [CAIXA1] });
    const t = await montar();
    expect(achar(t, "aparelho-bloquear-" + ID1).length).toBe(1);
  });
});

describe("multi-CNPJ e este computador", () => {
  test("consolidado: uma seção por loja, cada uma com a própria lista", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true, company: null, availableCompanies: [LUME, { ...OUTLET, role: "member" }] };
    backend({ c1: [CAIXA1], c2: [CAIXA2] });
    const t = await montar();
    expect(achar(t, "aparelhos-loja-c1").length).toBe(1);
    expect(achar(t, "aparelhos-loja-c2").length).toBe(1);
    expect(achar(t, "aparelhos-lista-c1").length).toBe(1);
    expect(achar(t, "aparelhos-lista-c2").length).toBe(1);
    expect(tudo(t)).toContain("Lume Outlet");
    // Na Lume é dona; na Outlet, não.
    expect(achar(t, "aparelho-bloquear-" + ID1).length).toBe(1);
    expect(achar(t, "aparelho-bloquear-" + ID2).length).toBe(0);
    expect(mockRequest).toHaveBeenCalledWith("/companies/c2/sync/devices", expect.anything());
  });

  test("consolidado sem nenhum computador: um vazio só", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true, company: null };
    backend({ c1: [], c2: [] });
    const t = await montar();
    expect(achar(t, "aparelhos-vazio").length).toBe(1);
  });

  test("no app para PC cadastrado, marca Este computador", async () => {
    (window as any).auraDesktop = { ehDesktop: true, versao: "1.4.0", plataforma: "win32", deviceId: ID2 };
    backend({ c1: [CAIXA1, CAIXA2] });
    const t = await montar();
    expect(achar(t, "aparelho-este-" + ID2).length).toBe(1);
    expect(achar(t, "aparelho-este-" + ID1).length).toBe(0);
  });
});

describe("módulo e casca", () => {
  test("chave própria 'aparelhos': mesmo plano do Caixa, na permissão de configurações", () => {
    expect(MODULE_PLAN_MAP.aparelhos).toBe(MODULE_PLAN_MAP.pdv);
    expect(PERM_TO_MODULES.configuracoes).toContain("aparelhos");
    expect(PERM_TO_MODULES.pdv).not.toContain("aparelhos");
  });

  test("dono vê; vendedora sem configurações não vê; Caixa escondido esconde", () => {
    expect(computeVisibleModules("essencial", {}, { is_owner: true }).has("aparelhos")).toBe(true);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { pdv: true } }).has("aparelhos")).toBe(false);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { configuracoes: true } }).has("aparelhos")).toBe(true);
    expect(computeVisibleModules("essencial", { pdv: false }, { is_owner: true }).has("aparelhos")).toBe(false);
  });

  test("o grupo aparece pelo módulo, também no consolidado (sem Escolha a loja)", () => {
    const sem = contextoBase();
    const com = contextoBase({ modulos: new Set(["aparelhos"]) });
    expect(grupoVisivel("aparelhos", sem)).toBe(false);
    expect(gruposVisiveis(com).map((g) => g.chave)).toContain("aparelhos");
    expect(secoesVisiveis("aparelhos", com).map((s) => s.id)).toEqual(["computadores"]);
    // ap-33: o PIN do Caixa só no app para PC e numa loja.
    expect(secoesVisiveis("aparelhos", { ...com, desktop: true }).map((s) => s.id)).toEqual(["computadores", "pin-do-caixa"]);
    expect(secoesVisiveis("aparelhos", { ...com, desktop: true, consolidado: true }).map((s) => s.id)).toEqual(["computadores"]);
    const cons = contextoBase({ consolidado: true, lojas: 2, modulos: new Set(["aparelhos"]) });
    expect(grupoVisivel("aparelhos", cons)).toBe(true);
    expect(grupoVisivel("aparelhos", { ...cons, modulos: new Set() })).toBe(false);
    expect(mostraEscolhaDaLoja("aparelhos", true, 2)).toBe(false);
    expect(resumoDoGrupo(grupoDaChave("aparelhos")!, cons)).toBe("Todas as lojas");
    expect(buscar(com, "computador")[0].href).toBe("/configuracoes/aparelhos?foco=aparelhos");
  });
});

describe("regras puras", () => {
  test("último contato", () => {
    expect(tempoDesde("2026-12-12T14:59:00Z", AGORA)).toBe("agora");
    expect(tempoDesde("2026-12-12T14:30:00Z", AGORA)).toBe("há 30 min");
    expect(tempoDesde("2026-12-12T13:00:00Z", AGORA)).toBe("há 2 h");
    expect(tempoDesde("2026-12-11T14:00:00Z", AGORA)).toBe("há 1 dia");
    expect(tempoDesde(null, AGORA)).toBe("nunca");
  });
  test("licença: válida, aviso nos 4 últimos dias, vencida", () => {
    expect(situacaoDaLicenca("2026-12-19T12:00:00-03:00", AGORA)).toEqual({ tipo: "ok", texto: "Válida até 19/12" });
    expect(situacaoDaLicenca("2026-12-15T12:00:00-03:00", AGORA)).toEqual({ tipo: "aviso", texto: "Vence em 3 dias" });
    expect(situacaoDaLicenca("2026-12-12T20:00:00-03:00", AGORA)).toEqual({ tipo: "aviso", texto: "Vence hoje" });
    expect(situacaoDaLicenca("2026-12-10T12:00:00-03:00", AGORA)).toEqual({ tipo: "vencida", texto: "Vencida em 10/12" });
    expect(situacaoDaLicenca(null, AGORA).tipo).toBe("sem");
  });
  test("plataforma, ordem, papel, mensagem e device id", () => {
    expect(plataformaDoAparelho("mac").nome).toBe("Mac");
    expect(plataformaDoAparelho("android").tipo).toBe("celular");
    expect(ordenarAparelhos([VELHO, CAIXA2, CAIXA1] as any).map((a) => a.nome)).toEqual(["Caixa 1", "Caixa 2", "Balcão antigo"]);
    expect(podeBloquear(undefined)).toBe(true);
    expect(podeBloquear("admin")).toBe(true);
    expect(podeBloquear("member")).toBe(false);
    expect(mensagemDoBloqueio({ data: { code: "DEVICE_NOT_FOUND" } })).toContain("não está mais na lista");
    expect(deviceIdDesteComputador({})).toBeNull();
    expect(deviceIdDesteComputador({ auraDesktop: { ehDesktop: true, versao: "1.0.0", device_id: ID1 } })).toBe(ID1);
    expect(deviceIdDesteComputador({ auraDesktop: { ehDesktop: true, versao: "1.0.0" } })).toBeNull();
  });
});

const SAUDE = {
  ultimo_push_em: "2026-12-12T14:58:00Z", ultimo_pull_em: "2026-12-12T14:59:30Z", ultima_sincronizacao_em: "2026-12-12T14:59:30Z",
  fila_reportada: 0, fila_reportada_em: "2026-12-12T14:59:30Z", fila_mais_antiga_em: null,
  ultimo_lote: { aplicada: 2, repetida: 0, pendente: 0, rejeitada: 0, adiar: 0 }, ultimo_erro: null,
  operacoes: { aplicadas: 40, pendentes: 3, rejeitadas: 1, pendentes_7d: 0, rejeitadas_7d: 0, ultima_em: "2026-12-12T14:58:00Z" },
};
const txtDe = (t: renderer.ReactTestRenderer, id: string) => tudo({ toJSON: () => achar(t, id)[0] } as any);

describe("saúde (ap-15)", () => {
  test("dono vê a linha de saúde: em dia, sincronizou, fila e semana", async () => {
    const parado = { ...SAUDE, fila_reportada: 4, fila_mais_antiga_em: "2026-12-12T12:00:00Z", operacoes: { ...SAUDE.operacoes, pendentes_7d: 2, rejeitadas_7d: 1 } };
    backend({ c1: [{ ...CAIXA1, saude: SAUDE }, { ...CAIXA2, saude: parado }, { ...VELHO, saude: SAUDE }] });
    const t = await montar();
    expect(txtDe(t, "aparelho-saude-resumo-" + ID1)).toBe("Em dia");
    expect(txtDe(t, "aparelho-sincronizou-" + ID1)).toBe("agora");
    expect(txtDe(t, "aparelho-fila-" + ID1)).toBe("Vazia");
    expect(txtDe(t, "aparelho-pendencias-" + ID1)).toBe("Nada");
    expect(txtDe(t, "aparelho-saude-resumo-" + ID2)).toBe("Vendas paradas há 3 h");
    expect(txtDe(t, "aparelho-fila-" + ID2)).toBe("4 a enviar · há 3 h");
    expect(txtDe(t, "aparelho-pendencias-" + ID2)).toBe("2 para conferir · 1 recusada");
    // Bloqueado não mostra saúde.
    expect(achar(t, "aparelho-saude-" + ID3).length).toBe(0);
  });

  test("sem `saude` (vendedor ou backend antes da 508): a linha não aparece", async () => {
    backend({ c1: [CAIXA1] });
    const t = await montar();
    expect(achar(t, "aparelho-saude-" + ID1).length).toBe(0);
    expect(achar(t, "aparelho-" + ID1).length).toBe(1);
  });

  test("regras: resumo do mais grave ao mais leve", () => {
    expect(situacaoDaSaude(undefined, AGORA).tipo).toBe("sem");
    expect(situacaoDaSaude({ ...SAUDE, ultimo_erro: { code: "SEQ_GAP", em: "2026-12-12T14:00:00Z" } } as any, AGORA))
      .toEqual({ tipo: "alerta", texto: "Envio fora de ordem" });
    expect(situacaoDaSaude({ ...SAUDE, ultimo_erro: { code: "XPTO", em: "x" } } as any, AGORA).texto).toBe("Envio com erro");
    // Fila recente (menos de 1 h) não alarma.
    expect(situacaoDaSaude({ ...SAUDE, fila_reportada: 2, fila_mais_antiga_em: "2026-12-12T14:30:00Z" } as any, AGORA).tipo).toBe("ok");
    expect(situacaoDaSaude({ ...SAUDE, ultima_sincronizacao_em: null } as any, AGORA)).toEqual({ tipo: "sem", texto: "Ainda não sincronizou" });
    expect(situacaoDaSaude({ ...SAUDE, ultima_sincronizacao_em: "2026-12-08T15:00:00Z" } as any, AGORA))
      .toEqual({ tipo: "aviso", texto: "Sem sincronizar há 4 dias" });
    // Fim de semana com a loja fechada (2 dias) não alarma.
    expect(situacaoDaSaude({ ...SAUDE, ultima_sincronizacao_em: "2026-12-10T15:00:00Z" } as any, AGORA).tipo).toBe("ok");
    expect(situacaoDaSaude({ ...SAUDE, operacoes: { ...SAUDE.operacoes, rejeitadas_7d: 2 } } as any, AGORA).texto).toBe("2 vendas recusadas");
    expect(situacaoDaSaude({ ...SAUDE, operacoes: { ...SAUDE.operacoes, pendentes_7d: 1 } } as any, AGORA).texto).toBe("1 venda para conferir");
    expect(textoDaFila({ ...SAUDE, fila_reportada: null } as any, AGORA)).toBe("—");
    expect(textoDaFila({ ...SAUDE, fila_reportada: 3 } as any, AGORA)).toBe("3 a enviar");
    expect(textoDasPendencias(undefined)).toBe("—");
    expect(textoDasPendencias({ ...SAUDE, operacoes: { ...SAUDE.operacoes, rejeitadas_7d: 3 } } as any)).toBe("3 recusadas");
  });
});

describe("série de NFC-e e guia do RUDFTO (ap-54a)", () => {
  const GUIA = {
    titulo: "Como registrar no livro RUDFTO a série de cada computador",
    uf: "SP", confirmado_para_uf: true,
    introducao: ["Em São Paulo, a Resolução Conjunta SEFAZ-SP 32.727/2025 permite usar uma série por ponto de venda."],
    passos: ["Abra o livro RUDFTO da loja."],
    termo: "TERMO DE OCORRÊNCIA\n- Série 3: computador \"Caixa 1\"",
    avisos: ["O texto é um modelo. Confirme a redação com o seu contador antes de escrever no livro.", "Regra confirmada só para São Paulo."],
  };
  function comGuia(aparelhos: any[], guia: any = GUIA) {
    mockRequest.mockImplementation((path: string) => {
      if (path.endsWith("/nfce/guia-rudfto")) return Promise.resolve(guia);
      return Promise.resolve({ aparelhos, nfce: { emite_nfce: true } });
    });
  }

  test("loja que emite NFC-e: chip da série e o guia abre no bloco", async () => {
    comGuia([{ ...CAIXA1, nfce_serie: 3 }, { ...CAIXA2, nfce_serie: 4 }]);
    const t = await montar();
    expect(textos(achar(t, "aparelho-serie-" + ID1)[0]).join("")).toBe("NFC-e série 3");
    expect(textos(achar(t, "aparelho-serie-" + ID2)[0]).join("")).toBe("NFC-e série 4");
    expect(achar(t, "aparelhos-rudfto-guia-c1").length).toBe(0);
    expect(mockRequest).not.toHaveBeenCalledWith("/companies/c1/sync/devices/nfce/guia-rudfto", expect.anything());
    await apertar(t, "aparelhos-rudfto-abrir-c1");
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/devices/nfce/guia-rudfto", expect.anything());
    const txt = textos(achar(t, "aparelhos-rudfto-guia-c1")[0]).join("");
    expect(txt).toContain("32.727/2025");
    expect(txt).toContain("Série 3: computador");
    expect(txt).toContain("contador");
    await apertar(t, "aparelhos-rudfto-abrir-c1");
    expect(achar(t, "aparelhos-rudfto-guia-c1").length).toBe(0);
  });

  test("loja sem NFC-e (ou backend sem a 526): sem chip e sem guia", async () => {
    backend({ c1: [CAIXA1, { ...CAIXA2, nfce_serie: null }] });
    const t = await montar();
    expect(achar(t, "aparelho-serie-" + ID1).length).toBe(0);
    expect(achar(t, "aparelho-serie-" + ID2).length).toBe(0);
    expect(achar(t, "aparelhos-rudfto-c1").length).toBe(0);
  });

  test("fora de SP: o aviso de confirmar com o contador aparece", async () => {
    comGuia([{ ...CAIXA1, nfce_serie: 3 }], { ...GUIA, uf: "MG", confirmado_para_uf: false,
      avisos: ["O texto é um modelo.", "Sua loja está em MG: ... Confirmar com o contador antes de usar."] });
    const t = await montar();
    await apertar(t, "aparelhos-rudfto-abrir-c1");
    await esperar();
    expect(textos(achar(t, "aparelhos-rudfto-aviso-1")[0]).join("")).toContain("Confirmar com o contador");
  });
});

describe("emissão sem internet (ap-54b)", () => {
  const CERT = { presente: true, not_before: "2026-01-01T00:00:00Z", not_after: "2027-08-01T12:00:00Z", vencido: false };
  const SEM = { permitido: false, permitido_em: null, chave_registrada: true, ultima_entrega_em: null };
  function comCofre(aparelhos: any[], aoPut?: (path: string, o: any) => any) {
    mockRequest.mockImplementation((path: string, o: any = {}) => {
      if (o.method === "PUT") return aoPut ? aoPut(path, o) : Promise.resolve({ device_id: ID1, permitido: o.body.permitir, permitido_em: o.body.permitir ? "2026-12-12T15:00:00Z" : null, chave_registrada: o.body.permitir, pronto: o.body.permitir, pendencias: [], ultima_entrega_em: null });
      return Promise.resolve({ aparelhos, nfce: { emite_nfce: true, certificado: CERT } });
    });
  }

  test("dono vê a linha, com a validade do A1; fora do próprio computador não permite, só desliga", async () => {
    comCofre([{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: SEM }]);
    const t = await montar();
    expect(textos(achar(t, "aparelho-cofre-situacao-" + ID1)[0]).join("")).toBe("Não permitida");
    expect(textos(achar(t, "aparelho-cofre-certificado-" + ID1)[0]).join("")).toBe("Válido até 01/08/2027");
    expect(achar(t, "aparelho-cofre-local-" + ID1).length).toBe(0);
    // Revisão de segurança: permitir só no próprio computador (a permissão vai
    // amarrada à chave do cofre dele).
    expect(achar(t, "aparelho-cofre-mudar-" + ID1).length).toBe(0);
    expect(textos(achar(t, "aparelho-cofre-so-no-pc-" + ID1)[0]).join("")).toBe("Para permitir, abra esta tela no próprio computador.");
  });

  test("desligar vale de qualquer aparelho", async () => {
    comCofre([{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: { ...SEM, permitido: true, permitido_em: "x" } }]);
    const t = await montar();
    expect(tudo(t)).toContain("Desligar");
    await apertar(t, "aparelho-cofre-mudar-" + ID1);
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/devices/" + ID1 + "/cofre-fiscal/permissao", expect.objectContaining({ method: "PUT", body: { permitir: false } }));
    expect(textos(achar(t, "aparelho-cofre-situacao-" + ID1)[0]).join("")).toMatch(/^Não permitida/);
  });

  test("erro fica no cartão", async () => {
    comCofre([{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: { ...SEM, permitido: true, permitido_em: "x" } }], () => Promise.reject(new (ApiError as any)("x", 409, { code: "SEM_CSC", error: "Falta o CSC (código de segurança da Sefaz) da loja." })));
    const t = await montar();
    await apertar(t, "aparelho-cofre-mudar-" + ID1);
    await esperar();
    expect(textos(achar(t, "aparelho-cofre-erro-" + ID1)[0]).join("")).toBe("Falta o CSC (código de segurança da Sefaz) da loja.");
  });

  test("vendedor vê a linha sem o botão; sem `cofre_fiscal` (backend sem a 531) nada aparece", async () => {
    mockAuth = { ...mockAuth, company: { ...LUME, member_role: "member" } };
    comCofre([{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: SEM }, { ...CAIXA2, nfce_serie: 102 }]);
    const t = await montar();
    expect(achar(t, "aparelho-cofre-" + ID1).length).toBe(1);
    expect(achar(t, "aparelho-cofre-mudar-" + ID1).length).toBe(0);
    expect(achar(t, "aparelho-cofre-" + ID2).length).toBe(0);
  });

  test("no app para PC: 'Neste computador' com o estado do cofre, sem segredo", async () => {
    const estado = jest.fn(() => Promise.resolve({ ok: true, estado: { disponivel: true, chaveCriada: true, temCertificado: true, validoAte: "2027-08-01T12:00:00Z", vencido: false, cscPresente: true, versao: "v1", companyId: "c1", deviceId: ID1, ambiente: "producao", uf: "SP", guardadoEm: null } }));
    (window as any).auraDesktop = { ehDesktop: true, plataforma: "win32", versao: "0.9.0", banco: { pedir: jest.fn() }, cofreFiscal: { estado, chavePublica: jest.fn(), guardar: jest.fn(), apagar: jest.fn() } };
    const util = require("@/utils/aparelhos");
    const espia = jest.spyOn(util, "deviceIdDesteComputador").mockReturnValue(ID1);
    comCofre([{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: { ...SEM, permitido: true, permitido_em: "x", ultima_entrega_em: "y" } }]);
    const t = await montar();
    await esperar();
    espia.mockRestore();
    expect(estado).toHaveBeenCalled();
    expect(textos(achar(t, "aparelho-cofre-situacao-" + ID1)[0]).join("")).toBe("Permitida");
    expect(textos(achar(t, "aparelho-cofre-local-" + ID1)[0]).join("")).toBe("No cofre · CSC ok");
  });

  // Revisão de segurança (ap-54b): no próprio computador a permissão vai
  // amarrada à chave do cofre dele; em outro aparelho, sem a impressão.
  test("no app para PC: permitir manda a impressão da chave deste computador; chave que não confere fica no cartão", async () => {
    const estado = jest.fn(() => Promise.resolve({ ok: true, estado: { disponivel: true, chaveCriada: true, temCertificado: false, validoAte: null, vencido: false, cscPresente: false, versao: null, companyId: null, deviceId: null, ambiente: null, uf: null, guardadoEm: null } }));
    const chavePublica = jest.fn(() => Promise.resolve({ ok: true, chavePublica: "x25519:" + "A".repeat(43), impressao: "0123456789abcdef" }));
    (window as any).auraDesktop = { ehDesktop: true, plataforma: "win32", versao: "0.9.0", banco: { pedir: jest.fn() }, cofreFiscal: { estado, chavePublica, guardar: jest.fn(), apagar: jest.fn() } };
    const util = require("@/utils/aparelhos");
    const espia = jest.spyOn(util, "deviceIdDesteComputador").mockReturnValue(ID1);
    let vez = 0;
    comCofre(
      [{ ...CAIXA1, nfce_serie: 101, cofre_fiscal: SEM }, { ...CAIXA2, nfce_serie: 102, cofre_fiscal: SEM }],
      (path: string) => {
        vez += 1;
        if (path.includes(ID1)) return Promise.reject(new (ApiError as any)("x", 409, { code: "CHAVE_NAO_CONFERE", error: "A chave do cofre cadastrada no servidor não é a deste computador." }));
        return Promise.resolve({ device_id: ID2, permitido: true, permitido_em: "2026-12-12T15:00:00Z", chave_registrada: true, pronto: true, pendencias: [], ultima_entrega_em: null });
      },
    );
    const t = await montar();
    await esperar();
    await apertar(t, "aparelho-cofre-mudar-" + ID1);
    await esperar();
    espia.mockRestore();
    expect(vez).toBe(1);
    // o outro computador, visto daqui: sem botão de permitir
    expect(achar(t, "aparelho-cofre-mudar-" + ID2).length).toBe(0);
    expect(achar(t, "aparelho-cofre-so-no-pc-" + ID2).length).toBe(1);
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/devices/" + ID1 + "/cofre-fiscal/permissao", expect.objectContaining({ method: "PUT", body: { permitir: true, chave_impressao: "0123456789abcdef" } }));
    expect(textos(achar(t, "aparelho-cofre-erro-" + ID1)[0]).join("")).toBe("A chave do cofre cadastrada no servidor não é a deste computador.");
    expect(textos(achar(t, "aparelho-cofre-situacao-" + ID1)[0]).join("")).toBe("Não permitida");
  });
});
