// ============================================================
// Ficha do crediário · "Excluir carnê" (09/11/2026)
//
// CarneCard: a ação aparece no fim da linha, em vermelho só no texto, e
//   também no carnê vazio; sem onExcluir, nada.
// TabParcelas (28/12/2026): aberto, quitado e "Compras sem carnê" podem ser
//   excluídos. O toque entrega ao shell { id, nome, falta, deVenda }.
// ExcluirCarneDialog: receber ou excluir permanentemente; nunca uma recusa.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));

import { Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { CarneCard } from "@/components/crediario/ficha/CarneCard";
import { TabParcelas } from "@/components/crediario/ficha/TabParcelas";
import { derivarCarne } from "@/utils/crediarioCarne";
import { ExcluirCarneDialog } from "@/components/crediario/ficha/ExcluirCarneDialog";
import { textosDaExclusao, lerErroDaExclusao } from "@/utils/crediarioExcluirCarne";
import { eventNote } from "@/components/crediario/ficha/eventNote";
import { tituloDoEvento } from "@/utils/crediarioMovimentacao";
import { fmt } from "@/components/crediario/ficha/fichaHelpers";

function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }, { deep: false });

const parcela = (over: Record<string, any> = {}) => ({
  id: "a1", sale_id: null, customer_id: "cli", company_id: "emp",
  installment_number: 1, total_installments: 2, amount_due: 150, amount_paid: 0, covered_amount: 0,
  due_date: "2026-12-10", paid_at: null, status: "pending", pix_link: null, late_fee: 0, late_interest: 0,
  collection_stage: 0, account_id: "c1", is_overdue: false, needs_review: false,
  ...over,
});

const CONTA = {
  id: "c1", name: "Lançamento de 01/11", status: "open", balance: 300, open_count: 2,
  next_due_date: "2026-12-10", overdue: false, period_unit: "month", period_count: 1,
  purchases: [], purchases_total: 300, total_amount: 300, refunded_total: 0, total_count: 2, paid_count: 0,
  paid_installments: [], open_remaining: 300, unscheduled: 0, remaining: 300,
} as any;

const PARCELAS = [parcela(), parcela({ id: "a2", installment_number: 2, due_date: "2027-01-10" })];

function montarCartao(conta: any, parcelas: any[], props: Record<string, any> = {}) {
  const all = {
    carne: derivarCarne(conta, parcelas),
    onReceber: jest.fn(), onImprimir: jest.fn(), onRenegociar: jest.fn(), onCobrar: jest.fn(),
    renderParcela: (p: any) => <Text key={p.id}>{`[parcela ${p.installment_number}]`}</Text>,
    ...props,
  };
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<CarneCard {...(all as any)} />); });
  return { t, props: all };
}

describe("CarneCard — Excluir carnê", () => {
  it("F4: é o último item do ⋯ do carnê, com texto vermelho, e chama onExcluir", () => {
    const onExcluir = jest.fn();
    const { t } = montarCartao(CONTA, PARCELAS, { onExcluir });
    expect(porId(t, "carne-c1-excluir")).toHaveLength(0);
    act(() => { porId(t, "carne-c1-mais")[0].props.onPress(); });
    const botao = porId(t, "carne-c1-excluir");
    expect(botao).toHaveLength(1);

    // Último item do menu.
    const rotulos = porId(t, "carne-c1-menu")[0]
      .findAll((n: any) => n.props && n.props.accessibilityRole === "button" && typeof n.props.accessibilityLabel === "string", { deep: false })
      .map((n: any) => n.props.accessibilityLabel);
    expect(rotulos[rotulos.length - 1]).toBe("Excluir este carnê");

    const rotulo = botao[0].findAllByType(Text)[0];
    expect(StyleSheet.flatten(rotulo.props.style).color).toBe(Colors.red);

    act(() => { botao[0].props.onPress(); });
    expect(onExcluir).toHaveBeenCalledTimes(1);
  });

  it("sem onExcluir não há botão", () => {
    const { t } = montarCartao(CONTA, PARCELAS);
    act(() => { porId(t, "carne-c1-mais")[0].props.onPress(); });
    expect(porId(t, "carne-c1-excluir")).toHaveLength(0);
    expect(texto(t.toJSON())).not.toContain("Excluir este carnê");
  });

  it("carnê vazio (sem as outras ações) também pode ser excluído", () => {
    const vazio = { ...CONTA, balance: 0, open_count: 0, total_count: 0, total_amount: 0, purchases_total: 0, open_remaining: 0, remaining: 0 };
    const { t } = montarCartao(vazio, [], { onExcluir: jest.fn() });
    act(() => { porId(t, "carne-c1-mais")[0].props.onPress(); });
    expect(porId(t, "carne-c1-excluir")).toHaveLength(1);
  });
});

describe("TabParcelas — Excluir carnê", () => {
  function montarAba(over: Record<string, any> = {}) {
    const props = {
      accounts: [
        CONTA,
        { id: null, name: "Conta geral", status: "open", balance: 50, remaining: 50, total_count: 0, paid_count: 0, purchases: [], overdue: false, open_count: 0, next_due_date: null, period_unit: "month", period_count: 1 },
      ],
      openInst: PARCELAS,
      instByAccount: new Map(),
      useCarneLayout: true,
      handleCreateAccount: jest.fn(), showNewAccount: false, setShowNewAccount: jest.fn(),
      newAccountName: "", setNewAccountName: jest.fn(), creatingAccount: false,
      expandedAccountId: undefined as any, setExpandedAccountId: jest.fn(),
      handleEditDueDateOpen: jest.fn(), onRenegociar: jest.fn(), openInstallmentPix: jest.fn(),
      onImprimir: jest.fn(), prefill: jest.fn(), openBalance: 350,
      onExcluirCarne: jest.fn(),
      companyId: "emp", customerId: "cli", phone: null, onCobrar: undefined, name: "Cliente Fixture",
      ...over,
    };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<TabParcelas {...(props as any)} />); });
    return { t, props };
  }

  it("o toque leva ao shell id, nome e quanto falta", () => {
    const { t, props } = montarAba();
    act(() => { porId(t, "carne-c1-mais")[0].props.onPress(); });
    act(() => { porId(t, "carne-c1-excluir")[0].props.onPress(); });
    expect(props.onExcluirCarne).toHaveBeenCalledWith({ id: "c1", nome: "Lançamento de 01/11", falta: 300, deVenda: false, temPagamento: false });
  });

  it("carnê com compra do Caixa avisa que é de venda", () => {
    const { t, props } = montarAba({ accounts: [{ ...CONTA, purchases: [{ description: "Vestido", amount: 300, manual: false }] }] });
    act(() => { porId(t, "carne-c1-mais")[0].props.onPress(); });
    act(() => { porId(t, "carne-c1-excluir")[0].props.onPress(); });
    expect(props.onExcluirCarne).toHaveBeenCalledWith(expect.objectContaining({ deVenda: true }));
  });

  it("as compras sem carnê também podem ser excluídas", () => {
    const { t, props } = montarAba();
    act(() => { porId(t, "carne-general-mais")[0].props.onPress(); });
    act(() => { porId(t, "carne-general-excluir")[0].props.onPress(); });
    expect(props.onExcluirCarne).toHaveBeenCalledWith(expect.objectContaining({ id: null, falta: 50 }));
  });

  it("carnê quitado também", () => {
    const quitado = { ...CONTA, balance: 0, open_count: 0, paid_count: 2, open_remaining: 0, remaining: 0, next_due_date: null };
    const { t, props } = montarAba({ accounts: [quitado], openInst: [] });
    act(() => { porId(t, "carnes-quitados-toggle")[0].props.onPress(); });
    act(() => { porId(t, "carne-c1-excluir")[0].props.onPress(); });
    expect(props.onExcluirCarne).toHaveBeenCalledWith(expect.objectContaining({ id: "c1", falta: 0 }));
  });

  it("carnê que não está aberto não tem o botão", () => {
    const { t } = montarAba({ accounts: [{ ...CONTA, status: "closed" }] });
    const mais = porId(t, "carne-c1-mais");
    if (mais.length) act(() => { mais[0].props.onPress(); });
    expect(porId(t, "carne-c1-excluir")).toHaveLength(0);
  });
});

describe("ExcluirCarneDialog", () => {
  const CARNE = { id: "c1", nome: "Compra de 19/10", falta: 170 };
  function montar(carne: any, props: Record<string, any> = {}) {
    const all = { carne, excluindo: false, fmt, onReceber: jest.fn(), onExcluir: jest.fn(), onCancelar: jest.fn(), ...props };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<ExcluirCarneDialog {...(all as any)} />); });
    return { t, props: all };
  }

  it("com valor em aberto: receber ou excluir permanentemente", () => {
    const { t, props } = montar(CARNE);
    const tela = texto(t.toJSON());
    expect(tela).toContain('Excluir o carnê "Compra de 19/10"?');
    expect(tela).toContain("Registrar recebimento");
    expect(tela).toContain("Excluir permanentemente");
    expect(tela).toContain("Os R$ 170,00 deixam de ser cobrados e não dá para desfazer.");
    expect(tela).not.toContain("O que já foi pago");
    act(() => { porId(t, "excluir-carne-receber")[0].props.onPress(); });
    expect(props.onReceber).toHaveBeenCalledTimes(1);
    act(() => { porId(t, "excluir-carne-excluir")[0].props.onPress(); });
    expect(props.onExcluir).toHaveBeenCalledTimes(1);
  });

  it("de venda: diz que a venda e o estoque não mudam", () => {
    expect(textosDaExclusao({ ...CARNE, deVenda: true }, fmt).apoioExcluir).toContain("A venda e o estoque não mudam.");
    expect(textosDaExclusao(CARNE, fmt).apoioExcluir).not.toContain("estoque");
  });

  it("com pagamento: diz que ele continua registrado; R$ 1,00 fica no singular", () => {
    expect(textosDaExclusao({ ...CARNE, temPagamento: true }, fmt).apoioExcluir).toContain("O que já foi pago continua em Movimentações.");
    const um = textosDaExclusao({ ...CARNE, falta: 1 }, fmt);
    expect(um.texto).toBe("Ainda falta R$ 1,00 neste carnê.");
    expect(um.apoioExcluir).toBe("O valor de R$ 1,00 deixa de ser cobrado e não dá para desfazer.");
  });

  it("quitado: só confirma, sem receber", () => {
    const { t } = montar({ ...CARNE, falta: 0 });
    expect(porId(t, "excluir-carne-receber")).toHaveLength(0);
    expect(texto(t.toJSON())).toContain("Ele sai da ficha.");
  });

  it("excluindo: nada responde a um segundo toque", () => {
    const { t } = montar(CARNE, { excluindo: true });
    for (const id of ["receber", "excluir", "cancelar"]) {
      expect(porId(t, `excluir-carne-${id}`)[0].props.disabled).toBe(true);
    }
  });
});

describe("utils", () => {
  it("já excluído e juntado: recarregar; o resto: mensagem gentil", () => {
    expect(lerErroDaExclusao({ data: { code: "CARNE_JA_EXCLUIDO" } }).tipo).toBe("sumiu");
    expect(lerErroDaExclusao({ data: { code: "CARNE_JUNTADO" } }).tipo).toBe("sumiu");
    expect(lerErroDaExclusao({ data: { code: "SEM_ACESSO_AO_CREDIARIO" } }).mensagem).toContain("Seu acesso não inclui o Crediário.");
    expect(lerErroDaExclusao(new Error("rede"))).toEqual({ tipo: "erro", mensagem: "Não foi possível excluir o carnê. Tente novamente." });
  });

  it("em Movimentações a baixa se chama Carnê excluído", () => {
    expect(tituloDoEvento({ type: "refund", meta: { source: "exclusao_carne" } })).toBe("Carnê excluído");
    expect(tituloDoEvento({ type: "refund", meta: { source: "refund" } })).toBe("Devolveu itens");
    const baixa = (meta: any) => eventNote({ type: "refund", meta: { source: "exclusao_carne", ...meta } });
    expect(baixa({ notes: "Compra de 19/10", by_name: "Vendedora Fixture" })).toBe("Compra de 19/10 · por Vendedora Fixture");
    // Servidor antigo ou autor desconhecido: só o carnê.
    expect(baixa({ notes: "Compra de 19/10" })).toBe("Compra de 19/10");
  });
});
