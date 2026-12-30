// ============================================================
// 30/12/2026: os atalhos do Caixa com o cursor num campo de verdade.
//
// O TextInput do react-native-web para TODA tecla na raiz do React
// (stopPropagation no onKeyDown, "see #612"). O listener do Caixa ouvia na
// window, na bolha: com o cursor na busca (ou na quantidade, no preço, no
// desconto) nenhum atalho chegava. O passo a passo "F6, nome, Enter, *" deixava
// o * escrito na busca; o F9, o Alt+1 e o Alt+Q também não chegavam.
//
// Os testes de antes disparavam a tecla na window ou num <input> solto e não
// viam isso. Aqui é DOM de verdade (react-dom + react-native-web), a busca de
// verdade (SearchBox, com o leitor dela ligado) e o listener de verdade.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));

import React, { useState, act } from "react";
import { TextInput, Pressable, Text } from "react-native";
import { createRoot } from "react-dom/client";
import { SearchBox } from "@/components/screens/pdv/SearchBox";
import { useAtalhosDoCaixa } from "@/hooks/useAtalhosDoCaixa";
import { OCIOSO_MS, CONFIRMA_OCIOSO_MS } from "@/utils/leituraRapida";
import type { AcaoDoCaixa, EstadoDosAtalhos } from "@/utils/atalhosDoCaixa";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let agora = 1_000_000;
let estado: EstadoDosAtalhos = { telaFinal: false, janelaAberta: false, temItens: true };

function Caixa(p: { executar: (a: AcaoDoCaixa) => any; onScan: (c: string) => void; onSubmit: (v: string) => void; comDialogo?: boolean }) {
  const [busca, setBusca] = useState("");
  useAtalhosDoCaixa({ estado: () => estado, executar: p.executar });
  return (
    <>
      <SearchBox
        value={busca}
        onChange={setBusca}
        onSubmit={(v) => { setBusca(""); p.onSubmit(v); }}
        onScan={(c) => { setBusca(""); p.onScan(c); }}
        onMoverDestaque={() => undefined}
      />
      {/* o botão "Atalhos" (o Tab depois da busca para nele) e o campo da quantidade */}
      <Pressable testID="botao-atalhos" accessibilityRole="button" onPress={() => undefined}><Text>Atalhos</Text></Pressable>
      <TextInput testID="carrinho-qty-prego" value="1" onChangeText={() => undefined} />
      {/* um campo dentro de uma janela (cadastro rápido, troco): a janela cuida das teclas dela */}
      {p.comDialogo ? (
        <div role="dialog" aria-modal="true">
          <TextInput testID="campo-da-janela" value="" onChangeText={() => undefined} />
        </div>
      ) : null}
    </>
  );
}

let root: ReturnType<typeof createRoot>; let host: HTMLDivElement;
const executar = jest.fn((_a: AcaoDoCaixa) => true);
const onScan = jest.fn(); const onSubmit = jest.fn();

function montar(comDialogo = false) {
  act(() => { root.render(<Caixa executar={executar} onScan={onScan} onSubmit={onSubmit} comDialogo={comDialogo} />); });
}
function campo(testId = "pdv-busca"): HTMLInputElement {
  const el = host.querySelector('[data-testid="' + testId + '"]') as HTMLInputElement;
  if (!el) throw new Error("sem " + testId);
  return el;
}
/** keydown no elemento com o foco, como o navegador faz. */
function tecla(init: KeyboardEventInit): KeyboardEvent {
  const alvo = document.activeElement || document.body;
  const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(ev, "timeStamp", { value: agora });
  act(() => { alvo.dispatchEvent(ev); });
  return ev;
}
function esperar(ms: number) { agora += ms; act(() => { jest.advanceTimersByTime(ms); }); }
/** Gente digitando na busca: o caractere entra no campo se ninguém segurou. */
function digitar(texto: string, passoMs = 160) {
  const el = campo();
  for (const ch of texto) {
    const ev = tecla({ key: ch, code: "Key" + ch.toUpperCase() });
    if (!ev.defaultPrevented) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      act(() => { setter.call(el, el.value + ch); el.dispatchEvent(new Event("input", { bubbles: true })); });
    }
    esperar(passoMs);
  }
}
const acoes = () => executar.mock.calls.map(c => c[0]);

beforeEach(() => {
  jest.useFakeTimers();
  agora = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => agora);
  estado = { telaFinal: false, janelaAberta: false, temItens: true };
  [executar, onScan, onSubmit].forEach(f => f.mockClear());
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => { root.unmount(); });
  host.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("o passo a passo pelo teclado, com o cursor na busca", () => {
  test("nome, Enter e * do numérico: abre a quantidade e o * não fica na busca", () => {
    montar();
    act(() => { campo().focus(); });
    digitar("prego");
    const enter = tecla({ key: "Enter", code: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("prego");
    expect(enter.defaultPrevented).toBe(true);
    expect(campo().value).toBe("");
    expect(document.activeElement).toBe(campo()); // o cursor continua na busca
    esperar(400);

    const asterisco = tecla({ key: "*", code: "NumpadMultiply" });
    expect(asterisco.defaultPrevented).toBe(true); // não vira texto
    esperar(OCIOSO_MS);
    expect(acoes()).toEqual(["digitarQuantidade"]);
  });

  test("o * da fileira de cima (Shift+8, o único de muito notebook) faz o mesmo", () => {
    montar();
    act(() => { campo().focus(); });
    const ev = tecla({ key: "*", code: "Digit8", shiftKey: true });
    expect(ev.defaultPrevented).toBe(true);
    esperar(OCIOSO_MS);
    expect(acoes()).toEqual(["digitarQuantidade"]);
  });

  test("Alt+Q também chega com o cursor na busca", () => {
    montar();
    act(() => { campo().focus(); });
    const ev = tecla({ key: "q", code: "KeyQ", altKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(acoes()).toEqual(["digitarQuantidade"]);
  });

  test("Alt+1 e F9 chegam com o cursor na busca", () => {
    montar();
    act(() => { campo().focus(); });
    tecla({ key: "1", code: "Digit1", altKey: true });
    const f9 = tecla({ key: "F9", code: "F9" });
    expect(f9.defaultPrevented).toBe(true);
    expect(acoes()).toEqual(["pagamento1", "finalizar"]);
  });

  test("↓ com a busca vazia anda no carrinho; com texto, a busca cuida", () => {
    montar();
    act(() => { campo().focus(); });
    tecla({ key: "ArrowDown", code: "ArrowDown" });
    expect(acoes()).toEqual(["itemAbaixo"]);
    digitar("cabo");
    executar.mockClear();
    const ev = tecla({ key: "ArrowDown", code: "ArrowDown" });
    expect(ev.defaultPrevented).toBe(true); // a busca troca o destaque
    expect(acoes()).toEqual([]);
  });

  test("com texto na busca o * é texto (procura o que foi digitado)", () => {
    montar();
    act(() => { campo().focus(); });
    digitar("cabo");
    const ev = tecla({ key: "*", code: "NumpadMultiply" });
    expect(ev.defaultPrevented).toBe(false);
    esperar(OCIOSO_MS);
    expect(acoes()).toEqual([]);
  });

  test("cada tecla age uma vez só (o listener da window não repete)", () => {
    montar();
    act(() => { campo().focus(); });
    tecla({ key: "F9", code: "F9" });
    tecla({ key: "F9", code: "F9" });
    expect(acoes()).toEqual(["finalizar", "finalizar"]);
    // e fora de campo continua valendo, uma vez
    act(() => { campo().blur(); });
    tecla({ key: "F9", code: "F9" });
    expect(acoes()).toEqual(["finalizar", "finalizar", "finalizar"]);
  });

  test("com o foco no botão Atalhos (Tab depois da busca), o * também abre a quantidade", () => {
    montar();
    act(() => { campo("botao-atalhos").focus(); });
    expect(document.activeElement).toBe(campo("botao-atalhos"));
    const ev = tecla({ key: "*", code: "NumpadMultiply" });
    expect(ev.defaultPrevented).toBe(true);
    esperar(OCIOSO_MS);
    expect(acoes()).toEqual(["digitarQuantidade"]);
  });

  test("no campo da quantidade o * é do campo, e o F9 e o Alt+1 chegam", () => {
    montar();
    act(() => { campo("carrinho-qty-prego").focus(); });
    const ev = tecla({ key: "*", code: "NumpadMultiply" });
    expect(ev.defaultPrevented).toBe(false);
    esperar(OCIOSO_MS);
    expect(acoes()).toEqual([]);
    tecla({ key: "1", code: "Digit1", altKey: true });
    tecla({ key: "F9", code: "F9" });
    expect(acoes()).toEqual(["pagamento1", "finalizar"]);
  });

  test("campo dentro de uma janela: as teclas continuam sendo da janela", () => {
    montar(true);
    act(() => { campo("campo-da-janela").focus(); });
    tecla({ key: "Escape", code: "Escape" });
    tecla({ key: "1", code: "Digit1", altKey: true });
    expect(acoes()).toEqual([]);
  });
});

describe("o leitor de código com o cursor na busca", () => {
  test("um bipe com * e + no meio chega inteiro e não mexe na quantidade", () => {
    montar();
    act(() => { campo().focus(); });
    for (const ch of "78*91+23456") {
      const code = ch === "*" ? "NumpadMultiply" : ch === "+" ? "NumpadAdd" : "Digit" + ch;
      tecla({ key: ch, code });
      esperar(8);
    }
    tecla({ key: "Enter", code: "Enter" });
    esperar(OCIOSO_MS + CONFIRMA_OCIOSO_MS + 50);
    expect(onScan).toHaveBeenCalledWith("78*91+23456");
    expect(acoes()).toEqual([]);
  });

  test("o leitor manda o * da fileira de cima (Shift+8): o código chega inteiro", () => {
    montar();
    act(() => { campo().focus(); });
    for (const ch of "*7891234*") {
      tecla(ch === "*" ? { key: "*", code: "Digit8", shiftKey: true } : { key: ch, code: "Digit" + ch });
      esperar(8);
    }
    tecla({ key: "Enter", code: "Enter" });
    esperar(OCIOSO_MS + CONFIRMA_OCIOSO_MS + 50);
    expect(onScan).toHaveBeenCalledWith("*7891234*");
    expect(acoes()).toEqual([]);
  });

  test("um bipe que começa com * não abre a quantidade", () => {
    montar();
    act(() => { campo().focus(); });
    for (const ch of "*7891234") {
      tecla({ key: ch, code: ch === "*" ? "NumpadMultiply" : "Digit" + ch });
      esperar(8);
    }
    tecla({ key: "Enter", code: "Enter" });
    esperar(OCIOSO_MS + CONFIRMA_OCIOSO_MS + 50);
    expect(acoes()).toEqual([]);
  });
});
