// ============================================================
// E6 — documentos na gaveta da conversa: Comprovante, Carnê e Vale-troca (desktop).
// Pílulas depois de "Link da loja", mesmo padrão de painel do EnvioRapido, um toque manda, estados que
// não mandam dizem o porquê (sem cadastro, sem parcela, vale vencido) e backend antigo (404) = nada aparece.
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
  etiquetas: jest.fn(), clienteDaConversa: jest.fn(), reply: jest.fn(), assume: jest.fn(), documentos: jest.fn(), saldoAvisos: jest.fn(),
  buscarClientes: jest.fn(), ligarCliente: jest.fn(),
};
jest.mock("@/services/hubApi", () => ({
  hubApi: new Proxy({}, { get: (_t, k: string) => (...a: any[]) => (mockHub as any)[k](...a) }),
}));

import { HubView } from "@/components/screens/hub/HubView";
import { useWaRespostasStore } from "@/stores/waRespostas";

const COMPANY = "645c1325-8865-48be-af6f-430d93fb2b6c";
const horasAtras = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
const CONV = {
  id: "conv-1", channel: "whatsapp", external_id: "5511984221093", customer_id: "cl-ana", customer_name: "Ana Paula", status: "humano", category: null, handoff_reason: null,
  last_inbound_at: horasAtras(2), last_message_at: horasAtras(2), last_message_preview: "Quero sim", pending_approvals: 0, labels: [],
};
const DOCS_OK = {
  cliente: true,
  vendas: [
    { id: "s1", quando: "2026-11-29T15:10:00-03:00", total: 189.9, resumo: "Saia midi plissada + ajuste", vale: { disponivel: true, ate: "2027-01-31" } },
    { id: "s2", quando: "2026-10-12T11:00:00-03:00", total: 129.9, resumo: "Blusa de linho", vale: { disponivel: false, motivo: "prazo", ate: "2026-01-31" } },
  ],
  carne: { disponivel: true, abertas: 3, total: 450 },
};

let qc: QueryClient;
let tree: renderer.ReactTestRenderer | null = null;
let msgs: any[] = [];

beforeEach(() => {
  Object.values(mockHub).forEach((f) => f.mockReset());
  mockAuth = { user: { id: "u-eu", name: "Eu" }, company: { id: COMPANY, member_role: "owner" }, isStaff: false };
  mockHub.etiquetas.mockResolvedValue({ labels: [] });
  mockHub.clienteDaConversa.mockResolvedValue({ cliente: { id: "cl-ana", name: "Ana Paula", phone: null, email: null, birth_date: null, since: null, last_purchase_at: null, total_spent: null }, sugestao: null });
  mockHub.settings.mockResolvedValue({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
  mockHub.send.mockResolvedValue({ ok: true, wamid: "w1" });
  mockHub.catalogo.mockResolvedValue({ products: [] });
  mockHub.orcamentos.mockResolvedValue({ quotes: [] });
  mockHub.saldoAvisos.mockRejectedValue({ status: 404 });
  mockHub.documentos.mockResolvedValue(DOCS_OK);
  msgs = [{ id: "m1", direction: "inbound", content: "Quero sim", author: "cliente", source_type: null, created_at: "2026-11-29T12:00:00Z" }];
  mockHub.conversations.mockImplementation(async () => ({ conversations: [CONV], counts: [] }));
  mockHub.messages.mockImplementation(async () => ({ conversation: CONV, messages: msgs, pending_approvals: [] }));
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
  useWaRespostasStore.getState().ativar(COMPANY);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  if (tree) act(() => { tree!.unmount(); });
  tree = null;
  qc.clear();
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

const flush = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };
async function abrirThread() {
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>); });
  await flush();
  await act(async () => { tree!.root.findAllByProps({ testID: "hub-conv-conv-1" }, { deep: false })[0].props.onPress(); });
  await flush();
  return tree!;
}
const porId = (r: renderer.ReactTestRenderer, id: string) => r.root.findAllByProps({ testID: id }, { deep: false });
const textoDe = (n: any): string => (n == null ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(textoDe).join("") : n.children ? textoDe(n.children) : "");
const tudo = (r: renderer.ReactTestRenderer) => textoDe(r.toJSON());
const rotulo = (n: any): string | undefined => n.props.accessibilityLabel ?? n.props.acessLabel;
const abrirDoc = async (r: renderer.ReactTestRenderer, aba: string) => { await tocar(r, "hub-envio-documentos"); if (aba !== "comprovante") await tocar(r, `hub-doc-aba-${aba}`); };
const tocar = async (r: renderer.ReactTestRenderer, id: string) => { await act(async () => { porId(r, id)[0].props.onPress(); }); await flush(); };
const ordem = (r: renderer.ReactTestRenderer) => {
  const vistos: string[] = [];
  r.root.findAll((n: any) => typeof n.props?.testID === "string" && /^hub-envio-(audio|produto|orcamento|pix|link_loja|documentos|comprovante|carne|vale_troca|foto|etiqueta)$/.test(n.props.testID)).forEach((n: any) => {
    const k = n.props.testID.replace("hub-envio-", "");
    if (!vistos.includes(k)) vistos.push(k);
  });
  return vistos;
};

describe("as pílulas", () => {
  it("uma pílula só, Documentos, depois de Link da loja e antes de Foto e Etiqueta", async () => {
    const r = await abrirThread();
    expect(ordem(r)).toEqual(["produto", "orcamento", "pix", "link_loja", "documentos", "foto", "etiqueta"]);
    expect(mockHub.documentos).toHaveBeenCalledWith(COMPANY, "conv-1");
  });

  it("backend antigo (404 em /documentos): as três pílulas não aparecem e o resto segue igual", async () => {
    mockHub.documentos.mockRejectedValue({ status: 404 });
    const r = await abrirThread();
    expect(ordem(r)).toEqual(["produto", "orcamento", "pix", "link_loja", "foto", "etiqueta"]);
    expect(tudo(r)).not.toContain("Comprovante");
  });

  it("resposta fora do contrato também esconde", async () => {
    mockHub.documentos.mockResolvedValue({ ok: true });
    const r = await abrirThread();
    expect(ordem(r)).not.toContain("documentos");
  });

  it("tela antiga (a tela nova não montada): nem pergunta ao servidor", async () => {
    while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
    const r = await abrirThread();
    expect(ordem(r)).toEqual(["produto", "orcamento", "pix", "link_loja", "foto", "etiqueta"]);
    expect(mockHub.documentos).not.toHaveBeenCalled();
  });

  it("conversa fechada (mais de 24 h): a gaveta inteira some, as pílulas também", async () => {
    const velha = { ...CONV, last_inbound_at: horasAtras(30) };
    mockHub.conversations.mockImplementation(async () => ({ conversations: [velha], counts: [] }));
    mockHub.messages.mockImplementation(async () => ({ conversation: velha, messages: msgs, pending_approvals: [] }));
    const r = await abrirThread();
    expect(ordem(r)).toEqual([]);
  });
});

describe("Comprovante", () => {
  it("lista as compras com data, resumo e total; um toque manda o sale_id e fecha o painel", async () => {
    const r = await abrirThread();
    await abrirDoc(r, "comprovante");
    const painel = textoDe(porId(r, "hub-envio-painel-documentos")[0]);
    expect(painel).toContain("29/11 · Saia midi plissada + ajuste");
    expect(painel).toContain("189,90");
    expect(painel).toContain("12/10 · Blusa de linho");
    await tocar(r, "hub-doc-venda-s1");
    expect(mockHub.send).toHaveBeenCalledWith(COMPANY, "conv-1", { type: "comprovante", sale_id: "s1" });
    expect(porId(r, "hub-envio-painel-documentos")).toHaveLength(0);
  });

  it("depois de mandar, a conversa é relida (a bolha aparece)", async () => {
    const r = await abrirThread();
    const antes = mockHub.messages.mock.calls.length;
    await abrirDoc(r, "comprovante");
    await tocar(r, "hub-doc-venda-s1");
    expect(mockHub.messages.mock.calls.length).toBeGreaterThan(antes);
  });

  it("o servidor recusa: a frase dele aparece", async () => {
    mockHub.send.mockRejectedValue({ status: 409, message: "Esta venda foi cancelada." });
    const r = await abrirThread();
    await abrirDoc(r, "comprovante");
    await tocar(r, "hub-doc-venda-s1");
    expect(tudo(r)).toContain("Esta venda foi cancelada.");
  });

  it("sem compras nos 180 dias: diz isso", async () => {
    mockHub.documentos.mockResolvedValue({ ...DOCS_OK, vendas: [] });
    const r = await abrirThread();
    await abrirDoc(r, "comprovante");
    expect(textoDe(porId(r, "hub-doc-sem-compras")[0])).toBe("Nenhuma compra nos últimos 180 dias.");
  });
});

describe("Carnê", () => {
  it("um toque manda o carnê (sem sale_id); o painel diz quantas parcelas e o total", async () => {
    const r = await abrirThread();
    await abrirDoc(r, "carne");
    const painel = textoDe(porId(r, "hub-envio-painel-documentos")[0]);
    expect(painel).toContain("3 parcelas em aberto");
    expect(painel).toContain("450,00");
    await tocar(r, "hub-doc-carne-mandar");
    expect(mockHub.send).toHaveBeenCalledWith(COMPANY, "conv-1", { type: "carne" });
  });

  it("sem parcela: pílula desligada, com 'Nenhuma parcela em aberto', e nada é mandado", async () => {
    mockHub.documentos.mockResolvedValue({ ...DOCS_OK, carne: { disponivel: false, abertas: 0, total: 0 } });
    const r = await abrirThread();
    await tocar(r, "hub-envio-documentos");
    expect(rotulo(porId(r, "hub-doc-aba-carne")[0])).toBe("Carnê, indisponível: Nenhuma parcela em aberto");
    await tocar(r, "hub-doc-aba-carne");
    expect(textoDe(porId(r, "hub-doc-carne-indisponivel")[0])).toBe("Nenhuma parcela em aberto");
    expect(porId(r, "hub-doc-carne-mandar")).toHaveLength(0);
    expect(mockHub.send).not.toHaveBeenCalled();
  });
});

describe("Vale-troca", () => {
  it("manda o vale da compra que pode; a vencida diz 'O prazo de troca acabou em 31/01' e não manda", async () => {
    const r = await abrirThread();
    await abrirDoc(r, "vale_troca");
    const painel = textoDe(porId(r, "hub-envio-painel-documentos")[0]);
    expect(painel).toContain("Troca até 31/01");
    expect(painel).toContain("O prazo de troca acabou em 31/01");
    expect(porId(r, "hub-doc-venda-s2")[0].props.onPress).toBeUndefined();
    expect(mockHub.send).not.toHaveBeenCalled();
    await tocar(r, "hub-doc-venda-s1");
    expect(mockHub.send).toHaveBeenCalledWith(COMPANY, "conv-1", { type: "vale_troca", sale_id: "s1" });
  });

  it("vale desligado na loja: o porquê aparece", async () => {
    mockHub.documentos.mockResolvedValue({ ...DOCS_OK, vendas: [{ id: "s1", quando: "2026-11-29T15:10:00-03:00", total: 50, resumo: "Cinto", vale: { disponivel: false, motivo: "desligado" } }] });
    const r = await abrirThread();
    await tocar(r, "hub-envio-documentos");
    expect(rotulo(porId(r, "hub-doc-aba-vale_troca")[0])).toContain("indisponível");
    await tocar(r, "hub-doc-aba-vale_troca");
    expect(textoDe(porId(r, "hub-envio-painel-documentos")[0])).toContain("O vale-troca está desligado nesta loja");
  });
});

describe("sem cadastro", () => {
  it("diz o texto do contrato e leva a ligar a cliente", async () => {
    mockHub.documentos.mockResolvedValue({ cliente: false, vendas: [], carne: null });
    mockHub.buscarClientes.mockResolvedValue({ clientes: [{ id: "cl-9", name: "Ana Paula Ribeiro", phone: "11984221093", email: null }] });
    mockHub.ligarCliente.mockResolvedValue({ ok: true, customer_id: "cl-9" });
    const r = await abrirThread();
    await tocar(r, "hub-envio-documentos");
    for (const aba of ["comprovante", "carne", "vale_troca"]) {
      await tocar(r, `hub-doc-aba-${aba}`);
      expect(textoDe(porId(r, "hub-doc-sem-cadastro")[0])).toContain("Ligue a conversa a uma cliente para mandar comprovante, carnê ou vale-troca.");
    }
    await tocar(r, "hub-doc-ligar");
    await act(async () => { porId(r, "hub-doc-ligar-busca")[0].props.onChangeText("Ana"); });
    await flush();
    await tocar(r, "hub-doc-achado-cl-9");
    expect(mockHub.ligarCliente).toHaveBeenCalledWith(COMPANY, "conv-1", "cl-9");
    expect(mockHub.send).not.toHaveBeenCalled();
  });
});

describe("a bolha dos três documentos", () => {
  it.each([
    ["comprovante", "Comprovante da sua compra de 29/11 na Lume Moda."],
    ["carne", "Suas parcelas em aberto na Lume Moda."],
    ["vale_troca", "Vale-troca da sua compra de 29/11 na Lume Moda: troque até 31/01."],
  ])("%s: a imagem com a legenda", async (tipo, legenda) => {
    msgs = [...msgs, { id: "d1", direction: "outbound", content: legenda, author: "humano", source_type: "humano", status: "enviada", created_at: "2026-11-29T13:00:00Z",
      metadata: { tipo }, media: { kind: "image", mime: "image/png", url: "https://r2.exemplo.test/doc.png" } }];
    const r = await abrirThread();
    expect(textoDe(porId(r, "hub-msg-documento-d1-legenda")[0])).toBe(legenda);
    expect(porId(r, "hub-msg-documento-d1-imagem")).toHaveLength(1);
    // a legenda aparece uma vez só (nada de texto duplicado pela bolha de foto)
    expect(tudo(r).split(legenda).length - 1).toBe(1);
  });

  it("sem a imagem guardada, fica a legenda", async () => {
    msgs = [...msgs, { id: "d2", direction: "outbound", content: "Suas parcelas em aberto na Lume Moda.", author: "humano", source_type: "humano", status: "enviada", created_at: "2026-11-29T13:00:00Z", metadata: { tipo: "carne" } }];
    const r = await abrirThread();
    expect(porId(r, "hub-msg-documento-d2-imagem")).toHaveLength(0);
    expect(tudo(r)).toContain("Suas parcelas em aberto na Lume Moda.");
  });
});
