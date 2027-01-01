// ============================================================
// Marcos da loja (30/12/2026): os textos, quando a tela pergunta e o cartão no
// Caixa, no Painel e no Estoque. A rede é simulada; as regras de quando um
// marco existe são do servidor (Aura-backend, marcos.banco.test.js).
// ============================================================
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), router: { push: mockPush } }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
const mockErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn(), info: jest.fn() } }));
let mockArte: any = null;
jest.mock("@/components/marcos/arteDoMarco", () => ({ get arteDoMarco() { return mockArte; } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { frasePrimeiraVenda, fraseTerceiroDia } from "@/components/marcos/regras";
import { MarcoDaVenda } from "@/components/marcos/MarcoDaVenda";
import { MarcoNoPainel } from "@/components/marcos/MarcoNoPainel";
import { useMarcoNoEstoque } from "@/components/marcos/MarcoNoEstoque";
import { BlocoMarcos } from "@/components/marcos/ChaveDosMarcos";

const VENDA = { sale_id: "v1", origem: "caixa", valor: 129, forma: "pix", em: "2027-01-04T13:42:10Z", sem_hora: false } as const;
const PRIMEIRA = { mostrar: "primeira_venda", dados: VENDA, ligados: true, pode_mudar: true, completo: false };
const TERCEIRO = { mostrar: "terceiro_dia", dados: { mais_vendida: { nome: "Rasteirinha caramelo", quantidade: 4, unidade: "par" }, hora_cheia: 10, resumo_semanal: true }, ligados: true, pode_mudar: true, completo: false };
const DEZ = (loja_online: string) => ({ mostrar: "dez_produtos", dados: { loja_online }, ligados: true, pode_mudar: true, completo: false });
const NADA = { mostrar: null, dados: null, ligados: true, pode_mudar: true, completo: false };
const hojeAs10h43 = new Date("2027-01-04T13:43:00Z");

let resposta: any;
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockArte = null;
  mockAuth = {
    user: { id: "u1" }, company: { id: "A", trade_name: "Loja Centro", billing_status: "active" }, token: "t",
    isDemo: false, isStaff: false, trialActive: false, consolidatedView: false,
  };
  resposta = NADA;
  mockRequest.mockImplementation((_rota: string, o?: any) => (o?.method ? Promise.resolve({ visto: true, ligados: o.body?.ligados }) : resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta)));
});

const espera = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const abertas: any[] = [];
async function montar(el: React.ReactElement, qc = new QueryClient()) {
  let tree: any;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
  abertas.push(tree, { unmount: () => qc.clear() });
  return tree;
}
afterEach(async () => { await act(async () => { abertas.splice(0).forEach((a) => a.unmount()); }); });
const porId = (t: any, id: string) => t.root.findAll((x: any) => x.props && x.props.testID === id)[0];
const texto = (t: any): string => {
  const out: string[] = [];
  const anda = (x: any) => { if (x == null) return; if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(anda); else if (x.type !== "style") anda(x.children); };
  anda(t.toJSON());
  return out.join("|").replace(/\u00a0/g, " ");
};
const lidas = () => mockRequest.mock.calls.filter((c) => !c[1]?.method);
const gravadas = () => mockRequest.mock.calls.filter((c) => c[1]?.method).map((c) => [c[1].method, c[0], c[1].body]);

describe("textos", () => {
  test("primeira venda: valor, forma, hora e dia de Brasília", () => {
    const f = (d: any, loja = "Ateliê Marê", agora = hojeAs10h43) => frasePrimeiraVenda({ ...VENDA, ...d }, loja, agora);
    expect(f({})).toBe("Ateliê Marê fez a primeira venda na Aura: R$ 129,00 no Pix, às 10h42.");
    expect(f({ forma: "dinheiro", valor: 1234.5 })).toBe("Ateliê Marê fez a primeira venda na Aura: R$ 1.234,50 em dinheiro, às 10h42.");
    expect(f({ forma: "cartao", em: "2027-01-04T04:05:00Z" })).toBe("Ateliê Marê fez a primeira venda na Aura: R$ 129,00 no crédito, à 1h05.");
    expect(f({ forma: null, em: "2027-01-04T13:00:00Z" }, "")).toBe("Primeira venda na Aura: R$ 129,00, às 10h.");
    expect(f({ origem: "online", forma: null })).toContain("R$ 129,00 na loja online, às 10h42.");
    expect(f({}, "Ateliê Marê", new Date("2027-01-05T03:10:00Z"))).toContain("no Pix, ontem, às 10h42.");
    expect(f({}, "Ateliê Marê", new Date("2027-01-07T15:00:00Z"))).toContain("no Pix, em 4 de janeiro, às 10h42.");
    expect(f({ sem_hora: true })).toBe("Ateliê Marê fez a primeira venda na Aura: R$ 129,00 no Pix.");
  });
  test("terceiro dia: cada frase só com o dado dela", () => {
    const d = TERCEIRO.dados;
    expect(fraseTerceiroDia(d)).toBe("Mais vendida até aqui: Rasteirinha caramelo, 4 pares. Hora mais cheia: das 10h às 11h.");
    expect(fraseTerceiroDia({ ...d, mais_vendida: { nome: "Vela", quantidade: 3, unidade: "un" }, hora_cheia: null })).toBe("Mais vendida até aqui: Vela, 3 unidades.");
    expect(fraseTerceiroDia({ ...d, mais_vendida: null, hora_cheia: 23 })).toBe("Hora mais cheia: das 23h à 0h.");
    expect(fraseTerceiroDia({ ...d, mais_vendida: null, hora_cheia: null })).toBeNull();
  });
});

describe("Caixa, depois da venda", () => {
  const venda = (v: any = {}) => <MarcoDaVenda venda={{ id: "v1", saleNumber: 1, total: 129, payment: "pix", ...v }} />;
  test("na venda 1 aparece, sem nada que receba toque ou foco, e fica visto", async () => {
    resposta = PRIMEIRA;
    const t = await montar(venda());
    expect(texto(t)).toContain("Loja Centro fez a primeira venda na Aura: R$ 129,00 no Pix, ");
    expect(porId(t, "venda-marco").props.pointerEvents).toBe("none");
    expect(t.root.findAll((x: any) => x.props?.onPress || x.props?.accessibilityRole === "button")).toHaveLength(0);
    expect(gravadas()).toEqual([["POST", "/companies/A/marcos/primeira_venda/visto", {}]]);
  });
  test("da segunda em diante, sem internet, no demo ou em atraso: nem pergunta", async () => {
    resposta = PRIMEIRA;
    expect((await montar(venda({ saleNumber: 2 }))).toJSON()).toBeNull();
    expect((await montar(venda({ saleNumber: null }))).toJSON()).toBeNull();
    expect((await montar(venda({ offline: true }))).toJSON()).toBeNull();
    mockAuth = { ...mockAuth, isDemo: true };
    expect((await montar(venda())).toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
  test("o lugar já está reservado antes da resposta e não encolhe sem ela", async () => {
    resposta = new Error("404");
    const t = await montar(venda());
    expect(porId(t, "venda-marco-lugar").props).toMatchObject({ style: { opacity: 0 }, "aria-hidden": true });
    expect(texto(t)).toMatch(/Loja Centro fez a primeira venda na Aura: R\$ 129,00 no Pix, às? \d/); // "à 0h49" entre meia-noite e 2h
    expect(porId(t, "venda-marco-cartao")).toBeUndefined();
    expect(gravadas()).toEqual([]);
  });
  test("a resposta fala de outra venda: não aparece nem fica visto", async () => {
    resposta = PRIMEIRA;
    const t = await montar(venda({ id: "outra" }));
    expect(porId(t, "venda-marco-cartao")).toBeUndefined();
    expect(gravadas()).toEqual([]);
  });
});

describe("Painel", () => {
  const painel = (p: any = {}) => (
    <MarcoNoPainel ligado celular={false} loja="Loja Centro" hoje="2027-01-04" vendeuHoje agora={hojeAs10h43} escreveValor={(x) => x}
      visiveis={new Set(["painel", "estoque", "canal"])} semMexerNoEstoque={false} onAbrir={mockPush} {...p} />
  );
  test("terceiro dia: fatos, resumo da semana e nenhum botão sem o que fazer", async () => {
    resposta = TERCEIRO;
    const t = await montar(painel());
    expect(texto(t)).toBe("Marco da loja|Terceiro dia de vendas na Aura|Mais vendida até aqui: Rasteirinha caramelo, 4 pares. Hora mais cheia: das 10h às 11h.|A partir de hoje, o resumo da loja chega uma vez por semana.");
    expect(porId(t, "marco-guardar")).toBeUndefined();
    expect(gravadas()).toEqual([["POST", "/companies/A/marcos/terceiro_dia/visto", {}]]);
  });
  test("o resumo desligado não é prometido", async () => {
    resposta = { ...TERCEIRO, dados: { ...TERCEIRO.dados, resumo_semanal: false } };
    expect(texto(await montar(painel()))).not.toContain("resumo da loja");
  });
  test("olho fechado esconde o valor da primeira venda", async () => {
    resposta = PRIMEIRA;
    const t = texto(await montar(painel({ escreveValor: () => "R$ ••••" })));
    expect(t).toContain("R$ •••• no Pix");
    expect(t).not.toContain("129");
  });
  test("dez produtos: a loja online só para quem a tem e ainda não publicou", async () => {
    resposta = DEZ("rascunho");
    let t = await montar(painel());
    expect(texto(t)).toContain("Já dá para montar a sua loja online com eles.");
    await act(async () => { porId(t, "marco-ver-loja").props.onPress(); });
    await act(async () => { porId(t, "marco-etiquetas").props.onPress(); });
    expect(mockPush.mock.calls).toEqual([["/canal"], ["/estoque?aba=etiquetas"]]);
    for (const [estado, visiveis] of [["publicada", ["estoque", "canal"]], ["nenhuma", ["estoque"]]] as const) {
      resposta = DEZ(estado);
      t = await montar(painel({ visiveis: new Set(visiveis) }));
      expect(texto(t)).toBe("Marco da loja|Dez produtos no estoque|Dá para imprimir as etiquetas de todos numa folha.|Folha de etiquetas");
    }
  });
  test("com a imagem pronta, Ver a arte aparece; guardou, o cartão sai", async () => {
    resposta = TERCEIRO;
    mockArte = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const t = await montar(painel());
    await act(async () => { porId(t, "marco-guardar").props.onPress(); });
    expect(porId(t, "painel-marco")).toBeTruthy();
    await act(async () => { porId(t, "marco-guardar").props.onPress(); });
    await espera();
    expect(porId(t, "painel-marco")).toBeUndefined();
    expect(mockArte.mock.calls[1][1]).toEqual({ id: "A", nome: "Loja Centro" });
    expect(gravadas().pop()).toEqual(["POST", "/companies/A/marcos/terceiro_dia/visto", { guardar: true }]);
  });
  test("todas as lojas, demo, atraso ou sem internet: não pergunta", async () => {
    resposta = TERCEIRO;
    const base = mockAuth;
    for (const a of [{ consolidatedView: true }, { isDemo: true }, { user: { id: "u1", email_verified: true }, company: { ...base.company, billing_status: "overdue", billing_pause_screens_on: "2099-01-10", billing_pause_caixa_on: "2099-01-15" } }]) {
      mockAuth = { ...base, ...a };
      expect((await montar(painel())).toJSON()).toBeNull();
    }
    mockAuth = base;
    expect((await montar(painel({ ligado: false }))).toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
  test("quem não é dono não vê no Painel nem marca como visto", async () => {
    resposta = { ...PRIMEIRA, pode_mudar: false };
    expect((await montar(painel())).toJSON()).toBeNull();
    expect(gravadas()).toEqual([]);
  });
  test("os três já passaram: pergunta uma vez e nunca mais nesta loja; servidor antigo é silêncio", async () => {
    resposta = { ...NADA, completo: true };
    await montar(painel());
    await montar(painel());
    expect(lidas()).toHaveLength(1);
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, id: "B" } };
    resposta = new Error("404");
    expect((await montar(painel())).toJSON()).toBeNull();
    expect(lidas()).toHaveLength(2);
  });
});

describe("Estoque", () => {
  function Tela(p: any) {
    const { cartao, chave } = useMarcoNoEstoque({ ligado: true, temDez: true, celular: true, temCanal: true, ...p });
    return <>{cartao}{chave}</>;
  }
  test("cartão e chave juntos; a chave grava, e volta se falhar", async () => {
    resposta = DEZ("nenhuma");
    const t = await montar(<Tela />);
    expect(texto(t)).toContain("Dez produtos no estoque|Já dá para montar a sua loja online com eles.|Ver o rascunho da loja|Folha de etiquetas");
    expect(texto(t)).toContain("Mostrar os marcos da loja|Fica em Configurações");
    const chave = () => t.root.findAll((x: any) => x.props?.testID === "estoque-marco-interruptor" && x.props.onValueChange)[0].props;
    expect(chave().value).toBe(true);
    await act(async () => { chave().onValueChange(false); });
    expect(gravadas().pop()).toEqual(["PATCH", "/companies/A/marcos", { ligados: false }]);
    expect(chave().value).toBe(false);
    mockRequest.mockRejectedValueOnce(new Error("fora"));
    await act(async () => { chave().onValueChange(true); });
    expect(chave().value).toBe(false);
    expect(mockErro).toHaveBeenCalled();
  });
  test("menos de dez produtos: não pergunta; outro marco não aparece aqui nem fica visto", async () => {
    await montar(<Tela temDez={false} />);
    expect(mockRequest).not.toHaveBeenCalled();
    resposta = PRIMEIRA;
    expect((await montar(<Tela />)).toJSON()).toBeNull();
    expect(gravadas()).toEqual([]);
  });
});

describe("Configurações", () => {
  const chave = (t: any) => t.root.findAll((x: any) => x.props?.testID === "toggle-marcos-da-loja" && x.props.onValueChange)[0];
  test("mostra como está, grava e diz Salvo", async () => {
    resposta = { ...NADA, ligados: false };
    const t = await montar(<BlocoMarcos />);
    expect(chave(t).props.value).toBe(false);
    await act(async () => { chave(t).props.onValueChange(true); });
    await espera();
    expect(chave(t).props.value).toBe(true);
    expect(texto(t)).toContain("Salvo");
    expect(gravadas()).toEqual([["PATCH", "/companies/A/marcos", { ligados: true }]]);
  });
  test("servidor antigo ou quem não muda: o bloco não existe", async () => {
    resposta = new Error("404");
    expect((await montar(<BlocoMarcos />)).toJSON()).toBeNull();
    resposta = { ...NADA, pode_mudar: false };
    expect((await montar(<BlocoMarcos />)).toJSON()).toBeNull();
  });
});
