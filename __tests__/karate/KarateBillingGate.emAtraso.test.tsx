// 28/12/2026: federação em atraso. O servidor não cria outra assinatura
// (409 COBRANCA_EM_ATRASO) e o Pix que a tela mostra é o da cobrança em aberto.
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
var mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));
jest.mock("@/components/karate/PixQRCode", () => ({ PixQRCode: "PixQRCode" }));
jest.mock("@/components/karate/KarateButton", () => ({ KarateButton: "KarateButton" }));
var mockBilling: any = { karateGate: jest.fn(), subscribe: jest.fn(), generatePix: jest.fn(), tokenize: jest.fn() };
jest.mock("@/services/billingApi", () => ({ get billingApi() { return mockBilling; } }));

import { KarateBillingGate } from "@/components/karate/KarateBillingGate";

const recusa = Object.assign(new Error("A mensalidade está em aberto."), {
  data: { code: "COBRANCA_EM_ATRASO", open_charge: { id: "p2", value: 169, due_date: "2026-12-10", billing_type: "PIX", invoice_url: "https://asaas.test/i/p2" } },
});
async function gerarPix() {
  let tree: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<KarateBillingGate federationId="fed" />); });
  await act(async () => { await tree!.root.findByType("KarateButton" as any).props.onPress(); });
  return tree!;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBilling.karateGate.mockResolvedValue({ state: "blocked", amount: 169, billing_status: "overdue", due_date: "2026-12-10", has_subscription: true });
  mockBilling.subscribe.mockRejectedValue(recusa);
});

test("mostra o Pix da cobrança em aberto", async () => {
  mockBilling.generatePix.mockResolvedValue({ copy_paste: "pix-da-aberta", qr_code: "img" });
  const tree = await gerarPix();
  expect(mockBilling.generatePix).toHaveBeenCalledWith("fed", "p2");
  expect(tree.root.findByType("PixQRCode" as any).props.payload).toBe("pix-da-aberta");
  expect(mockToast.error).not.toHaveBeenCalled();
});

test("sem Pix na cobrança: abre a fatura", async () => {
  const antes = window.open;
  (window as any).open = jest.fn();
  mockBilling.generatePix.mockRejectedValue(new Error("sem pix"));
  const tree = await gerarPix();
  expect(mockToast.info).toHaveBeenCalledWith("A mensalidade está em aberto.");
  expect(window.open).toHaveBeenCalledWith("https://asaas.test/i/p2", "_blank");
  // A aba pode ter sido bloqueada: o botão na tela abre de novo.
  const abrir = tree.root.findAllByType("KarateButton" as any).find((b) => b.props.label === "Abrir a fatura")!;
  await act(async () => { abrir.props.onPress(); });
  expect(window.open).toHaveBeenCalledTimes(2);
  (window as any).open = antes;
});

test("outra recusa segue como antes: o aviso de erro", async () => {
  mockBilling.subscribe.mockRejectedValue(new Error("caiu"));
  await gerarPix();
  expect(mockToast.error).toHaveBeenCalledWith("caiu");
});
