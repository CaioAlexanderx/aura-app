// Manda foto (30/12/2026): dois defeitos que só a captura mostrou no celular:
// o cartão "Mandar foto" sem altura e o fundo que acabava no meio da tela.
import React from "react";
import { createRoot } from "react-dom/client";
import renderer, { act } from "react-test-renderer";
const actDom: (f: () => Promise<void>) => Promise<void> = require("react-dom/test-utils").act;
import { StyleSheet } from "react-native";

// A largura vem do documento (react-native-web lê clientWidth).
const largura = (n: number) => { Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: n }); Object.defineProperty(window, "innerWidth", { configurable: true, value: n }); window.dispatchEvent(new Event("resize")); };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/manda-foto/CodigoDoCelular", () => ({ CodigoDoCelular: () => null }));
jest.mock("expo-router", () => ({ router: {}, useRouter: () => ({}) }));

import { CartaoDaPeca } from "@/components/manda-foto/CartaoDaPeca";
import { EstoqueSemProdutos } from "@/components/manda-foto/EstoqueSemProdutos";
import { Fundo } from "@/components/manda-foto/pecas";

const nada = () => {};
const LOTE: any = { id: "l1", origem: "foto", status: "recebido", fotos: 3, miniaturas: [], prazo: "2026-12-31T13:00:00Z", pecas_prontas: 0, faltam_preco: 0, guardadas: 0 };
const base = (lotes: any[]) => {
  let t: any;
  act(() => { t = renderer.create(<EstoqueSemProdutos companyId="c1" situacao={{ ligado: true, lote: lotes[0] || null, lotes, prazo_se_mandar_agora: null } as any} onMandarFoto={nada} onConferir={nada} onPlanilha={nada} onMao={nada} />); });
  return (id: string) => StyleSheet.flatten(t.root.findAll((n: any) => n.props.testID === id && n.props.style)[0].props.style) as any;
};

test.each([["estoque-mandar-foto", []], ["estoque-fotos-recebidas", [LOTE]]])("%s: empilhado, a altura vem do conteúdo; lado a lado, divide a largura", (id, lotes) => {
  largura(390);
  expect(base(lotes as any)(id).flexBasis).toBeUndefined();
  largura(1440);
  expect(base(lotes as any)(id)).toMatchObject({ flexGrow: 3, flexBasis: 0 });
});

test("nada fica invisível por segundos: a entrada em sequência acaba em menos de um segundo", () => {
  const atrasos = (raiz: any): number[] => raiz.findAll((n: any) => typeof n.type === "string" && n.props.style)
    .map((n: any) => (StyleSheet.flatten(n.props.style) as any)?.animation).filter(Boolean).map((a: string) => Number(/([\d.]+)s backwards/.exec(a)?.[1] ?? 0));
  let t: any;
  const peca = (i: number): any => ({ id: "p" + i, ordem: i, nome: "Peça", tamanhos: [], cor: null, quantidade: 1, quantidade_na_lista: null, preco: 10, confira: false, foto_url: null, descartada: false });
  act(() => { t = renderer.create(<>
    <EstoqueSemProdutos companyId="c1" situacao={{ ligado: true, lote: LOTE, lotes: [LOTE], prazo_se_mandar_agora: null } as any} onMandarFoto={nada} onConferir={nada} onPlanilha={nada} onMao={nada} onCaixa={nada} />
    {[0, 1, 8].map((i) => <CartaoDaPeca key={i} peca={peca(i)} indice={i} origem="foto" celular erroNoNome={false} refDoPreco={nada} refDoNome={nada} onProximo={nada} onMudar={nada} />)}
  </>); });
  const lista = atrasos(t.root);
  expect(lista.length).toBeGreaterThan(5);
  expect(Math.max(...lista)).toBeLessThan(0.5);
});

test("a tela ocupa a área que rola no celular e acompanha a mudança; no computador, a casca manda", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  // react-native-web também usa o observador: chama todos.
  let olhos: any[] = [];
  const medir = () => olhos.forEach((f) => f([]));
  const parou = jest.fn();
  (globalThis as any).ResizeObserver = class { constructor(f: any) { olhos.push(f); } observe() {} unobserve() {} disconnect() { parou(); } };
  const abrir = async (display: string) => {
    olhos = [];
    const area = document.createElement("div");
    area.style.overflowY = "auto"; area.style.display = display;
    let alto = 700;
    Object.defineProperty(area, "clientHeight", { get: () => alto });
    const dentro = document.createElement("div");
    area.appendChild(dentro); document.body.appendChild(area);
    const raiz = createRoot(dentro);
    await actDom(async () => { raiz.render(<Fundo celular>{null}</Fundo>); });
    const tela = dentro.firstElementChild as HTMLElement;
    return { tela, muda: async (n: number) => { alto = n; await actDom(async () => { medir(); }); }, fecha: async () => { await actDom(async () => { raiz.unmount(); }); } };
  };
  const cel = await abrir("block");
  expect(cel.tela.style.height).toBe("700px");
  await cel.muda(380);
  expect(cel.tela.style.height).toBe("380px");
  await cel.fecha();
  expect(parou).toHaveBeenCalled();
  const pc = await abrir("flex");
  expect(pc.tela.style.height).toBe("");
  await pc.fecha();
});
