import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, TextInput, Image, Linking, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/Button";
import { ResponsiveSheet, SHEET_NARROW_BP } from "@/components/ResponsiveSheet";
import { toast } from "@/components/Toast";
import { useSaleDetail, useCancelSale, useEmitNfce, useReemitTrocaFiscal } from "@/hooks/useSales";
import { request, BASE_URL } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { openPrintWindow } from "@/services/printWindow";
import { cupomComVale } from "@/utils/valeTrocaCupom";
import { comWaQr } from "@/utils/waQrPapeis";
import { DevolucaoModal } from "@/components/crediario/DevolucaoModal";
import { router } from "expo-router";
import { ROTA_TROCA_PDV, rotuloDevolvido, mensagemCancelamento, avisoRetornosAtivos } from "@/utils/devolucaoOuTroca";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { readMatconSettings } from "@/constants/matcon";
import { matconApi } from "@/services/matconApi";
import { textoDoErro } from "@/components/matcon/erroMatcon";
import { EditarVendaModal } from "./EditarVendaModal";
// 20/11/2026 (hotfix): "Editar produtos" volta ao detalhe da venda.
import { EditarProdutosDaVenda } from "./EditarProdutosDaVenda";
import { NfseDaOrigem } from "@/components/nfse/NfseDaOrigem";
import { nfcePulada, textoServicosForaDaNfce, TEXTO_NFCE_SO_SERVICO } from "@/utils/nfseAutomatica";
// 14/11/2026 (NF-e 55, CP4): "Emitir NF-e" ao lado do "Emitir NFC-e".
import { Nfe55Wizard } from "@/components/nfe55/Nfe55Wizard";
import { abrirDanfe, baixarXml } from "@/components/nfe55/nfe55Acoes";
import { nfe55Api } from "@/services/nfe55Api";
import { AcoesDeEventosNfe } from "@/components/nfe55/EventosNfe";
// 17/11/2026: "Trocar por NF-e" na venda com NFC-e autorizada.
import { TrocarPorNfe } from "@/components/nfe55/TrocarPorNfe";
import {
  brl, fmtDataHora, rotuloDaForma, normalizarMetodo, rotuloDaEdicao, mascararTelefone, mesDaVenda, diaEmSaoPaulo,
} from "./editarVendaUtils";
// 17/11/2026 (b-troca-prazo-nfce): a nota no cancelar venda.
import { prazoDaNota } from "@/utils/prazoNfce";
import { TEXTOS_PRAZO_NFCE } from "@/constants/textosPrazoNfce";
// 09/12/2026 (lucro por venda): casca sólida da linguagem vidro e Produtos com receita, custo e lucro.
import { C, superficie, tx, estiloMeta, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { linhaDoValor, textoDoDesconto } from "@/utils/lucroDaVenda";
import { dataHoraSP } from "@/utils/planilhaDeVendas";
import { ProdutosComLucro } from "./ProdutosComLucro";
import { NomeDoProduto } from "@/components/historico-produto/Encaixes";
import { useLinkDoHistorico } from "@/components/historico-produto/useHistoricoDoProduto";
import { periodoDaVenda, rotaDaVenda } from "@/components/historico-produto/links";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { NotaPendente, type PreenchidoAgora } from "@/components/nfe55/NotaPendente";
import type { SaleDetailsItem } from "@/services/salesApi";
import { semCadastroNaNota } from "@/utils/linhaAvulsaNaNota";
import { GuardarDoDetalhe } from "@/components/vendidos/ConviteDeGuardar";
import { SEM_DESCRICAO } from "@/utils/vendaSemCadastro";
import { esperaNcm, semNcmDoErro, TEXTOS_NOTA_PENDENTE, type NcmAvulso } from "@/utils/notaSemNcm";
import { COR_CANC, COR_TROCA, FUNDO_AVISO, FUNDO_CANC, FUNDO_TROCA, Pilula } from "./vendasVidro";

// 22/12/2026 (vale-presente): a 2ª via do papel, o saldo e a trava do cancelar.
import { ValesDaVenda } from "./ValesDaVenda";
import { imprimirPapelDoVale } from "@/services/imprimirVale";
import { ROTULO_VALE_VENDIDO, TEXTOS_DO_VALE_DEPOIS, formasDaVendaNaNota, valeJaUsado, valesVendidos, vendaSoDeVale } from "@/utils/valePresentePapel";

// ============================================================
// AURA. — Modal de detalhes da venda (Item 3 Eryca)
//
// MULTICNPJ Onda 2.4 (03/05/2026): aceita prop `companyId` opcional (a
// empresa dona da venda no consolidado). Tudo daqui — detalhe, cancelar,
// editar, nota — vai para essa empresa.
//
// 02/06/2026 — Troca segmentada (Levou / Devolveu / Diferença / Pagamentos /
// Conciliação no Financeiro); "Cancelar troca" reverte tudo (Aura-backend#138).
// 02/06/2026 (b/c) — Seção "Nota fiscal" (detail.fiscal + /nfce/config).
// DESIGN-38 B5/B4 (11/06/2026) — Recibo (cupom /print/receipt/:saleId) e
// Devolver (DevolucaoModal) na venda no crediário.
// 13/06/2026 — 2ª via térmica da NFC-e autorizada (fetch com Bearer).
// 22-23/09/2026 (Matcon M1) — selo "saldo a entregar" e "Criar entrega".
//
// 09/11/2026 — redesenho com "Editar venda" (mockup aprovado pelo Caio):
//   - ResponsiveSheet (bottom sheet abaixo de 500 px) com cabeçalho fixo,
//     conteúdo que rola e rodapé fixo com Button;
//   - "Editar venda" é a ação principal (EditarVendaModal: forma de
//     pagamento, vendedor(a) e cliente, Aura-backend#972). O caminho
//     "Editar lançamento" a partir da venda saiu: ele editava o lançamento
//     do Financeiro e deixava o caixa com a forma antiga;
//   - "Cancelar venda" vira texto vermelho à esquerda, longe da principal;
//   - formas da venda em pílulas (dividida, entrada + crediário);
//   - "Editada em dd/mm por Fulano" (detail.last_edit);
//   - sem cor fixa: o laranja #fb923c e o #fbbf24 viraram C.warn;
//   - ícones de verdade: fechar é Icon x; recibo, nota e 2ª via têm ícone
//     próprio (antes tudo era "info").
//
// 17/11/2026 (b-troca-prazo-nfce) — cancelar venda com nota autorizada:
//   - dentro do prazo da UF (30 min na NFC-e de SP, AP, RJ e MG; 24 h na
//     NF-e): a confirmação oferece "Cancelar a nota junto" (marcado, a
//     lojista pode desmarcar). O backend cancela na SEFAZ depois de cancelar
//     a venda e conta o resultado em result.nota;
//   - fora do prazo: aviso gentil com o caminho (devolução no Caixa, que
//     emite a NF-e de devolução). Cancelar só a venda continua liberado.
//   Textos novos em constants/textosPrazoNfce.ts.
//
// 17/11/2026 — "Trocar por NF-e" (card aprovado pelo Caio): abaixo da NFC-e
// autorizada da venda comum, dentro do prazo de cancelamento, cancela a
// NFC-e (com confirmação) e abre o assistente da NF-e da mesma venda, na
// loja da venda. Fora do prazo, uma explicação gentil. Ver TrocarPorNfe.tsx.
//
// 20/11/2026 (hotfix, relato do dono) — "Editar produtos": o redesenho de
// 09/11 tirou o único caminho para remover ou adicionar produto numa venda
// feita. Volta como ação secundária, só com a lista de produtos do
// Financeiro (SaleDetailsSection), sem o TransactionModal (que mexia na
// forma do lançamento). Ver EditarProdutosDaVenda.tsx.
//   Consolidado: a lista de produtos, a devolução e o catálogo do "Adicionar
//   produto" usam a empresa ATIVA (auth). Venda de outra empresa fica sem o
//   botão — mesma regra do antigo "Editar lancamento", que sumia no
//   consolidado. Venda da empresa ativa mostra normalmente.
//
// 09/12/2026 — LUCRO POR VENDA (Detalhe.dc.html, mockup aprovado): casca
// sólida da linguagem vidro (raio 26), cabeçalho com a meta "Venda nº X ·
// data", o valor grande e a linha de pagamento/subtotal/desconto; Cliente e
// Vendedor(a) em cartões "dry"; Produtos vira a tabela Produto | Receita |
// Custo | Lucro com "Lucro da venda", o desconto dividido, "sem custo" com
// "Cadastrar custo" e o aviso âmbar (ProdutosComLucro). Só para quem vê
// custo e com o lucro vindo do servidor (?lucro=1); sem isso, Produtos fica
// como antes, na casca nova. Nota fiscal, pagamentos, troca, crediário e
// botões: mesma estrutura e comportamento, cores pelos tokens C.
// ============================================================

const FISCAL_STATUS_LABELS: Record<string, string> = {
  autorizada: "Autorizada",
  rejeitada: "Rejeitada",
  processando: "Processando",
  pendente: "Pendente",
  falha: "Falha",
  cancelada: "Cancelada",
  erro: "Erro",
};

function fiscalStatusLabel(st: string) {
  return FISCAL_STATUS_LABELS[(st || "").toLowerCase()] || st || "—";
}

type Pilula = { method: string; amount: number; installments?: number };

export function SaleDetailModal({
  visible, saleId, onClose,
  companyId, companyName,
}: {
  visible: boolean;
  saleId: string | null;
  onClose: () => void;
  companyId?: string;
  companyName?: string;
}) {
  useCfgBase();
  const { width } = useWindowDimensions();
  const estreito = width < SHEET_NARROW_BP;
  const saleDetail = useSaleDetail(visible ? saleId : null, companyId);
  const { detail, isLoading, error } = saleDetail;
  const podeVerCusto = !!(saleDetail as any).podeVerCusto;
  const { cancelSale, isCancelling } = useCancelSale(companyId);
  const { emitNfce, isEmitting } = useEmitNfce(companyId);
  const { reemitTrocaFiscal, isReemitting } = useReemitTrocaFiscal(companyId);
  const avulsosRef = useRef<{ saleId: string; lista: NcmAvulso[] } | null>(null);
  const { company, consolidatedView } = useAuthStore();
  const effectiveCompanyId = companyId || company?.id;
  // 28/12/2026: o nome do produto abre o histórico dele, com esta venda destacada.
  const linkHistorico = useLinkDoHistorico(effectiveCompanyId, visible ? (detail?.items || []).find((i) => i.product_id)?.product_id : null);
  const historicoDe = (produto: string | null): string | null => (linkHistorico && produto && saleId
    ? linkHistorico({ produto, venda: saleId, periodo: periodoDaVenda(detail?.sale?.created_at, hojeEmSaoPaulo()) }) : null);
  // 22/09/2026 (Matcon M1): selo "saldo a entregar" — só com o toggle ligado.
  const { settings: pdvSettings } = usePdvSettings();
  // 12/11/2026: o vale-troca da 2ª via segue a loja QUE VENDEU (no consolidado
  // pode ser outra): ligado/desligado e prazo em dias. Mesma loja = mesma query.
  const { settings: pdvDaLojaDaVenda } = usePdvSettings(effectiveCompanyId);
  const matcon = readMatconSettings(pdvSettings);
  const [criandoEntrega, setCriandoEntrega] = useState(false);
  const [entregaCriadaDe, setEntregaCriadaDe] = useState<string | null>(null);

  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  // 30/12/2026: a ordem desta troca ou devolução já foi cobrada em outra venda.
  const [outraVenda, setOutraVenda] = useState<{ de: string; texto: string; rota: string } | null>(null);
  // 17/11/2026: "Cancelar a nota junto" (só aparece dentro do prazo).
  const [cancelarNotaJunto, setCancelarNotaJunto] = useState(true);
  const [editando, setEditando] = useState(false);
  const [editandoProdutos, setEditandoProdutos] = useState(false);
  const [printingReceipt, setPrintingReceipt] = useState(false);
  const [showDevolucao, setShowDevolucao] = useState(false);
  const [print2via, setPrint2via] = useState(false);
  const [nfeAberta, setNfeAberta] = useState(false);
  const [enviandoNfe, setEnviandoNfe] = useState(false);

  // 02/06/2026 (c): config fiscal (lazy) — so quando o detalhe abriu.
  const { data: nfceCfg } = useQuery({
    queryKey: ["nfce-config", effectiveCompanyId],
    queryFn: function() {
      if (!effectiveCompanyId) throw new Error("no company");
      return request("/companies/" + effectiveCompanyId + "/nfce/config", { retry: 1 });
    },
    enabled: !!effectiveCompanyId && !!detail,
    staleTime: 300_000,
    retry: 1,
  });

  if (!visible) return null;

  async function handleConfirmCancel() {
    if (!saleId) return;
    try {
      const result = await cancelSale({
        saleId: saleId, reason: cancelReason.trim(),
        cancelarNota: !!(prazoDaNotaDaVenda && prazoDaNotaDaVenda.dentro && cancelarNotaJunto),
      });
      // 16/09/2026: devolução cancelada é desfeita no backend (#718).
      toast.success(mensagemCancelamento(result as any));
      // 17/11/2026: o que aconteceu com a nota (texto vem do backend).
      const nota = (result as any)?.nota;
      if (nota && nota.mensagem) {
        if (nota.situacao === "cancelada") toast.success(nota.mensagem);
        else if (nota.situacao === "nao_cancelada") toast.error(nota.mensagem);
        else toast.info(nota.mensagem);
      }
      const warns = (result as any)?.fiscal_warnings;
      if ((result as any)?.type === "troca" && Array.isArray(warns) && warns.length) {
        toast.error("Atenção fiscal: " + warns[0]);
      }
      setConfirmCancel(false);
      setCancelReason("");
      onClose();
    } catch (err: any) {
      const d = err?.data;
      // Só há o que abrir quando a venda é de uma loja que esta tela alcança.
      const alcanca = d?.company_id && (d.company_id === company?.id || consolidatedView);
      if (d?.code === "OS_COBRADA_DE_NOVO" && d.sale_id && alcanca) {
        setOutraVenda({ de: saleId, texto: d.error, rota: rotaDaVenda(d.sale_id, d.company_id) });
        return;
      }
      toast.error(d?.error || err?.message || "Erro ao cancelar venda");
    }
  }

  function openFiscalLink(em: any) {
    const url = (em && (em.pdf_url || em.url_consulta)) || null;
    if (url) { try { Linking.openURL(url); } catch (_) {} }
  }

  // NCM dos itens digitados, por venda: vale em toda tentativa desta nota.
  async function handleEmitFiscal(preenchido?: PreenchidoAgora) {
    if (!saleId || !sale) return;
    const antes = avulsosRef.current && avulsosRef.current.saleId === saleId ? avulsosRef.current.lista : [];
    const avulsos = antes.concat(preenchido ? preenchido.avulsos : []);
    avulsosRef.current = { saleId: saleId, lista: avulsos };
    const ncmSalvo = preenchido && preenchido.salvos ? " " + TEXTOS_NOTA_PENDENTE.salvo(preenchido.salvos) : "";
    try {
      if (isTroca) {
        const r = await reemitTrocaFiscal({ trocaSaleId: saleId, ncmAvulsos: avulsos });
        const po = (r && r.fiscal && r.fiscal.per_origin) || [];
        const okAny = po.some(function(p: any) { return (p.status || "").toLowerCase().indexOf("autoriz") >= 0; });
        const errAny = po.find(function(p: any) { return p.error || (p.status || "").toLowerCase().indexOf("rejeit") >= 0; });
        if (okAny) toast.success("NF-e de devolução reprocessada com sucesso." + ncmSalvo);
        else if (errAny) toast.error("Reprocessada com pendência: " + (errAny.error || fiscalStatusLabel(errAny.status || "")));
        else toast.success((r && r.message) || "Reprocessamento disparado.");
      } else {
        const body = {
          sale_id: saleId,
          tipo: "nfce" as const,
          payment_method: sale.payment_method || "dinheiro",
          // 22/12/2026: o vale-presente tem forma própria na nota; sem as formas
          // da venda, a parte dele sairia como outro pagamento.
          ...formasDaVendaNaNota(vales, detail?.payments),
          items: items.map(function(it) {
            return {
              product_id: it.product_id,
              product_name: it.product_name,
              quantity: it.quantity,
              unit_price: it.unit_price,
              discount: it.discount,
              ...semCadastroNaNota({ sem_cadastro: it.sem_cadastro, item_id: it.id, product_name: it.product_name }),
            };
          }),
          // 13/11/2026: o desconto da venda (cupom + manual). O backend lê a
          // venda gravada e rateia nos itens; este campo é só conferência.
          ...(Number(sale.discount_amount) > 0 ? { discount_amount: Number(sale.discount_amount) } : {}),
          ...(avulsos.length ? { ncm_avulsos: avulsos } : {}),
        };
        const r = await emitNfce({ body: body });
        const st = (r && r.nfce && r.nfce.status) || "";
        // 10/11/2026 (Aura-backend#983): venda só de serviço volta 200 sem
        // nota — não é sucesso de NFC-e (a nota de serviço sai separada).
        if (nfcePulada(r)) toast.info(TEXTO_NFCE_SO_SERVICO);
        else if (st === "rejeitada") toast.error("NFC-e rejeitada: " + ((r && r.motivo) || "ver detalhe"));
        else if (r && r.idempotent) toast.success("Esta venda já tinha NFC-e emitida.");
        else toast.success("NFC-e emitida com sucesso." + (textoServicosForaDaNfce(r) ? " " + textoServicosForaDaNfce(r) : "") + ncmSalvo);
      }
    } catch (err: any) {
      // 22/12/2026: a nota espera o NCM. Não é erro: o aviso fica na venda.
      if (semNcmDoErro(err)) { toast.info(err.message); if (saleDetail.refetch) saleDetail.refetch(); return; }
      toast.error(err?.data?.error || err?.message || "Erro ao emitir nota fiscal");
    }
  }

  // Cupom da venda via /print/receipt/:saleId/preview (fetch com Bearer).
  async function handlePrintReceipt() {
    if (!saleId || !effectiveCompanyId) {
      toast.error("Cupom indisponível para esta venda");
      return;
    }
    if (typeof window === "undefined") return;
    setPrintingReceipt(true);
    const token = useAuthStore.getState().token;
    const url = comWaQr(BASE_URL + "/companies/" + effectiveCompanyId + "/print/receipt/" + saleId + "/preview");
    try {
      const outcome = await openPrintWindow(async () => {
        const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
        if (!resp.ok) return { ok: false as const, error: "Não deu para carregar o cupom (" + resp.status + ")." };
        // 12/11/2026: 2ª via leva o vale-troca enquanto o prazo da venda vale —
        // dia da venda original + prazo da loja que vendeu (nunca hoje + N).
        // 22/12/2026: a venda só de vale-presente não leva o QR de troca.
        const cupom = await resp.text();
        const html = soVale ? cupom : cupomComVale(cupom, {
          companyId: effectiveCompanyId, saleId, vendaEm: (sale as any)?.created_at, config: pdvDaLojaDaVenda,
        });
        return { ok: true as const, html };
      }, undefined, { tipoNoDesktop: "cupom" }); // ap-24a: direto no app para PC
      if (outcome === "blocked") toast.error("Permita pop-ups para imprimir o cupom.");
    } finally {
      setPrintingReceipt(false);
    }
  }

  // 14/11/2026 (NF-e 55, CP4): envio unitário ao e-mail do destinatário.
  async function handleEnviarNfe(emissaoId: string) {
    if (!effectiveCompanyId || enviandoNfe) return;
    setEnviandoNfe(true);
    try {
      const r = await nfe55Api.enviarEmail(effectiveCompanyId, emissaoId);
      toast.success("NF-e enviada para " + r.para);
    } catch (e: any) {
      toast.error((e && e.data && e.data.error) || (e && e.message) || "Não deu para enviar agora.");
    } finally {
      setEnviandoNfe(false);
    }
  }

  async function handlePrint2Via(nfceId: string, formato?: "a4") {
    if (!effectiveCompanyId || !nfceId) { toast.error("Nota indisponível"); return; }
    if (typeof window === "undefined") return;
    setPrint2via(true);
    const token = useAuthStore.getState().token;
    const url = BASE_URL + "/companies/" + effectiveCompanyId + "/nfce/" + nfceId + "/danfe-termica" + (formato === "a4" ? "?formato=a4" : "");
    try {
      const outcome = await openPrintWindow(async () => {
        const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
        if (!resp.ok) return { ok: false as const, error: "Não foi possível gerar a 2ª via (" + resp.status + ")." };
        return { ok: true as const, html: await resp.text() };
      // ap-24a/ap-24c: no app para PC a 2ª via vai direto, a bobina para a
      // impressora de cupom e a A4 (@page A4, margem 12 mm) para a de A4.
      }, undefined, { tipoNoDesktop: formato === "a4" ? "a4" : "cupom" });
      if (outcome === "blocked") toast.error("Permita pop-ups para imprimir a 2ª via.");
    } finally {
      setPrint2via(false);
    }
  }

  const sale = detail?.sale;
  const isCancelled = sale?.status === "cancelled";

  async function handleCriarEntrega() {
    if (!sale || !effectiveCompanyId || criandoEntrega) return;
    setCriandoEntrega(true);
    try {
      await matconApi.createDelivery(effectiveCompanyId, { sale_id: sale.id });
      setEntregaCriadaDe(sale.id);
      toast.success("Entrega criada. Ela aparece em Entregas, em Separando.");
    } catch (e: any) {
      toast.error(textoDoErro(e, "Não consegui criar a entrega agora. Tente de novo daqui a pouco."));
    } finally {
      setCriandoEntrega(false);
    }
  }
  const items = detail?.items || [];
  // 30/12/2026: o vendido sem cadastro vira produto daqui mesmo, na loja da venda.
  const guardarDe = (it: SaleDetailsItem) => (it.sem_cadastro && sale && !isCancelled ? (
    <GuardarDoDetalhe companyId={effectiveCompanyId} saleId={sale.id} item={{
      id: it.id, product_id: it.product_id, sem_cadastro: true, nome: it.product_name === SEM_DESCRICAO ? null : it.product_name,
      preco: Number(it.unit_price) || 0, em: String((sale as any).created_at || ""),
    }} />
  ) : null);
  const customer = detail?.customer;
  const seller = detail?.seller;

  const isTroca = (sale?.type as string) === "troca";
  const troca = detail?.troca || null;
  const isDevolucao = (sale?.type as string) === "devolucao";
  const devolucao = detail?.devolucao || null;
  // 22/12/2026: vale-presente. A venda só de vale não tem produto, nota nem
  // edição; total_amount é 0 e o que entrou vem em vale_presente.
  const vales = detail?.vale_presente || null;
  const soVale = !!sale && vendaSoDeVale({ tipo: sale.type, vales, produtos: items.length });
  const temValeVendido = valesVendidos(vales).length > 0;
  const temVale = !!vales;
  const valeTrava = valeJaUsado(vales);
  const valeVendidoTotal = ((vales && vales.vendidos) || []).reduce(function(a, v) { return a + (Number(v.valor_inicial) || 0); }, 0);
  const valorDoTitulo = soVale ? valeVendidoTotal : (sale ? sale.total_amount : 0);
  const pagamentosDoVale = (vales && vales.pagamentos) || [];
  const comprador = customer?.name || (vales && vales.comprador && vales.comprador.name) || null;
  const avisoRetornos = !isCancelled ? avisoRetornosAtivos(detail?.returns) : null;

  // Formas em pílulas. Backend antigo (sem detail.payments): a forma única.
  const pilulas: Pilula[] = soVale
    ? pagamentosDoVale
    : (detail?.payments && detail.payments.length)
    ? detail.payments
    : (sale ? [{ method: sale.payment_method || "", amount: sale.total_amount }] : []);
  const temCrediario = pilulas.some(function(p) { return normalizarMetodo(p.method) === "crediario"; }) ||
    (sale?.payment_method || "").toLowerCase() === "crediario";
  const comEntrada = temCrediario && pilulas.length > 1;
  function textoDaPilula(p: Pilula) {
    const cred = normalizarMetodo(p.method) === "crediario";
    const nome = cred ? "Crediário" + (p.installments && p.installments > 1 ? " " + p.installments + "x" : "") : rotuloDaForma(p.method);
    return (comEntrada && !cred ? "Entrada " : "") + nome + " · " + brl(p.amount);
  }

  // 14/11/2026: a 2ª via do cupom não fiscal vale para toda venda (antes só
  // aparecia no crediário e a lojista não tinha como reimprimir uma venda
  // comum). Troca e devolução ficam de fora: o cupom de venda mostraria o
  // valor do produto novo como se fosse uma venda.
  const showReceiptBtn = !isCancelled && !isTroca && !isDevolucao && !!saleId;
  const showRefundBtn = !isCancelled && temCrediario && !isTroca && items.length > 0;
  // 22/12/2026: venda com vale-presente não se edita (o servidor recusa).
  const podeEditar = !!sale && !isCancelled && !isTroca && !isDevolucao && !temVale;
  // 20/11/2026 (hotfix): produtos se editam pelo lançamento da venda, na
  // empresa ativa (ver cabeçalho). Sem lançamento ou de outra empresa: sem botão.
  const vendaDaEmpresaAtiva = !companyId || companyId === company?.id;
  const podeEditarProdutos = podeEditar && !!sale?.transaction_id && vendaDaEmpresaAtiva;

  // 02/06/2026 (b): estado fiscal — emissão relevante por tipo de venda.
  const fiscalList = detail?.fiscal || [];
  // 14/11/2026 (NF-e 55, CP4): a venda comum mostra a nota de produtos que
  // tiver — NFC-e ou NF-e de venda (uma só por venda, backend #1017).
  const relTipos = isTroca ? ["nfe", "nfe_devolucao"] : ["nfce", "nfe"];
  const relevantFiscal = fiscalList.filter(function(f) { return relTipos.indexOf(f.tipo) >= 0; });
  const authorizedEmission = relevantFiscal.find(function(f) { return f.status === "autorizada"; }) || null;
  const latestFiscal = relevantFiscal.length ? relevantFiscal[0] : null;
  const nfeDeVenda = !isTroca && !!authorizedEmission && authorizedEmission.tipo === "nfe";
  const fiscalDocLabel = isTroca ? "NF-e de devolução" : (authorizedEmission && authorizedEmission.tipo === "nfe" ? "NF-e" : "NFC-e");
  const fiscalBusy = isEmitting || isReemitting;
  const fiscalEnabled = !!((nfceCfg as any)?.config?.is_active);
  // Com a emissão desligada na loja o bloco do NCM não emitiria: fica só o aviso.
  const podeResolverNcm = esperaNcm(latestFiscal) && (fiscalEnabled || nfceCfg === undefined);
  const fiscalAmbiente = (nfceCfg as any)?.config?.ambiente || null;
  const fiscalHomolog = fiscalEnabled && fiscalAmbiente === "homologacao";
  // 17/11/2026: nota autorizada da venda comum e o prazo dela para cancelar.
  const notaDaVendaComum = !isTroca && !isDevolucao && !isCancelled ? authorizedEmission : null;
  const prazoDaNotaDaVenda = notaDaVendaComum ? prazoDaNota(notaDaVendaComum as any) : null;

  const titulo = isTroca ? (sale?.sale_number ? "Troca nº " + sale.sale_number : "Detalhes da troca")
    : isDevolucao ? (sale?.sale_number ? "Devolução nº " + sale.sale_number : "Detalhes da devolução")
    : (sale?.sale_number ? "Venda nº " + sale.sale_number : "Detalhes da venda");
  // Meta do quadro: "Venda nº 140 · 09/12/2026, 11:25" (+ a loja no consolidado).
  const subtitulo = sale ? dataHoraSP(sale.created_at).replace(" ", ", ") + (companyName ? " · " + companyName : "") : "";
  const meta = titulo + (subtitulo ? " · " + subtitulo : "");
  // Linha do valor: forma única no texto; dividida, entrada + crediário ou cupom em pílulas embaixo.
  const formaNaLinha = sale && pilulas.length <= 1 && !temCrediario ? rotuloDaForma(pilulas[0] ? pilulas[0].method : sale.payment_method) : "";
  const linhaValor = sale ? linhaDoValor(formaNaLinha, sale.total_amount, sale.discount_amount) : "";
  const linhaDoVale = !soVale && temValeVendido ? ROTULO_VALE_VENDIDO + " " + brl(valeVendidoTotal) : "";
  const pilulasEmbaixo = !!sale && (pilulas.length > 1 || temCrediario || !!sale.coupon_code);
  // Produtos com lucro: quem vê custo, o lucro da venda e de cada item vindos do servidor.
  const lucroDaVenda = podeVerCusto && detail && detail.lucro && (detail.lucro.situacao === "ok" || detail.lucro.situacao === "parcial" || detail.lucro.situacao === "sem_custo")
    && items.length > 0 && items.every(function(it) { return !!it.lucro; }) ? detail.lucro : null;
  const textoDesconto = lucroDaVenda ? textoDoDesconto(sale?.discount_amount) : null;
  const editada = rotuloDaEdicao(detail?.last_edit || null);
  const telefone = mascararTelefone(customer?.phone || null);
  const cancelLabel = isTroca ? "Cancelar troca" : isDevolucao ? "Desfazer devolução" : "Cancelar venda";

  // 09/12/2026 (quadro do lucro por venda): as ações secundárias viram
  // pílulas neutras do vidro (.pill), menores; "Editar venda" segue como o
  // único botão sólido do detalhe e "Cancelar venda" ganha contorno vermelho.
  const secundarios: React.ReactNode[] = [];
  // 22/12/2026: na venda com vale-presente, 44 px de toque no celular.
  const toque = estreito && temValeVendido ? { minHeight: 44 } : undefined;
  if (podeEditarProdutos) secundarios.push(
    <Pilula key="produtos" peq testID="venda-editar-produtos" onPress={function() { setEditandoProdutos(true); }}>Editar produtos</Pilula>
  );
  if (showReceiptBtn) secundarios.push(
    <Pilula key="recibo" peq estilo={toque} testID="venda-imprimir-cupom" disabled={printingReceipt} onPress={handlePrintReceipt}>{printingReceipt ? "Imprimindo…" : "Imprimir cupom"}</Pilula>
  );
  if (temValeVendido && !isCancelled) secundarios.push(
    <Pilula key="vale" peq estilo={toque} testID="venda-imprimir-vale" onPress={function() {
      if (saleId && effectiveCompanyId) void imprimirPapelDoVale(effectiveCompanyId, saleId, useAuthStore.getState().token);
    }}>{TEXTOS_DO_VALE_DEPOIS.imprimir}</Pilula>
  );
  if (showRefundBtn) secundarios.push(<Pilula key="devolver" peq onPress={function() { setShowDevolucao(true); }}>Devolver</Pilula>);
  if (showRefundBtn) secundarios.push(
    <Pilula key="trocar" peq testID="venda-trocar" onPress={function() { onClose(); router.push(ROTA_TROCA_PDV as any); }}>Trocar</Pilula>
  );
  if (matcon.matcon_enabled && sale && !isCancelled && !isTroca && !isDevolucao && !soVale && sale.has_pending_delivery !== true) {
    secundarios.push(entregaCriadaDe === sale.id ? (
      <Pilula key="ver-entregas" peq testID="venda-ver-entregas" onPress={function() { onClose(); router.push("/matcon/entregas" as any); }}>Ver entregas</Pilula>
    ) : (
      <Pilula key="criar-entrega" peq testID="venda-criar-entrega" disabled={criandoEntrega} onPress={handleCriarEntrega}>{criandoEntrega ? "Criando…" : "Criar entrega"}</Pilula>
    ));
  }

  return (
    <ResponsiveSheet visible={visible} onClose={onClose} maxWidth={lucroDaVenda ? 760 : 600} sheetStyle={cascaDoDetalhe(estreito)}>
      {/* Cabeçalho fixo: meta, valor grande e a linha do pagamento (quadro aprovado). */}
      <View style={s.header}>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <Text testID="venda-meta" style={estiloMeta(12)} numberOfLines={2}>{meta}</Text>
          {sale && !isTroca && !isDevolucao ? (
            <Text testID="venda-valor" style={[tx(estreito ? 32 : 38, isCancelled ? COR_CANC : C.ink, "800", { letterSpacing: -1.1, lineHeight: estreito ? 34 : 40 }), isCancelled ? ({ textDecorationLine: "line-through" } as any) : null]}>{brl(valorDoTitulo)}</Text>
          ) : null}
          {sale && !isTroca && !isDevolucao && !!linhaValor ? <Text testID="venda-linha-valor" style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{linhaValor}</Text> : null}
          {linhaDoVale ? <Text testID="venda-linha-vale" style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{linhaDoVale}</Text> : null}
          <View style={s.headerTitleRow}>
            {/* 09/12/2026: sem o selo "Crediário" aqui — a pílula "Crediário 3x · R$ ..." logo abaixo já diz (bancada). */}
            {isTroca && !isCancelled && (
              <View style={[s.badge, s.badgeAmber]}>
                <Icon name="repeat" size={9} color={COR_TROCA} />
                <Text style={[s.badgeText, { color: COR_TROCA }]}>Troca</Text>
              </View>
            )}
            {isCancelled && (
              <View style={[s.badge, s.badgeRed]}><Text style={[s.badgeText, { color: COR_CANC }]}>Cancelada</Text></View>
            )}
            {matcon.matcon_enabled && sale?.has_pending_delivery === true && (
              <Pressable
                onPress={() => { onClose(); router.push("/matcon/entregas?dia=pending" as any); }}
                style={[s.badge, s.badgeAmber]}
                testID="venda-saldo-a-entregar"
              >
                <Icon name="truck" size={10} color={C.warn} />
                <Text style={[s.badgeText, { color: C.warn }]}>saldo a entregar</Text>
                <Text style={s.pendingDeliveryLink}>· Ver entregas</Text>
              </Pressable>
            )}
          </View>
        </View>
        <Pressable onPress={onClose} style={({ hovered }: any) => [s.closeBtn, hovered ? { backgroundColor: C.sel } : null]} accessibilityRole="button" accessibilityLabel="Fechar" testID="venda-fechar">
          <Text style={tx(20, C.ink, "600", { lineHeight: 22 })}>×</Text>
        </Pressable>
      </View>

      {/* Conteúdo que rola */}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={s.body}>
        {isLoading && (
          <View style={s.loadingBox}>
            <ActivityIndicator color={C.acc} />
            <Text style={s.loadingText}>Carregando venda...</Text>
          </View>
        )}
        {error && !isLoading && (
          <View style={s.errorBox}>
            <Icon name="alert_circle" size={16} color={C.erro} />
            <Text style={s.errorText}>{(error as any)?.data?.error || error.message || "Erro ao carregar"}</Text>
          </View>
        )}

        {detail && sale && (<>
          {isDevolucao && devolucao && (
            <View style={[s.totalCard, isCancelled && s.totalCardCancelled]}>
              <Text style={s.totalLabel}>Devolução no crediário</Text>
              <Text style={[s.totalValue, isCancelled && s.totalValueStrike]}>{brl(devolucao.refund_value)}</Text>
              <Text style={s.totalHint}>
                {devolucao.original_sale_number ? "Da venda #" + devolucao.original_sale_number + ". " : ""}
                Valor abatido da dívida do cliente.
              </Text>
              {devolucao.items.map(function(ri, idx) {
                return <Text key={idx} style={s.itemMeta}>{ri.quantity}x {ri.product_name} voltou ao estoque</Text>;
              })}
            </View>
          )}

          {avisoRetornos && (
            <View style={s.returnsHint}>
              <Icon name="repeat" size={12} color={C.warn} />
              <Text style={s.returnsHintText}>{avisoRetornos}</Text>
            </View>
          )}

          {!isTroca && !isDevolucao && pilulasEmbaixo && (
            <View>
              <View style={s.pillsRow} testID="venda-formas">
                {pilulas.map(function(p, idx) {
                  return (
                    <View key={idx} style={s.pill}>
                      <Text style={s.pillTxt}>{textoDaPilula(p)}</Text>
                    </View>
                  );
                })}
                {sale.coupon_code ? (
                  <View style={s.pill}><Text style={s.pillTxt}>Cupom {sale.coupon_code}</Text></View>
                ) : null}
              </View>
            </View>
          )}

          {/* Troca: card segmentado */}
          {isTroca && troca && (
            <View style={[s.trocaCard, isCancelled && s.totalCardCancelled]}>
              <View style={s.trocaSegHead}>
                <Text style={[s.trocaSegTitle, { color: C.ok }]}>Levou (produtos novos)</Text>
                <Text style={[s.trocaSegVal, { color: C.ok }]}>{brl(troca.new_value)}</Text>
              </View>
              <View style={s.trocaDivider} />
              <View style={s.trocaSegHead}>
                <Text style={[s.trocaSegTitle, { color: C.warn }]}>Devolveu (produtos retirados)</Text>
                <Text style={[s.trocaSegVal, { color: C.warn }]}>- {brl(troca.returned_value)}</Text>
              </View>
              {troca.returned_items.map(function(ri, idx) {
                return (
                  <View key={idx} style={s.trocaItemRow}>
                    <View style={s.trocaItemThumb}>
                      {ri.image_url ? <Image source={{ uri: ri.image_url }} style={s.itemImageInner} /> : <Icon name="package" size={12} color={C.ink3} />}
                    </View>
                    <Text style={s.trocaItemName} numberOfLines={1}>{ri.product_name}</Text>
                    <Text style={s.trocaItemMeta}>{ri.quantity}x</Text>
                    <Text style={s.trocaItemPrice}>{brl(ri.unit_price)}</Text>
                  </View>
                );
              })}
              <View style={s.trocaDiff}>
                <Text style={s.trocaDiffLabel}>{troca.net_amount >= 0 ? "Diferença, cliente pagou" : "Diferença, loja devolveu"}</Text>
                <Text style={s.trocaDiffVal}>{brl(Math.abs(troca.net_amount))}</Text>
              </View>
              {troca.payments && troca.payments.length > 0 && (
                <View style={s.trocaSub}>
                  <Text style={s.trocaSubLabel}>Formas de pagamento</Text>
                  <View style={s.pillsRow}>
                    {troca.payments.map(function(p, idx) {
                      return <View key={idx} style={s.pill}><Text style={s.pillTxt}>{rotuloDaForma(p.method)} · {brl(p.amount)}</Text></View>;
                    })}
                  </View>
                </View>
              )}
              <View style={s.trocaSub}>
                <Text style={s.trocaSubLabel}>Conciliação no Financeiro</Text>
                <View style={s.trocaFinRow}>
                  <Text style={s.trocaFinLab}>Troca - Venda</Text>
                  <Text style={[s.trocaFinVal, { color: C.ok }]}>+ {brl(troca.new_value)}</Text>
                </View>
                <View style={s.trocaFinRow}>
                  <Text style={s.trocaFinLab}>Troca - Devolução</Text>
                  <Text style={[s.trocaFinVal, { color: C.erro }]}>- {brl(troca.returned_value)}</Text>
                </View>
                <View style={[s.trocaFinRow, s.trocaFinNet]}>
                  <Text style={[s.trocaFinLab, { fontWeight: "800", color: C.ink }]}>Líquido</Text>
                  <Text style={[s.trocaFinVal, { color: C.ink, fontWeight: "800" }]}>+ {brl(troca.net_amount)}</Text>
                </View>
              </View>
            </View>
          )}

          <View style={[s.peopleRow, estreito && { flexDirection: "column" }]}>
            <View style={[superficie("dry", 18), s.personCard]}>
              <Text style={estiloMeta(11)}>Cliente</Text>
              <Text style={s.personValue} numberOfLines={1}>{comprador || "Sem cliente"}</Text>
              <Text style={s.personHint}>{comprador ? (telefone || " ") : "Venda no balcão"}</Text>
            </View>
            <View style={[superficie("dry", 18), s.personCard]}>
              <Text style={estiloMeta(11)}>Vendedor(a)</Text>
              <Text style={s.personValue} numberOfLines={1}>{seller?.name || "Sem vendedor(a)"}</Text>
              <Text style={s.personHint}>{seller?.name && !soVale ? "Comissão de " + mesDaVenda(diaEmSaoPaulo(sale.created_at)) : " "}</Text>
            </View>
          </View>

          {editada && (
            <View style={s.editadaRow} testID="venda-editada">
              <Icon name="edit" size={12} color={C.ink3} />
              <Text style={s.editadaTxt}>{editada}</Text>
            </View>
          )}

          <ValesDaVenda vales={vales} />

          {!isDevolucao && !soVale && (<>
            <View style={{ gap: 2, marginTop: 6 }}>
              <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={tx(19, C.ink, "700", { letterSpacing: -0.285 })}>{isTroca ? "Produtos levados" : "Produtos"}</Text>
              {textoDesconto ? <Text testID="venda-desconto-dividido" style={tx(13.5, C.ink3, "400", { lineHeight: 19 })}>{textoDesconto}</Text> : null}
            </View>
            {lucroDaVenda ? (
              <ProdutosComLucro itens={items} lucro={lucroDaVenda} estreito={estreito} aoSair={onClose} historicoDe={historicoDe} guardarDe={guardarDe} />
            ) : (
            <View style={s.itemsBox}>
              {items.length === 0 && <Text style={s.noItems}>Esta venda não tem produtos.</Text>}
              {items.map(function(item, idx) {
                const devolvido = rotuloDevolvido(item.quantity, (item as any).returned_quantity);
                return (
                  <View key={item.id || String(idx)} style={[s.itemRow, devolvido === "Devolvido" && { opacity: 0.55 }]}>
                    <View style={s.itemImage}>
                      {item.image_url ? <Image source={{ uri: item.image_url }} style={s.itemImageInner} /> : <Icon name="package" size={14} color={C.ink3} />}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <NomeDoProduto href={historicoDe(item.product_id)} nome={item.product_name} estilo={s.itemName} aoAbrir={onClose} testID={"venda-historico-" + (item.id || idx)} />
                      <Text style={s.itemMeta}>
                        {item.quantity} × {brl(item.unit_price)}
                        {item.discount > 0 ? "  - " + brl(item.discount) : ""}
                      </Text>
                      {devolvido && <Text style={s.itemReturned}>{devolvido}</Text>}
                      {guardarDe(item)}
                    </View>
                    <Text style={s.itemTotal}>{brl(item.total_price)}</Text>
                  </View>
                );
              })}
            </View>
            )}
          </>)}

          {sale.notes && (
            <View style={s.notesBox}>
              <Text style={s.notesLabel}>Observações</Text>
              <Text style={s.notesText}>{sale.notes}</Text>
            </View>
          )}

          {/* Nota fiscal */}
          {!isCancelled && !isDevolucao && !soVale && (
            <View style={s.fiscalBox}>
              <View style={s.fiscalHeadRow}>
                <Text style={s.fiscalTitle}>Nota fiscal</Text>
                {fiscalHomolog && (
                  <View style={[s.badge, s.badgeAmber]}><Text style={[s.badgeText, { color: C.warn }]}>Teste · homologação</Text></View>
                )}
              </View>
              {authorizedEmission ? (
                <>
                <View style={s.fiscalRow}>
                  <View style={s.fiscalOkPill}>
                    <Icon name="check_circle" size={12} color={C.ok} />
                    <Text style={s.fiscalOkText}>
                      {fiscalDocLabel}{authorizedEmission.numero ? (" nº " + authorizedEmission.numero) : ""} autorizada
                    </Text>
                  </View>
                  {nfeDeVenda ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      <Button testID="venda-nfe-danfe" title="DANFE" icon="file_text" size="sm" variant="secondary"
                        onPress={function() { if (effectiveCompanyId) abrirDanfe(effectiveCompanyId, authorizedEmission.id); }} />
                      <Button testID="venda-nfe-xml" title="XML" icon="download" size="sm" variant="secondary"
                        onPress={function() { if (effectiveCompanyId) baixarXml(effectiveCompanyId, authorizedEmission.id, authorizedEmission.chave_acesso); }} />
                      <Button testID="venda-nfe-email" title="E-mail" icon="mail" size="sm" variant="secondary" loading={enviandoNfe}
                        onPress={function() { handleEnviarNfe(authorizedEmission.id); }} />
                    </View>
                  ) : isTroca ? (
                    (authorizedEmission.pdf_url || authorizedEmission.url_consulta) ? (
                      <Button title={authorizedEmission.pdf_url ? "Ver DANFE" : "Consultar SEFAZ"} icon="external_link" size="sm" variant="secondary"
                        onPress={function() { openFiscalLink(authorizedEmission); }} />
                    ) : null
                  ) : (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      <Button title="2ª via" icon="print" size="sm" variant="secondary" loading={print2via}
                        onPress={function() { handlePrint2Via(authorizedEmission.id); }} />
                      <Button testID="venda-nfce-folha-a4" title="Folha A4" icon="file_text" size="sm" variant="secondary" loading={print2via}
                        onPress={function() { handlePrint2Via(authorizedEmission.id, "a4"); }} />
                    </View>
                  )}
                </View>
                {/* 17/11/2026: "Trocar por NF-e" (NFC-e da venda comum; o backend diz se pode). */}
                {!isTroca && authorizedEmission.tipo === "nfce" && fiscalEnabled && effectiveCompanyId && saleId ? (
                  <TrocarPorNfe companyId={effectiveCompanyId} saleId={saleId} nfceId={authorizedEmission.id}
                    onCancelada={function() { setNfeAberta(true); if (saleDetail.refetch) saleDetail.refetch(); }} />
                ) : null}
                {/* CP5 (14/11/2026): prazo à vista, carta de correção e cancelar da NF-e de venda. */}
                {nfeDeVenda && effectiveCompanyId ? (
                  <AcoesDeEventosNfe companyId={effectiveCompanyId} nota={authorizedEmission as any}
                    onMudou={function() { if (saleDetail.refetch) saleDetail.refetch(); }} />
                ) : null}
                </>
              ) : (
                <>
                  {latestFiscal && podeResolverNcm ? (
                    <NotaPendente key={latestFiscal.id} companyId={effectiveCompanyId as string} nfceId={latestFiscal.id} saleId={saleId}
                      emitindo={fiscalBusy} onEmitir={async function(p) { await handleEmitFiscal(p); }} />
                  ) : latestFiscal && latestFiscal.status !== "autorizada" && !esperaNcm(latestFiscal) ? (
                    <View style={s.fiscalErr}>
                      <Icon name="alert_circle" size={12} color={C.erro} />
                      <Text style={s.fiscalErrText}>
                        {fiscalStatusLabel(latestFiscal.status)}
                        {latestFiscal.error_message ? (" — " + latestFiscal.error_message) : ""}
                      </Text>
                    </View>
                  ) : (
                    <Text style={s.fiscalNone}>
                      {isTroca ? "A NF-e de devolução desta troca ainda não foi emitida." : "Esta venda ainda não tem nota fiscal."}
                    </Text>
                  )}
                  {fiscalEnabled ? (
                    isTroca ? esperaNcm(latestFiscal) ? null : (
                      <Button title="Reprocessar NF-e de devolução" icon="file_text" size="sm" variant="secondary"
                        loading={fiscalBusy} onPress={function() { handleEmitFiscal(); }} style={{ alignSelf: "flex-start" }} />
                    ) : (
                      <View style={{ gap: 6 }}>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                          <Button testID="venda-emitir-nfe" title={latestFiscal && latestFiscal.tipo === "nfe" ? "Emitir NF-e de novo" : "Emitir NF-e (empresa / CNPJ)"}
                            icon="file_text" size="sm" variant="secondary" onPress={function() { setNfeAberta(true); }} />
                          {/* A NFC-e que espera o NCM sai pelo bloco acima. */}
                          {esperaNcm(latestFiscal) ? null : (
                            <Button testID="venda-emitir-nfce" title="Emitir NFC-e" icon="file_text" size="sm" variant="secondary"
                              loading={fiscalBusy} onPress={function() { handleEmitFiscal(); }} />
                          )}
                        </View>
                        <Text style={s.fiscalConfigNote}>Uma venda tem uma nota de produtos só: NF-e ou NFC-e.</Text>
                      </View>
                    )
                  ) : podeResolverNcm ? null : (
                    <Text style={s.fiscalConfigNote}>Emissão de nota fiscal não configurada. Ative em Configurações › Nota Fiscal.</Text>
                  )}
                </>
              )}
              {/* 10/11/2026 (NFS-e automática, tela 5): a nota de serviço da
                  venda. Some quando a venda não tem NFS-e (só produto, loja
                  que não emite). companyId = o da venda (multi-CNPJ). */}
              {!isTroca && (
                <NfseDaOrigem companyId={effectiveCompanyId} tipo="venda" id={saleId} origem="venda" testID="venda-nfse" />
              )}
            </View>
          )}

          {isCancelled && sale.cancelled_at && (
            <View style={s.cancelledHint}>
              <Icon name="alert_circle" size={12} color={C.erro} />
              <Text style={s.cancelledHintText}>
                {isTroca
                  ? "Esta troca foi cancelada em " + fmtDataHora(sale.cancelled_at) + ". Estoque dos dois lados revertido e financeiro ajustado."
                  : isDevolucao
                  ? "Esta devolução foi desfeita em " + fmtDataHora(sale.cancelled_at) + ". A peça saiu de novo do estoque e o valor voltou para a dívida."
                  : soVale
                  ? "Esta venda foi cancelada em " + fmtDataHora(sale.cancelled_at) + "."
                  : "Esta venda foi cancelada em " + fmtDataHora(sale.cancelled_at) + ". O estoque voltou e o valor saiu da receita. Venda cancelada não é editada."}
              </Text>
            </View>
          )}
          {valeTrava && !isCancelled && (
            <Text testID="venda-vale-ja-usado" style={s.hint}>{TEXTOS_DO_VALE_DEPOIS.naoCancela}</Text>
          )}
          {isTroca && !isCancelled && (
            <Text style={s.hint}>A troca não tem “Editar venda”. Para corrigir, use “Cancelar troca” e faça de novo.</Text>
          )}
        </>)}
      </ScrollView>

      {/* Rodapé fixo */}
      {detail && sale && (
        <View style={s.footer}>
          {secundarios.length > 0 && (
            <View style={s.footerSec}>{secundarios}</View>
          )}
          <View style={s.footerMain}>
            {!isCancelled && !valeTrava ? (
              <Pilula peq testID="venda-cancelar" disabled={isCancelling} cor={C.erro} estilo={{ borderColor: C.erro, ...toque }}
                onPress={function() { setCancelarNotaJunto(true); setConfirmCancel(true); }}>{cancelLabel}</Pilula>
            ) : <View />}
            {podeEditar ? (
              <Button testID="venda-editar" title="Editar venda" icon="edit" variant="primary" onPress={function() { setEditando(true); }} />
            ) : (
              <Button title="Fechar" variant="ghost" onPress={onClose} />
            )}
          </View>
        </View>
      )}

      {/* Confirmar cancelamento */}
      <ResponsiveSheet visible={confirmCancel} onClose={function() { setConfirmCancel(false); }} maxWidth={420} sheetStyle={cascaDoDetalhe(estreito)}>
        <View style={s.confirmBody}>
          <Text style={s.confirmTitle}>{isTroca ? "Cancelar troca?" : isDevolucao ? "Desfazer devolução?" : "Cancelar venda?"}</Text>
          <Text style={s.confirmMsg}>
            {isTroca
              ? "Os produtos novos voltam ao estoque, o produto devolvido sai do estoque, as transações da troca saem do Financeiro e a NF-e de devolução não autorizada é removida. Não dá para desfazer."
              : isDevolucao
              ? "A peça devolvida sai de novo do estoque e o valor volta a ser dívida do cliente, nas mesmas parcelas de antes."
              : soVale
              ? "Não dá para desfazer."
              : "Os " + items.length + " produto(s) voltam para o estoque e o valor sai da receita. Não dá para desfazer."}
          </Text>
          {/* 17/11/2026 (b-troca-prazo-nfce): a nota da venda. */}
          {notaDaVendaComum && prazoDaNotaDaVenda && prazoDaNotaDaVenda.dentro && (
            <View style={s.notaBox} testID="venda-cancelar-nota-dentro">
              <Text style={s.notaTitle}>{TEXTOS_PRAZO_NFCE.cancelarNotaTitulo(prazoDaNotaDaVenda.rotulo, notaDaVendaComum.numero)}</Text>
              <Text style={s.notaText}>{TEXTOS_PRAZO_NFCE.cancelarNotaDentro(prazoDaNotaDaVenda.rotulo, prazoDaNotaDaVenda.ate)}</Text>
              <Pressable
                testID="venda-cancelar-nota-junto"
                style={s.notaCheckRow}
                onPress={function() { setCancelarNotaJunto(function(v) { return !v; }); }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: cancelarNotaJunto }}
                accessibilityLabel={TEXTOS_PRAZO_NFCE.cancelarNotaOpcao}
                disabled={isCancelling}
              >
                <View style={[s.notaCheckBox, cancelarNotaJunto && s.notaCheckBoxOn]}>
                  {cancelarNotaJunto && <Icon name="check" size={13} color="#fff" />}
                </View>
                <Text style={s.notaCheckTxt}>{TEXTOS_PRAZO_NFCE.cancelarNotaOpcao}</Text>
              </Pressable>
            </View>
          )}
          {notaDaVendaComum && prazoDaNotaDaVenda && !prazoDaNotaDaVenda.dentro && (
            <View style={[s.notaBox, s.notaBoxAmber]} testID="venda-cancelar-nota-fora">
              <Text style={s.notaTitle}>{TEXTOS_PRAZO_NFCE.notaForaDoPrazoTitulo(prazoDaNotaDaVenda.rotulo, notaDaVendaComum.numero)}</Text>
              <Text style={s.notaText}>{TEXTOS_PRAZO_NFCE.notaForaDoPrazo(prazoDaNotaDaVenda.rotulo, prazoDaNotaDaVenda.minutos)}</Text>
              <Button testID="venda-ir-devolucao" title={TEXTOS_PRAZO_NFCE.irParaDevolucao} icon="repeat" size="sm" variant="secondary"
                style={{ alignSelf: "flex-start", marginTop: 8 }}
                onPress={function() { setConfirmCancel(false); onClose(); router.push(ROTA_TROCA_PDV as any); }} />
            </View>
          )}
          {outraVenda && outraVenda.de === saleId && (
            <View style={[s.notaBox, s.notaBoxAmber]} testID="venda-cancelar-outra-venda" accessibilityRole="alert">
              <Text style={s.notaText}>{outraVenda.texto}</Text>
              <Button testID="venda-abrir-outra" title="Abrir a venda" size="sm" variant="secondary"
                style={{ alignSelf: "flex-start", marginTop: 8 }}
                onPress={function() { setOutraVenda(null); setConfirmCancel(false); setCancelReason(""); onClose(); router.push(outraVenda.rota as any); }} />
            </View>
          )}
          <Text style={s.confirmFieldLabel}>Motivo (opcional)</Text>
          <TextInput
            style={s.confirmInput}
            value={cancelReason}
            onChangeText={setCancelReason}
            placeholder="Ex.: cliente desistiu"
            placeholderTextColor={C.ink3}
            multiline
            maxLength={200}
          />
          <View style={s.confirmActions}>
            <Button title="Voltar" variant="ghost" full disabled={isCancelling} onPress={function() { setOutraVenda(null); setConfirmCancel(false); setCancelReason(""); }} />
            <Button testID="venda-cancelar-confirmar" title={isTroca ? "Sim, cancelar troca" : isDevolucao ? "Sim, desfazer"
              : prazoDaNotaDaVenda ? (prazoDaNotaDaVenda.dentro && cancelarNotaJunto ? TEXTOS_PRAZO_NFCE.botaoCancelarVendaENota : TEXTOS_PRAZO_NFCE.botaoCancelarSoVenda)
              : "Sim, cancelar venda"} variant="danger" full loading={isCancelling} onPress={handleConfirmCancel} />
          </View>
        </View>
      </ResponsiveSheet>

      {editando && saleId && (
        <EditarVendaModal
          visible={editando}
          saleId={saleId}
          companyId={effectiveCompanyId}
          onClose={function() { setEditando(false); }}
          onPrintReceipt={handlePrintReceipt}
        />
      )}

      {editandoProdutos && sale?.transaction_id && (
        <EditarProdutosDaVenda
          visible={editandoProdutos}
          txId={sale.transaction_id}
          onClose={function() { setEditandoProdutos(false); }}
          onSair={function() { setEditandoProdutos(false); onClose(); }}
        />
      )}

      {showDevolucao && saleId && (
        <DevolucaoModal
          visible={showDevolucao}
          companyId={effectiveCompanyId || ""}
          sale={{
            id: saleId,
            items: items.map(function(it) {
              return { id: it.id, product_name: it.product_name, quantity: it.quantity, unit_price: it.unit_price, total_price: it.total_price };
            }),
          }}
          onClose={function() { setShowDevolucao(false); }}
          onDone={function() { /* C1-FE: não fechar aqui — o passo de resultado fica visível. */ }}
        />
      )}

      {/* 14/11/2026 (NF-e 55, CP4): a NF-e sai da loja DA VENDA (multi-CNPJ). */}
      {nfeAberta && saleId && (
        <Nfe55Wizard
          visible={nfeAberta}
          companyId={effectiveCompanyId}
          saleId={saleId}
          saleNumber={sale?.sale_number || null}
          onClose={function() { setNfeAberta(false); if (saleDetail.refetch) saleDetail.refetch(); }}
          onEmitida={function() { if (saleDetail.refetch) saleDetail.refetch(); }}
        />
      )}
    </ResponsiveSheet>
  );
}

/** Casca sólida (.blk .solid) do quadro; no celular, raio só em cima (folha de baixo). */
function cascaDoDetalhe(estreito: boolean): any {
  const base = superficie("solid", 26);
  if (!estreito) return base;
  const { borderRadius, ...resto } = base;
  return { ...resto, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderBottomWidth: 0 };
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  headerTitle: { fontSize: 18, color: C.ink, fontWeight: "700" },
  headerDate: { fontSize: 12, color: C.ink3, marginTop: 3 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.chip, borderRadius: 999, height: 22, paddingHorizontal: 9, borderWidth: 0 },
  badgeAmber: { backgroundColor: FUNDO_TROCA },
  badgeRed: { backgroundColor: FUNDO_CANC },
  badgeText: { fontSize: 11.5, color: C.chipt, fontWeight: "700" },
  pendingDeliveryLink: { fontSize: 9.5, color: C.warn, fontWeight: "700", textDecorationLine: "underline" },
  closeBtn: { width: 44, height: 44, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center" },

  body: { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 22, gap: 12 },
  loadingBox: { paddingVertical: 50, alignItems: "center", gap: 12 },
  loadingText: { fontSize: 12, color: C.ink3 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, backgroundColor: FUNDO_CANC, borderRadius: 10, borderWidth: 1, borderColor: C.erro },
  errorText: { flex: 1, fontSize: 12, color: C.erro },

  totalCard: { width: "100%", backgroundColor: C.d1, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.line2, alignItems: "center" },
  totalCardCancelled: { backgroundColor: FUNDO_CANC, borderColor: C.erro },
  totalLabel: { fontSize: 10.5, color: C.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  totalValue: { fontSize: 28, color: C.ink, fontWeight: "800", marginTop: 4 },
  totalValueStrike: { color: C.erro, textDecorationLine: "line-through" as any },
  totalHint: { fontSize: 12, color: C.ink3, marginTop: 4 },
  pillsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4, justifyContent: "flex-start" },
  pill: { backgroundColor: C.d2, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, borderWidth: 1, borderColor: C.line2 },
  pillTxt: { fontSize: 12, color: C.ink, fontWeight: "600" },

  trocaCard: { width: "100%", backgroundColor: C.d1, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.line2 },
  trocaDivider: { height: 1, backgroundColor: C.line2, marginVertical: 10 },
  trocaSegHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  trocaSegTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 0.3, textTransform: "uppercase" },
  trocaSegVal: { fontSize: 14, fontWeight: "800" },
  trocaItemThumb: { width: 28, height: 28, borderRadius: 7, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: C.line2 },
  trocaItemRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5 },
  trocaItemName: { flex: 1, fontSize: 12, color: C.ink, fontWeight: "500" },
  trocaItemMeta: { fontSize: 11, color: C.ink3 },
  trocaItemPrice: { fontSize: 12, color: C.ink, fontWeight: "600" },
  trocaDiff: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line2 },
  trocaDiffLabel: { fontSize: 12, color: C.ink2, fontWeight: "700" },
  trocaDiffVal: { fontSize: 20, color: C.ink, fontWeight: "900" },
  trocaSub: { marginTop: 12 },
  trocaSubLabel: { fontSize: 9.5, color: C.ink3, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 2 },
  trocaFinRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  trocaFinLab: { fontSize: 12, color: C.ink2 },
  trocaFinVal: { fontSize: 12.5, fontWeight: "700" },
  trocaFinNet: { borderTopWidth: 1, borderTopColor: C.line2, marginTop: 5, paddingTop: 8 },

  peopleRow: { flexDirection: "row", gap: 8, width: "100%" },
  personCard: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 16, gap: 3 },
  personHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  personLabel: { fontSize: 10, color: C.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  personValue: { fontSize: 16, color: C.ink, fontWeight: "600", marginTop: 4 },
  personHint: { fontSize: 12.5, color: C.ink3 },
  editadaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  editadaTxt: { fontSize: 12, color: C.ink3 },

  sectionTitle: { fontSize: 11, color: C.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  itemsBox: { width: "100%", borderRadius: 18, padding: 4, borderWidth: 1, borderColor: C.db },
  noItems: { fontSize: 12, color: C.ink3, fontStyle: "italic", textAlign: "center", paddingVertical: 16 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 8 },
  itemImage: { width: 36, height: 36, borderRadius: 8, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: C.line2 },
  itemImageInner: { width: 36, height: 36 },
  itemName: { fontSize: 13, color: C.ink, fontWeight: "600" },
  itemMeta: { fontSize: 11.5, color: C.ink3, marginTop: 2 },
  itemReturned: { fontSize: 10.5, color: C.warn, fontWeight: "700", marginTop: 3 },
  itemTotal: { fontSize: 13, color: C.ink, fontWeight: "700" },

  notesBox: { width: "100%", backgroundColor: C.d1, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: C.line2 },
  notesLabel: { fontSize: 10, color: C.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  notesText: { fontSize: 12.5, color: C.ink, marginTop: 4, lineHeight: 18 },

  fiscalBox: { width: "100%", backgroundColor: C.d1, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line2, gap: 8 },
  fiscalHeadRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  fiscalTitle: { fontSize: 10, color: C.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  fiscalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  fiscalOkPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(110,231,183,.12)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: C.ok },
  fiscalOkText: { fontSize: 12, color: C.ok, fontWeight: "700" },
  fiscalErr: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 10, backgroundColor: FUNDO_CANC, borderRadius: 8, borderWidth: 1, borderColor: C.erro },
  fiscalErrText: { flex: 1, fontSize: 11.5, color: C.erro, lineHeight: 16 },
  fiscalNone: { fontSize: 12, color: C.ink3, lineHeight: 17 },
  fiscalConfigNote: { fontSize: 12, color: C.ink3, lineHeight: 17, fontStyle: "italic" },

  returnsHint: { width: "100%", flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 8, backgroundColor: FUNDO_AVISO, borderWidth: 1, borderColor: C.warn },
  returnsHintText: { flex: 1, fontSize: 12.5, color: C.ink, lineHeight: 17 },
  cancelledHint: { width: "100%", flexDirection: "row", gap: 8, padding: 10, backgroundColor: FUNDO_CANC, borderRadius: 8, borderWidth: 1, borderColor: C.erro },
  cancelledHintText: { flex: 1, fontSize: 12, color: C.ink, lineHeight: 17 },
  hint: { fontSize: 12, color: C.ink3, lineHeight: 17 },

  footer: { width: "100%", gap: 10, paddingHorizontal: 24, paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: "transparent" },
  footerSec: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
  footerMain: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },

  confirmBody: { padding: 20 },
  confirmTitle: { fontSize: 16, color: C.ink, fontWeight: "700", marginBottom: 8 },
  confirmMsg: { fontSize: 13, color: C.ink2, lineHeight: 19, marginBottom: 14 },
  confirmFieldLabel: { fontSize: 10, color: C.ink3, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", marginBottom: 4 },
  confirmInput: { width: "100%", backgroundColor: C.d1, borderRadius: 8, borderWidth: 1, borderColor: C.line2, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: C.ink, minHeight: 60, textAlignVertical: "top", marginBottom: 14 },
  confirmActions: { flexDirection: "row", gap: 8 },
  notaBox: { width: "100%", backgroundColor: C.d1, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.line2, marginBottom: 14 },
  notaBoxAmber: { backgroundColor: FUNDO_AVISO, borderColor: C.warn },
  notaTitle: { fontSize: 13, color: C.ink, fontWeight: "700", marginBottom: 4 },
  notaText: { fontSize: 12.5, color: C.ink2, lineHeight: 18 },
  notaCheckRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, minHeight: 40 },
  notaCheckBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: "center", justifyContent: "center", backgroundColor: C.d2 },
  notaCheckBoxOn: { backgroundColor: C.acc2, borderColor: C.acc2 },
  notaCheckTxt: { fontSize: 13, color: C.ink, fontWeight: "600", flexShrink: 1 },
});

export default SaleDetailModal;
