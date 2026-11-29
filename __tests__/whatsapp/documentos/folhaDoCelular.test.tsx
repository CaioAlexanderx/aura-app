// ============================================================
// E6 — documentos na folha do celular (390 e 375 de largura): Comprovante, Carnê e Vale-troca na grade da gaveta,
// como no artboard (Comprovante fecha a segunda linha; Carnê e Vale-troca abrem a terceira). Carnê sem parcela
// continua tocável (explica o porquê); backend antigo = nada aparece.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/constants/helpers", () => ({ ...jest.requireActual("@/constants/helpers"), IS_WIDE: false }));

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
const tocar = async (r: renderer.ReactTestRenderer, id: string) => { await act(async () => { porId(r, id)[0].props.onPress(); }); await flush(); };
const ordem = (r: renderer.ReactTestRenderer) => {
  const vistos: string[] = [];
  r.root.findAll((n: any) => typeof n.props?.testID === "string" && /^hub-envio-(audio|produto|orcamento|pix|link_loja|comprovante|carne|vale_troca|foto|etiqueta)$/.test(n.props.testID)).forEach((n: any) => {
    const k = n.props.testID.replace("hub-envio-", "");
    if (!vistos.includes(k)) vistos.push(k);
  });
  return vistos;
};

describe("a folha do celular", () => {
  it("a grade segue a ordem do artboard e os documentos entram depois de Etiqueta", async () => {
    const r = await abrirThread();
    expect(ordem(r).filter((k) => k !== "audio")).toEqual(["produto", "orcamento", "pix", "link_loja", "foto", "etiqueta", "comprovante", "carne", "vale_troca"]);
  });

  it("backend antigo (404): a folha fica como era", async () => {
    mockHub.documentos.mockRejectedValue({ status: 404 });
    const r = await abrirThread();
    expect(ordem(r).filter((k) => k !== "audio")).toEqual(["produto", "orcamento", "pix", "link_loja", "foto", "etiqueta"]);
  });

  it("Carnê sem parcela: esmaecido, o rótulo diz o porquê, e o toque abre a explicação", async () => {
    mockHub.documentos.mockResolvedValue({ ...DOCS_OK, carne: { disponivel: false, abertas: 0, total: 0 } });
    const r = await abrirThread();
    const botao = porId(r, "hub-envio-carne")[0];
    expect(rotulo(botao)).toBe("Carnê, indisponível: Nenhuma parcela em aberto");
    expect(botao.props.disabled).toBeFalsy();
    await tocar(r, "hub-envio-carne");
    expect(textoDe(porId(r, "hub-doc-carne-indisponivel")[0])).toBe("Nenhuma parcela em aberto");
  });

  it("Comprovante: o toque na grade abre a lista; escolher a compra manda", async () => {
    const r = await abrirThread();
    await tocar(r, "hub-envio-comprovante");
    await tocar(r, "hub-doc-venda-s1");
    expect(mockHub.send).toHaveBeenCalledWith(COMPANY, "conv-1", { type: "comprovante", sale_id: "s1" });
  });
});
