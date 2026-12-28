// O Crediário de verdade, com servidor e janelas pesadas trocados por
// marcadores. Importe depois de ./base e antes da tela.
// O Modal do react-native-web usa um portal do react-dom, que o test-renderer não conhece.
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { Modal: ({ visible, children }: any) => (visible === false ? null : children) }));
jest.mock("@/services/api", () => ({ request: jest.fn(async () => ({})) }));
jest.mock("@/services/waApi", () => ({ waApi: { getStatus: async () => null }, WA_CREDIARIO_TEMPLATES: [] }));
jest.mock("@/components/whatsapp/waGuards", () => ({ isWaErrorCode: () => false, mapWaError: jest.fn(), waAutoBlockers: () => ["x"] }));
jest.mock("@/hooks/useModelosDeMensagem", () => ({ useModelosDeMensagem: () => ({ modelos: [] }), salvarSobre: jest.fn() }));
jest.mock("@/stores/valoresOcultos", () => ({ useValoresOcultos: () => ({ m: (v: string) => v, ocultos: false }) }));
jest.mock("@/components/crediario/CriarLancamentoModal", () => ({ CriarLancamentoModal: () => null }));
jest.mock("@/components/crediario/CobrancaPreviewModal", () => ({ CobrancaPreviewModal: () => null }));
jest.mock("@/components/crediario/CreditoLivreTab", () => ({ CreditoLivreTab: () => null }));
jest.mock("@/components/crediario/ClienteCrediarioModal", () => ({ ClienteCrediarioModal: () => null }));
jest.mock("@/components/screens/financeiro/TransactionModal", () => ({ TransactionModal: () => null }));
jest.mock("@/components/screens/clientes/ReceberPagamentoModal", () => ({ ReceberPagamentoModal: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-receber" {...{ dados: p }} />; } }));
jest.mock("@/hooks/useTransactions", () => ({ invalidateFinanceiroQueries: jest.fn() }));
jest.mock("@/hooks/useAcoesDoCalendario", () => ({ useAcoesDoCalendario: () => ({ salvando: false }) }));
export const mockCarteira = { atraso: 0 };
jest.mock("@/services/creditApi", () => ({
  valorAPagarParcela: () => 0,
  creditApi: {
    getDashboard: async () => { if (mockCarteira.atraso) await new Promise((r) => setTimeout(r, mockCarteira.atraso)); return { kpis: {} }; },
    getAging: async () => [],
    getCollectionRules: async () => ({}),
    getCustomerHistory: async () => ({ balance: 340 }),
    listBalances: async () => ({ customers: [{ id: "11111111-1111-4111-8111-111111111111", name: "Ana Exemplo", phone: null, balance: 200, next_due_date: "2099-01-15" }] }),
  },
}));
import React from "react";
export const CrediarioDeTeste = () => { const Tela = require("@/app/(tabs)/crediario").default; return <Tela />; };
