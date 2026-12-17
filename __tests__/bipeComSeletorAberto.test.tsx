// 17/12/2026: o Enter do leitor não pode "clicar" o botão que ficou com o foco.
// Bipe em sequência de peças com grade: o seletor "Qual variante?" (Modal de
// verdade do react-native-web, com a armadilha de foco) aberto pelo bipe 1 e o
// bipe 2 chegando com ele aberto. DOM de verdade (react-dom).
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t", isDemo: false }),
}));
const VARS: Record<string, any[]> = {
  vestido: [
    { id: "v-p", is_active: true, stock_qty: 5, barcode: "7891234567895", attributes: [{ attribute: "Tamanho", value: "P" }] },
    { id: "v-m", is_active: true, stock_qty: 5, barcode: "7890000000017", attributes: [{ attribute: "Tamanho", value: "M" }] },
  ],
  blusa: [
    { id: "b-p", is_active: true, stock_qty: 5, barcode: "7890000000024", attributes: [{ attribute: "Tamanho", value: "P" }] },
  ],
};
const DONO: Record<string, string> = { "7891234567895": "vestido", "7890000000017": "vestido", "7890000000024": "blusa" };
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn((_c: string, p: string) => Promise.resolve({ variants: VARS[p] || [] })) },
}));

import React, { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { View, Text, Pressable } from "react-native";
import { VariantPickerModal } from "@/components/VariantPickerModal";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";
import { guardarVariacoes } from "@/utils/cacheDeVariacoes";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let agora = 1_000_000;
function evento(tipo: "keydown" | "keyup", key: string) {
  const alvo = document.activeElement || document.body;
  const ev = new KeyboardEvent(tipo, { key, bubbles: true, cancelable: true });
  Object.defineProperty(ev, "timeStamp", { value: agora });
  act(() => { alvo.dispatchEvent(ev); });
}
function bipar(code: string, passoMs = 8) {
  for (const ch of code) { evento("keydown", ch); evento("keyup", ch); agora += passoMs; }
  evento("keydown", "Enter");
  agora += 5;
  evento("keyup", "Enter");
  agora += 600;
  act(() => { jest.advanceTimersByTime(600); });
}

// O mesmo desenho do usePdvState: pendingProduct + pendingBipe, o leitor
// global desligado com o seletor aberto, onScanAgain = handleScan.
const carrinho: string[] = [];
let aberto: string | null = null;
function Caixa() {
  const [pendingProduct, setPendingProduct] = useState<any>(null);
  const [pendingBipe, setPendingBipe] = useState<any>(null);
  aberto = pendingProduct ? pendingProduct.id : null;
  function handleScan(code: string) {
    const id = DONO[code];
    if (!id) return;
    setPendingBipe({ code });
    setPendingProduct({ id, name: id, price: 100 });
  }
  function handleVariantSelected(v: any) {
    if (!pendingProduct) return;
    const p = pendingProduct;
    setPendingProduct(null); setPendingBipe(null);
    carrinho.push(p.id + "__" + v.id);
  }
  useGlobalBarcodeScanner({ onScan: handleScan, enabled: !pendingProduct });
  return (
    <View>
      <Pressable testID="mais" onPress={() => carrinho.push("CLIQUE-NO-MAIS")}><Text>+</Text></Pressable>
      <VariantPickerModal
        visible={!!pendingProduct} product={pendingProduct}
        onSelect={handleVariantSelected}
        onClose={() => { setPendingProduct(null); setPendingBipe(null); }}
        keyboard preselectBarcode={pendingBipe?.code || null} preselectVariantId={null}
        onScanAgain={handleScan}
      />
    </View>
  );
}

let root: Root; let host: HTMLDivElement;
beforeEach(() => {
  jest.useFakeTimers();
  agora = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => agora);
  carrinho.length = 0;
  Object.keys(VARS).forEach(p => guardarVariacoes("empresa-1", p, VARS[p])); // cache quente (p-150)
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => { root.render(<Caixa />); });
});
afterEach(() => { act(() => { root.unmount(); }); host.remove(); jest.useRealTimers(); jest.restoreAllMocks(); });

/** No Chrome o fade do Modal termina (animationend) e a armadilha de foco do
 *  react-native-web liga; o jsdom não anima, então o fim é avisado à mão. */
function fimDaAnimacao() {
  const dlg = document.querySelector('[aria-modal="true"]');
  const anim = dlg && dlg.parentElement && dlg.parentElement.parentElement;
  if (!anim) return;
  const ev = new Event("animationend", { bubbles: true });
  act(() => { anim.dispatchEvent(ev); });
}

function descreveFoco(): string {
  const a: any = document.activeElement;
  if (!a || a === document.body) return "body";
  return (a.getAttribute("role") || a.tagName) + ":" + (a.textContent || "").slice(0, 20);
}

test("onde o foco para quando o seletor abre", () => {
  bipar("7891234567895");
  expect(aberto).toBe("vestido");
  // só relata
  // eslint-disable-next-line no-console
  console.log("FOCO COM O SELETOR ABERTO =", descreveFoco());
});

test("3 peças bipadas em sequência (seletor aberto entre elas): as 3 chegam", () => {
  bipar("7891234567895"); // abre o seletor do vestido, P marcado
  bipar("7890000000017"); // confirma o P e abre com o M marcado
  bipar("7890000000024"); // confirma o M e abre a blusa
  // eslint-disable-next-line no-console
  console.log("CARRINHO =", JSON.stringify(carrinho), "SELETOR =", aberto, "FOCO =", descreveFoco());
  expect(carrinho).toEqual(["vestido__v-p", "vestido__v-m"]);
  expect(aberto).toBe("blusa");
});

test("foco num botão atrás (a pessoa clicou no + antes) e bipes em sequência", () => {
  (host.querySelector('[data-testid="mais"]') as HTMLElement).focus();
  bipar("7891234567895");
  bipar("7890000000017");
  bipar("7890000000024");
  // eslint-disable-next-line no-console
  console.log("CARRINHO =", JSON.stringify(carrinho), "SELETOR =", aberto, "FOCO =", descreveFoco());
  expect(carrinho).toEqual(["vestido__v-p", "vestido__v-m"]);
  expect(aberto).toBe("blusa");
});

describe("como no Chrome: o fade termina e o foco vai para dentro do seletor", () => {
  test("onde o foco para", () => {
    bipar("7891234567895");
    fimDaAnimacao();
    // eslint-disable-next-line no-console
    console.log("FOCO (animacao terminada) =", descreveFoco(), "| dialog =", !!document.querySelector('[role="dialog"]'));
  });

  test("3 peças bipadas em sequência: as 3 chegam", () => {
    bipar("7891234567895"); fimDaAnimacao();
    bipar("7890000000017"); fimDaAnimacao();
    // eslint-disable-next-line no-console
    console.log("DEPOIS DO 2o BIPE: CARRINHO =", JSON.stringify(carrinho), "SELETOR =", aberto, "FOCO =", descreveFoco());
    bipar("7890000000024"); fimDaAnimacao();
    // eslint-disable-next-line no-console
    console.log("DEPOIS DO 3o BIPE: CARRINHO =", JSON.stringify(carrinho), "SELETOR =", aberto, "FOCO =", descreveFoco());
    expect(carrinho).toEqual(["vestido__v-p", "vestido__v-m"]);
    expect(aberto).toBe("blusa");
  });
});
