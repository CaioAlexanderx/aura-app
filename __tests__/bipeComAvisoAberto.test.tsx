// 17/12/2026: com um aviso aberto por cima do Caixa (reserva, escolha do
// código, troco…) o leitor fica desligado, mas o Enter do fim do bipe chegava
// ao botão focado do aviso: o Pressable do react-native-web trata Enter como
// clique. Com `seguraEnterDesligado`, esse Enter é segurado; Enter digitado à
// mão e campo de texto continuam iguais. DOM de verdade (react-dom + RNW).
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { Pressable, Text, TextInput } from "react-native";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let agora = 1_000_000;
function evento(tipo: "keydown" | "keyup", key: string): KeyboardEvent {
  const alvo = document.activeElement || document.body;
  const ev = new KeyboardEvent(tipo, { key, bubbles: true, cancelable: true });
  Object.defineProperty(ev, "timeStamp", { value: agora });
  act(() => { alvo.dispatchEvent(ev); });
  return ev;
}
/** O leitor USB: cada caractere a `passoMs`, Enter no fim (keydown + keyup). */
function bipar(code: string, passoMs = 8) {
  for (const ch of code) { evento("keydown", ch); evento("keyup", ch); agora += passoMs; }
  evento("keydown", "Enter");
  agora += 5;
  evento("keyup", "Enter");
  agora += 400;
  act(() => { jest.advanceTimersByTime(400); });
}
function enterAMao() {
  agora += 1500;
  evento("keydown", "Enter");
  agora += 80;
  evento("keyup", "Enter");
}

function Aviso(p: { onScan: any; onConfirmar: any; onCampoEnter: any; segura: boolean }) {
  // leitor desligado: há um aviso aberto
  useGlobalBarcodeScanner({ onScan: p.onScan, enabled: false, seguraEnterDesligado: p.segura });
  return (
    <>
      <Pressable testID="aviso-confirmar" onPress={p.onConfirmar}><Text>Vender mesmo assim</Text></Pressable>
      <TextInput testID="aviso-campo" onKeyPress={(e: any) => { if (e.nativeEvent.key === "Enter") p.onCampoEnter(); }} />
    </>
  );
}

let root: Root; let host: HTMLDivElement;
const onScan = jest.fn(); const onConfirmar = jest.fn(); const onCampoEnter = jest.fn();
function montar(segura: boolean) {
  act(() => { root.render(<Aviso onScan={onScan} onConfirmar={onConfirmar} onCampoEnter={onCampoEnter} segura={segura} />); });
}
beforeEach(() => {
  jest.useFakeTimers();
  agora = 1_000_000;
  [onScan, onConfirmar, onCampoEnter].forEach(f => f.mockClear());
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => { root.unmount(); }); host.remove(); jest.useRealTimers(); });

function el(testId: string): HTMLElement {
  const e = host.querySelector('[data-testid="' + testId + '"]') as HTMLElement;
  if (!e) throw new Error("sem " + testId);
  return e;
}

test("controle: sem a guarda, o Enter do bipe aperta o botão focado do aviso", () => {
  montar(false);
  el("aviso-confirmar").focus();
  bipar("7891234567895");
  expect(onConfirmar).toHaveBeenCalledTimes(1);
});

test("com a guarda, bipar com o foco no botão do aviso não aperta nada nem lança o código", () => {
  montar(true);
  el("aviso-confirmar").focus();
  bipar("7891234567895");
  bipar("7890000000017");
  expect(onConfirmar).not.toHaveBeenCalled();
  expect(onScan).not.toHaveBeenCalled();
});

test("com a guarda, Enter digitado à mão no botão continua apertando", () => {
  montar(true);
  el("aviso-confirmar").focus();
  enterAMao();
  expect(onConfirmar).toHaveBeenCalledTimes(1);
});

test("com a guarda, depois de um bipe segurado o Enter à mão ainda aperta", () => {
  montar(true);
  el("aviso-confirmar").focus();
  bipar("7891234567895");
  enterAMao();
  expect(onConfirmar).toHaveBeenCalledTimes(1);
});

test("com a guarda, campo de texto focado recebe o Enter do bipe como sempre", () => {
  montar(true);
  el("aviso-campo").focus();
  bipar("123456");
  expect(onCampoEnter).toHaveBeenCalledTimes(1);
  expect(onConfirmar).not.toHaveBeenCalled();
});
