// ============================================================
// Repor estoque (28/12/2026): o painel, com os estados do mockup e o corpo
// do que grava. A Aura nunca envia: só o "Sim, enviei" chama o servidor.
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));
const mockEstado = jest.fn();
const mockAtivar = jest.fn();
jest.mock("@/services/webPush", () => ({ estadoDoAviso: () => mockEstado(), ativarAviso: (...a: any[]) => mockAtivar(...a) }));
const mockCopiar = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyToClipboard: (...a: any[]) => mockCopiar(...a) }));

import { ReporEstoqueModal } from "@/components/screens/estoque/repor/ReporEstoqueModal";
import { CHAVE_DO_CONVITE_DO_MINIMO } from "@/components/screens/estoque/repor/ConviteDoMinimo";
import { TR } from "@/components/screens/estoque/repor/textosRepor";

const L1 = { company_id: "loja-1", nome: "Loja Aurora" }, L2 = { company_id: "loja-2", nome: "Loja Serena" };
const it = (id: string, v: string | null, o: any = {}) => ({
  chave: id + "|" + (v ? "v-" + v : ""), product_id: id, variant_id: v ? "v-" + v : null, nome: "Body canelado", variacao: v,
  estoque: 2, minimo: 3, situacao: "no_minimo", unidade: null, quantidade_sugerida: 6, compra: null, loja: L1, ...o,
});
const GIR = { id: "f1", nome: "Malharia Girassol", whatsapp: "(41) 90000-0101", email: "vendas@exemplo.com" };
const SAB = { id: "f2", nome: "Aviamentos Sabiá", whatsapp: null, email: null };
const g = (id: string, fornecedor: any, itens: any[], pedido: any = null) => ({ id, fornecedor, itens, pedido });
const cheia = () => ({
  escopo: "loja", matcon: false, pode_editar: true, loja: L1, aviso: null,
  totais: { no_minimo: 3, a_pedir: 3, ja_pedidos: 0, zerado: 0, fornecedores: 1, sem_fornecedor: 0 },
  grupos: [g("fornecedor:f1", GIR, [it("p1", "Branco · P"), it("p1", "Branco · RN", { estoque: 0 }), it("p2", null, { nome: "Laço", quantidade_sugerida: 12 })])],
  zerados: { total: 0, pagina: 1, tem_mais: false, itens: [] as any[] },
});
const zero = (id: string, o: any = {}) => ({
  chave: id + "|", product_id: id, variant_id: null, nome: "Touca de malha", variacao: null, unidade: null, loja: L1, minimo: null, tem_minimo: false,
  ja_pedido: false, zerado_desde: "2026-12-20", minimo_sugerido: 2, ...o,
});

let resposta: any;
let aoGravar: (metodo: string, caminho: string, corpo: any) => any;
const gravados = () => mockRequest.mock.calls.filter((c) => c[1] && c[1].method && c[1].method !== "GET").map((c) => [c[1].method, c[0], c[1].body]);
const abrir = jest.fn();
let tree: any;

beforeEach(() => {
  resposta = cheia();
  aoGravar = () => ({ ok: true });
  mockRequest.mockReset().mockImplementation(async (caminho: string, o: any = {}) => {
    if (o.method && o.method !== "GET") return aoGravar(o.method, caminho, o.body);
    if (/\/suppliers/.test(caminho)) return { suppliers: [{ id: "f1", name: "Malharia Girassol", is_active: true }, { id: "f2", name: "Aviamentos Sabiá", is_active: true }], total: 2 };
    if (/\/avisos$/.test(caminho)) return { tipos: { minimo: true, zerado: true }, quem: { dono: true, estoque: true, vendedores: false }, pode_editar: true };
    if (resposta instanceof Error) throw resposta;
    return resposta;
  });
  mockEstado.mockReset().mockResolvedValue("inativo");
  mockAtivar.mockReset().mockResolvedValue("ativo");
  mockCopiar.mockReset().mockResolvedValue(true);
  abrir.mockReset();
  (window as any).open = abrir;
  window.localStorage.removeItem(CHAVE_DO_CONVITE_DO_MINIMO);
});
afterEach(() => { act(() => { tree && tree.unmount(); }); tree = null; });

const espera = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((x) => setTimeout(x, 0)); });
async function montar(props: any = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  act(() => {
    tree = renderer.create(
      <QueryClientProvider client={qc}><ReporEstoqueModal companyId="loja-1" loja={L1} lojas={[L1]} onFechar={jest.fn()} {...props} /></QueryClientProvider>);
  });
  await espera();
}
const porId = (id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
const tem = (id: string) => porId(id).length > 0;
const juntar = (c: any): string => (Array.isArray(c) ? c.map(juntar).join("") : typeof c === "string" || typeof c === "number" ? String(c) : "");
const textoDe = (n: any) => n.findAllByType(Text).map((x: any) => juntar(x.props.children)).join(" | ");
const tudo = () => textoDe(tree.root);
const tocar = async (id: string) => { act(() => { porId(id)[0].findAll((n: any) => typeof n.props.onPress === "function")[0].props.onPress(); }); await espera(); };
const rotulo = async (r: string) => { act(() => { tree.root.findAll((n: any) => n.props && n.props.accessibilityLabel === r && typeof n.props.onPress === "function")[0].props.onPress(); }); await espera(); };
const campo = (id: string) => porId(id)[0].findAll((n: any) => typeof n.props.onChangeText === "function")[0] || porId(id)[0];
async function escrever(id: string, v: string) {
  act(() => { campo(id).props.onChangeText(v); });
  act(() => { const c = campo(id); c.props.onBlur && c.props.onBlur(); });
  await espera();
}
const C1 = "fornecedor:f1";

describe("o pedido", () => {
  test("cartão, título e rodapé com as palavras do mockup", async () => {
    await montar();
    const x = tudo();
    expect(x).toContain("Loja Aurora · 3 no mínimo, 0 zerados");
    expect(x).toContain("No mínimo · 3"); expect(x).toContain("Zerado · 0");
    expect(x).toContain("3 produtos · WhatsApp (41) 90000-0101");
    expect(x).toContain("Restam 2 · mínimo 3"); expect(x).toContain("Acabou · mínimo 3"); expect(x).toContain("Sem cor e tamanho");
    expect(x).toContain("3 produtos para repor · 1 fornecedor");
    expect(x).toContain("Ver e enviar pelo WhatsApp");
    expect(mockRequest.mock.calls[0][0]).toBe("/companies/loja-1/estoque/repor");
  });

  test("abrir o WhatsApp não grava; só o 'Sim, enviei' grava, uma vez, o que estava no texto", async () => {
    await montar();
    await rotulo("Pedir mais de Body canelado, Branco · P");
    await escrever("repor-qtd-p1|v-Branco · RN", "0");
    await tocar("repor-ver-" + C1);
    expect(tudo()).toContain("Para Malharia Girassol");
    expect(campo("repor-texto").props.value).toBe(
      "Olá! Aqui é da Loja Aurora.\nQuero fazer um pedido:\n\nBody canelado\n- Branco, P: 7\n\nLaço: 12\n\nPode me confirmar o valor e o prazo de entrega?\nFico no aguardo.");
    await tocar("repor-texto-enviar");
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir.mock.calls[0][0]).toContain("https://wa.me/5541900000101?text=" + encodeURIComponent("Olá! Aqui é da Loja Aurora."));
    expect(gravados()).toEqual([]);
    expect(tudo()).toContain(TR.notaConversa);
    expect(tudo()).toContain("Você enviou o pedido?");

    aoGravar = () => {
      resposta = { ...cheia(), grupos: [g("pedido:ped-1", GIR, [it("p1", "Branco · P", { quantidade_pedida: 7 })], { id: "ped-1", origem: "repor", numero: null, canal: "whatsapp", enviado_em: new Date().toISOString(), pode_desfazer: true })] };
      return { pedido: { id: "ped-1" }, ja_pedidos: [] };
    };
    await tocar("repor-sim-" + C1);
    const [[metodo, caminho, corpo], ...resto] = gravados();
    expect([metodo, caminho, resto.length]).toEqual(["POST", "/companies/loja-1/estoque/repor/pedidos", 0]);
    expect(corpo).toEqual({
      chave: expect.any(String), supplier_id: "f1", canal: "whatsapp",
      itens: [{ product_id: "p1", variant_id: "v-Branco · P", quantidade: 7 }, { product_id: "p2", variant_id: null, quantidade: 12 }],
    });
    const x = tudo();
    expect(x).toContain("Já pedido"); expect(x).toContain("Pedido: 7"); expect(x).toContain(TR.enviadoHoje); expect(x).toContain(TR.tudoPedido);

    await tocar("repor-desfazer-pedido:ped-1");
    expect(gravados()[1].slice(0, 2)).toEqual(["DELETE", "/companies/loja-1/estoque/repor/pedidos/ped-1"]);
  });

  test("não deu para guardar: a pergunta fica e a nova tentativa usa a mesma chave", async () => {
    await montar();
    await tocar("repor-copiar-" + C1);
    expect(tudo()).toContain(TR.notaCopiado);
    aoGravar = () => { throw Object.assign(new Error("x"), { status: 500, data: {} }); };
    await tocar("repor-sim-" + C1);
    expect(tudo()).toContain(TR.naoGravou);
    aoGravar = () => ({ pedido: { id: "ped-1" }, ja_pedidos: [] });
    await tocar("repor-sim-" + C1);
    const [a, b] = gravados().map((x) => x[2]);
    expect(a.canal).toBe("copiar");
    expect(b).toEqual(a);
  });

  test("'Ainda não' volta aos botões sem gravar", async () => {
    await montar();
    await tocar("repor-copiar-" + C1);
    await tocar("repor-nao-" + C1);
    expect(tem("repor-pergunta-" + C1)).toBe(false);
    expect(tem("repor-ver-" + C1)).toBe(true);
    expect(gravados()).toEqual([]);
  });

  test("mudar a quantidade depois de editar o texto: volta ao gerado", async () => {
    await montar();
    await tocar("repor-ver-" + C1);
    act(() => { campo("repor-texto").props.onChangeText("Meu texto"); });
    await tocar("repor-voltar");
    await tocar("repor-ver-" + C1);
    expect(campo("repor-texto").props.value).toBe("Meu texto");
    await tocar("repor-voltar");
    await rotulo("Pedir menos de Laço");
    await tocar("repor-ver-" + C1);
    expect(campo("repor-texto").props.value).toContain("Laço: 11");
  });

  test("tudo zerado não abre o pedido e diz o que falta", async () => {
    resposta.grupos[0].itens = [it("p2", null, { quantidade_sugerida: 1 })];
    await montar();
    await rotulo("Pedir menos de Body canelado");
    await tocar("repor-ver-" + C1);
    expect(tem("repor-texto")).toBe(false);
    expect(tudo()).toContain(TR.semQuantidade);
  });

  test("copiar falhou: o texto fica à vista, com o aviso, e a pergunta espera na lista", async () => {
    mockCopiar.mockResolvedValue(false);
    await montar();
    await tocar("repor-copiar-" + C1);
    expect(tem("repor-texto")).toBe(true);
    expect(tudo()).toContain(TR.naoCopiou);
    await tocar("repor-voltar");
    expect(tudo()).toContain("Você enviou o pedido?");
  });

  test("material de construção: rolos, metros e o pedido de Compras sem Desfazer", async () => {
    const compra = { unidade: "rolo", fator: 100 };
    resposta = {
      ...cheia(), matcon: true, grupos: [
        g(C1, GIR, [it("m1", null, { nome: "Fio flexível", estoque: 38, minimo: 50, unidade: "m", quantidade_sugerida: 2, compra })]),
        g("pedido:c-42", { ...GIR, id: null, whatsapp: null }, [it("m2", null, { nome: "Mangueira", unidade: "m", quantidade_pedida: 1, compra })], { id: "c-42", origem: "matcon", numero: "C-0042", canal: null, enviado_em: null, pode_desfazer: false }),
      ],
    };
    await montar();
    expect(tudo()).toContain("rolos · 200 m");
    await rotulo("Pedir menos de Fio flexível");
    const x = tudo();
    expect(x).toContain("rolo · 100 m"); expect(x).toContain("Você compra em rolo de 100 m"); expect(x).toContain("Restam 38 m · mínimo 50 m");
    expect(x).toContain("Pedido: 1 rolo · 100 m"); expect(x).toContain("Pedido C-0042 em Compras.");
    expect(tem("repor-desfazer-pedido:c-42")).toBe(false);
    await tocar("repor-ver-" + C1);
    expect(campo("repor-texto").props.value).toContain("- Fio flexível: 1 rolo de 100 m");
  });
});

describe("o cadastro", () => {
  test("fornecedor sem WhatsApp: o número digitado vai para o cadastro dele", async () => {
    resposta.grupos = [g("fornecedor:f2", SAB, [it("p2", null)])];
    await montar();
    expect(tudo()).toContain("1 produto · sem WhatsApp no cadastro");
    expect(tudo()).toContain("Ver o pedido");
    await escrever("repor-fone-fornecedor:f2", "4199");
    expect(gravados()).toEqual([]);
    expect(tudo()).toContain(TR.foneInvalido);
    await escrever("repor-fone-fornecedor:f2", "41900000202");
    expect(gravados()).toEqual([["PATCH", "/companies/loja-1/suppliers/f2", { phone: "41900000202" }]]);
    await tocar("repor-ver-fornecedor:f2");
    expect(tudo()).toContain(TR.peSemFone);
  });

  test("um produto sem fornecedor: escolher grava no cadastro do produto", async () => {
    resposta.grupos = [g("sem_fornecedor", null, [it("p2", null)])];
    await montar();
    const x = tudo();
    expect(x).toContain("Sem fornecedor"); expect(x).toContain("1 produto · falta dizer de quem você compra");
    expect(x).toContain("De quem você compra este produto?"); expect(x).toContain("Outro fornecedor");
    expect(x).toContain("1 grupo sem fornecedor");
    expect(tem("repor-ver-sem_fornecedor")).toBe(false);
    await tocar("repor-fornecedor-f2");
    expect(gravados()).toEqual([["PUT", "/companies/loja-1/estoque/repor/fornecedor", { product_ids: ["p2"], supplier_id: "f2" }]]);
    expect(tudo()).toContain("Guardado no cadastro do produto.");
  });

  test("vários sem fornecedor: só os marcados", async () => {
    resposta.grupos = [g("sem_fornecedor", null, [it("p1", null), it("p2", null, { nome: "Laço" })])];
    await montar();
    await tocar("repor-fornecedor-f1");
    expect(gravados()).toEqual([]);
    expect(tudo()).toContain(TR.marqueUm);
    await tocar("repor-marcar-p2|");
    await tocar("repor-fornecedor-f1");
    expect(gravados()[0][2]).toEqual({ product_ids: ["p2"], supplier_id: "f1" });
  });
});

describe("zerado", () => {
  test("com mínimo já está no pedido; sem mínimo, definir, mudar e tirar", async () => {
    resposta.totais = { ...resposta.totais, zerado: 2 };
    resposta.zerados = { total: 2, pagina: 1, tem_mais: false, itens: [zero("z1", { nome: "Meia", tem_minimo: true, minimo: 3 }), zero("z2", { variant_id: "v9", chave: "z2|v9", variacao: "Rosa · RN" })] };
    await montar();
    await tocar("repor-aba-zerado");
    expect(tudo()).toContain("Acabou · mínimo 3 · já está no pedido");
    expect(tudo()).toContain("Zerado desde 20/12 · sem mínimo");
    expect(tem("convite-do-minimo")).toBe(false);
    await tocar("repor-definir-z2|v9");
    expect(tudo()).toContain("Mínimo definido · já aparece em \"No mínimo\"");
    expect(tem("convite-do-minimo")).toBe(true);
    await escrever("repor-minimo-z2|v9", "4");
    await tocar("repor-definir-z2|v9");
    expect(gravados().map((x) => x[2].itens[0])).toEqual([2, 4, null].map((minimo) => ({ product_id: "z2", variant_id: "v9", minimo })));
    await tocar("repor-ver-no-pedido-z1|");
    expect(tem("repor-cartao-" + C1)).toBe(true);
  });

  test("tirar o mínimo de um tamanho cujo produto tem mínimo: grava 0, não o do produto", async () => {
    resposta.zerados.itens = [zero("z2", { variant_id: "v9", chave: "z2|v9" })];
    await montar();
    await tocar("repor-aba-zerado");
    aoGravar = (_m, _c, corpo) => { resposta = { ...resposta, zerados: { ...resposta.zerados, itens: [zero("z2", { variant_id: "v9", chave: "z2|v9", tem_minimo: corpo.itens[0].minimo !== 0, minimo: 5 })] } }; return { ok: true }; };
    await tocar("repor-definir-z2|v9");
    await tocar("repor-definir-z2|v9");
    expect(gravados().map((x) => x[2].itens[0].minimo)).toEqual([2, null, 0]);
  });
});

describe("estados", () => {
  test("nada no mínimo", async () => {
    resposta = { ...cheia(), totais: { ...cheia().totais, no_minimo: 0 }, grupos: [] };
    await montar();
    expect(tudo()).toContain("Nenhum produto no mínimo. Quando um chegar lá, o pedido aparece aqui.");
  });

  test("só zerado: a lista vazia e a aba com o número", async () => {
    resposta = { ...cheia(), totais: { ...cheia().totais, no_minimo: 0, zerado: 1 }, grupos: [], zerados: { total: 1, pagina: 1, tem_mais: false, itens: [zero("z1", { zerado_desde: null })] } };
    await montar();
    expect(tudo()).toContain("Zerado · 1");
    await tocar("repor-aba-zerado");
    expect(tudo()).toContain("Zerado · sem mínimo");
  });

  test("quem só olha não vê botão que grava", async () => {
    resposta = { ...cheia(), pode_editar: false };
    resposta.grupos.push(g("sem_fornecedor", null, [it("p9", null)]), g("pedido:x", GIR, [it("p8", null, { quantidade_pedida: 2 })], { id: "x", origem: "repor", numero: null, canal: "copiar", enviado_em: new Date().toISOString(), pode_desfazer: true }));
    resposta.zerados.itens = [zero("z1")];
    await montar();
    for (const id of ["repor-ver-" + C1, "repor-copiar-" + C1, "repor-escolher-fornecedor", "repor-desfazer-pedido:x", "repor-qtd-p2|"]) expect([id, tem(id)]).toEqual([id, false]);
    expect(tudo()).toContain("Sugestão: 12");
    await tocar("repor-aba-zerado");
    expect(tem("repor-definir-z1|")).toBe(false);
  });

  test("não abriu: diz com calma e deixa tentar de novo", async () => {
    resposta = Object.assign(new Error("x"), { status: 500 });
    await montar();
    expect(tem("repor-erro")).toBe(true);
    resposta = cheia();
    await tocar("repor-tentar");
    expect(tem("repor-cartao-" + C1)).toBe(true);
  });

  test("veio do aviso: pede a lista daquele aviso; se já passou, diz", async () => {
    await montar({ aviso: "81273" });
    expect(mockRequest.mock.calls[0][0]).toBe("/companies/loja-1/estoque/repor?aviso=81273");
    expect(tem("repor-aviso-passou")).toBe(true);
    expect(tem("repor-cartao-" + C1)).toBe(true);
  });
});

test("todas as lojas: um pedido por loja, gravado na loja do item", async () => {
  resposta = { ...cheia(), escopo: "grupo", loja: null, grupos: [g(C1, GIR, [it("p1", null), it("p2", null, { nome: "Laço", loja: L2, quantidade_sugerida: 12 })])] };
  await montar({ loja: null, lojas: [L1, L2] });
  expect(mockRequest.mock.calls[0][0]).toBe("/companies/loja-1/estoque/repor?escopo=grupo");
  expect(tudo()).toContain("Todas as lojas · 3 no mínimo");
  expect(tudo()).toContain("Loja Serena · 1 produto · WhatsApp");
  const id = C1 + "@loja-2";
  await tocar("repor-ver-" + id);
  expect(campo("repor-texto").props.value).toContain("Olá! Aqui é da Loja Serena.");
  expect(campo("repor-texto").props.value).not.toContain("Body");
  await tocar("repor-texto-enviar");
  await tocar("repor-sim-" + id);
  expect(gravados().map((x) => [x[1], x[2].itens])).toEqual([["/companies/loja-2/estoque/repor/pedidos", [{ product_id: "p2", variant_id: null, quantidade: 12 }]]]);
});

test("avisos: muda só o que mudou e liga os avisos neste aparelho", async () => {
  await montar();
  await tocar("repor-config");
  expect(tudo()).toContain(TR.avisosSemLigar);
  expect(tudo()).toContain("Quem cuida do estoque");
  aoGravar = () => ({ tipos: { minimo: true, zerado: false }, quem: { dono: true, estoque: true, vendedores: false }, pode_editar: true });
  await tocar("repor-aviso-zerado");
  await tocar("repor-quem-vendedores");
  expect(gravados()).toEqual([
    ["PUT", "/companies/loja-1/estoque/repor/avisos", { tipos: { zerado: false } }],
    ["PUT", "/companies/loja-1/estoque/repor/avisos", { quem: { vendedores: true } }],
  ]);
  await tocar("repor-ligar");
  expect(mockAtivar).toHaveBeenCalledWith("loja-1");
  expect(tudo()).toContain("Avisos ligados neste aparelho.");
  expect(tem("repor-ligar-avisos")).toBe(false);
});
