// ============================================================
// ap-32 (16/12/2026): faixa de conexão no Caixa do app para PC e o que
// fica desligado sem internet.
//
// Trava:
//   1. fora do app para PC: nada aparece, cupom e troca como sempre
//   2. no PC: online / sem internet (vendas guardadas) / enviando (3 de 7)
//   3. sem internet: cupom de desconto desligado com "Precisa de internet"
//      escrito (sem hover), nem o clique nem o F4 abrem; com cupom já
//      aplicado só dá para tirar
//   4. sem internet: troca e devolução desligada (botão e "Mais…")
// ============================================================
import React, { createRef } from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));

import { FaixaDeConexao } from "@/components/desktop/FaixaDeConexao";
import { ActCoupon, ActTroca, ActMais, type AlternarHandle } from "@/components/screens/pdv/ActionToolbar";
import { conexaoDoCaixa } from "@/lib/offline/conexaoDoCaixa";
import type { ResumoDaFila } from "@/lib/offline/fila";

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("");
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => (n.props as any).testID === id).length > 0;
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = t.root.findAll((n) => (n.props as any).testID === id).find((n) => typeof (n.props as any).onPress === "function");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await (alvo.props as any).onPress(); });
};
const fila = (n: number, maisAntiga: string | null = n ? "2026-12-16T14:32:00" : null): ResumoDaFila =>
  ({ aEnviar: n, vendasAEnviar: n, comPendencia: 0, rejeitadas: 0, maisAntiga });
const validar = jest.fn(async () => ({ ok: true, code: "X", discount: 1 }));

beforeEach(() => { mockNoPc = true; });
afterEach(() => { act(() => conexaoDoCaixa.desligar()); });

describe("faixa de conexão", () => {
  test("fora do app para PC: nada aparece", async () => {
    mockNoPc = false;
    act(() => { conexaoDoCaixa.ligar(true); conexaoDoCaixa.terminou({ estado: "sem_conexao", fila: fila(3) }); });
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<FaixaDeConexao />); });
    expect(t.toJSON()).toBeNull();
  });

  test("motor desligado (sem login, outra loja): nada aparece", async () => {
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<FaixaDeConexao />); });
    expect(t.toJSON()).toBeNull();
  });

  test("online → sem internet → enviando → online, na mesma faixa", async () => {
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<FaixaDeConexao />); });
    act(() => { conexaoDoCaixa.ligar(true); conexaoDoCaixa.terminou({ estado: "pronto", fila: fila(0) }); });
    expect(tem(t, "faixa-conexao-online")).toBe(true);
    expect(tudo(t)).toContain("Online · tudo enviado");

    act(() => { conexaoDoCaixa.semConexao(); conexaoDoCaixa.terminou({ estado: "sem_conexao", fila: fila(7) }); });
    expect(tem(t, "faixa-conexao-offline")).toBe(true);
    expect(tudo(t)).toContain("Sem internet. Pode continuar vendendo.");
    expect(tudo(t)).toContain("7 vendas guardadas");
    expect(tudo(t)).toContain("desde 14:32");

    act(() => { conexaoDoCaixa.comecou(fila(7)); conexaoDoCaixa.lote(3); });
    expect(tem(t, "faixa-conexao-enviando")).toBe(true);
    expect(tem(t, "faixa-conexao-progresso")).toBe(true);
    expect(tudo(t)).toContain("Internet voltou. Enviando vendas");
    expect(tudo(t)).toContain("3 de 7");

    act(() => { conexaoDoCaixa.terminou({ estado: "pronto", fila: fila(0) }); });
    expect(tem(t, "faixa-conexao-online")).toBe(true);
  });
});

describe("sem internet: cupom e troca desligados", () => {
  test("cupom: motivo escrito, clique e F4 não abrem; com internet abre", async () => {
    const ref = createRef<AlternarHandle>();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<ActCoupon ref={ref} value={null} onChange={jest.fn()} onValidate={validar} semInternet />); });
    expect(tudo(t)).toContain("Precisa de internet");
    const botao = t.root.findAll((n) => (n.props as any).testID === "caixa-acao-cupom" && (n.props as any).accessibilityState)[0];
    expect((botao.props as any).accessibilityState).toEqual({ disabled: true });
    await apertar(t, "caixa-acao-cupom");
    expect(tudo(t)).not.toContain("Aplicar cupom de desconto");
    act(() => { ref.current!.alternar(); });
    expect(tudo(t)).not.toContain("Aplicar cupom de desconto");

    await act(async () => { t.update(<ActCoupon ref={ref} value={null} onChange={jest.fn()} onValidate={validar} semInternet={false} />); });
    expect(tudo(t)).not.toContain("Precisa de internet");
    await apertar(t, "caixa-acao-cupom");
    expect(tudo(t)).toContain("Aplicar cupom de desconto");
  });

  test("cupom já aplicado e a internet cai: abre só para tirar", async () => {
    const onChange = jest.fn();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<ActCoupon value={{ code: "BEMVINDA", discount: 10 }} onChange={onChange} onValidate={validar} semInternet />); });
    await apertar(t, "caixa-acao-cupom");
    expect(tem(t, "cupom-sem-internet")).toBe(true);
    expect(tudo(t)).not.toContain("Aplicar");
    expect(tudo(t)).toContain("Remover cupom");
  });

  test("troca e devolução: desligada sem internet, liga com internet", async () => {
    const abrir = jest.fn();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<ActTroca onOpen={abrir} semInternet />); });
    expect(tudo(t)).toContain("Precisa de internet");
    await apertar(t, "caixa-acao-troca");
    expect(abrir).not.toHaveBeenCalled();
    await act(async () => { t.update(<ActTroca onOpen={abrir} />); });
    await apertar(t, "caixa-acao-troca");
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  test("\"Mais…\" (tela estreita): cupom e troca desligados com o motivo", async () => {
    const troca = jest.fn();
    const ref = createRef<any>();
    let t!: renderer.ReactTestRenderer;
    await act(async () => {
      t = renderer.create(<ActMais ref={ref} coupon={null} onCouponChange={jest.fn()} onValidateCoupon={validar} onTroca={troca} onScan={jest.fn()} semInternet />);
    });
    act(() => { ref.current.abrir(); });
    expect(tem(t, "mais-cupom-sem-internet")).toBe(true);
    expect(tudo(t)).not.toContain("Aplicar cupom de desconto");
    await apertar(t, "mais-troca");
    expect(troca).not.toHaveBeenCalled();
  });
});
