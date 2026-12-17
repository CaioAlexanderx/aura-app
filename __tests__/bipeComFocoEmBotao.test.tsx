// 17/12/2026: o Enter do leitor não pode "clicar" o botão que ficou com o foco.
// Bipe com o foco parado num BOTÃO do carrinho (o "+" / "−" / lixeira que a
// pessoa clicou por último). DOM de verdade (react-dom + react-native-web),
// leitor global de verdade (useGlobalBarcodeScanner), CartPanel de verdade.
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
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { CartPanel, type CartDisplayItem } from "@/components/screens/pdv/CartPanel";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let agora = 1_000_000;
function evento(tipo: "keydown" | "keyup", key: string) {
  const alvo = document.activeElement || document.body;
  const ev = new KeyboardEvent(tipo, { key, bubbles: true, cancelable: true });
  Object.defineProperty(ev, "timeStamp", { value: agora });
  act(() => { alvo.dispatchEvent(ev); });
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

const ITENS: CartDisplayItem[] = [
  { productId: "vestido__p", productBaseId: "vestido", name: "Vestido (Preto · P)", price: 100, qty: 1, listPrice: 100 } as any,
  { productId: "vestido__m", productBaseId: "vestido", name: "Vestido (Preto · M)", price: 100, qty: 1, listPrice: 100 } as any,
];

function Caixa(p: { onScan: (c: string) => void; onInc: any; onDec: any; onRemove: any }) {
  useGlobalBarcodeScanner({ onScan: p.onScan, enabled: true });
  return (
    <CartPanel
      items={ITENS} subtotal={200} discountAmount={0} total={200} itemCount={2}
      payMethods={[{ key: "pix", label: "PIX", icon: "dollar" }] as any} activePay="pix"
      onPay={jest.fn()} onInc={p.onInc} onDec={p.onDec} onRemove={p.onRemove} onClear={jest.fn()} onFinalize={jest.fn()}
      discountType="%" setDiscountType={jest.fn()} discountValue="" setDiscountValue={jest.fn()}
      manualDiscountAmount={0} clearDiscount={jest.fn()}
      onScan={p.onScan}
    />
  );
}

let root: Root; let host: HTMLDivElement;
const onScan = jest.fn(); const onInc = jest.fn(); const onDec = jest.fn(); const onRemove = jest.fn();
beforeEach(() => {
  jest.useFakeTimers();
  agora = 1_000_000;
  [onScan, onInc, onDec, onRemove].forEach(f => f.mockClear());
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => { root.render(<Caixa onScan={onScan} onInc={onInc} onDec={onDec} onRemove={onRemove} />); });
});
afterEach(() => { act(() => { root.unmount(); }); host.remove(); jest.useRealTimers(); });

function botao(testId: string): HTMLElement {
  const el = host.querySelector('[data-testid="' + testId + '"]') as HTMLElement;
  if (!el) throw new Error("sem " + testId);
  return el;
}

test("controle: sem foco em botão, o bipe só lança o código", () => {
  bipar("7891234567895");
  bipar("7890000000017");
  expect(onScan.mock.calls.map(c => c[0])).toEqual(["7891234567895", "7890000000017"]);
  expect(onInc).not.toHaveBeenCalled();
  expect(onDec).not.toHaveBeenCalled();
});

test("o botão '+' é focável (um clique no Chrome deixa o foco nele)", () => {
  const mais = botao("carrinho-inc-vestido__p");
  expect(mais.getAttribute("tabindex")).toBe("0");
  mais.focus();
  expect(document.activeElement).toBe(mais);
});

test("BUG: foco no '+' de um item — cada bipe seguinte soma 1 nesse item", () => {
  botao("carrinho-inc-vestido__p").focus(); // a pessoa clicou no + antes
  bipar("7891234567895");
  bipar("7890000000017");
  bipar("7890000000024");
  // os códigos chegam (pelo silêncio de 120 ms; o Enter não chega ao leitor)
  expect(onScan.mock.calls.map(c => c[0])).toEqual(["7891234567895", "7890000000017", "7890000000024"]);
  // esperado: o bipe não mexe em item que já estava
  expect(onInc).not.toHaveBeenCalled();
});

test("BUG: foco no '−' de um item — cada bipe seguinte tira 1 desse item", () => {
  botao("carrinho-dec-vestido__m").focus();
  bipar("7891234567895");
  bipar("7890000000017");
  expect(onDec).not.toHaveBeenCalled();
});
