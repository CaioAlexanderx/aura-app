// Avisar quando chegar, no Caixa (31/12/2026): a entrada no seletor de tamanhos
// abre a folha com a cliente da venda, e a folha aberta segura o leitor.
import React from "react";
import { readFileSync } from "fs";
const { createRoot } = require("react-dom/client");

let mockSeletor: any = null;
let mockFolha: any = null;
let mockAnotar = true;
jest.mock("@/hooks/useAvisarChegada", () => ({ usePodeAvisarChegada: () => ({ ver: mockAnotar, anotar: mockAnotar }) }));
jest.mock("@/components/avisar-chegada/FolhaAvisarChegada", () => ({ FolhaAvisarChegada: (p: any) => { mockFolha = p; return null; } }));
jest.mock("@/components/VariantPickerModal", () => ({ VariantPickerModal: (p: any) => { mockSeletor = p; return null; } }));
jest.mock("@/components/QuickCustomerModal", () => ({ QuickCustomerModal: () => null }));
jest.mock("@/components/screens/pdv/TrocaModal", () => ({ TrocaModal: () => null }));
jest.mock("@/components/screens/pdv/OpenCloseCashModal", () => ({ OpenCloseCashModal: () => null }));
jest.mock("@/components/screens/pdv/CashChangeModal", () => ({ CashChangeModal: () => null }));
jest.mock("@/components/screens/pdv/CreditInstallmentModal", () => ({ CreditInstallmentModal: () => null }));
jest.mock("@/components/screens/pdv/ComandaModals", () => ({ AdicionarAComandaModal: () => null, FecharComandaModal: () => null }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ ComandasAbertasPanel: () => null }));
jest.mock("@/components/screens/pdv/pedido/PedidoModal", () => ({ PedidoModal: () => null }));
jest.mock("@/components/screens/pdv/AvisoDeReserva", () => ({ AvisoDeReserva: () => null }));
jest.mock("@/components/screens/pdv/AvisoDeVencido", () => ({ AvisoDeVencido: () => null }));
jest.mock("@/components/screens/pdv/AvisoDeCondicional", () => ({ AvisoDeCondicional: () => null }));
jest.mock("@/components/screens/pdv/EscolhaDoCodigo", () => ({ EscolhaDoCodigo: () => null }));

import { PdvModals } from "@/components/screens/pdv/PdvModals";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
const fechar = jest.fn();
const avisando = jest.fn();
async function montar(extra: any = {}) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props: any = { companyId: "L1", products: [], pendingProduct: { id: "P1", name: "Calça" }, onClosePendingProduct: fechar, onAvisandoChegada: avisando, customerId: null, customerName: null, ...extra };
  await act(async () => { root.render(<PdvModals {...props} />); });
}
beforeEach(() => { mockSeletor = null; mockFolha = null; mockAnotar = true; fechar.mockClear(); avisando.mockClear(); });
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("abre a folha do produto com a cliente da venda, fecha o seletor e avisa o Caixa", async () => {
  await montar({ customerId: "C1", customerName: "Ana" });
  expect(mockFolha).toBeNull();
  await act(async () => { mockSeletor.onAvisarChegada({ id: "P1" }); });
  expect(fechar).toHaveBeenCalledTimes(1);
  expect(mockFolha).toMatchObject({ companyId: "L1", produtoId: "P1", pessoa: { id: "C1", name: "Ana" } });
  expect(avisando).toHaveBeenLastCalledWith(true);
  await act(async () => { mockFolha.onFechar(); });
  expect(avisando).toHaveBeenLastCalledWith(false);
});

test("sem cliente na venda, a folha abre sem ninguém escolhido", async () => {
  await montar();
  await act(async () => { mockSeletor.onAvisarChegada({ id: "P1" }); });
  expect(mockFolha.pessoa).toBeNull();
});

test("recurso desligado ou sem permissão: o seletor é o de sempre", async () => {
  mockAnotar = false;
  await montar();
  expect(mockSeletor.onAvisarChegada).toBeUndefined();
  expect(mockFolha).toBeNull();
});

test("com a folha aberta, o leitor e os atalhos do Caixa esperam", () => {
  const estado = readFileSync("hooks/usePdvState.ts", "utf8");
  expect(estado.split("const scannerListening =")[1].split("useGlobalBarcodeScanner(")[0]).toContain("!avisandoChegada &&");
  expect(estado.split("const janelaAberta =")[1].split(";")[0]).toContain("avisandoChegada ||");
  expect(readFileSync("app/(tabs)/pdv.tsx", "utf8")).toContain("onAvisandoChegada={st.setAvisandoChegada}");
});
