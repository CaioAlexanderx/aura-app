import { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, Platform, ScrollView, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { toast } from "@/components/Toast";
import { INCOME_CATS, EXPENSE_CATS, fmt as fmtReais } from "./types";
import type { Transaction } from "./types";
import { maskCurrency, unmaskNumber } from "@/utils/masks";
import { Icon } from "@/components/Icon";
import { useProducts } from "@/hooks/useProducts";
import { useAuthStore } from "@/stores/auth";
import { pdvApi, companiesApi, employeesApi } from "@/services/api";
// 14/11/2026: rótulo da variante com o nome da cor do Caixa (CP2b).
import { rotuloDaVariante } from "@/utils/nomeDaCor";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { PAYMENTS } from "@/hooks/useCart";
import { CouponInput } from "./CouponInput";
import { RecurrenceSelector } from "./RecurrenceSelector";
import { SaleDetailsSection } from "./SaleDetailsSection";
import { isSaleLinkedTransaction, isCreditReceivableKey } from "@/utils/saleLink";
import { valorDoPatch } from "@/utils/editarLancamento";
import { dataInicialDoLancamento, vencimentoDoPatch } from "@/utils/dataDoLancamento";
import { camposDaSituacao, diferencaPaga, textoDaDiferenca, rotulosDaSituacao, type Situacao } from "@/utils/lancamentoPago";
import { abrirComprovante, anexarComprovante, escolherComprovante, nomeCurto, removerComprovante } from "@/utils/comprovante";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useChaveDaVenda } from "@/hooks/useChaveDaVenda";
import { apareceParaVender, lerVendaSemEstoque, produtoTemEstoque } from "@/utils/vendaSemEstoque";
import { promoDoItem, precoDaVariante } from "@/utils/precoEfetivo";
// 09/11/2026: categorias e subcategorias da loja (Aura-backend, migration 434).
import { useFinanceCategories } from "@/hooks/useFinanceCategories";
import { categoriasDaEscolha, acharPorTexto, selecaoInicial, camposDaCategoria, rotuloDaCategoria } from "@/utils/categoriasFinanceiro";

var isWeb = Platform.OS === "web";

// Detecta se uma transaction veio de uma venda (pra mostrar SaleDetailsSection
// no modo edicao). A regra mora em @/utils/saleLink — ver o comentario de la:
// desde 28/08/2026 ela cobre tambem o "A Receber" do crediario, que e o unico
// lancamento de uma venda 100% fiada.
function isPdvSaleTransaction(tx: Transaction | null | undefined): boolean {
  return isSaleLinkedTransaction(tx as any);
}

// Mapeamento PAYMENTS legacy (do useCart) → keys do backend (validados pela whitelist).
// Backend aceita: pix, cash, credit, debit, voucher, transfer, boleto
// Legacy:        pix, dinheiro, cartao, debito
function paymentLegacyToBackend(legacyKey: string): string {
  switch (legacyKey) {
    case "pix": return "pix";
    case "dinheiro": return "cash";
    case "cartao": return "credit";
    case "debito": return "debit";
    default: return legacyKey;
  }
}
function paymentBackendToLegacy(backendKey: string | null | undefined): string {
  if (!backendKey) return "pix";
  switch (backendKey) {
    case "pix": return "pix";
    case "cash": return "dinheiro";
    case "credit": return "cartao";
    case "debit": return "debito";
    default: return backendKey;
  }
}

function maskDate(v: string): string {
  var d = v.replace(/\D/g, "").slice(0, 8);
  if (d.length >= 5) return d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4);
  if (d.length >= 3) return d.slice(0, 2) + "/" + d.slice(2);
  return d;
}

function dateToISO(br: string): string | null {
  var parts = br.split("/");
  if (parts.length !== 3 || parts[2].length !== 4) return null;
  var day = parseInt(parts[0]); var month = parseInt(parts[1]); var year = parseInt(parts[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2020 || year > 2099) return null;
  return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}

function isoToBR(iso: string): string {
  try {
    var isDueDate = iso.length === 10;
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: isDueDate ? "UTC" : "America/Sao_Paulo" });
  } catch { return todayBR(); }
}

function todayBR(): string {
  return new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
}

function amountToMask(n: number): string {
  return maskCurrency(String(Math.round(n * 100)));
}

var fmtPrice = function(n: number) { return "R$ " + n.toFixed(2).replace(".", ","); };

// Cap de resultados visíveis no dropdown de produto. Antes era 8, o que
// truncava silenciosamente em estoques grandes (cliente Alynne tem 346
// "garrafas" — só 8 apareciam). 50 é finito o suficiente pra renderizar
// rápido e largo o bastante pra cobrir variações de busca normais.
var SALE_PICKER_MAX_RESULTS = 50;

// Normaliza texto pra busca: lowercase + strip de acentos. Mesma lógica
// do PDV (app/(tabs)/pdv.tsx) — manter idêntico.
function normalizeSearch(s: any): string {
  return String(s == null ? "" : s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

// Produto considerado em estoque pra fim de filtro do picker: mesma regra do
// Caixa, em utils/vendaSemEstoque (produto com variantes sempre passa).
var productHasStock = produtoTemEstoque;

type SaleItem = { cartKey: string; productId: string; variantId?: string; name: string; price: number; qty: number };

export function TransactionModal({ visible, onClose, onSave, onSaleCreated, editTransaction, onOrganizarCategorias, valoresIniciais, tipoInicial }: {
  visible: boolean; onClose: () => void;
  onSave: (body: any) => void;
  onSaleCreated?: () => void;
  editTransaction?: Transaction | null;
  /** 28/12/2026 ("Mais opções" do Calendário): lançamento novo que já chega
   *  preenchido e em aberto (a pagar / a receber). */
  valoresIniciais?: { type: "income" | "expense"; description: string; amount: number; due_date: string; category: string; recurrence_type: string } | null;
  /** 28/12/2026 ("Nova despesa" do Painel): lançamento novo que abre já neste
   *  tipo, como se a pessoa tivesse tocado nele. Lido ao montar. */
  tipoInicial?: "income" | "expense" | null;
  /** "Organizar categorias" embaixo da escolha (mockup, seção C). */
  onOrganizarCategorias?: () => void;
}) {
  var isEditing = !!editTransaction;
  var isLinkedToSale = isEditing && isPdvSaleTransaction(editTransaction);
  // Lancamento "A Receber" do crediario: valor e categoria estao amarrados ao
  // carne (credit_installments) e aos relatorios que filtram
  // category ILIKE 'Crediário%A Receber%'. Editar na mao aqui dessincroniza.
  var isCreditReceivable = isEditing && isCreditReceivableKey((editTransaction as any)?.idempotency_key);
  // Lancamento ja pago que a lojista pode corrigir (data do pagamento). Venda
  // do Caixa e crediario tem fluxo proprio.
  var editandoPago = isEditing && editTransaction?.status === "confirmed" && !isLinkedToSale && !isCreditReceivable && !/^credi.rio/i.test(editTransaction?.category || "");
  var [txType, setTxType] = useState<"income" | "expense" | "sale">(tipoInicial || "income");
  var [mode, setMode] = useState<"unit" | "batch">("unit");
  var [amount, setAmount] = useState("");
  // Valor que o lancamento tem AGORA no backend (ver utils/editarLancamento).
  var [baseAmount, setBaseAmount] = useState<number | null>(null);
  // 22/12/2026: lançamento de venda com vale-presente. Tipo, valor, data e
  // forma de pagamento só para leitura (o servidor recusa a mudança).
  var [txComVale, setTxComVale] = useState<string | null>(null);
  var comVale = isEditing && txComVale === editTransaction!.id;
  var [desc, setDesc] = useState("");
  var [category, setCategory] = useState("");
  var [dateStr, setDateStr] = useState(todayBR());
  // A data com que o modal abriu (edição): o due_date só vai no PATCH se mudar.
  var [dataQueAbriu, setDataQueAbriu] = useState("");
  var [batchText, setBatchText] = useState("");
  var [saving, setSaving] = useState(false);
  var isIncome = txType === "income";
  var isSale = txType === "sale";
  var cats = isIncome ? INCOME_CATS : EXPENSE_CATS;

  // 09/11/2026 (mockup, seção C): a grade de botões passa a ser a das
  // categorias da loja; tocar numa categoria abre a linha de subcategorias.
  // Sem a migration 434 no backend, `lista` vem null e a grade é a lista fixa
  // de antes (sem subcategoria e sem "+ nova").
  // O texto (category) continua sendo o nome da categoria-MÃE; a subcategoria
  // vai só no category_id.
  var categorias = useFinanceCategories({ enabled: visible && !isSale });
  var kindDaEscolha: "income" | "expense" = isIncome ? "income" : "expense";
  var opcoes = useMemo(function() {
    return categoriasDaEscolha(categorias.lista, kindDaEscolha, editTransaction?.category_id || null, isEditing ? editTransaction?.category : null);
  }, [categorias.lista, kindDaEscolha, editTransaction, isEditing]);
  var catSelecionada = acharPorTexto(opcoes, category);
  var [subId, setSubId] = useState<string | null>(null);
  var [selecaoAplicada, setSelecaoAplicada] = useState<string | null>(null);
  var [novaCatAberta, setNovaCatAberta] = useState(false);
  var [novaCatNome, setNovaCatNome] = useState("");
  var [novaSubAberta, setNovaSubAberta] = useState(false);
  var [novaSubNome, setNovaSubNome] = useState("");
  var [criandoCategoria, setCriandoCategoria] = useState(false);
  var podeCriarCategoria = !!categorias.lista && !!categorias.companyId;

  // Campos novos editaveis no modo unit/edit (Sessao 23/04)
  // Vendedor disponivel sempre, payment_method tambem. Sao opcionais.
  var [unitPayment, setUnitPayment] = useState<string>("");  // backend key (pix/cash/credit/debit/etc)
  var [unitEmpId, setUnitEmpId] = useState<string | null>(null);
  var [unitEmpName, setUnitEmpName] = useState<string | null>(null);
  var [unitEmpSearch, setUnitEmpSearch] = useState("");
  var [unitEmpOpen, setUnitEmpOpen] = useState(false);

  var { products } = useProducts();
  var { company } = useAuthStore();
  var qc = useQueryClient();
  var [saleSearch, setSaleSearch] = useState("");
  var [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  var [salePayment, setSalePayment] = useState("pix");
  var [saleSaving, setSaleSaving] = useState(false);
  // 18/10/2026 (tq-18): chave de idempotência da venda retroativa. A mesma em
  // toda nova tentativa (timeout e "Registrar" de novo, repetição automática
  // do request()), inclusive fechando e reabrindo o modal; nova depois da
  // venda registrada ou de um 409 IDEMPOTENCY_KEY_REUSED.
  var chaveDaVenda = useChaveDaVenda(company?.id ? "financeiro-venda:" + company.id : null);
  var [variantPending, setVariantPending] = useState<any>(null);
  var [variantOptions, setVariantOptions] = useState<any[]>([]);
  var [variantLoading, setVariantLoading] = useState(false);
  var [saleCoupon, setSaleCoupon] = useState("");
  var [recurrence, setRecurrence] = useState("");
  // 28/09/2026 (valor pago): "Já paguei" ou "Vou pagar" no cadastro; data e
  // valor pagos quando ja pagou (boleto atrasado sai com juros).
  var [situacao, setSituacao] = useState<Situacao>("pago");
  var [pagoEmStr, setPagoEmStr] = useState(todayBR());
  var [pagoEmInicial, setPagoEmInicial] = useState("");
  var [valorPagoStr, setValorPagoStr] = useState("");
  // F3 (29/09/2026): comprovante do lançamento em edição — anexa/troca/remove
  // na hora (não espera o Salvar).
  var [comprovanteNome, setComprovanteNome] = useState<string | null>(null);
  var [comprovanteOcupado, setComprovanteOcupado] = useState(false);
  // Toggle pra mostrar produtos com estoque 0 no picker de venda retroativa.
  // Padrão = false (esconde). Mesmo padrão do Caixa.
  var [showSaleOutOfStock, setShowSaleOutOfStock] = useState(false);
  // 06/10/2026: loja que vende sem estoque vê os zerados direto na busca.
  var { settings: pdvSettings } = usePdvSettings();
  var vendeSemEstoque = lerVendaSemEstoque(pdvSettings);

  var [custSearch, setCustSearch] = useState("");
  var [custId, setCustId] = useState<string | null>(null);
  var [custName, setCustName] = useState<string | null>(null);
  var [custOpen, setCustOpen] = useState(false);
  var [empSearch, setEmpSearch] = useState("");
  var [empId, setEmpId] = useState<string | null>(null);
  var [empName, setEmpName] = useState<string | null>(null);
  var [empOpen, setEmpOpen] = useState(false);

  // Employees query — habilitada quando estiver editando OU em modo Sale OU em modo unit nao-vinculado a venda.
  // Praticamente sempre, ja que o vendedor pode ser opcionalmente preenchido em qualquer caso.
  var employeesEnabled = !!company?.id && (isSale || !isLinkedToSale);
  var { data: custData } = useQuery({ queryKey: ["customers", company?.id], queryFn: function() { return companiesApi.customers(company!.id); }, enabled: !!company?.id && isSale, staleTime: 120_000 });
  var { data: empData } = useQuery({ queryKey: ["employees", company?.id], queryFn: function() { return employeesApi.list(company!.id); }, enabled: employeesEnabled, staleTime: 120_000 });
  var allCustomers: any[] = custData?.customers || custData?.data || [];
  var allEmployees: any[] = empData?.employees || empData?.data || [];
  var filteredCustomers = useMemo(function() { if (!custSearch || custSearch.length < 2) return allCustomers.slice(0, 6); var q = custSearch.toLowerCase(); return allCustomers.filter(function(c: any) { return (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(q); }).slice(0, 8); }, [allCustomers, custSearch]);
  var filteredEmployees = useMemo(function() { if (!empSearch || empSearch.length < 1) return allEmployees.slice(0, 6); var q = empSearch.toLowerCase(); return allEmployees.filter(function(e: any) { return (e.name || e.full_name || "").toLowerCase().includes(q); }).slice(0, 8); }, [allEmployees, empSearch]);
  // Filtro independente pro dropdown unit (modo edit/lancamento de receita)
  var filteredUnitEmployees = useMemo(function() { if (!unitEmpSearch || unitEmpSearch.length < 1) return allEmployees.slice(0, 6); var q = unitEmpSearch.toLowerCase(); return allEmployees.filter(function(e: any) { return (e.name || e.full_name || "").toLowerCase().includes(q); }).slice(0, 8); }, [allEmployees, unitEmpSearch]);

  var saleTotal = saleItems.reduce(function(s, i) { return s + i.price * i.qty; }, 0);

  useEffect(function() {
    if (editTransaction) {
      setTxType(editTransaction.type === "expense" ? "expense" : "income");
      setAmount(amountToMask(editTransaction.amount));
      setBaseAmount(Number(editTransaction.amount));
      setDesc(editTransaction.desc || "");
      setCategory(editTransaction.category || "");
      // 06/11/2026 (Esquina da Make, venda 527): o vencimento chega como
      // meia-noite UTC; converter no fuso de Brasília abria o dia ANTERIOR e o
      // Salvar levava a venda junto. utils/dataDoLancamento.
      var abriu = dataInicialDoLancamento(editTransaction as any);
      if (abriu) setDateStr(abriu);
      setDataQueAbriu(abriu || "");
      setMode("unit");
      // Sessao 23/04: pre-popula payment_method e employee_id se vier da tx
      setUnitPayment((editTransaction as any).payment_method || "");
      setUnitEmpId((editTransaction as any).employee_id || null);
      setUnitEmpName((editTransaction as any).employee_name || null);
      setUnitEmpSearch("");
      var pagoEm = (editTransaction as any).paid_at ? isoToBR((editTransaction as any).paid_at) : "";
      setPagoEmStr(pagoEm); setPagoEmInicial(pagoEm);
      setComprovanteNome((editTransaction as any).receipt_filename || null);
      setUnitEmpOpen(false);
      setSubId(null); setSelecaoAplicada(null);
    }
  }, [editTransaction]);

  useEffect(function() {
    if (!valoresIniciais || editTransaction) return;
    setTxType(valoresIniciais.type);
    setMode("unit");
    setDesc(valoresIniciais.description);
    setAmount(valoresIniciais.amount > 0 ? amountToMask(valoresIniciais.amount) : "");
    setDateStr(valoresIniciais.due_date.split("-").reverse().join("/"));
    setCategory(valoresIniciais.category); setSubId(null);
    setRecurrence(valoresIniciais.recurrence_type || "");
    setSituacao("aberto");
  }, [valoresIniciais, editTransaction]);

  // O aviso chega com a venda carregada: o que foi mexido antes volta ao gravado.
  function aoSaberDoVale(temVale: boolean) {
    setTxComVale(temVale && editTransaction ? editTransaction.id : null);
    if (!temVale || !editTransaction) return;
    setTxType(editTransaction.type === "expense" ? "expense" : "income");
    setAmount(amountToMask(editTransaction.amount));
    setDateStr(dataInicialDoLancamento(editTransaction as any) || todayBR());
    setUnitPayment((editTransaction as any).payment_method || "");
  }

  // Edição: marca a categoria e a subcategoria do lançamento quando as
  // categorias da loja chegam (uma vez por lançamento, para não desfazer a
  // escolha da pessoa num refetch). Texto antigo sem acento ("Servicos")
  // marca a categoria de mesmo nome.
  useEffect(function() {
    if (!editTransaction || !categorias.lista || selecaoAplicada === editTransaction.id) return;
    // Espera o tipo do lançamento entrar no estado (o 1º render abre em Receita).
    if (kindDaEscolha !== (editTransaction.type === "expense" ? "expense" : "income")) return;
    var sel = selecaoInicial(opcoes, editTransaction);
    if (sel.categoria) setCategory(sel.categoria.name);
    setSubId(sel.subId);
    setSelecaoAplicada(editTransaction.id);
  }, [editTransaction, categorias.lista, opcoes, selecaoAplicada, kindDaEscolha]);

  // Corpo da categoria: nome da mãe + category_id (sub, se escolhida). Texto
  // que não casa com nenhuma categoria (ex. "Crediario - A Receber") vai como
  // está, sem id.
  function camposDoLancamento(): { category: string; category_id?: string | null } {
    if (!category) return camposDaCategoria(opcoes[0] || null, null, cats[0]);
    if (!catSelecionada) return { category: category };
    return camposDaCategoria(catSelecionada, subId, category);
  }

  async function criarCategoriaAqui() {
    var nome = novaCatNome.trim();
    if (!nome) { setNovaCatAberta(false); return; }
    setCriandoCategoria(true);
    try {
      var r = await categorias.criar({ kind: kindDaEscolha, name: nome });
      setCategory((r.category && r.category.name) || nome); setSubId(null);
      setNovaCatAberta(false); setNovaCatNome(""); setNovaSubAberta(false);
      toast.success("Categoria criada.");
    } catch (e: any) { toast.error(e?.message || "Não deu para criar a categoria."); }
    finally { setCriandoCategoria(false); }
  }

  async function criarSubAqui() {
    var nome = novaSubNome.trim();
    if (!nome || !catSelecionada || !catSelecionada.id) { setNovaSubAberta(false); return; }
    setCriandoCategoria(true);
    try {
      var r = await categorias.criar({ parent_id: catSelecionada.id, name: nome });
      if (r.category && r.category.id) setSubId(r.category.id);
      setNovaSubAberta(false); setNovaSubNome("");
      toast.success("Subcategoria criada.");
    } catch (e: any) { toast.error(e?.message || "Não deu para criar a subcategoria."); }
    finally { setCriandoCategoria(false); }
  }

  function reset() {
    setAmount(""); setBaseAmount(null); setDesc(""); setCategory(""); setDateStr(todayBR()); setBatchText(""); setMode("unit"); setSaving(false);
    setSubId(null); setSelecaoAplicada(null); setNovaCatAberta(false); setNovaCatNome(""); setNovaSubAberta(false); setNovaSubNome("");
    setSaleSearch(""); setSaleItems([]); setSalePayment("pix"); setVariantPending(null); setVariantOptions([]);
    setCustSearch(""); setCustId(null); setCustName(null); setCustOpen(false);
    setEmpSearch(""); setEmpId(null); setEmpName(null); setEmpOpen(false);
    setSaleCoupon(""); setRecurrence("");
    setSituacao("pago"); setPagoEmStr(todayBR()); setPagoEmInicial(""); setValorPagoStr("");
    setShowSaleOutOfStock(false);
    setUnitPayment(""); setUnitEmpId(null); setUnitEmpName(null); setUnitEmpSearch(""); setUnitEmpOpen(false);
  }

  function parseAmount(masked: string): number { var nums = unmaskNumber(masked); return nums ? parseInt(nums) / 100 : 0; }

  async function handleSaveUnit() {
    var val = parseAmount(amount);
    if (!val || val <= 0) { toast.error("Informe um valor válido"); return; }
    if (!desc.trim()) { toast.error("Informe uma descrição"); return; }
    var dueDate: string | undefined;
    if (dateStr.trim()) { var iso = dateToISO(dateStr); if (!iso) { toast.error("Data inválida. Use DD/MM/AAAA"); return; } dueDate = iso; }

    if (isEditing && company?.id) {
      setSaving(true);
      try {
        // PATCH inclui payment_method e employee_id (campos opcionais, so envia se mudou ou esta presente)
        var patchBody: any = {
          type: txType, description: desc.trim(),
          ...camposDoLancamento(), due_date: vencimentoDoPatch(dateStr, dataQueAbriu, dueDate),
        };
        var patchAmount = valorDoPatch({ digitado: val, base: baseAmount, isCreditReceivable: isCreditReceivable });
        if (patchAmount !== undefined) patchBody.amount = patchAmount;
        // Inclui payment_method/employee se foram preenchidos OU se vieram preenchidos antes
        // (permite limpar enviando string vazia ou null).
        // Backend interpreta string vazia como NULL via ELSE no UPDATE? Nao — mando explicito.
        var prevPay = (editTransaction as any).payment_method;
        var prevEmp = (editTransaction as any).employee_id;
        // 06/11/2026: lançamento da venda do caixa nasce sem forma (null) e o
        // campo abre vazio (""). "" !== null mandava payment_method: null em todo
        // Salvar e apagava a forma da venda. Vazio e null são a mesma coisa.
        if ((unitPayment || null) !== (prevPay || null)) patchBody.payment_method = unitPayment || null;
        if (unitEmpId !== prevEmp) {
          patchBody.employee_id = unitEmpId; // null limpa
          // employee_name vai junto, backend resolve do banco se id != null
          if (unitEmpId && unitEmpName) patchBody.employee_name = unitEmpName;
        }

        // Lancamento pago: corrigir a data do pagamento (o status continua o mesmo).
        if (editandoPago && pagoEmStr.trim() && pagoEmStr !== pagoEmInicial) {
          var pagoIso = dateToISO(pagoEmStr);
          if (!pagoIso) { toast.error("Data do pagamento inválida. Use DD/MM/AAAA"); setSaving(false); return; }
          patchBody.status = "confirmed"; patchBody.paid_at = pagoIso;
        }
        if (comVale) ["type", "amount", "due_date", "payment_method"].forEach(function(campo) { delete patchBody[campo]; });
        await companiesApi.updateTransaction(company.id, editTransaction!.id, patchBody);
        qc.invalidateQueries({ queryKey: ["transactions", company.id] });
        qc.invalidateQueries({ queryKey: ["transactions-prev", company.id] });
        qc.invalidateQueries({ queryKey: ["current-month-expenses", company.id] });
        qc.invalidateQueries({ queryKey: ["dashboard", company.id] });
        qc.invalidateQueries({ queryKey: ["dre", company.id] });
        // 28/09/2026: o Quadro do Financeiro também abre este modal (Editar).
        qc.invalidateQueries({ queryKey: ["transactions-board", company.id] });
        qc.invalidateQueries({ queryKey: ["calendario-financeiro"] });
        // Se vinculado a venda, invalida tambem a sale-detail e listagem
        if (isLinkedToSale) {
          qc.invalidateQueries({ queryKey: ["sales-list", company.id] });
          qc.invalidateQueries({ queryKey: ["sale-detail", company.id] });
          qc.invalidateQueries({ queryKey: ["transaction-sale-details", company.id] });
        }
        toast.success("Lancamento atualizado!");
        reset(); onClose();
      } catch (err: any) { toast.error(err?.message || "Erro ao atualizar"); }
      finally { setSaving(false); }
    } else {
      // Novo lancamento — passa campos opcionais (payment_method e employee_id)
      var newBody: any = {
        type: txType, amount: val, description: desc.trim(),
        ...camposDoLancamento(), due_date: dueDate,
        recurrence_type: recurrence || undefined,
      };
      if (!isSale) {
        var pagoEmIso = situacao === "pago" && pagoEmStr.trim() ? dateToISO(pagoEmStr) : null;
        if (situacao === "pago" && pagoEmStr.trim() && !pagoEmIso) { toast.error("Data do pagamento inválida. Use DD/MM/AAAA"); return; }
        Object.assign(newBody, camposDaSituacao({ situacao: situacao, valor: val, pagoEm: pagoEmIso, valorPago: parseAmount(valorPagoStr) || null }));
      }
      if (unitPayment) newBody.payment_method = unitPayment;
      if (unitEmpId) {
        newBody.employee_id = unitEmpId;
        if (unitEmpName) newBody.employee_name = unitEmpName;
      }
      onSave(newBody);
      reset(); onClose();
    }
  }

  function handleSaveBatch() {
    var lines = batchText.trim().split("\n").filter(function(l) { return l.trim(); });
    if (lines.length === 0) { toast.error("Nenhum lancamento"); return; }
    var count = 0;
    for (var i = 0; i < lines.length; i++) {
      var parts = lines[i].split(";").map(function(s) { return s.trim(); });
      if (parts.length < 2) continue;
      var val = parseFloat(parts[1].replace(/[^0-9.,]/g, "").replace(",", "."));
      if (!val || val <= 0) continue;
      var batchDate: string | undefined;
      if (parts[3]) { var iso = dateToISO(parts[3]); if (iso) batchDate = iso; }
      onSave({ type: txType, amount: val, description: parts[0], category: parts[2] || cats[0], due_date: batchDate });
      count++;
    }
    if (count === 0) { toast.error("Formato inválido. Use: descrição;valor;categoria;data"); return; }
    toast.success(count + " lancamentos adicionados");
    reset(); onClose();
  }

  // Busca de produto pra venda retroativa.
  // Lógica idêntica ao PDV (app/(tabs)/pdv.tsx):
  //   - Mín. 1 caractere
  //   - AND multi-palavra: split por whitespace, todos os termos têm que
  //     aparecer no haystack (ordem livre, não precisa serem contíguos).
  //   - Haystack = nome + barcode + sku + code + categoria + cor + tamanho
  //   - Normalização Unicode (NFD + strip de diacríticos), case-insensitive
  //   - Filtra is_active=false
  //   - Esconde zerados por padrão (toggle "Mostrar zerados" libera);
  //     produtos com variantes sempre passam (estoque está na variante)
  var saleSearchActive = !!saleSearch && saleSearch.trim().length >= 1;
  // Step 1: matches por texto (sem filtro de estoque) — usado pra contar
  // quantos zerados existem na busca atual e mostrar no toggle.
  var saleTextMatches = useMemo(function() {
    if (!saleSearchActive) return [] as any[];
    var terms = normalizeSearch(saleSearch).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [] as any[];
    return products.filter(function(p: any) {
      if (p.is_active === false) return false;
      var haystack = normalizeSearch(
        [p.name, p.barcode, p.sku, p.code, p.category, p.color, p.size]
          .filter(Boolean)
          .join(" ")
      );
      for (var i = 0; i < terms.length; i++) {
        if (!haystack.includes(terms[i])) return false;
      }
      return true;
    });
  }, [products, saleSearch, saleSearchActive]);
  // Com "vender sem estoque" ligado o contador vai a zero de propósito: é ele
  // que mostra o botão "Mostrar produtos zerados", e ali não há o que esconder.
  var saleZeroStockCount = useMemo(function() {
    if (vendeSemEstoque) return 0;
    return saleTextMatches.reduce(function(acc, p) { return acc + (productHasStock(p) ? 0 : 1); }, 0);
  }, [saleTextMatches, vendeSemEstoque]);
  // Step 2: aplica filtro de estoque (se toggle off)
  var saleAllMatches = useMemo(function() {
    return saleTextMatches.filter(function(p) {
      return apareceParaVender(p, { mostrarZerados: showSaleOutOfStock, vendeSemEstoque: vendeSemEstoque });
    });
  }, [saleTextMatches, showSaleOutOfStock, vendeSemEstoque]);
  var saleFiltered = saleAllMatches.slice(0, SALE_PICKER_MAX_RESULTS);
  var saleHiddenCount = Math.max(0, saleAllMatches.length - saleFiltered.length);

  function handleAddSaleProduct(product: any) {
    if (product.has_variants) {
      setVariantPending(product); setVariantLoading(true);
      companiesApi.variants(company!.id, product.id).then(function(res) { setVariantOptions((res.variants || []).filter(function(v: any) { return v.is_active !== false; })); }).catch(function() { setVariantOptions([]); }).finally(function() { setVariantLoading(false); });
    } else {
      // De/Por (p-87): em promoção, o item entra pelo preço da promoção.
      var promo = promoDoItem(product);
      addSaleItem(product.id, null, product.name, promo ? promo.por : product.price); setSaleSearch("");
    }
  }
  function handleSelectVariant(v: any) {
    if (!variantPending) return;
    var attrs = v.attributes || [];
    var label = rotuloDaVariante(v, " · ") || "Variante";
    var price = precoDaVariante(v, variantPending).price;
    addSaleItem(variantPending.id, v.id, variantPending.name + " (" + label + ")", price);
    setVariantPending(null); setVariantOptions([]); setSaleSearch("");
  }
  function addSaleItem(productId: string, variantId: string | null, name: string, price: number) {
    var key = variantId ? productId + "__" + variantId : productId;
    setSaleItems(function(prev) { var existing = prev.find(function(i) { return i.cartKey === key; }); if (existing) return prev.map(function(i) { return i.cartKey === key ? { ...i, qty: i.qty + 1 } : i; }); return [...prev, { cartKey: key, productId: productId, variantId: variantId || undefined, name: name, price: price, qty: 1 }]; });
  }
  function removeSaleItem(key: string) { setSaleItems(function(prev) { return prev.filter(function(i) { return i.cartKey !== key; }); }); }
  function updateSaleQty(key: string, delta: number) { setSaleItems(function(prev) { return prev.map(function(i) { if (i.cartKey !== key) return i; var nq = i.qty + delta; return nq > 0 ? { ...i, qty: nq } : i; }); }); }

  async function handleSaveSale() {
    if (saleItems.length === 0) { toast.error("Adicione pelo menos um produto"); return; }
    var iso = dateToISO(dateStr); if (!iso) { toast.error("Data inválida. Use DD/MM/AAAA"); return; }
    if (!company?.id) return; setSaleSaving(true);
    try {
      await pdvApi.createSale(company.id, { items: saleItems.map(function(i) { return { product_id: i.productId, variant_id: i.variantId || undefined, quantity: i.qty, unit_price: i.price, product_name_snapshot: i.name }; }), payment_method: salePayment, sale_date: iso, customer_id: custId || undefined, employee_id: empId || undefined, coupon_code: saleCoupon || undefined }, { idempotencyKey: chaveDaVenda.atual() });
      chaveDaVenda.concluida();
      toast.success("Venda retroativa registrada!");
      qc.invalidateQueries({ queryKey: ["products", company.id] }); qc.invalidateQueries({ queryKey: ["transactions", company.id] }); qc.invalidateQueries({ queryKey: ["dashboard", company.id] }); qc.invalidateQueries({ queryKey: ["customers", company.id] }); qc.invalidateQueries({ queryKey: ["employees", company.id] });
      onSaleCreated?.(); reset(); onClose();
    } catch (err: any) { chaveDaVenda.aposErro(err); toast.error(err?.message || "Erro ao registrar venda"); } finally { setSaleSaving(false); }
  }

  if (!visible) return null;

  // BUG FIX (23/04): antes havia uma `function FormBody(...)` declarada DENTRO
  // deste componente. A cada keystroke (ex: setAmount) o TransactionModal
  // re-renderizava e criava UMA NOVA referencia da funcao FormBody.
  // React via "tipo de componente diferente" e DESMONTAVA toda a sub-arvore,
  // incluindo o TextInput em foco — perdia foco a cada digito.
  //
  // Solucao: `unitFormContent` e um elemento React (constante, nao componente),
  // criado uma vez abaixo, embrulhado direto no JSX (sem wrapper recriado a
  // cada render).
  //
  // FIX (02/08/2026): o form unitario (modo unit, tanto novo quanto edicao)
  // agora SEMPRE roda dentro de <ScrollView>. Antes so ganhava scroll quando
  // isLinkedToSale/isEditing/isIncome eram verdadeiros (`needsScroll`) — uma
  // despesa NOVA (nao edicao) caia no <View> sem scroll e cortava os campos
  // de baixo (forma de pagamento, vendedor, botao de salvar) sem como rolar
  // ate eles. Receita e Despesa novas tem exatamente os mesmos campos, entao
  // nao fazia sentido uma reservar scroll e a outra nao.

  // Conteudo do form unitario, declarado uma vez como elemento React (constante,
  // nao componente), pra ser embrulhado por <ScrollView> sem causar remount.
  var rotSit = rotulosDaSituacao(txType === "expense" ? "expense" : "income");
  var mostraPago = !isSale && ((!isEditing && situacao === "pago") || editandoPago);
  var original = isEditing ? ((editTransaction as any)?.original_amount ?? null) : null;
  var valorDigitado = parseAmount(amount);
  // Cadastro: diferenca entre o valor pago digitado e o valor. Edicao: entre o
  // valor (ja o pago) e o original do boleto.
  var dif = !isEditing
    ? (mostraPago && valorPagoStr ? diferencaPaga(parseAmount(valorPagoStr), valorDigitado) : null)
    : (editandoPago ? diferencaPaga(valorDigitado, original) : null);
  var difTexto = dif ? (isEditing && original != null ? "Valor original " + fmtReais(original) + " · " : "") + textoDaDiferenca(dif, txType === "expense" ? "expense" : "income", fmtReais) : "";
  var unitFormContent = (
    <>
      {/* SECAO DA VENDA — so quando editando lancamento que veio do PDV (Item 1 Eryca) */}
      {isLinkedToSale && editTransaction && (
        <SaleDetailsSection
          txId={editTransaction.id}
          onClose={function() { reset(); onClose(); }}
          onTxAmountChange={function(v) { setAmount(amountToMask(v)); setBaseAmount(v); }}
          onTemVale={aoSaberDoVale}
        />
      )}

      {/* 28/09/2026 (valor pago): no cadastro, "Já paguei" ou "Vou pagar". */}
      {!isEditing && (
        <View style={s.catGrid}>
          {(["pago", "aberto"] as Situacao[]).map(function(sit) {
            return <Pressable key={sit} onPress={function() { setSituacao(sit); }} style={[s.catBtn, situacao === sit && s.catBtnActive]} testID={"situacao-" + sit}><Text style={[s.catText, situacao === sit && s.catTextActive]}>{rotSit[sit]}</Text></Pressable>;
          })}
        </View>
      )}
      <View style={s.rowFields}>
        <View style={{ flex: 1 }}><Text style={s.label}>{editandoPago && original != null ? rotSit.valor + " (R$)" : "Valor (R$)"}</Text><TextInput testID="tx-valor" style={[s.input, (isCreditReceivable || comVale) && { opacity: 0.6 }]} value={amount} editable={!isCreditReceivable && !comVale} onChangeText={function(v) { setAmount(maskCurrency(v)); }} placeholder="R$ 0,00" placeholderTextColor={Colors.ink3} keyboardType="number-pad" /></View>
        <View style={{ width: 130 }}><Text style={s.label}>{isLinkedToSale ? "Data" : "Vencimento"}</Text><TextInput testID="tx-data" style={[s.input, comVale && { opacity: 0.6 }]} value={dateStr} editable={!comVale} onChangeText={function(v) { setDateStr(maskDate(v)); }} placeholder="DD/MM/AAAA" placeholderTextColor={Colors.ink3} keyboardType="number-pad" maxLength={10} /></View>
      </View>
      {mostraPago && (
        <View style={s.rowFields}>
          {!isEditing && <View style={{ flex: 1 }}><Text style={s.label}>{rotSit.valor} (R$)</Text><TextInput style={s.input} value={valorPagoStr} onChangeText={function(v) { setValorPagoStr(maskCurrency(v)); }} placeholder={amount || "Igual ao valor"} placeholderTextColor={Colors.ink3} keyboardType="number-pad" testID="valor-pago" /></View>}
          <View style={{ width: 130 }}><Text style={s.label}>{rotSit.data}</Text><TextInput style={s.input} value={pagoEmStr} onChangeText={function(v) { setPagoEmStr(maskDate(v)); }} placeholder="DD/MM/AAAA" placeholderTextColor={Colors.ink3} keyboardType="number-pad" maxLength={10} testID="pago-em" /></View>
        </View>
      )}
      {difTexto ? <Text style={[s.label, { color: Colors.amber, marginTop: -4 }]}>{difTexto}</Text> : null}
      {isEditing && !isLinkedToSale && company?.id && editTransaction && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Comprovante</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {comprovanteNome ? (
              <>
                <Text style={{ color: Colors.ink, fontSize: 13 }} numberOfLines={1}>{nomeCurto(comprovanteNome)}</Text>
                <Pressable onPress={function() { abrirComprovante(company!.id, editTransaction!.id).catch(function(e: any) { toast.error(e?.message || "Não deu para abrir o comprovante."); }); }} style={s.catBtn} testID="comprovante-abrir"><Text style={s.catText}>Abrir</Text></Pressable>
              </>
            ) : null}
            <Pressable disabled={comprovanteOcupado} testID="comprovante-anexar" style={[s.catBtn, comprovanteOcupado && { opacity: 0.5 }]}
              onPress={async function() {
                try {
                  var arq = await escolherComprovante();
                  if (!arq) return;
                  setComprovanteOcupado(true);
                  await anexarComprovante(company!.id, editTransaction!.id, arq);
                  setComprovanteNome(arq.filename);
                  qc.invalidateQueries({ queryKey: ["transactions", company!.id] });
                  qc.invalidateQueries({ queryKey: ["transactions-board", company!.id] });
                  toast.success("Comprovante anexado.");
                } catch (e: any) { toast.error(e?.message || "Não deu para anexar o comprovante."); }
                finally { setComprovanteOcupado(false); }
              }}>
              <Text style={s.catText}>{comprovanteNome ? "Trocar" : "Anexar foto ou PDF"}</Text>
            </Pressable>
            {comprovanteNome ? (
              <Pressable disabled={comprovanteOcupado} testID="comprovante-remover" style={[s.catBtn, comprovanteOcupado && { opacity: 0.5 }]}
                onPress={async function() {
                  try {
                    setComprovanteOcupado(true);
                    await removerComprovante(company!.id, editTransaction!.id);
                    setComprovanteNome(null);
                    qc.invalidateQueries({ queryKey: ["transactions", company!.id] });
                    qc.invalidateQueries({ queryKey: ["transactions-board", company!.id] });
                    toast.success("Comprovante removido.");
                  } catch (e: any) { toast.error(e?.message || "Não deu para remover o comprovante."); }
                  finally { setComprovanteOcupado(false); }
                }}>
                <Text style={[s.catText, { color: Colors.red }]}>Remover</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
      <Text style={s.label}>Descrição</Text>
      <TextInput style={s.input} value={desc} onChangeText={setDesc} placeholder="Ex: Venda cliente Maria" placeholderTextColor={Colors.ink3} />
      <Text style={s.label}>Categoria</Text>
      <View style={s.catGrid} testID="tx-categorias">
        {opcoes.map(function(o) {
          var on = catSelecionada === o;
          return (
            <Pressable key={o.id || o.name} testID={"tx-cat-" + o.name}
              onPress={function() { setCategory(o.name); setSubId(null); setNovaSubAberta(false); }}
              style={[s.catBtn, on && s.catBtnActive]} accessibilityState={{ selected: on }}>
              <Text style={[s.catText, on && s.catTextActive]}>{rotuloDaCategoria(o.name)}</Text>
            </Pressable>
          );
        })}
        {podeCriarCategoria && !novaCatAberta && (
          <Pressable testID="tx-nova-categoria" onPress={function() { setNovaCatAberta(true); setNovaCatNome(""); }} style={[s.catBtn, s.catBtnAdd]}>
            <Text style={[s.catText, s.catAddText]}>+ nova categoria</Text>
          </Pressable>
        )}
      </View>
      {novaCatAberta && (
        <View>
          <View style={s.inlineNew}>
            <TextInput testID="tx-nova-categoria-input" style={[s.input, { flex: 1, paddingVertical: 8 }]} value={novaCatNome} onChangeText={setNovaCatNome}
              onSubmitEditing={criarCategoriaAqui} placeholder={isIncome ? "Ex.: Aluguel de espaço" : "Ex.: Veículo"} placeholderTextColor={Colors.ink3} maxLength={60} autoFocus />
            <Pressable testID="tx-nova-categoria-criar" onPress={criarCategoriaAqui} disabled={criandoCategoria} style={[s.inlineBtn, criandoCategoria && { opacity: 0.6 }]}><Text style={s.inlineBtnText}>Criar</Text></Pressable>
            <Pressable onPress={function() { setNovaCatAberta(false); }} style={s.inlineBtnGhost}><Text style={s.catText}>✕</Text></Pressable>
          </View>
          <Text style={s.inlineHint}>A categoria nova fica guardada para os próximos lançamentos.</Text>
        </View>
      )}

      {catSelecionada && catSelecionada.id && (
        <>
          <Text style={s.label}>
            {catSelecionada.subcategories.length > 0 ? "Subcategoria de " + catSelecionada.name : "Subcategoria"}{" "}
            <Text style={s.labelOpcional}>(opcional)</Text>
          </Text>
          <View style={s.catGrid} testID="tx-subcategorias">
            {catSelecionada.subcategories.map(function(sub) {
              var on = subId === sub.id;
              return (
                <Pressable key={sub.id} testID={"tx-sub-" + sub.name} onPress={function() { setSubId(on ? null : sub.id); }}
                  style={[s.catBtn, on && s.catBtnActive]} accessibilityState={{ selected: on }}>
                  <Text style={[s.catText, on && s.catTextActive]}>{sub.name}</Text>
                </Pressable>
              );
            })}
            {podeCriarCategoria && !novaSubAberta && (
              <Pressable testID="tx-nova-sub" onPress={function() { setNovaSubAberta(true); setNovaSubNome(""); }} style={[s.catBtn, s.catBtnAdd]}>
                <Text style={[s.catText, s.catAddText]}>+ nova</Text>
              </Pressable>
            )}
          </View>
          {novaSubAberta && (
            <View>
              <View style={s.inlineNew}>
                <TextInput testID="tx-nova-sub-input" style={[s.input, { flex: 1, paddingVertical: 8 }]} value={novaSubNome} onChangeText={setNovaSubNome}
                  onSubmitEditing={criarSubAqui} placeholder="Ex.: Material de limpeza" placeholderTextColor={Colors.ink3} maxLength={60} autoFocus />
                <Pressable testID="tx-nova-sub-criar" onPress={criarSubAqui} disabled={criandoCategoria} style={[s.inlineBtn, criandoCategoria && { opacity: 0.6 }]}><Text style={s.inlineBtnText}>Criar</Text></Pressable>
                <Pressable onPress={function() { setNovaSubAberta(false); }} style={s.inlineBtnGhost}><Text style={s.catText}>✕</Text></Pressable>
              </View>
              <Text style={s.inlineHint}>A subcategoria nova fica guardada para os próximos lançamentos.</Text>
            </View>
          )}
        </>
      )}
      {onOrganizarCategorias && categorias.lista && (
        <Pressable testID="tx-organizar-categorias" onPress={onOrganizarCategorias} style={{ alignSelf: "flex-start" }} accessibilityRole="link">
          <Text style={s.linkOrganizar}>Organizar categorias</Text>
        </Pressable>
      )}

      {/* Forma de pagamento (Sessao 23/04) — disponivel em todos os modos exceto 'sale'.
          Em editar de venda do PDV (isLinkedToSale): backend sincroniza com sales.payment_method automaticamente. */}
      <Text style={s.label}>Forma de pagamento (opcional)</Text>
      <View style={s.catGrid}>
        {PAYMENTS.map(function(p) {
          var beKey = paymentLegacyToBackend(p.key);
          var active = unitPayment === beKey;
          return (
            <Pressable key={p.key} testID={"tx-forma-" + p.key} disabled={comVale} onPress={function() { setUnitPayment(active ? "" : beKey); }}
              style={[s.catBtn, active && s.catBtnActive, comVale && { opacity: 0.6 }]}>
              <Text style={[s.catText, active && s.catTextActive]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Vendedor(a) (Sessao 23/04) — opcional, busca employees ativos */}
      <View style={{ zIndex: 5 }}>
        <Text style={s.label}>Vendedor(a) (opcional)</Text>
        {unitEmpId ? (
          <View style={s.selectedChip}>
            <Icon name="user_plus" size={12} color={Colors.violet3} />
            <Text style={s.selectedChipText} numberOfLines={1}>{unitEmpName}</Text>
            <Pressable onPress={function() { setUnitEmpId(null); setUnitEmpName(null); setUnitEmpSearch(""); }} style={s.chipRemove}>
              <Text style={s.chipRemoveText}>x</Text>
            </Pressable>
          </View>
        ) : (
          <View>
            <TextInput style={s.input} value={unitEmpSearch}
              onChangeText={function(v) { setUnitEmpSearch(v); setUnitEmpOpen(true); }}
              onFocus={function() { setUnitEmpOpen(true); }}
              placeholder="Buscar vendedor(a)..." placeholderTextColor={Colors.ink3} />
            {unitEmpOpen && filteredUnitEmployees.length > 0 && (
              <View style={s.dropdown}>
                {filteredUnitEmployees.map(function(e: any) {
                  var eName = e.name || e.full_name || "Sem nome";
                  return (
                    <Pressable key={e.id} onPress={function() { setUnitEmpId(e.id); setUnitEmpName(eName); setUnitEmpSearch(""); setUnitEmpOpen(false); }} style={s.dropdownRow}>
                      <Text style={s.srName} numberOfLines={1}>{eName}</Text>
                      {e.role ? <Text style={s.srMeta}>{e.role}</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </View>

      {!isEditing && <RecurrenceSelector value={recurrence} onChange={setRecurrence} labelStyle={s.label} gridStyle={s.catGrid} btnStyle={s.catBtn} btnActiveStyle={s.catBtnActive} textStyle={s.catText} textActiveStyle={s.catTextActive} />}
      {!isEditing && <View style={s.dateHint}><Icon name="info" size={11} color={Colors.ink3} /><Text style={s.dateHintText}>Altere a data para lancar retroativamente. Padrão: hoje.</Text></View>}
      {isLinkedToSale && !comVale && (
        <View style={s.dateHint}>
          <Icon name="info" size={11} color={Colors.violet3} />
          <Text style={[s.dateHintText, { color: Colors.violet3 }]}>
            Mudancas em forma de pagamento e vendedor são sincronizadas com a venda do PDV.
          </Text>
        </View>
      )}
      {isCreditReceivable && (
        <View style={s.dateHint}>
          <Icon name="alert" size={11} color="#fb923c" />
          <Text style={[s.dateHintText, { color: "#fb923c" }]}>
            Este e o "A Receber" do crediário: o valor acompanha as parcelas e as
            devoluções e não é editado aqui. Mexer na categoria tira o lancamento
            dos relatórios de crediário. Pra devolver produto, use a lista de
            mercadorias acima.
          </Text>
        </View>
      )}
      <Pressable onPress={handleSaveUnit} disabled={saving} style={[s.saveBtn, { backgroundColor: isEditing ? Colors.violet : (isIncome ? Colors.green : Colors.red), opacity: saving ? 0.6 : 1 }]}>
        {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.saveBtnText}>{isEditing ? "Salvar alterações" : (isIncome ? "Lancar receita" : "Lancar despesa")}</Text>}
      </Pressable>
    </>
  );

  return (
    <View style={s.overlay}>
      <View style={[s.modal, isSale && { maxWidth: 540 }, isLinkedToSale && { maxWidth: 540 }]}>
        <View style={s.header}>
          <Text style={s.title}>{isEditing ? "Editar lançamento" : "Novo lançamento"}</Text>
          <Pressable onPress={function() { reset(); onClose(); }} style={s.closeBtn}><Text style={s.closeText}>x</Text></Pressable>
        </View>

        <View style={s.toggleRow}>
          <Pressable testID="tx-tipo-receita" disabled={comVale} onPress={function() { setTxType("income"); }} style={[s.toggleBtn, isIncome && { backgroundColor: Colors.greenD, borderColor: Colors.green }, comVale && { opacity: 0.6 }]}><Text style={[s.toggleText, isIncome && { color: Colors.green }]}>Receita</Text></Pressable>
          <Pressable testID="tx-tipo-despesa" disabled={comVale} onPress={function() { setTxType("expense"); }} style={[s.toggleBtn, !isIncome && !isSale && { backgroundColor: Colors.redD, borderColor: Colors.red }, comVale && { opacity: 0.6 }]}><Text style={[s.toggleText, !isIncome && !isSale && { color: Colors.red }]}>Despesa</Text></Pressable>
          {!isEditing && <Pressable onPress={function() { setTxType("sale"); }} style={[s.toggleBtn, isSale && { backgroundColor: Colors.violetD, borderColor: Colors.violet }]}><Text style={[s.toggleText, isSale && { color: Colors.violet3 }]}>Venda</Text></Pressable>}
        </View>

        {!isSale && (
          <>
            {!isEditing && <View style={s.modeRow}>{(["unit", "batch"] as const).map(function(m) { return <Pressable key={m} onPress={function() { setMode(m); }} style={[s.modeBtn, mode === m && s.modeBtnActive]}><Text style={[s.modeText, mode === m && s.modeTextActive]}>{m === "unit" ? "Unitario" : "Lote"}</Text></Pressable>; })}</View>}
            {(mode === "unit" || isEditing) ? (
              <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={s.form}>
                {unitFormContent}
              </ScrollView>
            ) : (
              <View style={s.form}>
                <Text style={s.label}>Lançamentos em lote</Text>
                <Text style={s.hint}>Uma linha por lançamento: descrição;valor;categoria;data (opcional)</Text>
                <TextInput style={[s.input, { minHeight: 120, textAlignVertical: "top" }]} value={batchText} onChangeText={setBatchText} placeholder={"Venda A;150,00;Vendas;10/04/2026\nAluguel;1200,00;Fixas"} placeholderTextColor={Colors.ink3} multiline numberOfLines={6} />
                <Pressable onPress={handleSaveBatch} style={[s.saveBtn, { backgroundColor: isIncome ? Colors.green : Colors.red }]}><Text style={s.saveBtnText}>Lancar em lote</Text></Pressable>
              </View>
            )}
          </>
        )}

        {isSale && !isEditing && (
          <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={s.form}>
            <Text style={s.hint}>Registre uma venda que já aconteceu. O estoque é descontado e o lançamento entra na data informada.</Text>
            <View style={s.rowFields}>
              <View style={{ width: 130 }}><Text style={s.label}>Data da venda</Text><TextInput style={s.input} value={dateStr} onChangeText={function(v) { setDateStr(maskDate(v)); }} placeholder="DD/MM/AAAA" placeholderTextColor={Colors.ink3} keyboardType="number-pad" maxLength={10} /></View>
              <View style={{ flex: 1 }}><Text style={s.label}>Pagamento</Text><View style={{ flexDirection: "row", gap: 4, flexWrap: "wrap" }}>{PAYMENTS.map(function(p) { return <Pressable key={p.key} onPress={function() { setSalePayment(p.key); }} style={[s.catBtn, salePayment === p.key && s.catBtnActive]}><Text style={[s.catText, salePayment === p.key && s.catTextActive]}>{p.label}</Text></Pressable>; })}</View></View>
            </View>
            <View style={{ zIndex: 20 }}><Text style={s.label}>Cliente (opcional)</Text>{custId ? (<View style={s.selectedChip}><Icon name="user" size={12} color={Colors.violet3} /><Text style={s.selectedChipText} numberOfLines={1}>{custName}</Text><Pressable onPress={function() { setCustId(null); setCustName(null); setCustSearch(""); }} style={s.chipRemove}><Text style={s.chipRemoveText}>x</Text></Pressable></View>) : (<View><TextInput style={s.input} value={custSearch} onChangeText={function(v) { setCustSearch(v); setCustOpen(true); }} onFocus={function() { setCustOpen(true); }} placeholder="Buscar cliente..." placeholderTextColor={Colors.ink3} />{custOpen && filteredCustomers.length > 0 && (<View style={s.dropdown}>{filteredCustomers.map(function(c: any) { return (<Pressable key={c.id} onPress={function() { setCustId(c.id); setCustName(c.name); setCustSearch(""); setCustOpen(false); }} style={s.dropdownRow}><Text style={s.srName} numberOfLines={1}>{c.name}</Text>{c.phone ? <Text style={s.srMeta}>{c.phone}</Text> : null}</Pressable>); })}</View>)}</View>)}</View>
            <View style={{ zIndex: 10 }}><Text style={s.label}>Vendedor(a) (opcional)</Text>{empId ? (<View style={s.selectedChip}><Icon name="user" size={12} color={Colors.violet3} /><Text style={s.selectedChipText} numberOfLines={1}>{empName}</Text><Pressable onPress={function() { setEmpId(null); setEmpName(null); setEmpSearch(""); }} style={s.chipRemove}><Text style={s.chipRemoveText}>x</Text></Pressable></View>) : (<View><TextInput style={s.input} value={empSearch} onChangeText={function(v) { setEmpSearch(v); setEmpOpen(true); }} onFocus={function() { setEmpOpen(true); }} placeholder="Buscar vendedor(a)..." placeholderTextColor={Colors.ink3} />{empOpen && filteredEmployees.length > 0 && (<View style={s.dropdown}>{filteredEmployees.map(function(e: any) { var eName = e.name || e.full_name || "Sem nome"; return (<Pressable key={e.id} onPress={function() { setEmpId(e.id); setEmpName(eName); setEmpSearch(""); setEmpOpen(false); }} style={s.dropdownRow}><Text style={s.srName} numberOfLines={1}>{eName}</Text>{e.role ? <Text style={s.srMeta}>{e.role}</Text> : null}</Pressable>); })}</View>)}</View>)}</View>
            <Text style={s.label}>Produto</Text>
            <TextInput style={s.input} value={saleSearch} onChangeText={setSaleSearch} placeholder="Buscar por nome, código de barras ou SKU..." placeholderTextColor={Colors.ink3} />

            {/* Toggle "Mostrar zerados" — só renderiza quando há matches da
                busca atual que estão zerados (caso contrário polui a UI à toa).
                Padrão: esconde zerados. Útil pra venda retroativa de produto
                que zerou justamente por causa dela. */}
            {saleSearchActive && saleZeroStockCount > 0 && (
              <Pressable
                onPress={function() { setShowSaleOutOfStock(function(v) { return !v; }); }}
                style={[stockToggle.btn, showSaleOutOfStock && stockToggle.btnActive]}
              >
                <Text style={[stockToggle.txt, showSaleOutOfStock && stockToggle.txtActive]}>
                  {showSaleOutOfStock
                    ? "Ocultar produtos zerados (" + saleZeroStockCount + ")"
                    : "Mostrar produtos zerados (" + saleZeroStockCount + ")"}
                </Text>
              </Pressable>
            )}

            {saleSearchActive && saleFiltered.length === 0 && !variantPending && (
              <View style={s.searchEmpty}>
                <Text style={s.searchEmptyText}>
                  {!showSaleOutOfStock && saleZeroStockCount > 0
                    ? "Nenhum produto com estoque encontrado. Ative \"Mostrar zerados\" acima."
                    : "Nenhum produto encontrado."}
                </Text>
              </View>
            )}
            {saleFiltered.length > 0 && !variantPending && (
              <View style={s.searchResults}>
                {saleFiltered.map(function(p) {
                  var stockN = parseFloat((p as any).stock ?? (p as any).stock_qty ?? 0) || 0;
                  var isZero = !p.has_variants && stockN <= 0;
                  return (
                    <Pressable key={p.id} onPress={function() { handleAddSaleProduct(p); }} style={s.searchResultRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.srName} numberOfLines={1}>{p.name}</Text>
                        <Text style={[s.srMeta, isZero && { color: Colors.red }]}>
                          {fmtPrice(p.price)} {"·"} {p.stock} un{p.has_variants ? " · Variantes" : ""}{isZero ? " · ZERADO" : ""}
                        </Text>
                      </View>
                      {p.color && /^#/.test(p.color) && <View style={[s.srColor, { backgroundColor: p.color }]} />}
                    </Pressable>
                  );
                })}
                {saleHiddenCount > 0 && (
                  <View style={s.searchTruncatedRow}>
                    <Icon name="info" size={11} color={Colors.ink3} />
                    <Text style={s.searchTruncatedText}>
                      + {saleHiddenCount} outros resultados — refine a busca pra encontrar o item exato.
                    </Text>
                  </View>
                )}
              </View>
            )}
            {variantPending && (<View style={s.variantBlock}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><Text style={s.variantTitle}>Selecione a variante de "{variantPending.name}"</Text><Pressable onPress={function() { setVariantPending(null); setVariantOptions([]); }}><Text style={{ fontSize: 12, color: Colors.red }}>Cancelar</Text></Pressable></View>{variantLoading ? (<ActivityIndicator color={Colors.violet3} />) : variantOptions.length === 0 ? (<Text style={s.hint}>Nenhuma variante encontrada</Text>) : (<View style={{ gap: 6 }}>{variantOptions.map(function(v: any) { var attrs = v.attributes || []; var label = rotuloDaVariante(v, " · ") || v.sku_suffix; var stock = parseInt(v.stock_qty) || 0; var hex = attrs.find(function(a: any) { return /^#/.test(a.value); })?.value; return (<Pressable key={v.id} onPress={function() { handleSelectVariant(v); }} style={s.variantOption}>{hex && <View style={[s.srColor, { backgroundColor: hex, width: 20, height: 20 }]} />}<Text style={s.srName}>{label}</Text><Text style={s.srMeta}>{stock} un</Text></Pressable>); })}</View>)}</View>)}
            {saleItems.length > 0 && (<View style={s.miniCart}><Text style={s.label}>Itens da venda</Text>{saleItems.map(function(item) { return (<View key={item.cartKey} style={s.miniCartRow}><View style={{ flex: 1 }}><Text style={s.srName} numberOfLines={1}>{item.name}</Text><Text style={s.srMeta}>{fmtPrice(item.price)} x {item.qty} = {fmtPrice(item.price * item.qty)}</Text></View><View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Pressable onPress={function() { updateSaleQty(item.cartKey, -1); }} style={s.qtyBtn}><Text style={s.qtyBtnText}>-</Text></Pressable><Text style={s.qtyText}>{item.qty}</Text><Pressable onPress={function() { updateSaleQty(item.cartKey, 1); }} style={s.qtyBtn}><Text style={s.qtyBtnText}>+</Text></Pressable><Pressable onPress={function() { removeSaleItem(item.cartKey); }} style={s.removeBtn}><Text style={s.removeText}>x</Text></Pressable></View></View>); })}<View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border }}><Text style={{ fontSize: 14, fontWeight: "600", color: Colors.ink }}>Total</Text><Text style={{ fontSize: 16, fontWeight: "800", color: Colors.green }}>{fmtPrice(saleTotal)}</Text></View></View>)}
            <CouponInput value={saleCoupon} onChange={setSaleCoupon} labelStyle={s.label} inputStyle={s.input} />
            <Pressable onPress={handleSaveSale} disabled={saleSaving || saleItems.length === 0} style={[s.saveBtn, { backgroundColor: Colors.violet, opacity: saleSaving || saleItems.length === 0 ? 0.5 : 1 }]}>{saleSaving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.saveBtnText}>Registrar venda retroativa</Text>}</Pressable>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

var s = StyleSheet.create({
  overlay: { position: "fixed" as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", zIndex: 100 },
  modal: { backgroundColor: Colors.bg3, borderRadius: 20, padding: 28, maxWidth: 480, width: "90%", borderWidth: 1, borderColor: Colors.border2, maxHeight: "92%" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  title: { fontSize: 20, color: Colors.ink, fontWeight: "700" },
  closeBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center" },
  closeText: { fontSize: 16, color: Colors.ink3, fontWeight: "600" },
  toggleRow: { flexDirection: "row", gap: 6, marginBottom: 16 },
  toggleBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1.5, borderColor: Colors.border, alignItems: "center" },
  toggleText: { fontSize: 13, fontWeight: "600", color: Colors.ink3 },
  modeRow: { flexDirection: "row", gap: 6, marginBottom: 20 },
  modeBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: Colors.bg4 },
  modeBtnActive: { backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.violet },
  modeText: { fontSize: 12, color: Colors.ink3, fontWeight: "500" },
  modeTextActive: { color: Colors.violet3 },
  form: { gap: 12 },
  label: { fontSize: 11, color: Colors.ink3, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.3 },
  hint: { fontSize: 10.5, color: Colors.ink3, fontStyle: "italic", lineHeight: 15 },
  input: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: Colors.ink },
  rowFields: { flexDirection: "row", gap: 10 },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  catBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  catBtnActive: { backgroundColor: Colors.violetD, borderColor: Colors.violet },
  catText: { fontSize: 11, color: Colors.ink3, fontWeight: "500" },
  catTextActive: { color: Colors.violet3, fontWeight: "600" },
  catBtnAdd: { borderStyle: "dashed", borderColor: Colors.violet, backgroundColor: "transparent" },
  catAddText: { color: Colors.violet3, fontWeight: "700" },
  labelOpcional: { textTransform: "none", fontWeight: "500", letterSpacing: 0 },
  inlineNew: { flexDirection: "row", gap: 6, alignItems: "center" },
  inlineBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, backgroundColor: Colors.violet, minHeight: 36, justifyContent: "center" },
  inlineBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  inlineBtnGhost: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 8, backgroundColor: Colors.bg4, minHeight: 36, justifyContent: "center" },
  inlineHint: { fontSize: 11, color: Colors.ink3, marginTop: 6 },
  linkOrganizar: { fontSize: 12.5, color: Colors.violet3, fontWeight: "700" },
  dateHint: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 2 },
  dateHintText: { fontSize: 10, color: Colors.ink3 },
  saveBtn: { borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 4 },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  searchResults: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, maxHeight: 260, overflow: "hidden" },
  searchResultRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  searchEmpty: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 14, alignItems: "center" },
  searchEmptyText: { fontSize: 12, color: Colors.ink3, textAlign: "center" },
  searchTruncatedRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: Colors.violetD },
  searchTruncatedText: { fontSize: 10.5, color: Colors.ink3, flex: 1 },
  srName: { fontSize: 13, color: Colors.ink, fontWeight: "500" },
  srMeta: { fontSize: 10.5, color: Colors.ink3, marginTop: 1 },
  srColor: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: "rgba(0,0,0,0.1)" },
  variantBlock: { backgroundColor: Colors.violetD, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border2 },
  variantTitle: { fontSize: 12, color: Colors.violet3, fontWeight: "700", flex: 1 },
  variantOption: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.bg3, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: Colors.border },
  miniCart: { backgroundColor: Colors.bg4, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border },
  miniCartRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.border },
  qtyBtn: { width: 26, height: 26, borderRadius: 6, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, alignItems: "center", justifyContent: "center" },
  qtyBtnText: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  qtyText: { fontSize: 13, color: Colors.ink, fontWeight: "700", minWidth: 20, textAlign: "center" },
  removeBtn: { width: 24, height: 24, borderRadius: 6, backgroundColor: Colors.redD, alignItems: "center", justifyContent: "center", marginLeft: 4 },
  removeText: { fontSize: 11, color: Colors.red, fontWeight: "700" },
  selectedChip: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.violetD, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: Colors.violet },
  selectedChipText: { flex: 1, fontSize: 13, color: Colors.violet3, fontWeight: "600" },
  chipRemove: { width: 22, height: 22, borderRadius: 6, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center" },
  chipRemoveText: { fontSize: 11, color: Colors.ink3, fontWeight: "700" },
  dropdown: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, marginTop: 4, maxHeight: 180, overflow: "hidden" },
  dropdownRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
});

var stockToggle = StyleSheet.create({
  btn: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(124,58,237,0.06)",
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.25)",
  },
  btnActive: {
    backgroundColor: "rgba(124,58,237,0.18)",
    borderColor: "rgba(124,58,237,0.55)",
  },
  txt: { fontSize: 11, color: Colors.ink3, fontWeight: "600" },
  txtActive: { color: "#a78bfa" },
});

export default TransactionModal;
