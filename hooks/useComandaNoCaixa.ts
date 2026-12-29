// ============================================================
// AURA. — Comandas do Caixa: o que o Caixa faz com elas (09/10/2026)
//
// Dois movimentos, e nenhum deles é uma venda:
//   · lançar  — o carrinho vai para a comanda N e o balcão fica limpo para
//               o próximo cliente;
//   · cobrar  — o consumo da comanda N volta para o carrinho (com a taxa de
//               serviço, se o operador marcou) e a venda segue como qualquer
//               outra. O useCart guarda qual comanda é e manda `comanda_id`
//               no POST da venda; o backend fecha a comanda junto.
//
// Desistir de cobrar ("Cancelar" no aviso do carrinho) só limpa o carrinho:
// a comanda continua aberta, do jeito que estava.
//
// 17/10/2026 (tc-02): o painel das abertas (ComandasAbertasPanel) entra por
// "Comandas (N)" no rodapé. "Cobrar" dele abre a conferência já com a
// comanda; "Lançar mais" abre o modal de lançar já com o número.
//
// 17/10/2026 (tc-04): "Dividir a conta" no modal de cobrar. O consumo vira
// o carrinho do mesmo jeito e o dividido do Caixa já nasce com uma parte por
// pessoa (`dividir`, o dividirPagamento do useCart): uma venda só, com um
// pagamento por pessoa.
//
// "Alguns itens" (mesmo card): só os itens marcados viram o carrinho, e a
// venda leva os ids deles (ComandaNoCarrinho.itemIds/itemQty). A comanda
// continua aberta com o resto. Com o backend que sabe cobrar em partes
// (`parcial` na comanda), "Cobrar tudo" também manda os ids que estavam na
// tela: item lançado por outro caixa nesse meio tempo fica na comanda em vez
// de ser fechado sem ter sido cobrado.
//
// 16/12/2026 (Adegas e Bares fase 0): lançar leva uma chave de idempotência
// por envio. A chave nasce na primeira tentativa e é a mesma enquanto o
// envio for o mesmo (número, itens e nome): a lojista que toca de novo
// depois de um "demorou demais" não lança em dobro, porque o servidor
// devolve o primeiro envio. Deu certo, ou o carrinho mudou: chave nova.
//
// 16/12/2026 (Salão, fase 1): "Cobrar no Caixa" e "Dividir" da conta da
// mesa abrem o Caixa com ?comanda=N&taxa=10|0 (e &modo=dividir). Cobrar
// busca a comanda e chama o mesmo `cobrar` daqui; Dividir abre o modal de
// sempre já na comanda, no modo "Dividir a conta" e com o 10% como estava
// na mesa. O couvert entra no carrinho como linha sem produto
// (linhasParaOCarrinho), só na cobrança da comanda inteira.
//
// 29/12/2026: com outra venda começada, cobrar pergunta antes de limpar o
// carrinho (a mesma janela da ordem do carro, useOrdemNoCaixa).
// ============================================================
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { comandaApi } from "@/services/comandaApi";
import { chaveDasComandas } from "@/components/screens/pdv/ComandaModals";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import {
  itensParaAComanda, linhasParaOCarrinho, nomeDaComanda, rotuloDaComanda, cobraEmPartes, comandaSoComOsItens, itensCobrados, itensPorLinha, selecaoEhAComandaToda, ehTaxaOuCouvert,
  type Comanda, type ItemDoCarrinho, type OpcoesDaCobranca, type ParteDaConta,
} from "@/utils/comanda";
import { numeroDaMesa } from "@/utils/salao";
import type { ComandaNoCarrinho } from "@/hooks/useCart";

/** Como o modal de cobrar abre quando vem da conta da mesa (Salão). */
export type InicioDaCobranca = { taxa: boolean; modo: "tudo" | "dividir" };

export const TEXTOS_DA_COMANDA_NO_CAIXA = {
  perguntaTitulo: "Já tem uma venda começada",
  perguntaTexto: (o: string) => `Para cobrar ${o}, o Caixa precisa limpar a venda que está aberta. Os itens dela saem do carrinho.`,
  limparMesa: "Limpar e cobrar a mesa",
  limparComanda: "Limpar e cobrar a comanda",
  ficar: "Ficar na venda",
};

/** Uma cobrança pedida, à espera do carrinho (ou da resposta da pergunta). */
type CobrancaPedida = { comanda: Comanda; taxaPct: number; opcoes?: OpcoesDaCobranca; aoTerminar?: () => void };

type ProdutoDoCatalogo = { id: string; price: number; cardPrice?: number | null };

export type UseComandaNoCaixaParams = {
  companyId: string | null | undefined;
  /** pdv_settings.comanda_enabled. */
  enabled: boolean;
  isDemo?: boolean;
  cart: ItemDoCarrinho[];
  comanda: ComandaNoCarrinho | null;
  setComanda: (c: ComandaNoCarrinho | null) => void;
  /** Zera o balcão (carrinho, cliente, desconto, dividido). */
  limpar: () => void;
  addToCart: (p: any) => void;
  setQty: (key: string, qty: number) => void;
  products: ProdutoDoCatalogo[];
  /** Liga o dividido do carrinho com estas partes (useCart.dividirPagamento).
   *  Sem ele, "Dividir a conta" cobra como "Cobrar tudo". */
  dividir?: (partes: ParteDaConta[]) => void;
  /** false = catálogo carregando ou venda sendo gravada: a cobrança espera. */
  pronto?: boolean;
  /** A comanda acabou de entrar no carrinho (o celular rola até ele). */
  aoPorNoCarrinho?: () => void;
};


function fmt(v: number): string {
  return "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function useComandaNoCaixa(p: UseComandaNoCaixaParams) {
  const qc = useQueryClient();
  const [showAdicionar, setShowAdicionar] = useState(false);
  const [showFechar, setShowFechar] = useState(false);
  const [lancando, setLancando] = useState(false);
  // Painel das abertas (17/10, tc-02). Dele saem "Lançar mais" e "Cobrar",
  // que abrem os modais de sempre já com o número da comanda escolhida.
  const [showPainel, setShowPainel] = useState(false);
  const [numeroParaLancar, setNumeroParaLancar] = useState<number | null>(null);
  const [numeroParaCobrar, setNumeroParaCobrar] = useState<number | null>(null);
  const [inicioDaCobranca, setInicioDaCobranca] = useState<InicioDaCobranca | null>(null);
  // A chave do envio em curso e o que ela cobre (número, itens e nome).
  const envioRef = useRef<{ chave: string; conteudo: string } | null>(null);
  // Carrinho vazio: a tentativa em curso acabou (a lojista desistiu ou o
  // lançamento entrou sem a resposta chegar). Os mesmos itens lançados
  // depois são uma rodada nova, com chave nova — senão o servidor a
  // trataria como repetição e ela sumiria.
  const carrinhoVazio = p.cart.length === 0;
  useEffect(function () {
    if (carrinhoVazio) envioRef.current = null;
  }, [carrinhoVazio]);

  function recarregarAbertas() {
    if (p.companyId) qc.invalidateQueries({ queryKey: chaveDasComandas(p.companyId) });
  }

  // O carrinho largou a comanda (venda feita, cobrança cancelada): a
  // contagem do botão "Comandas" tem que acompanhar.
  const comandaId = p.comanda ? p.comanda.id : null;
  const comandaAnterior = useRef<string | null>(comandaId);
  useEffect(function () {
    if (comandaAnterior.current && !comandaId) recarregarAbertas();
    comandaAnterior.current = comandaId;
  }, [comandaId]);

  /** Pode mandar o carrinho para uma comanda? Senão avisa e diz não. */
  function podeLancar(): boolean {
    if (p.cart.length === 0) { toast.info("Adicione produtos antes de mandar para a comanda"); return false; }
    if (p.comanda) { toast.info("Este carrinho já é a comanda " + rotuloDaComanda(p.comanda.number, p.comanda.name) + ". Finalize ou cancele a cobrança."); return false; }
    return true;
  }

  function abrirAdicionar() {
    if (!podeLancar()) return;
    setNumeroParaLancar(null);
    setShowAdicionar(true);
  }

  /** "Lançar mais" do painel. Carrinho vazio (decisão do Caio, 17/10): fecha
   *  o painel e lembra o caminho, sem estado novo. */
  function lancarMais(c: { number: number }) {
    if (p.cart.length === 0) {
      setShowPainel(false);
      toast.info("Adicione os produtos e toque em Adicionar à comanda");
      return;
    }
    if (!podeLancar()) return;
    setShowPainel(false);
    setNumeroParaLancar(c.number);
    setShowAdicionar(true);
  }

  /** "Cobrar" do painel: a conferência de sempre (taxa, imprimir, tirar
   *  item), já com esta comanda. De lá o "Cobrar" chama `cobrar`. */
  function cobrarDoPainel(c: { number: number }) {
    setShowPainel(false);
    setInicioDaCobranca(null);
    setNumeroParaCobrar(c.number);
    setShowFechar(true);
  }

  /** Salão: "Cobrar no Caixa" (busca e já põe no carrinho) ou "Dividir"
   *  (abre o modal de cobrar no modo dividir). `taxaPct` é 0 ou 10, como
   *  estava na conta da mesa. */
  /** 21/12/2026 (QA qa-ad-01): `vivo` diz se o Caixa que pediu ainda está
   *  na tela quando a comanda chega (a resposta de uma montagem que já saiu
   *  não mexe em nada); `aoTerminar` avisa que acabou (a comanda entrou no
   *  carrinho ou a busca falhou com aviso): quem chamou limpa a URL. */
  function cobrarDaMesa(
    numero: number, taxaPct: number, modo: "tudo" | "dividir",
    ciclo?: { vivo: () => boolean; aoTerminar?: () => void },
  ) {
    if (!p.companyId) return;
    if (modo === "dividir") {
      setShowPainel(false);
      setInicioDaCobranca({ taxa: taxaPct > 0, modo: "dividir" });
      setNumeroParaCobrar(numero);
      setShowFechar(true);
      return;
    }
    comandaApi.get(p.companyId, numero)
      .then(function (r) {
        if (ciclo && !ciclo.vivo()) return;
        setPerguntando(false);
        setPedida({ comanda: r.comanda, taxaPct, aoTerminar: ciclo?.aoTerminar });
      })
      .catch(function (e: any) {
        if (ciclo && !ciclo.vivo()) return;
        ciclo?.aoTerminar?.();
        toast.error(e?.data?.code === "COMANDA_NOT_FOUND" || e?.status === 404
          ? "Não há comanda " + numero + " aberta."
          : textoDoErro(e, "Não deu para buscar a comanda. Tente de novo."));
      });
  }

  /** `nome` (17/10, tc-01) é opcional: vazio não manda nada e o nome que a
   *  comanda já tinha fica. */
  function lancar(numero: number, nome?: string) {
    if (!p.companyId || lancando) return;
    if (p.isDemo) { toast.info("Comandas não funcionam na conta de demonstração"); return; }
    const itens = itensParaAComanda(p.cart);
    if (itens.length === 0) return;
    const n = nomeDaComanda(nome);
    // Mesmo envio de antes (nova tentativa): a mesma chave. Senão, outra.
    const conteudo = JSON.stringify([numero, itens, n]);
    if (!envioRef.current || envioRef.current.conteudo !== conteudo) {
      envioRef.current = { chave: novaChaveDaVenda(), conteudo: conteudo };
    }
    const chave = envioRef.current.chave;
    setLancando(true);
    comandaApi.addItems(p.companyId, numero, itens, n || undefined, chave)
      .then(function (r) {
        envioRef.current = null;
        // backend antigo devolve sem name: o aviso fica só com o número
        const rotulo = rotuloDaComanda(numero, r.comanda?.name);
        // repeated: a tentativa anterior já tinha entrado (a resposta se
        // perdeu). Nada foi lançado de novo, e o aviso diz isso.
        toast.success(
          (r.repeated
            ? "Este lançamento já estava na comanda " + rotulo
            : r.opened ? "Comanda " + rotulo + " aberta" : "Lançado na comanda " + rotulo) +
          " · total " + fmt(r.comanda.subtotal)
        );
        setShowAdicionar(false);
        p.limpar();
        recarregarAbertas();
      })
      .catch(function (e: any) {
        // A chave já lançou OUTRO envio: o próximo toque é um envio novo.
        if (e?.data?.code === "IDEMPOTENCY_KEY_REUSED") envioRef.current = null;
        toast.error(e?.data?.code === "COMANDA_DISABLED"
          ? "As comandas estão desligadas nas configurações do Caixa."
          : textoDoErro(e, "Não deu para lançar na comanda. Tente de novo."));
      })
      .finally(function () { setLancando(false); });
  }

  // Roda num render depois do pedido: a venda recuperada já está no carrinho.
  const [pedida, setPedida] = useState<CobrancaPedida | null>(null);
  const [perguntando, setPerguntando] = useState(false);
  const pronto = p.pronto !== false;
  useEffect(function () {
    if (!pedida || !pronto || perguntando) return;
    if (temOutraVenda(pedida.comanda)) { setPerguntando(true); return; }
    confirmarCobranca();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedida, pronto, perguntando]);

  /** Há no carrinho algo que não é desta comanda (trazê-la de novo não perde nada). */
  function temOutraVenda(c: Comanda): boolean {
    if (p.cart.length === 0) return false;
    if (!p.comanda || p.comanda.id !== c.id) return true;
    const dela = linhasParaOCarrinho(c, 0).map(function (l) { return l.key; });
    return p.cart.some(function (i) { return !ehTaxaOuCouvert(i.productId) && dela.indexOf(i.productId) < 0; });
  }
  function encerrar() {
    pedida?.aoTerminar?.();
    setPedida(null);
    setPerguntando(false);
  }
  function confirmarCobranca() {
    if (!pedida) return;
    porNoCarrinho(pedida.comanda, pedida.taxaPct, pedida.opcoes);
    p.aoPorNoCarrinho?.();
    encerrar();
  }

  /** "Cobrar": com outra venda começada, pergunta antes. */
  function cobrar(c: Comanda, taxaPct: number, opcoes?: OpcoesDaCobranca) {
    if (opcoes && opcoes.itens && itensCobrados(c, opcoes.itens).ids.length === 0) return;
    setShowFechar(false);
    setPerguntando(false);
    setPedida({ comanda: c, taxaPct, opcoes });
  }

  /** O consumo da comanda vira o carrinho. O que estava no balcão sai: a
   *  venda que fecha a comanda tem que ser a comanda e mais nada. */
  function porNoCarrinho(c: Comanda, taxaPct: number, opcoes?: OpcoesDaCobranca) {
    // "Alguns itens": o carrinho é só a parte marcada (a taxa sai sobre ela).
    const sel = opcoes && opcoes.itens ? itensCobrados(c, opcoes.itens) : null;
    const parte = sel && opcoes && opcoes.itens ? comandaSoComOsItens(c, opcoes.itens) : c;
    // Com o backend da 392 a venda sempre diz quais itens cobra: "Cobrar
    // tudo" manda os que estavam na tela.
    const ids = sel ? sel.ids : (cobraEmPartes(c) ? (c.items || []).map(function (it) { return it.id; }) : []);
    const qtd = sel ? sel.qtd : {};
    // Mesma regra do total do botão (FecharComandaModal): tudo marcado = a comanda inteira.
    const ehParte = !!sel && !!opcoes && !!opcoes.itens && !selecaoEhAComandaToda(c, opcoes.itens);

    p.limpar();
    // A comanda inteira (mesmo pelo "Alguns itens" com tudo marcado) leva o
    // couvert; uma parte, não.
    const cobrada = ehParte ? parte : c;
    const linhas = linhasParaOCarrinho(cobrada, taxaPct);
    const doConsumo = linhas.filter(function (l) { return !ehTaxaOuCouvert(l.key); });
    const soma = doConsumo.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
    linhas.forEach(function (l) {
      const doCatalogo = p.products.find(function (x) { return x.id === l.key.split("__")[0]; });
      p.addToCart({
        id: l.key, name: l.name, price: l.price, unit: l.unit,
        cardPrice: doCatalogo?.cardPrice ?? null,
        refPrice: doCatalogo ? doCatalogo.price : undefined,
      });
      p.setQty(l.key, l.qty);
    });
    p.setComanda({
      id: c.id, number: c.number, feePct: taxaPct,
      ...(c.name ? { name: c.name } : {}),
      ...(ids.length > 0 ? { itemIds: ids } : {}),
      ...(Object.keys(qtd).length > 0 ? { itemQty: qtd } : {}),
      ...(ehParte && opcoes?.itens ? { parcial: true, porLinha: itensPorLinha(c, opcoes.itens) } : {}),
      ...(taxaPct > 0 ? { taxaSobre: {
        linhas: doConsumo.map(function (l) { return l.key; }),
        ajuste: Math.round((cobrada.subtotal - soma) * 100) / 100,
      } } : {}),
    });
    if (ehParte) {
      const n = parte.items.length;
      toast.success(
        "Comanda " + rotuloDaComanda(c.number, c.name) + ": " + n + (n === 1 ? " item" : " itens") +
        " no carrinho. O resto continua na comanda."
      );
      return;
    }
    const partes = opcoes && opcoes.partes ? opcoes.partes : [];
    if (partes.length > 1 && p.dividir) {
      p.dividir(partes);
      toast.success("Comanda " + rotuloDaComanda(c.number, c.name) + " no carrinho, dividida em " + partes.length + ". Confira e finalize.");
      return;
    }
    toast.success("Comanda " + rotuloDaComanda(c.number, c.name) + " no carrinho. Escolha o pagamento e finalize.");
  }

  /** Desiste de cobrar: o carrinho sai, a comanda continua aberta. */
  function cancelarCobranca() {
    const c = p.comanda;
    p.limpar();
    if (c) toast.info("A comanda " + rotuloDaComanda(c.number, c.name) + " continua aberta");
  }

  const T = TEXTOS_DA_COMANDA_NO_CAIXA;
  const mesa = pedida?.comanda.mesa;
  return {
    enabled: p.enabled,
    pergunta: perguntando && pedida ? {
      titulo: T.perguntaTitulo,
      texto: T.perguntaTexto(mesa ? "a mesa " + numeroDaMesa(mesa.numero) : "a comanda " + pedida.comanda.number),
      limpar: mesa ? T.limparMesa : T.limparComanda,
      ficar: T.ficar,
    } : null,
    confirmarCobranca, ficarNaVenda: encerrar,
    showAdicionar, abrirAdicionar, fecharAdicionar: () => setShowAdicionar(false),
    showFechar, abrirFechar: () => { setNumeroParaCobrar(null); setInicioDaCobranca(null); setShowFechar(true); }, fecharFechar: () => setShowFechar(false),
    showPainel, abrirPainel: () => setShowPainel(true), fecharPainel: () => setShowPainel(false),
    numeroParaLancar, numeroParaCobrar, lancarMais, cobrarDoPainel, cobrarDaMesa, inicioDaCobranca,
    lancando, lancar, cobrar, cancelarCobranca, recarregarAbertas,
  };
}
