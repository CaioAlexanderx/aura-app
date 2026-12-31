// ============================================================
// PdvModals — centraliza todos os modais do PDV
//
// Antes da decomposição de 14/05/2026, cada modal era renderizado
// duas vezes em pdv.tsx (branch wide + branch mobile). Agora
// vivem aqui e pdv.tsx inclui <PdvModals> uma única vez.
//
// Para adicionar um novo modal ao PDV:
//   1. Adicione o estado e o handler em hooks/usePdvState.ts
//   2. Acrescente o prop aqui em PdvModalsProps
//   3. Renderize o modal dentro do Fragment abaixo
//
// 26/05/2026 (crediario fase 1): onCrediarioConfirm agora recebe
// { installments, first_due_date } para repassar ao POST /pdv/sale.
//
// 13/06/2026 (unify): CrediarioConfirmPayload ampliado com campo `unify?`
// opcional. usePdvState.handleCrediarioConfirm detecta o campo e, após
// a venda ser registrada com installments=1, chama creditApi.applyUnify.
// ============================================================
import { useEffect } from "react";
import { QuickCustomerModal } from "@/components/QuickCustomerModal";
import { VariantPickerModal } from "@/components/VariantPickerModal";
import { useFolhaAvisar } from "@/components/avisar-chegada/useFolhaAvisar";
import { TrocaModal } from "@/components/screens/pdv/TrocaModal";
import { OpenCloseCashModal } from "@/components/screens/pdv/OpenCloseCashModal";
import { CashChangeModal } from "@/components/screens/pdv/CashChangeModal";
import { CreditInstallmentModal } from "@/components/screens/pdv/CreditInstallmentModal";
import { AdicionarAComandaModal, FecharComandaModal } from "@/components/screens/pdv/ComandaModals";
import { ComandasAbertasPanel } from "@/components/screens/pdv/ComandasAbertasPanel";
import { PedidoModal } from "@/components/screens/pdv/pedido/PedidoModal";
import { AvisoDeReserva, type AvisoDeReservaDados } from "@/components/screens/pdv/AvisoDeReserva";
import { AvisoDeVencido } from "@/components/screens/pdv/AvisoDeVencido";
import type { AvisoDeVencidoDados } from "@/utils/vencidoNoCaixa";
import { AvisoDeCondicional, type AvisoDeCondicionalDados } from "@/components/screens/pdv/AvisoDeCondicional";
import { EscolhaDoCodigo, type EscolhaDoCodigoDados } from "@/components/screens/pdv/EscolhaDoCodigo";
import type { LinhaDoCarrinho } from "@/components/screens/pdv/pedido/corpoDoPedido";
import type { PedidoGuardado } from "@/services/pedidosApi";
import type { Comanda } from "@/utils/comanda";
import type { Product } from "@/components/screens/estoque/types";

// Re-export do tipo do modal para uso em usePdvState
export type { ConfirmPayload as CrediarioConfirmPayload } from "@/components/screens/pdv/CreditInstallmentModal";

export interface PdvModalsProps {
  // ── Cliente rápido
  showNewCustomer:    boolean;
  onCloseNewCustomer: () => void;
  onCustomerCreated:  (c: any) => void;
  /** Quero essa: quem reservou, já preenchido no cadastro rápido. */
  inicialDoCadastro?: { nome: string; telefone: string } | null;
  // ── Variante de produto
  pendingProduct:        Product | null;
  onVariantSelected:     (v: { id: string; label: string; price: number; stock: number }) => void;
  onClosePendingProduct: () => void;
  /** A folha "Avisar quando chegar" abriu ou fechou: aberta, segura o leitor e os atalhos. */
  onAvisandoChegada?: (aberta: boolean) => void;
  /** Código bipado que abriu o seletor (e a variante dele, se o servidor disse). */
  pendingBipe?:          { code: string; variantId?: string } | null;
  /** Caixa de uma mão: a etiqueta de um tamanho entra sem abrir o seletor. */
  confirmaBipado?:       boolean;
  /** Bipe com o seletor aberto: confirma o tamanho marcado e segue. */
  onScanAgain?:          (code: string) => void;
  /** A loja tem este código curto? (etiqueta própria, "43") */
  aceitaCurto?:          (code: string) => boolean;
  // ── Código gravado em mais de um produto (01/12/2026)
  escolhaDoCodigo?:      EscolhaDoCodigoDados | null;
  onEscolherDoCodigo?:   (p: Product) => void;
  onFecharEscolha?:      () => void;
  // ── Troca
  showTroca:    boolean;
  /** 13/10/2026: vale-troca lido no Caixa; a Troca abre com esta venda. */
  valeTroca?:   { saleId: string } | null;
  companyId:    string;
  products:     Product[];
  onCloseTroca: () => void;
  // ── Abertura / fechamento de caixa
  showCaixaModal: boolean;
  companyName:    string;
  companyCnpj:    string | null;
  sessaoAtiva:    any;
  onCloseCaixa:   () => void;
  onCaixaSuccess: () => void;
  // ── Modal de troco
  showChangeModal:  boolean;
  cashModalAmount:  number;
  cashModalIsSplit: boolean;
  onCancelChange:   () => void;
  onConfirmChange:  () => void;
  // ── Crediário parcelado (14/05/2026 criado; 26/05/2026 fase 1 refatorado; 13/06/2026 unify)
  showCrediario:      boolean;
  customerId:         string | null;
  customerName:       string | null;
  saleTotal:          number;
  onCrediarioConfirm: (payload: import("@/components/screens/pdv/CreditInstallmentModal").ConfirmPayload) => void;
  onCrediarioClose:   () => void;
  // ── Comandas (09/10/2026). Ausente = loja sem comanda, nada é montado.
  comandas?: {
    enabled: boolean;
    showAdicionar: boolean;
    fecharAdicionar: () => void;
    lancando: boolean;
    lancar: (numero: number) => void;
    showFechar: boolean;
    fecharFechar: () => void;
    cobrar: (comanda: Comanda, taxaPct: number) => void;
    recarregarAbertas: () => void;
    // Painel das abertas (17/10/2026, tc-02).
    showPainel: boolean;
    fecharPainel: () => void;
    numeroParaLancar: number | null;
    numeroParaCobrar: number | null;
    lancarMais: (c: { number: number }) => void;
    cobrarDoPainel: (c: { number: number }) => void;
    /** Salão (16/12/2026): o modal de cobrar aberto pela conta da mesa
     *  ("Dividir") já vem no modo e com o 10% de lá. */
    inicioDaCobranca?: { taxa: boolean; modo: "tudo" | "dividir" } | null;
  };
  cartItemCount?: number;
  cartTotal?: number;
  // ── Pedido separado de venda (17/11/2026, A2). Ausente = trava desligada,
  //    sem o módulo: nada é montado.
  pedido?: {
    visible: boolean;
    itens: LinhaDoCarrinho[];
    desconto: number;
    clienteDoCarrinho: { id: string; name: string; phone: string | null } | null;
    onGuardado: (p: PedidoGuardado) => void;
    onClose: () => void;
  } | null;
  // ── Reserva do Pedido (17/11/2026, A4): "Não vender / Vender mesmo assim".
  avisoReserva?: AvisoDeReservaDados | null;
  onNaoVenderReservado?: () => void;
  onVenderReservado?: () => void;
  // ── Venda condicional (C13): peça bipada que consta com cliente.
  avisoComClientes?: AvisoDeCondicionalDados | null;
  onNaoVenderComClientes?: () => void;
  onVenderComClientes?: () => void;
  // ── Perfumaria, fase 1 (18/12/2026): "Produto vencido".
  avisoVencido?: AvisoDeVencidoDados | null;
  onNaoVenderVencido?: () => void;
  onVenderVencido?: () => void;
}

export function PdvModals({
  showNewCustomer, onCloseNewCustomer, onCustomerCreated, inicialDoCadastro,
  pendingProduct, onVariantSelected, onClosePendingProduct, onAvisandoChegada, pendingBipe, confirmaBipado, onScanAgain, aceitaCurto,
  escolhaDoCodigo, onEscolherDoCodigo, onFecharEscolha,
  showTroca, valeTroca, companyId, products, onCloseTroca,
  showCaixaModal, companyName, companyCnpj, sessaoAtiva, onCloseCaixa, onCaixaSuccess,
  showChangeModal, cashModalAmount, cashModalIsSplit, onCancelChange, onConfirmChange,
  showCrediario, customerId, customerName, saleTotal, onCrediarioConfirm, onCrediarioClose,
  comandas, cartItemCount, cartTotal, pedido,
  avisoReserva, onNaoVenderReservado, onVenderReservado,
  avisoComClientes, onNaoVenderComClientes, onVenderComClientes,
  avisoVencido, onNaoVenderVencido, onVenderVencido,
}: PdvModalsProps) {
  // Avisar quando chegar (31/12/2026): a entrada só aparece com o recurso no ar.
  // O seletor fecha antes, para a folha não abrir por baixo dele.
  const avisar = useFolhaAvisar(companyId, true, customerId && customerName ? { id: customerId, name: customerName } : null);
  const avisando = !!avisar.folha;
  useEffect(() => { onAvisandoChegada?.(avisando); }, [avisando, onAvisandoChegada]);
  return (
    <>
      <QuickCustomerModal
        visible={showNewCustomer}
        onClose={onCloseNewCustomer}
        onCustomerCreated={onCustomerCreated}
        inicial={inicialDoCadastro}
        foraDaPagina
      />
      <VariantPickerModal
        visible={!!pendingProduct}
        product={pendingProduct}
        onSelect={onVariantSelected}
        onClose={onClosePendingProduct}
        keyboard
        preselectVariantId={pendingBipe?.variantId || null}
        preselectBarcode={pendingBipe?.code || null}
        confirmaBipado={confirmaBipado}
        onScanAgain={onScanAgain}
        aceitaCurto={aceitaCurto}
        // Perfumaria (17/12/2026): bipe de tester avisa e o seletor fecha.
        onTesterBipado={onClosePendingProduct}
        onAvisarChegada={avisar.abrir ? (p) => { onClosePendingProduct(); avisar.abrir!(p); } : undefined}
      />
      {avisar.folha}
      {escolhaDoCodigo && onEscolherDoCodigo && onFecharEscolha && (
        <EscolhaDoCodigo escolha={escolhaDoCodigo} onEscolher={onEscolherDoCodigo} onFechar={onFecharEscolha} />
      )}
      {avisoReserva && onNaoVenderReservado && onVenderReservado && (
        <AvisoDeReserva aviso={avisoReserva} onNaoVender={onNaoVenderReservado} onVender={onVenderReservado} />
      )}
      {avisoVencido && onNaoVenderVencido && onVenderVencido && (
        <AvisoDeVencido aviso={avisoVencido} onNaoVender={onNaoVenderVencido} onVender={onVenderVencido} />
      )}
      {avisoComClientes && onNaoVenderComClientes && onVenderComClientes && (
        <AvisoDeCondicional aviso={avisoComClientes} onNaoVender={onNaoVenderComClientes} onVender={onVenderComClientes} />
      )}
      {pedido && (
        <PedidoModal
          visible={pedido.visible}
          companyId={companyId}
          itens={pedido.itens}
          desconto={pedido.desconto}
          clienteDoCarrinho={pedido.clienteDoCarrinho}
          onGuardado={pedido.onGuardado}
          onClose={pedido.onClose}
        />
      )}
      <TrocaModal
        visible={showTroca}
        companyId={companyId}
        products={products}
        onClose={onCloseTroca}
        vale={valeTroca}
      />
      <OpenCloseCashModal
        visible={showCaixaModal}
        companyId={companyId}
        companyName={companyName}
        companyCnpj={companyCnpj}
        sessaoAtiva={sessaoAtiva}
        onClose={onCloseCaixa}
        onSuccess={onCaixaSuccess}
      />
      <CashChangeModal
        visible={showChangeModal}
        total={cashModalAmount}
        totalLabel={cashModalIsSplit ? "Parcela em dinheiro" : undefined}
        onCancel={onCancelChange}
        onConfirm={onConfirmChange}
      />
      <CreditInstallmentModal
        visible={showCrediario}
        companyId={companyId}
        customerId={customerId || ""}
        customerName={customerName || undefined}
        totalAmount={saleTotal}
        onConfirm={onCrediarioConfirm}
        onClose={onCrediarioClose}
      />
      {comandas && comandas.enabled && !!companyId && (
        <>
          <AdicionarAComandaModal
            visible={comandas.showAdicionar}
            companyId={companyId}
            itemCount={cartItemCount || 0}
            total={cartTotal || 0}
            saving={comandas.lancando}
            onClose={comandas.fecharAdicionar}
            onConfirm={comandas.lancar}
            numeroInicial={comandas.numeroParaLancar}
          />
          <FecharComandaModal
            visible={comandas.showFechar}
            companyId={companyId}
            loja={companyName}
            onClose={comandas.fecharFechar}
            onCobrar={comandas.cobrar}
            onMudou={comandas.recarregarAbertas}
            numeroInicial={comandas.numeroParaCobrar}
            taxaInicial={comandas.inicioDaCobranca ? comandas.inicioDaCobranca.taxa : undefined}
            modoInicial={comandas.inicioDaCobranca ? comandas.inicioDaCobranca.modo : undefined}
          />
          <ComandasAbertasPanel
            visible={comandas.showPainel}
            companyId={companyId}
            cartItemCount={cartItemCount || 0}
            onClose={comandas.fecharPainel}
            onCobrar={comandas.cobrarDoPainel}
            onLancar={comandas.lancarMais}
          />
        </>
      )}
    </>
  );
}
