// ============================================================
// E6 — mais de uma pessoa atendendo, na tela nova do hub.
//
// Com `atendentes >= 2`: filtros Todas · Precisa de você · Minhas · Sem ninguém · Resolvidas, a linha do dono na
// lista, "Com Júlia desde 09:58", a faixa, "Passar para mim" (otimista, com volta e a frase do servidor), o nome em
// cada mensagem e o rascunho que não se perde. Com menos de duas pessoas, ou sem o campo, tudo como sempre foi.
// A tela antiga (sem a tela nova montada) não muda nunca.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/constants/helpers", () => ({ ...jest.requireActual("@/constants/helpers"), IS_WIDE: true }));

let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));

const mockHub: Record<string, jest.Mock> = {
  settings: jest.fn(), conversations: jest.fn(), messages: jest.fn(), send: jest.fn(), catalogo: jest.fn(), orcamentos: jest.fn(),
  etiquetas: jest.fn(), clienteDaConversa: jest.fn(), reply: jest.fn(), assume: jest.fn(), resolve: jest.fn(),
  passarParaMim: jest.fn(), documentos: jest.fn(), saldoAvisos: jest.fn(),
};
jest.mock("@/services/hubApi", () => ({
  hubApi: new Proxy({}, { get: (_t, k: string) => (...a: any[]) => (mockHub as any)[k](...a) }),
}));

import { HubView } from "@/components/screens/hub/HubView";
import { useWaRespostasStore } from "@/stores/waRespostas";
import { horaCurta, autorDaMensagem, linhaDoDono, tempoDeEspera, temAtendentes, textoDaFaixa } from "@/components/screens/hub/atendentes";

const COMPANY = "645c1325-8865-48be-af6f-430d93fb2b6c";
const ME = "u-eu";
const minutosAtras = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const ASSIGNED_EM = "2026-11-29T12:58:00.000Z";

const base = { channel: "whatsapp", category: null, handoff_reason: null, pending_approvals: 0, labels: [] };
const ANA = { ...base, id: "c-ana", external_id: "5511984221093", customer_id: null, customer_name: "Ana Paula Ribeiro", status: "humano", assigned_user_id: ME, assigned_user_name: "Eu",
  last_inbound_at: minutosAtras(30), last_message_at: minutosAtras(30), last_message_preview: "Manda o Pix que eu pago agora" };
const MARTA = { ...base, id: "c-marta", external_id: "5511977770001", customer_id: null, customer_name: "Marta Lins", status: "humano", assigned_user_id: "u-julia", assigned_user_name: "Júlia", assigned_em: ASSIGNED_EM,
  last_inbound_at: minutosAtras(20), last_message_at: minutosAtras(20), last_message_preview: "Separa o vestido verde pra mim?" };
const RENATA = { ...base, id: "c-renata", external_id: "5511977770002", customer_id: null, customer_name: "Renata Souza", status: "precisa_humano", assigned_user_id: null, assigned_user_name: null,
  last_inbound_at: minutosAtras(12), last_message_at: minutosAtras(12), last_message_preview: "Tem a saia em G?", aguardando_resposta_desde: minutosAtras(12) };

const MSGS_MARTA = [
  { id: "m1", direction: "inbound", content: "Separa o vestido verde pra mim?", author: "cliente", source_type: null, created_at: "2026-11-29T12:58:00Z" },
  { id: "m2", direction: "outbound", content: "Separado, Marta!", author: "humano", source_type: "humano", status: "lida", created_at: "2026-11-29T13:01:00Z", autor_nome: "Júlia", autor_origem: "painel" },
  { id: "m3", direction: "outbound", content: "Passa aqui hoje", author: "humano", source_type: "humano", status: "lida", created_at: "2026-11-29T13:05:00Z", autor_nome: "Eu", autor_origem: "painel" },
  { id: "m4", direction: "outbound", content: "Mandei pelo celular", author: "humano", source_type: "humano", status: "lida", created_at: "2026-11-29T13:07:00Z", autor_origem: "celular" },
  { id: "m5", direction: "outbound", content: "Mensagem de antes", author: "humano", source_type: "humano", status: "lida", created_at: "2026-11-29T13:09:00Z" },
];

let qc: QueryClient;
let tree: renderer.ReactTestRenderer | null = null;
let donoAtual: any;

const lista = (extra: any = {}) => ({ conversations: [ANA, MARTA, RENATA], counts: [{ channel: "whatsapp", status: "precisa_humano", n: 1 }], donos: { todas: 14, minhas: 5, sem_ninguem: 3 }, atendentes: 2, ...extra });

function preparar(extra: any = {}, conv: any = MARTA) {
  donoAtual = { assigned_user_id: conv.assigned_user_id, assigned_user_name: conv.assigned_user_name, assigned_em: conv.assigned_em };
  mockHub.conversations.mockImplementation(async () => { const l = lista(extra); l.conversations = l.conversations.map((c: any) => (c.id === conv.id ? { ...c, ...donoAtual } : c)); return l; });
  mockHub.messages.mockImplementation(async (_c: string, id: string) => {
    const c = [ANA, MARTA, RENATA].find((x) => x.id === id) || MARTA;
    return { conversation: id === conv.id ? { ...c, ...donoAtual } : c, messages: id === "c-marta" ? MSGS_MARTA : [], pending_approvals: [] };
  });
}

beforeEach(() => {
  Object.values(mockHub).forEach((f) => f.mockReset());
  mockAuth = { user: { id: ME, name: "Eu Mesma" }, company: { id: COMPANY, member_role: "owner" }, isStaff: false };
  mockHub.etiquetas.mockResolvedValue({ labels: [] });
  mockHub.clienteDaConversa.mockResolvedValue({ cliente: null, sugestao: null });
  mockHub.settings.mockResolvedValue({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
  mockHub.send.mockResolvedValue({ ok: true, wamid: "w1" });
  mockHub.catalogo.mockResolvedValue({ products: [] });
  mockHub.orcamentos.mockResolvedValue({ quotes: [] });
  mockHub.reply.mockResolvedValue({ ok: true, outbox_id: "o1", status: "queued" });
  mockHub.documentos.mockRejectedValue({ status: 404 });
  mockHub.saldoAvisos.mockRejectedValue({ status: 404 });
  mockHub.passarParaMim.mockResolvedValue({ ok: true });
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
  useWaRespostasStore.getState().ativar(COMPANY); // a tela nova está montada
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  if (tree) act(() => { tree!.unmount(); });
  tree = null;
  qc.clear();
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

const flush = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };
async function montar() {
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>); });
  await flush();
  return tree!;
}
async function abrir(r: renderer.ReactTestRenderer, id: string) {
  await act(async () => { r.root.findAllByProps({ testID: `hub-conv-${id}` }, { deep: false })[0].props.onPress(); });
  await flush();
}
const porId = (r: renderer.ReactTestRenderer, id: string) => r.root.findAllByProps({ testID: id }, { deep: false });
const textoDe = (n: any): string => (n == null ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(textoDe).join("") : n.children ? textoDe(n.children) : "");
const tudo = (r: renderer.ReactTestRenderer) => textoDe(r.toJSON());
const pilulas = (r: renderer.ReactTestRenderer) => r.root.findAll((n: any) => n.props?.role === "radio" && typeof n.type === "string").map((n: any) => textoDe(n.children));

describe("regras puras", () => {
  it("só com duas pessoas ou mais", () => {
    expect([undefined, null, 0, 1, "2"].map(temAtendentes)).toEqual([false, false, false, false, false]);
    expect([2, 5].map(temAtendentes)).toEqual([true, true]);
  });
  it("nome sem gênero suposto: 'com Júlia', nunca 'com a Júlia'", () => {
    const l = linhaDoDono({ status: "humano", assigned_user_id: "u2", assigned_user_name: "Júlia Santos" }, ME, false)!;
    expect(l.rotulo).toBe("com Júlia");
    expect(textoDaFaixa("Júlia")).toBe("Júlia está com esta conversa. Se você responder, a conversa passa para você e Júlia fica sabendo.");
    expect(linhaDoDono({ status: "humano", assigned_user_id: "u2" }, ME, false)!.rotulo).toBe("com outra pessoa");
  });
  it("sem ninguém só mostra o tempo quando a cliente espera", () => {
    const agora = Date.now();
    expect(linhaDoDono({ status: "precisa_humano", aguardando_resposta_desde: new Date(agora - 12 * 60000).toISOString() }, ME, false, agora)!.rotulo).toBe("sem ninguém · 12 min");
    expect(linhaDoDono({ status: "humano" }, ME, false, agora)!.rotulo).toBe("sem ninguém");
    expect(linhaDoDono({ status: "resolvida", assigned_user_id: ME }, ME, false)).toBeNull();
    expect([0, 61 * 60000, 26 * 3600000].map((ms) => tempoDeEspera(new Date(agora - ms).toISOString(), agora))).toEqual(["agora", "1 h", "1 d"]);
  });
  it("o nome na mensagem: Você, Júlia, Celular da loja; sem dado = como hoje (null)", () => {
    expect(autorDaMensagem({ direction: "outbound", autor_nome: "Júlia", autor_origem: "painel" }, "Eu Mesma")).toBe("Júlia");
    expect(autorDaMensagem({ direction: "outbound", autor_nome: "eu", autor_origem: "painel" }, "Eu Mesma")).toBe("Você");
    expect(autorDaMensagem({ direction: "outbound", autor_nome: "Júlia", autor_origem: "painel", autor_voce: true }, "Outra")).toBe("Você");
    expect(autorDaMensagem({ direction: "outbound", autor_origem: "celular" }, "Eu")).toBe("Celular da loja");
    expect(autorDaMensagem({ direction: "outbound", autor_origem: "aura" }, "Eu")).toBeNull();
    expect(autorDaMensagem({ direction: "outbound" }, "Eu")).toBeNull();
    expect(autorDaMensagem({ direction: "inbound", autor_origem: "painel", autor_nome: "Júlia" }, "Eu")).toBeNull();
  });
});

describe("a lista com atendentes", () => {
  it("filtros: Todas · Precisa de você · Minhas · Sem ninguém · Resolvidas, com as contagens; 'Com você' sai", async () => {
    preparar();
    const r = await montar();
    expect(pilulas(r)).toEqual(["Todas · 14", "Precisa de você · 1", "Minhas · 5", "Sem ninguém · 3", "Resolvidas"]);
    expect(tudo(r)).not.toContain("Com você");
  });

  it("a linha de cada conversa: com você, com Júlia, sem ninguém · 12 min", async () => {
    preparar();
    const r = await montar();
    expect(textoDe(porId(r, "hub-conv-dono-c-ana")[0])).toBe("com você");
    expect(textoDe(porId(r, "hub-conv-dono-c-marta")[0])).toBe("com Júlia");
    expect(textoDe(porId(r, "hub-conv-dono-c-renata")[0])).toBe("sem ninguém · 12 min");
    expect(tudo(r)).not.toContain("com a Júlia");
  });

  it("Minhas e Sem ninguém pedem ?dono= ao servidor; Todas volta ao pedido sem filtro", async () => {
    preparar();
    const r = await montar();
    const radio = (rot: string) => r.root.findAll((n: any) => n.props?.role === "radio" && typeof n.props.onPress === "function" && typeof n.props.children === "string" && n.props.children.startsWith(rot))[0];
    await act(async () => { radio("Minhas").props.onPress(); });
    await flush();
    expect(mockHub.conversations).toHaveBeenLastCalledWith(COMPANY, { dono: "minhas" });
    await act(async () => { radio("Sem ninguém").props.onPress(); });
    await flush();
    expect(mockHub.conversations).toHaveBeenLastCalledWith(COMPANY, { dono: "sem_ninguem" });
    await act(async () => { radio("Todas").props.onPress(); });
    await flush();
    expect(mockHub.conversations).toHaveBeenLastCalledWith(COMPANY, undefined);
  });
});

describe("loja com uma pessoa (informado < 2): sem nada de atendentes", () => {
  it("sem 'Com você' nos filtros, sem marca de dono na lista nem 'Com Júlia' na conversa, mesmo com dono antigo", async () => {
    preparar({ atendentes: 1, donos: undefined });
    const r = await montar();
    expect(pilulas(r)).toEqual(["Todas", "Precisa de você · 1", "Resolvidas"]);
    expect(porId(r, "hub-conv-dono-c-marta")).toHaveLength(0);
    expect(porId(r, "hub-conv-dono-c-renata")).toHaveLength(0);
    expect(tudo(r)).not.toContain("Com Júlia");
    await abrir(r, "c-marta");
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
    expect(porId(r, "hub-thread-dono")).toHaveLength(0);
    expect(porId(r, "hub-thread-status")).toHaveLength(0);
    const t = tudo(r);
    expect(t).not.toContain("Júlia");
    expect(t).not.toContain("Celular da loja");
  });

  it("campo ausente (backend antigo): como hoje, com 'Com você' e 'Com <nome>'", async () => {
    preparar({ atendentes: undefined, donos: undefined });
    const r = await montar();
    expect(pilulas(r)).toEqual(["Todas", "Precisa de você · 1", "Com você", "Resolvidas"]);
    expect(porId(r, "hub-conv-dono-c-marta")).toHaveLength(0);
    await abrir(r, "c-marta");
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(tudo(r)).toContain("Com Júlia");
    expect(tudo(r)).not.toContain("Celular da loja");
  });

  it("a tela antiga (tela nova não montada) ignora `atendentes`", async () => {
    while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
    preparar({ atendentes: 3 });
    const r = await montar();
    expect(pilulas(r)).toEqual(["Todas", "Precisa de você · 1", "Com você", "Resolvidas"]);
    expect(porId(r, "hub-conv-dono-c-marta")).toHaveLength(0);
    await abrir(r, "c-marta");
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
  });
});

describe("a conversa de outra pessoa", () => {
  it("cabeçalho 'Com Júlia desde <hora>', faixa com o texto certo e o botão Passar para mim", async () => {
    preparar();
    const r = await montar();
    await abrir(r, "c-marta");
    expect(textoDe(porId(r, "hub-thread-dono")[0])).toBe(`Com Júlia desde ${horaCurta(ASSIGNED_EM)}`);
    expect(textoDe(porId(r, "hub-faixa-dono")[0])).toBe("Júlia está com esta conversa. Se você responder, a conversa passa para você e Júlia fica sabendo.");
    expect(textoDe(porId(r, "hub-passar-para-mim")[0])).toBe("Passar para mim");
    // o campo de escrever continua livre
    expect(porId(r, "hub-campo-mensagem")[0].props.editable).not.toBe(false);
  });

  it("o nome em cada mensagem: Júlia, Você, Celular da loja; mensagem antiga sem dado fica como hoje", async () => {
    preparar();
    const r = await montar();
    await abrir(r, "c-marta");
    expect(textoDe(porId(r, "hub-msg-autor-m2")[0])).toBe("Júlia");
    expect(textoDe(porId(r, "hub-msg-autor-m3")[0])).toBe("Você");
    expect(textoDe(porId(r, "hub-msg-autor-m4")[0])).toBe("Celular da loja");
    expect(textoDe(porId(r, "hub-msg-autor-m5")[0])).toBe("EQUIPE");
  });

  it("a conversa que é minha não tem faixa nem botão", async () => {
    preparar({}, ANA);
    const r = await montar();
    await abrir(r, "c-ana");
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
  });

  it("a conversa sem dono não tem faixa nem botão (quem responde fica com ela)", async () => {
    preparar({}, RENATA);
    const r = await montar();
    await abrir(r, "c-renata");
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
  });
});

describe("Passar para mim", () => {
  it("muda na hora (antes do servidor responder): cabeçalho, faixa e botão somem; a lista diz 'com você'", async () => {
    preparar();
    let resolver: (v: any) => void = () => {};
    mockHub.passarParaMim.mockImplementation(() => new Promise((res) => { resolver = res; }));
    const r = await montar();
    await abrir(r, "c-marta");
    await act(async () => { porId(r, "hub-passar-para-mim")[0].props.onPress(); });
    await flush(2);
    expect(mockHub.passarParaMim).toHaveBeenCalledWith(COMPANY, "c-marta");
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(0);
    expect(textoDe(porId(r, "hub-conv-dono-c-marta")[0])).toBe("com você");
    // o servidor confirma e a leitura seguinte já vem com o novo dono
    donoAtual = { assigned_user_id: ME, assigned_user_name: "Eu", assigned_em: new Date().toISOString() };
    await act(async () => { resolver({ ok: true }); });
    await flush();
    expect(textoDe(porId(r, "hub-conv-dono-c-marta")[0])).toBe("com você");
  });

  it("não passou: volta como estava e mostra a frase do servidor", async () => {
    preparar();
    mockHub.passarParaMim.mockRejectedValue({ status: 409, message: "A Júlia acabou de resolver esta conversa." });
    const r = await montar();
    await abrir(r, "c-marta");
    await act(async () => { porId(r, "hub-passar-para-mim")[0].props.onPress(); });
    await flush();
    expect(porId(r, "hub-faixa-dono")).toHaveLength(1);
    expect(porId(r, "hub-passar-para-mim")).toHaveLength(1);
    expect(textoDe(porId(r, "hub-conv-dono-c-marta")[0])).toBe("com Júlia");
    expect(tudo(r)).toContain("A Júlia acabou de resolver esta conversa.");
  });

  it("o rascunho não se perde ao trocar de dono", async () => {
    preparar();
    const r = await montar();
    await abrir(r, "c-marta");
    await act(async () => { porId(r, "hub-campo-mensagem")[0].props.onChangeText("Passo aí às 17h, tá?"); });
    await act(async () => { porId(r, "hub-passar-para-mim")[0].props.onPress(); });
    await flush();
    expect(porId(r, "hub-campo-mensagem")[0].props.value).toBe("Passo aí às 17h, tá?");
    // e quando outra pessoa pega de volta no servidor, também não
    donoAtual = { assigned_user_id: "u-bia", assigned_user_name: "Bia", assigned_em: new Date().toISOString() };
    await act(async () => { await qc.invalidateQueries({ queryKey: ["hub-thread", COMPANY, "c-marta"] }); });
    await flush();
    expect(textoDe(porId(r, "hub-thread-dono")[0])).toContain("Com Bia desde");
    expect(porId(r, "hub-campo-mensagem")[0].props.value).toBe("Passo aí às 17h, tá?");
  });
});

describe("depois de responder, o dono atualiza na hora", () => {
  it("responder uma conversa de outra pessoa passa para mim, sem esperar a próxima leitura", async () => {
    preparar();
    const r = await montar();
    await abrir(r, "c-marta");
    await act(async () => { porId(r, "hub-campo-mensagem")[0].props.onChangeText("Tem M sim!"); });
    // o servidor grava o dono ao receber a resposta; a tela já mostra o novo dono quando a leitura seguinte chega
    mockHub.reply.mockImplementation(async () => { donoAtual = { assigned_user_id: ME, assigned_user_name: "Eu", assigned_em: new Date().toISOString() }; return { ok: true, outbox_id: "o1", status: "queued" }; });
    await act(async () => { porId(r, "hub-campo-mensagem")[0].props.onSubmitEditing(); });
    await flush(2);
    expect(mockHub.reply).toHaveBeenCalledWith(COMPANY, "c-marta", "Tem M sim!");
    expect(porId(r, "hub-faixa-dono")).toHaveLength(0);
    expect(textoDe(porId(r, "hub-conv-dono-c-marta")[0])).toBe("com você");
  });
});

describe("a conversa fica na última mensagem", () => {
  it("a lista da conversa acompanha o conteúdo e a altura", async () => {
    preparar();
    const r = await montar();
    await abrir(r, "c-marta");
    const sv = r.root.findAll((n: any) => n.props?.testID === "hub-mensagens" && typeof n.props.onContentSizeChange === "function")[0];
    expect(typeof sv.props.onLayout).toBe("function");
    expect(typeof sv.props.onScroll).toBe("function");
  });

  it("rola até o fim ao abrir e quando algo muda; quem rolou para cima não é puxado", () => {
    const { useColaNoFim } = require("@/components/screens/hub/colaNoFim");
    const fim = jest.fn();
    let h: any;
    const C = () => { h = useColaNoFim(); h.ref.current = { scrollToEnd: fim }; return null; };
    act(() => { renderer.create(<C />); });
    h.descer();
    expect(fim).toHaveBeenCalledTimes(1);
    h.aoRolar({ nativeEvent: { contentOffset: { y: 100 }, contentSize: { height: 900 }, layoutMeasurement: { height: 300 } } });
    h.descer();
    expect(fim).toHaveBeenCalledTimes(1);
    h.aoRolar({ nativeEvent: { contentOffset: { y: 700 }, contentSize: { height: 1000 }, layoutMeasurement: { height: 300 } } });
    h.descer();
    expect(fim).toHaveBeenCalledTimes(2);
  });
});
