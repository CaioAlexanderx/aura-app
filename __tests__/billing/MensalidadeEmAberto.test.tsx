// ============================================================
// Mensalidade em aberto no checkout, em Planos e em Plano e conta (08/12/2026)
//
// Prova que:
//  - PENDING que vence hoje diz "Vence hoje"; PENDING futura, "Vence em";
//    OVERDUE, "Venceu em" (datas em dd/mm/aaaa, sem deslize de fuso)
//  - o valor aparece em destaque e o botão "Pagar mensalidade" chama onPay
//  - sem mensalidade (ou sem link), nada aparece
//  - PENDING só aparece com a assinatura fora do ar; OVERDUE sempre
//  - em Configurações: com a assinatura em dia nem consulta a Asaas; fora do
//    ar, o cartão com "Vale para <loja>"
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
var mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));
var mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
var mockBilling: any = { status: jest.fn(), invoices: jest.fn() };
jest.mock("@/services/api", () => ({ get billingApi() { return mockBilling; } }));

import {
  MensalidadeEmAberto, textoDaMensalidade, textoDoVencimento, deveMostrarMensalidade,
  TITULO_MENSALIDADE_EM_ABERTO, BOTAO_PAGAR_MENSALIDADE, NOTA_NAO_ASSINAR_DE_NOVO,
} from "@/components/billing/MensalidadeEmAberto";
import { BlocoMensalidadeEmAberto } from "@/components/screens/configuracoes/casca/mensalidade";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { hojeEmSaoPaulo } from "@/utils/muroDeAssinatura";
import type { BillingInvoice } from "@/services/billingApi";

const HOJE = "2026-12-08";

function fatura(over: Partial<BillingInvoice> = {}): BillingInvoice {
  return {
    id: "pay_1", value: 169, status: "PENDING", due_date: HOJE, payment_date: null,
    billing_type: "PIX", invoice_url: "https://asaas.test/i/pay_1", bank_slip_url: null, ...over,
  };
}

function flattenText(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join("");
  return flattenText(node.children);
}

function render(el: React.ReactElement) {
  let tree: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(el); });
  return tree!;
}
const byTestId = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAllByProps({ testID: id }, { deep: false });
// O Pressable de verdade (a PilulaDeAcao repassa o testID para ele).
const botaoDe = (tree: renderer.ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id && n.props.accessibilityRole === "button" && typeof n.props.onPress === "function")[0];
const textoDe = (tree: renderer.ReactTestRenderer, id: string) => flattenText(byTestId(tree, id)[0].props.children);

describe("MensalidadeEmAberto (render)", () => {
  test("PENDING que vence hoje: valor em destaque e 'Vence hoje'", () => {
    const tree = render(<MensalidadeEmAberto invoice={fatura()} onPay={jest.fn()} hoje={HOJE} />);
    expect(byTestId(tree, "mensalidade-em-aberto")).toHaveLength(1);
    const txt = flattenText(tree.toJSON());
    expect(txt).toContain(TITULO_MENSALIDADE_EM_ABERTO);
    expect(txt).toContain(BOTAO_PAGAR_MENSALIDADE);
    expect(txt).toContain(NOTA_NAO_ASSINAR_DE_NOVO);
    expect(textoDe(tree, "mensalidade-em-aberto-valor")).toBe("R$ 169,00");
    expect(textoDe(tree, "mensalidade-em-aberto-vencimento")).toBe("Vence hoje");
  });

  test("PENDING futura: 'Vence em dd/mm/aaaa'", () => {
    const tree = render(<MensalidadeEmAberto invoice={fatura({ due_date: "2026-12-15", value: 119.9 })} onPay={jest.fn()} hoje={HOJE} />);
    expect(textoDe(tree, "mensalidade-em-aberto-valor")).toBe("R$ 119,90");
    expect(textoDe(tree, "mensalidade-em-aberto-vencimento")).toBe("Vence em 15/12/2026");
  });

  test("OVERDUE: 'Venceu em dd/mm/aaaa', no tom de aviso", () => {
    const tree = render(<MensalidadeEmAberto invoice={fatura({ status: "OVERDUE", due_date: "2026-11-30" })} onPay={jest.fn()} hoje={HOJE} />);
    expect(textoDe(tree, "mensalidade-em-aberto-vencimento")).toBe("Venceu em 30/11/2026");
    const neutro = render(<MensalidadeEmAberto invoice={fatura({ due_date: "2026-12-15" })} onPay={jest.fn()} hoje={HOJE} />);
    const cor = (t: renderer.ReactTestRenderer) => byTestId(t, "mensalidade-em-aberto-vencimento")[0].props.style.color;
    expect(cor(tree)).not.toBe(cor(neutro));
  });

  test("o botão chama onPay e tem 44 px de altura", () => {
    const onPay = jest.fn();
    const tree = render(<MensalidadeEmAberto invoice={fatura()} onPay={onPay} hoje={HOJE} />);
    const botao = botaoDe(tree, "mensalidade-em-aberto-pagar");
    act(() => { botao.props.onPress(); });
    expect(onPay).toHaveBeenCalledTimes(1);
    const estilo = [].concat(botao.props.style).filter(Boolean).reduce((a: any, b: any) => ({ ...a, ...b }), {});
    expect(estilo.minHeight).toBeGreaterThanOrEqual(44);
  });

  test("carregando: botão desligado", () => {
    const tree = render(<MensalidadeEmAberto invoice={fatura()} onPay={jest.fn()} loading hoje={HOJE} />);
    expect(botaoDe(tree, "mensalidade-em-aberto-pagar").props.disabled).toBe(true);
  });

  test("sem mensalidade, ou sem link: nada", () => {
    expect(render(<MensalidadeEmAberto invoice={null} onPay={jest.fn()} />).toJSON()).toBeNull();
    expect(render(<MensalidadeEmAberto invoice={fatura({ invoice_url: null })} onPay={jest.fn()} />).toJSON()).toBeNull();
  });
});

describe("textos e regra", () => {
  test("textoDaMensalidade: valor e vencimento numa linha", () => {
    expect(textoDaMensalidade(fatura(), HOJE)).toBe("R$ 169,00 · vence hoje");
    expect(textoDaMensalidade(fatura({ status: "OVERDUE", due_date: "2026-11-30" }), HOJE)).toBe("R$ 169,00 · venceu em 30/11/2026");
  });

  test("data com hora (ISO) não desliza de dia", () => {
    expect(textoDoVencimento(fatura({ due_date: "2026-12-08T00:00:00Z" }), HOJE)).toBe("vence hoje");
  });

  test("hoje em São Paulo: 01h UTC do dia 9 ainda é dia 8", () => {
    expect(hojeEmSaoPaulo(new Date("2026-12-09T01:00:00Z"))).toBe("2026-12-08");
  });

  test("OVERDUE sempre; PENDING fora do ar, ou boleto/Pix que vence em até 5 dias", () => {
    expect(deveMostrarMensalidade(fatura({ status: "OVERDUE" }), "active", HOJE)).toBe(true);
    expect(deveMostrarMensalidade(fatura({ status: "OVERDUE" }), undefined, HOJE)).toBe(true);
    expect(deveMostrarMensalidade(fatura({ due_date: "2027-01-30" }), "overdue", HOJE)).toBe(true);
    expect(deveMostrarMensalidade(fatura({ due_date: "2027-01-30" }), "inactive", HOJE)).toBe(true);
    // em dia: vence hoje / em 5 dias aparece; em 6 dias não; cartão nunca
    expect(deveMostrarMensalidade(fatura(), "active", HOJE)).toBe(true);
    expect(deveMostrarMensalidade(fatura({ billing_type: "UNDEFINED", due_date: "2026-12-13" }), "active", HOJE)).toBe(true);
    expect(deveMostrarMensalidade(fatura({ due_date: "2026-12-14" }), "active", HOJE)).toBe(false);
    expect(deveMostrarMensalidade(fatura({ billing_type: "CREDIT_CARD" }), "active", HOJE)).toBe(false);
    expect(deveMostrarMensalidade(fatura({ due_date: "2026-12-30" }), "active", "2026-12-28")).toBe(true);
    expect(deveMostrarMensalidade(fatura({ due_date: "2027-01-02" }), "active", "2026-12-28")).toBe(true);
    expect(deveMostrarMensalidade(fatura(), undefined, HOJE)).toBe(false);
    expect(deveMostrarMensalidade(null, "overdue")).toBe(false);
    expect(deveMostrarMensalidade(fatura({ invoice_url: null, status: "OVERDUE" }), "overdue")).toBe(false);
  });
});

describe("Configurações › Plano e conta", () => {
  const espera = () => act(async () => { await new Promise((r) => setTimeout(r, 15)); });
  async function montarBloco() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const valor = { ctx: contextoBase({ plano: "negocio" }), empresasDoDono: [], largura: 1300, modo: "largo" as const, nomeDaLoja: "Loja Teste", rotaAtual: "/configuracoes/conta" };
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<QueryClientProvider client={qc}><CascaProvider valor={valor as any}><BlocoMensalidadeEmAberto /></CascaProvider></QueryClientProvider>);
    });
    await espera(); await espera();
    return tree;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { company: { id: "emp-1" } };
  });

  test("assinatura em dia: nada, e nem consulta as cobranças", async () => {
    mockBilling.status.mockResolvedValue({ billing_status: "active" });
    const tree = await montarBloco();
    expect(tree.toJSON()).toBeNull();
    expect(mockBilling.invoices).not.toHaveBeenCalled();
    tree.unmount();
  });

  test("em atraso: o cartão com 'Vale para <loja>' e o botão abre a cobrança", async () => {
    const abrir = jest.fn();
    const antes = window.open;
    (window as any).open = abrir;
    mockBilling.status.mockResolvedValue({ billing_status: "overdue" });
    mockBilling.invoices.mockResolvedValue({ total: 1, invoices: [fatura({ status: "OVERDUE", due_date: "2026-11-30" })] });
    const tree = await montarBloco();
    expect(byTestId(tree, "mensalidade-em-aberto")).toHaveLength(1);
    expect(flattenText(tree.toJSON())).toContain("Vale para Loja Teste");
    await act(async () => { await byTestId(tree, "mensalidade-em-aberto-pagar")[0].props.onPress(); });
    expect(abrir).toHaveBeenCalledWith("https://asaas.test/i/pay_1", "_blank");
    (window as any).open = antes;
    tree.unmount();
  });

  test("falha nas cobranças: nada, sem aviso de erro", async () => {
    mockBilling.status.mockResolvedValue({ billing_status: "overdue" });
    mockBilling.invoices.mockRejectedValue(new Error("asaas fora"));
    const tree = await montarBloco();
    expect(tree.toJSON()).toBeNull();
    expect(mockToast.error).not.toHaveBeenCalled();
    tree.unmount();
  });
});
