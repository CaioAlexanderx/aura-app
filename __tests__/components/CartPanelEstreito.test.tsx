// 31/12/2026: em 1024 o + da quantidade saía cortado na borda do carrinho.
// Na coluna estreita quem encolhe é o campo do número; nas outras nada muda.
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t", isDemo: false }) }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({ logoUrl: null, name: "Loja", initial: "L" }) }));

import React from "react";
import { StyleSheet } from "react-native";
import renderer, { act } from "react-test-renderer";
import { CartPanel } from "@/components/screens/pdv/CartPanel";

const ITEM = { productId: "p1", productBaseId: "p1", name: "Tomada dupla", price: 12, qty: 1, listPrice: 12, unit: "un", purchaseUnit: null, purchaseFactor: null };
function campo(extra: any) {
  let t!: renderer.ReactTestRenderer;
  act(() => {
    t = renderer.create(<CartPanel items={[ITEM] as any} subtotal={12} discountAmount={0} total={12} itemCount={1} payMethods={[] as any} activePay="pix" fill
      onPay={jest.fn()} onInc={jest.fn()} onDec={jest.fn()} onRemove={jest.fn()} onClear={jest.fn()} onFinalize={jest.fn()} {...extra} />);
  });
  return StyleSheet.flatten(t.root.findAll((n) => n.props.testID === "carrinho-qty-p1")[0].props.style) as any;
}

test("coluna estreita: o campo do número encolhe", () => { expect(campo({ estreito: true }).flexShrink).toBe(1); });
test("coluna normal: como sempre foi", () => { expect(campo({}).flexShrink).toBeUndefined(); expect(campo({ estreito: false }).flexShrink).toBeUndefined(); });
