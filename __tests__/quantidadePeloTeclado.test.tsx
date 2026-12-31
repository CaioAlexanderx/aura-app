// ============================================================
// 30/12/2026: a quantidade do carrinho pelo teclado (Caixa sem mouse).
//
// O que este arquivo trava:
//   1. ↑ ↓ escolhem o item; + e − do NUMÉRICO (ou Alt+↑ ↓) mudam a
//      quantidade. Só fora de campo ou na busca vazia, sem janela nem menu,
//      com item no carrinho
//   2. o + e o − da fileira de cima nunca fazem nada (é o que o leitor manda)
//   3. um bipe nunca muda a quantidade: + / − colado numa rajada não vale, e
//      um + / − no começo de uma rajada é cancelado; o código chega inteiro
//   4. a escolha: o último que entrou vem escolhido; ↑ ↓ não dão a volta;
//      o − para no 1; metro, m² e milheiro abrem o campo para digitar
//   5. a legenda mostra as teclas novas
//   7. Alt+Q abre o campo para digitar a quantidade. O * não: desde 31/12 ele
//      é a quantidade do próximo produto (caixaQuantidadeAntesDoProduto)
//   6. a linha escolhida aparece destacada no carrinho
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t", isDemo: false }),
}));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({
  MerchantLogo: () => null,
  useMerchantBrand: () => ({ logoUrl: null, name: "Loja", initial: "L" }),
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  resolverAtalho, atalhoDaTecla, moverEscolha, escolhaValida, itemQueEntrou, mudancaDaQuantidade,
  criarEsperaDoLeitor, focoNaBuscaVazia, teclasDaLegenda,
  type TeclaDoCaixa, type EstadoDosAtalhos,
} from "@/utils/atalhosDoCaixa";
import { OCIOSO_MS } from "@/utils/leituraRapida";
import { useAtalhosDoCaixa } from "@/hooks/useAtalhosDoCaixa";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";
import { LEGENDA_DOS_ATALHOS } from "@/components/screens/pdv/textosDosAtalhos";
import { pedacosDaLinha } from "@/components/screens/pdv/LegendaDosAtalhos";
import { CartPanel, type CartDisplayItem } from "@/components/screens/pdv/CartPanel";

const LIVRE: EstadoDosAtalhos = { telaFinal: false, janelaAberta: false };
const tecla = (t: Partial<TeclaDoCaixa> & { key: string }): TeclaDoCaixa => t;
const MAIS = { key: "+", code: "NumpadAdd" };
const MENOS = { key: "-", code: "NumpadSubtract" };

describe("as teclas da quantidade", () => {
  test("↑ ↓ escolhem o item e seguram a tecla (a página não rola)", () => {
    expect(resolverAtalho(tecla({ key: "ArrowUp", code: "ArrowUp" }), LIVRE)).toEqual({ acao: "itemAcima", segurar: true });
    expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown" }), LIVRE)).toEqual({ acao: "itemAbaixo", segurar: true });
  });

  test("+ e − do numérico mudam a quantidade, esperando o leitor", () => {
    expect(resolverAtalho(tecla(MAIS), LIVRE)).toEqual({ acao: "maisUm", segurar: true, esperarOLeitor: true });
    expect(resolverAtalho(tecla(MENOS), LIVRE)).toEqual({ acao: "menosUm", segurar: true, esperarOLeitor: true });
  });

  test("Alt+↑ / Alt+↓ (notebook sem numérico) fazem o mesmo, sem esperar", () => {
    expect(resolverAtalho(tecla({ key: "ArrowUp", code: "ArrowUp", altKey: true }), LIVRE)).toEqual({ acao: "maisUm", segurar: true });
    expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown", altKey: true }), LIVRE)).toEqual({ acao: "menosUm", segurar: true });
    // AltGr (Ctrl+Alt) nunca é atalho
    expect(atalhoDaTecla(tecla({ key: "ArrowUp", code: "ArrowUp", altKey: true, ctrlKey: true }))).toBeNull();
  });

  test("Alt+Q: digitar a quantidade; o * não é atalho em lugar nenhum", () => {
    // 31/12/2026: o * mudava o item que já tinha entrado (caso de uma loja).
    for (const estado of [LIVRE, { ...LIVRE, temItens: true }]) for (const naBuscaVazia of [true, false]) {
      expect(resolverAtalho(tecla({ key: "*", code: "NumpadMultiply", naBuscaVazia, emCampo: naBuscaVazia }), estado)).toEqual({ acao: null, segurar: false });
      expect(resolverAtalho(tecla({ key: "*", code: "Digit8", shiftKey: true, naBuscaVazia, emCampo: naBuscaVazia }), estado)).toEqual({ acao: null, segurar: false });
    }
    expect(resolverAtalho(tecla({ key: "q", code: "KeyQ", altKey: true }), LIVRE)).toEqual({ acao: "digitarQuantidade", segurar: true });
    // AltGr+Q (a barra no ABNT2) não

    expect(atalhoDaTecla(tecla({ key: "/", code: "KeyQ", altKey: true, ctrlKey: true }))).toBeNull();
    // com o cursor já num campo (digitando a quantidade), o * é do campo
    expect(resolverAtalho(tecla({ key: "*", code: "NumpadMultiply", emCampo: true }), LIVRE)).toEqual({ acao: null, segurar: false });
    expect(resolverAtalho(tecla({ key: "q", code: "KeyQ", altKey: true, emCampo: true }), LIVRE)).toEqual({ acao: null, segurar: false });
  });

  test("o + e o − da fileira de cima (os do leitor) não fazem nada", () => {
    for (const t of [
      { key: "+", code: "Equal", shiftKey: true }, { key: "=", code: "Equal" },
      { key: "-", code: "Minus" }, { key: "+" }, { key: "-" },
    ]) expect(resolverAtalho(tecla(t), LIVRE)).toEqual({ acao: null, segurar: false });
  });

  test("num campo de texto as teclas são do campo; na busca vazia, do carrinho", () => {
    const NADA = { acao: null, segurar: false };
    expect(resolverAtalho(tecla({ key: "ArrowUp", code: "ArrowUp", emCampo: true }), LIVRE)).toEqual(NADA);
    expect(resolverAtalho(tecla({ ...MAIS, emCampo: true }), LIVRE)).toEqual(NADA);
    expect(resolverAtalho(tecla({ key: "ArrowUp", code: "ArrowUp", altKey: true, emCampo: true }), LIVRE)).toEqual(NADA);
    expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown", emCampo: true, naBuscaVazia: true }), LIVRE).acao).toBe("itemAbaixo");
    expect(resolverAtalho(tecla({ ...MAIS, emCampo: true, naBuscaVazia: true }), LIVRE).acao).toBe("maisUm");
  });

  test("janela, menu aberto, carrinho vazio ou tela final: nada", () => {
    const NADA = { acao: null, segurar: false };
    for (const estado of [
      { ...LIVRE, janelaAberta: true }, { ...LIVRE, dialogoNaTela: true }, { ...LIVRE, temItens: false },
    ]) {
      expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown" }), estado)).toEqual(NADA);
      expect(resolverAtalho(tecla(MAIS), estado)).toEqual(NADA);
    }
    expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown" }), { telaFinal: true, janelaAberta: false }).acao).toBeNull();
  });

  test("segurada: a seta anda de novo; o + não repete", () => {
    expect(resolverAtalho(tecla({ key: "ArrowDown", code: "ArrowDown", repeat: true }), LIVRE).acao).toBe("itemAbaixo");
    expect(resolverAtalho(tecla({ ...MAIS, repeat: true }), LIVRE)).toEqual({ acao: null, segurar: true });
  });

  test("focoNaBuscaVazia: só a busca do Caixa, e só vazia", () => {
    const busca = document.createElement("input");
    busca.setAttribute("data-testid", "pdv-busca");
    expect(focoNaBuscaVazia(busca)).toBe(true);
    busca.value = "  ";
    expect(focoNaBuscaVazia(busca)).toBe(true);
    busca.value = "cabo";
    expect(focoNaBuscaVazia(busca)).toBe(false);
    const outro = document.createElement("input");
    expect(focoNaBuscaVazia(outro)).toBe(false);
    expect(focoNaBuscaVazia(null)).toBe(false);
  });
});

describe("a escolha do item", () => {
  test("sem escolha começa pelo último; não dá a volta", () => {
    const ids = ["a", "b", "c"];
    expect(moverEscolha(ids, null, -1)).toBe("c");
    expect(moverEscolha(ids, "c", -1)).toBe("b");
    expect(moverEscolha(ids, "a", -1)).toBe("a");
    expect(moverEscolha(ids, "c", 1)).toBe("c");
    expect(moverEscolha(ids, "sumiu", 1)).toBe("c");
    expect(moverEscolha([], "a", 1)).toBeNull();
  });

  test("a escolha que saiu do carrinho vira o último item", () => {
    expect(escolhaValida(["a", "b"], "a")).toBe("a");
    expect(escolhaValida(["a", "b"], "x")).toBe("b");
    expect(escolhaValida(["a", "b"], null)).toBe("b");
    expect(escolhaValida([], "a")).toBeNull();
  });

  test("o que entrou (ou ganhou quantidade, num bipe repetido) fica escolhido", () => {
    const a1 = { productId: "a", qty: 1 }, b1 = { productId: "b", qty: 1 };
    expect(itemQueEntrou([a1], [a1, b1])).toBe("b");
    expect(itemQueEntrou([a1, b1], [{ productId: "a", qty: 2 }, b1])).toBe("a");
    expect(itemQueEntrou([a1, b1], [a1, b1])).toBeNull();
    expect(itemQueEntrou([a1, b1], [a1])).toBeNull();                 // saiu: nada
    expect(itemQueEntrou([a1, b1], [{ productId: "a", qty: 0.5 }, b1])).toBeNull(); // diminuiu: nada
  });

  test("o − para no 1; metro e milheiro se digitam; taxa e couvert não têm quantidade", () => {
    expect(mudancaDaQuantidade({ passo: 1, qty: 1, seDigita: false })).toBe("passo");
    expect(mudancaDaQuantidade({ passo: -1, qty: 2, seDigita: false })).toBe("passo");
    expect(mudancaDaQuantidade({ passo: -1, qty: 1, seDigita: false })).toBe("nada");
    expect(mudancaDaQuantidade({ passo: 1, qty: 2.5, seDigita: true })).toBe("digitar");
    expect(mudancaDaQuantidade({ passo: -1, qty: 0.5, seDigita: true })).toBe("digitar");
    expect(mudancaDaQuantidade({ passo: 1, qty: 1, seDigita: false, semQuantidade: true })).toBe("nada");
  });
});

describe("a guarda do leitor (criarEsperaDoLeitor)", () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  test("+ de gente: executa depois da espera", () => {
    const g = criarEsperaDoLeitor();
    const fez = jest.fn();
    expect(g.tecla("+", 1000)).toBe(false);
    g.esperar(fez, 1000);
    jest.advanceTimersByTime(OCIOSO_MS - 1);
    expect(fez).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fez).toHaveBeenCalledTimes(1);
  });

  test("+ no começo de uma rajada: a tecla colada atrás cancela", () => {
    const g = criarEsperaDoLeitor();
    const fez = jest.fn();
    g.tecla("+", 1000);
    g.esperar(fez, 1000);
    g.tecla("7", 1008);
    jest.advanceTimersByTime(1000);
    expect(fez).not.toHaveBeenCalled();
  });

  test("+ no meio de uma rajada: a tecla continua a rajada", () => {
    const g = criarEsperaDoLeitor();
    g.tecla("7", 1000); g.tecla("8", 1010); g.tecla("9", 1020);
    expect(g.tecla("+", 1030)).toBe(true);
  });

  test("dois + de gente seguidos: os dois valem", () => {
    const g = criarEsperaDoLeitor();
    const fez = jest.fn();
    g.tecla("+", 1000); g.esperar(fez, 1000);
    expect(g.tecla("+", 1090)).toBe(false); // o primeiro executa já
    expect(fez).toHaveBeenCalledTimes(1);
    g.esperar(fez, 1090);
    jest.advanceTimersByTime(OCIOSO_MS);
    expect(fez).toHaveBeenCalledTimes(2);
  });
});

// ─── O listener do Caixa com o leitor de código ligado ────────────────────
let agora = 1_000_000;
function disparar(init: KeyboardEventInit, alvo: EventTarget = window): KeyboardEvent {
  const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(ev, "timeStamp", { value: agora });
  act(() => { alvo.dispatchEvent(ev); });
  return ev;
}
function bipar(codigo: string, { comMaisDoNumerico = false } = {}) {
  for (const ch of codigo) {
    disparar(ch === "+" && comMaisDoNumerico ? { key: "+", code: "NumpadAdd" } : { key: ch });
    agora += 8;
    act(() => { jest.advanceTimersByTime(8); });
  }
  disparar({ key: "Enter", code: "Enter" });
}

function Tela({ executar, onScan }: { executar: (a: any) => any; onScan: (c: string) => void }) {
  useGlobalBarcodeScanner({ onScan, enabled: true });
  useAtalhosDoCaixa({ estado: LIVRE, executar });
  return null;
}

describe("useAtalhosDoCaixa com o leitor", () => {
  let t: renderer.ReactTestRenderer | null = null;
  beforeEach(() => {
    jest.useFakeTimers();
    agora = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => agora);
  });
  afterEach(() => {
    if (t) act(() => { t!.unmount(); });
    t = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  function montar() {
    const executar = jest.fn(() => true);
    const onScan = jest.fn();
    act(() => { t = renderer.create(<Tela executar={executar} onScan={onScan} />); });
    return { executar, onScan };
  }

  test("+ do numérico apertado por gente: mais um, depois da espera", () => {
    const { executar } = montar();
    const ev = disparar(MAIS);
    expect(ev.defaultPrevented).toBe(true);
    expect(executar).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(OCIOSO_MS); });
    expect(executar.mock.calls.map((c: any[]) => c[0])).toEqual(["maisUm"]);
  });

  test("↓ e Alt+↑ agem na hora", () => {
    const { executar } = montar();
    disparar({ key: "ArrowDown", code: "ArrowDown" });
    disparar({ key: "ArrowUp", code: "ArrowUp", altKey: true });
    expect(executar.mock.calls.map((c: any[]) => c[0])).toEqual(["itemAbaixo", "maisUm"]);
  });

  test("bipe com + no meio (mesmo o do numérico): o código chega inteiro e a quantidade não muda", () => {
    const { executar, onScan } = montar();
    bipar("789+1234", { comMaisDoNumerico: true });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onScan).toHaveBeenCalledWith("789+1234");
    expect(executar).not.toHaveBeenCalled();
  });

  test("bipe que termina em + (o último caractere antes do Enter): a quantidade não muda", () => {
    const { executar, onScan } = montar();
    bipar("7891234+", { comMaisDoNumerico: true });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onScan).toHaveBeenCalledWith("7891234+");
    expect(executar).not.toHaveBeenCalled();
  });

  test("bipe com * do numérico no meio: o código chega inteiro e nenhum campo abre", () => {
    const { executar, onScan } = montar();
    for (const ch of "789*1234") {
      disparar(ch === "*" ? { key: "*", code: "NumpadMultiply" } : { key: ch });
      agora += 8;
      act(() => { jest.advanceTimersByTime(8); });
    }
    disparar({ key: "Enter", code: "Enter" });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onScan).toHaveBeenCalledWith("789*1234");
    expect(executar).not.toHaveBeenCalled();
  });

  test("* apertado por gente: nada no carrinho (é a quantidade do próximo)", () => {
    const { executar } = montar();
    const ev = disparar({ key: "*", code: "NumpadMultiply" });
    act(() => { jest.advanceTimersByTime(OCIOSO_MS); });
    expect(ev.defaultPrevented).toBe(false);
    expect(executar).not.toHaveBeenCalled();
  });

  test("bipe que começa com +: a rajada atrás cancela o + e o código chega inteiro", () => {
    const { executar, onScan } = montar();
    bipar("+7891234", { comMaisDoNumerico: true });
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onScan).toHaveBeenCalledWith("+7891234");
    expect(executar).not.toHaveBeenCalled();
  });

  test("bipe comum, sem + nem −: nenhuma ação do carrinho", () => {
    const { executar, onScan } = montar();
    bipar("7891234567895");
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onScan).toHaveBeenCalledWith("7891234567895");
    expect(executar).not.toHaveBeenCalled();
  });

  test("na busca vazia ↓ é do carrinho; com texto, é da busca", () => {
    const { executar } = montar();
    const busca = document.createElement("input");
    busca.setAttribute("data-testid", "pdv-busca");
    document.body.appendChild(busca);
    disparar({ key: "ArrowDown", code: "ArrowDown" }, busca);
    busca.value = "cabo";
    disparar({ key: "ArrowDown", code: "ArrowDown" }, busca);
    document.body.removeChild(busca);
    expect(executar.mock.calls.map((c: any[]) => c[0])).toEqual(["itemAbaixo"]);
  });
});

describe("a legenda", () => {
  const linha = (txt: string) => LEGENDA_DOS_ATALHOS.flatMap(g => g.linhas).find(l => l.texto.startsWith(txt))!;
  const teclas = (txt: string, so: "windows" | "mac") => pedacosDaLinha(linha(txt), so).filter(p => p.tecla).map(p => p.tecla);

  test("as linhas da quantidade, em Ajustar a venda", () => {
    const ajustar = LEGENDA_DOS_ATALHOS.find(g => g.titulo === "Ajustar a venda")!;
    expect(ajustar.linhas.slice(0, 5).map(l => l.texto)).toEqual([
      "Mudar um item",
      "Escolher o item no carrinho",
      "Mais um do item escolhido (+ do numérico)",
      "Menos um do item escolhido (− do numérico)",
      "Digitar a quantidade do item escolhido",
    ]);
  });

  test("Windows e Mac", () => {
    expect(teclas("Escolher o item", "windows")).toEqual(["↑", "↓"]);
    expect(teclas("Mais um", "windows")).toEqual(["+", "Alt+↑"]);
    expect(teclas("Menos um", "windows")).toEqual(["−", "Alt+↓"]);
    expect(teclas("Mais um", "mac")).toEqual(["+", "⌥↑"]);
    expect(teclas("Digitar a quantidade", "windows")).toEqual(["Alt+Q"]);
    expect(teclas("Digitar a quantidade", "mac")).toEqual(["⌥Q"]);
    // 31/12/2026: a quantidade do próximo produto e o ↑ que muda um item
    expect(teclas("Quantidade do próximo produto", "windows")).toEqual(["3*"]);
    expect(teclas("Mudar um item", "windows")).toEqual(["↑"]);
    expect(teclasDaLegenda("maisUm", "windows")).toEqual(["+", "Alt+↑"]);
  });
});

describe("carrinho: a linha escolhida", () => {
  const A: CartDisplayItem = { productId: "a", productBaseId: "a", name: "Cimento", price: 40, qty: 1, listPrice: 40 } as any;
  const B: CartDisplayItem = { productId: "b", productBaseId: "b", name: "Cabo", price: 5, qty: 3, listPrice: 5 } as any;
  function montar(itemEscolhido: string | null) {
    let t!: renderer.ReactTestRenderer;
    act(() => {
      t = renderer.create(
        <CartPanel
          items={[A, B]} subtotal={55} discountAmount={0} total={55} itemCount={2}
          payMethods={[{ key: "pix", label: "PIX", icon: "dollar" }] as any} activePay="pix"
          onPay={jest.fn()} onInc={jest.fn()} onDec={jest.fn()} onRemove={jest.fn()} onClear={jest.fn()} onFinalize={jest.fn()}
          itemEscolhido={itemEscolhido}
        />,
      );
    });
    return t;
  }
  const escolhidas = (t: renderer.ReactTestRenderer) =>
    t.root.findAll((n: any) => n.props && n.props.testID === "carrinho-item-escolhido", { deep: false });

  test("sem escolha (toque): nenhuma linha destacada", () => {
    const t = montar(null);
    expect(escolhidas(t)).toHaveLength(0);
    act(() => { t.unmount(); });
  });

  test("com escolha: só a linha dela", () => {
    const t = montar("b");
    const linhas = escolhidas(t);
    expect(linhas).toHaveLength(1);
    expect(JSON.stringify(linhas[0].props.accessibilityState)).toContain("selected");
    act(() => { t.unmount(); });
  });
});
