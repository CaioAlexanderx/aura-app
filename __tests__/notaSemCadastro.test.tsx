// ============================================================
// Nota pendente da venda sem cadastro (30/12/2026): "O que foi vendido", o NCM
// com o "Gerar" e "Salvar e emitir a nota" numa chamada só.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
const mockFalta = jest.fn(); const mockConsultar = jest.fn(); const mockSalvar = jest.fn();
jest.mock("@/services/ncmApi", () => ({ ncmApi: { oQueFalta: (...a: any[]) => mockFalta(...a), consultar: (...a: any[]) => mockConsultar(...a), salvar: (...a: any[]) => mockSalvar(...a) } }));
jest.mock("@/services/salesApi", () => ({ salesApi: {} }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ token: "t", company: { id: "loja-a" } }) }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test" }));
let mockModulos = new Set(["estoque", "pdv"]);
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { NotaPendente, __esquecerTabela } from "@/components/nfe55/NotaPendente";
import { esperaNcm, soOQueFalta } from "@/utils/notaSemNcm";

const VENDA = "0f6c1d2e-aaaa-4bbb-8ccc-000000001048"; const ITEM = "11111111-2222-4333-8444-000000000001"; const TENIS = "11111111-2222-4333-8444-555555555555";
const SEM_NOME = { product_id: null, nome: null, sem_cadastro: true, item_id: ITEM, preco: 129 };
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }, { deep: false });
const micro = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n !== "object") return String(n);
  return Array.isArray(n) ? n.map(texto).join("") : texto(n.children);
}
async function bloco(props: any, ...produtos: any[]) {
  mockFalta.mockImplementation(() => Promise.resolve({ nota: { id: "nota-1", status: "pendente" }, produtos }));
  const onEmitir = jest.fn(() => Promise.resolve(912));
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<NotaPendente companyId="loja-a" nfceId="nota-1" saleId={VENDA} {...props} onEmitir={onEmitir} />); await micro(); });
  return { t, onEmitir };
}
const tocar = (t: renderer.ReactTestRenderer, id: string) => act(async () => { porId(t, id)[0].props.onPress(); await micro(); });
const escrever = (t: renderer.ReactTestRenderer, id: string, v: string) => act(async () => { porId(t, id)[0].props.onChangeText(v); await micro(); });
const travado = (t: renderer.ReactTestRenderer) => porId(t, "nota-pendente-emitir")[0].props.disabled;

beforeEach(() => {
  jest.clearAllMocks(); __esquecerTabela(); mockModulos = new Set(["estoque", "pdv"]);
  mockConsultar.mockImplementation((n: string) => Promise.resolve({ ncm: n, existe: /^(64041100|61044300)$/.test(n), descricao: n === "64041100" ? "Calçado > tênis" : "Vestidos" }));
  mockSalvar.mockImplementation(() => Promise.resolve({ salvos: [], ja_tinham: [], nao_achados: [] }));
});

test("sem nome: pede o que foi vendido, sem inventar nada, e só depois o NCM", async () => {
  const { t, onEmitir } = await bloco({}, SEM_NOME);
  expect(texto(t.toJSON())).toContain("Faltam o nome e o NCM. Preencha aqui mesmo.");
  expect(texto(t.toJSON())).toContain("O que foi vendido");
  expect(porId(t, "nota-o-que-foi-vendido")[0].props.value).toBe("");
  expect(porId(t, "nota-o-que-foi-vendido")[0].props.placeholder).toContain("vestido azul");
  expect(travado(t)).toBe(true);
  await escrever(t, "nota-o-que-foi-vendido", "tênis de tecido");
  expect(porId(t, "ncm-campo")[0].props.value).toBe("");
  expect(travado(t)).toBe(true);
  await tocar(t, "ncm-gerar");
  expect(porId(t, "ncm-campo")[0].props.value).toBe("64041100");
  expect(texto(t.toJSON())).toContain("Fica guardado no Estoque como produto, com este nome e R$ 129,00.");
  expect(texto(t.toJSON())).toContain("Salvar e emitir a nota");
  await tocar(t, "nota-pendente-emitir");
  expect(mockSalvar).toHaveBeenCalledTimes(1);
  expect(mockSalvar).toHaveBeenCalledWith("loja-a", { sale_id: VENDA, nfce_id: "nota-1", itens: [{ item_id: ITEM, nome: "tênis de tecido", ncm: "64041100", origem: "sugestao" }] });
  expect(onEmitir).toHaveBeenCalledTimes(1);
});

test("com nome: já vem escrito e dá para corrigir; NCM digitado à mão", async () => {
  const { t } = await bloco({}, { ...SEM_NOME, nome: "vestido" });
  expect(porId(t, "nota-o-que-foi-vendido")[0].props.value).toBe("vestido");
  expect(texto(t.toJSON())).toContain("Falta o NCM. Preencha aqui mesmo.");
  await escrever(t, "nota-o-que-foi-vendido", "vestido azul");
  await escrever(t, "ncm-campo", "61044300");
  await tocar(t, "nota-pendente-emitir");
  expect(mockSalvar.mock.calls[0][1].itens).toEqual([{ item_id: ITEM, nome: "vestido azul", ncm: "61044300", origem: "digitado" }]);
});

test("mudou o nome depois do 'Gerar': o NCM do nome velho não segue", async () => {
  const { t } = await bloco({}, SEM_NOME);
  await escrever(t, "nota-o-que-foi-vendido", "tênis de tecido");
  await tocar(t, "ncm-gerar");
  await escrever(t, "nota-o-que-foi-vendido", "vestido");
  expect(porId(t, "ncm-campo")[0].props.value).toBe("");
  expect(travado(t)).toBe(true);
});

test("produto sem NCM e venda sem cadastro na mesma nota: uma chamada para os dois", async () => {
  const { t } = await bloco({}, { product_id: TENIS, nome: "Tênis" }, { ...SEM_NOME, nome: "vestido" });
  const campos = porId(t, "ncm-campo");
  expect(campos).toHaveLength(2);
  await act(async () => { campos[0].props.onChangeText("64041100"); await micro(); });
  await act(async () => { porId(t, "ncm-campo")[1].props.onChangeText("61044300"); await micro(); });
  await tocar(t, "nota-pendente-emitir");
  expect(mockSalvar).toHaveBeenCalledTimes(1);
  expect(mockSalvar.mock.calls[0][1].itens).toEqual([
    { product_id: TENIS, ncm: "64041100", origem: "digitado" }, { item_id: ITEM, nome: "vestido", ncm: "61044300", origem: "digitado" },
  ]);
});

test("sem Estoque: emite do mesmo jeito, e a tela diz que fica registrado", async () => {
  mockModulos = new Set(["pdv"]);
  const { t } = await bloco({}, { ...SEM_NOME, nome: "vestido" });
  await escrever(t, "ncm-campo", "61044300");
  const tudo = texto(t.toJSON());
  expect(tudo).toContain("Fica registrado que foi você que preencheu.");
  // O produto é criado do mesmo jeito (services/preencherNcm): a linha é verdade.
  expect(tudo).toContain("Fica guardado no Estoque como produto, com este nome e R$ 129,00.");
  await tocar(t, "nota-pendente-emitir");
  expect(mockSalvar).toHaveBeenCalledTimes(1);
});

test("a frase do servidor para o nome que falta também abre o bloco", () => {
  const frase = "A nota ficou pendente: falta o nome e o NCM do que foi vendido. Preencha e emita a nota.";
  expect(esperaNcm({ status: "pendente", error_message: frase } as any)).toBe(true);
  expect(soOQueFalta(frase)).not.toContain("Preencha e emita a nota");
});

test.each([
  // As frases que o servidor grava hoje (Aura-backend, services/ncmDaNota.js).
  "A nota ficou pendente: faltam o nome e o NCM do que foi vendido. Preencha e emita a nota.",
  "A nota ficou pendente: falta o nome ou o NCM de 2 itens. Preencha e emita a nota.",
  'A nota ficou pendente: falta o NCM de "vestido", e o nome e o NCM do que foi vendido sem descrição. Preencha e emita a nota.',
  'A nota ficou pendente: falta o NCM de "vestido". Preencha e emita a nota.',
])("a frase do servidor abre o bloco: %s", (frase) => {
  expect(esperaNcm({ status: "pendente", error_message: frase })).toBe(true);
  expect(soOQueFalta(frase)).not.toMatch(/Preencha|^A nota/);
});
