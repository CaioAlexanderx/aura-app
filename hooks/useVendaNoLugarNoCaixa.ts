// ============================================================
// AURA. — Caixa aberto por "Lançar a venda" do histórico do produto (28/12/2026)
//
// Mesmo desenho do Caixa da condicional (hooks/useCondicionalNoCaixa): lê o
// pedido na URL, monta o carrinho uma vez e FIXA o contexto. Aqui o carrinho é
// livre (preço, quantidade, outros produtos, cliente); só o campo
// `no_lugar_da_mudanca` é que vai preso a esta venda.
//
// Ele deixa de ir quando: o carrinho esvazia, a pessoa desiste, a loja muda, a
// venda conclui, começa outra venda ou o produto da mudança sai do carrinho.
//
// O carrinho que já estava começado nunca se perde: o Caixa pergunta antes, a
// venda da lojista fica guardada (nada aqui grava por cima nem apaga) e volta
// no fim. Se não der para guardar, esta venda não começa.
//
// Sem ?mudanca= na URL: `ativa` é false, nenhuma busca nasce e nada mais roda.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { companiesApi } from "@/services/api";
import { rotaDoHistorico } from "@/components/historico-produto/links";
import { rotuloDaVarianteDoSeletor } from "@/components/VariantPickerModal";
import { precoDaVariante } from "@/utils/precoEfetivo";
import { recuperarVenda } from "@/utils/vendaGuardada";
import { semInternet } from "@/utils/semInternet";
import { PARAMETROS_DA_MUDANCA, TEXTOS_DA_MUDANCA as T, mudancaDaUrl, type ControleDaMudanca, type PedidoDaMudanca } from "@/utils/vendaNoLugar";

export type EstadoDaMudanca = "perguntando" | "carregando" | "pronta" | "outra_loja" | "erro";

type Params = {
  rota: Record<string, unknown> | null | undefined;
  companyId: string | null | undefined;
  usuarioId: string | null | undefined;
  isDemo?: boolean;
  /** Venda começada em memória (produto, vale ou o que espera a próxima venda). */
  temItens: boolean;
  /** As linhas do carrinho, para saber se o produto da mudança ainda está nele. */
  itens: Array<{ productId: string }>;
  /** Guarda já a venda em memória; false = não guardou. */
  guardar: () => boolean;
  /** Esvazia o carrinho em memória SEM tocar na venda guardada. */
  limpar: () => void;
  /** O Caixa recupera a venda guardada, como ao abrir. */
  retomar: () => void;
  addToCart: (p: any, v?: any) => void;
  setQty: (chave: string, qtd: number) => void;
  produtos: any[];
  carregandoProdutos: boolean;
  trocarDeLoja?: (companyId: string) => Promise<any> | void;
};
type Fixado = { chave: string; pedido: PedidoDaMudanca; nome: string; linha: string };

const chaveDe = (p: PedidoDaMudanca | null) => (p ? [p.mudanca, p.produto, p.variacao || "", p.pecas, p.loja].join("|") : null);

function temVendaGuardada(companyId: any, usuarioId: any): boolean {
  const v = recuperarVenda<any>(companyId, usuarioId);
  return !!v && ((Array.isArray(v.cart) && v.cart.length > 0) || (Array.isArray(v.vales) && v.vales.length > 0));
}

export function useVendaNoLugarNoCaixa(p: Params) {
  const qc = useQueryClient();
  const chaveDaUrl = p.isDemo ? null : chaveDe(mudancaDaUrl(p.rota));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pedido = useMemo(() => (chaveDaUrl ? mudancaDaUrl(p.rota) : null), [chaveDaUrl]);
  // Terminou (vendeu, desistiu, esvaziou): o pedido da URL não vale mais, mesmo que ela demore a limpar.
  const [encerrada, setEncerrada] = useState<string | null>(null);
  useEffect(() => { if (!chaveDaUrl) setEncerrada(null); }, [chaveDaUrl]);
  const ativa = !!pedido && encerrada !== chaveDaUrl;

  const [fixadoBruto, setFixado] = useState<Fixado | null>(null);
  const fixado = ativa && fixadoBruto && fixadoBruto.chave === chaveDaUrl && fixadoBruto.pedido.loja === p.companyId ? fixadoBruto : null;
  const [recusa, setRecusa] = useState<string | null>(null);
  const [aceita, setAceita] = useState<string | null>(null);

  const outraLoja = ativa && !!p.companyId && pedido!.loja !== p.companyId;
  const pronto = ativa && !outraLoja && !!p.companyId && !!p.usuarioId;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const guardada = useMemo(() => pronto && !fixado && temVendaGuardada(p.companyId, p.usuarioId), [pronto, fixado, chaveDaUrl]);
  const perguntando = pronto && !fixado && aceita !== chaveDaUrl && (p.temItens || guardada);

  const produto = pronto ? p.produtos.find((x) => x && x.id === pedido!.produto) || null : null;
  const precisaDaVariacao = !!pedido && (!!pedido.variacao || !!(produto && produto.has_variants));
  const q = useQuery({
    queryKey: ["caixa-mudanca-variacoes", p.companyId, pedido ? pedido.produto : null],
    queryFn: () => companiesApi.variants(p.companyId as string, pedido!.produto),
    enabled: pronto && !fixado && !!produto && precisaDaVariacao,
    staleTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 1,
  });
  const variacoes: any[] | null = q.data ? ((q.data as any).variants || []) : null;
  const variante = variacoes && pedido ? variacoes.find((v) => v.id === pedido.variacao && v.is_active !== false && !v.nao_vende) || null : null;

  let erro: string | null = null;
  if (pronto && !fixado) {
    if (!produto && !p.carregandoProdutos) erro = T.semProduto;
    else if (produto && precisaDaVariacao && q.isError) erro = semInternet() ? T.semInternet : T.erroAoAbrir;
    else if (variacoes && !variante) erro = T.semVariacao;
  }
  const podeMontar = pronto && !fixado && !perguntando && !!produto && (!precisaDaVariacao || !!variante);

  // Monta uma vez por pedido.
  const montado = useRef<string | null>(null);
  useEffect(() => {
    if (!podeMontar || !pedido || montado.current === chaveDaUrl) return;
    montado.current = chaveDaUrl;
    p.limpar();
    let linha = produto.id;
    let nome = produto.name;
    if (variante) {
      const preco = precoDaVariante(variante, produto);
      const rotulo = rotuloDaVarianteDoSeletor(variante, produto.color, produto.size);
      linha = produto.id + "__" + variante.id;
      nome = produto.name + " (" + rotulo + ")";
      p.addToCart(produto, { id: variante.id, label: rotulo, price: preco.price, ...(preco.promoDe != null ? { promoDe: preco.promoDe } : {}) });
    } else p.addToCart(produto);
    if (pedido.pecas !== 1) p.setQty(linha, pedido.pecas);
    setRecusa(null);
    setFixado({ chave: chaveDaUrl as string, pedido, nome, linha });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeMontar, chaveDaUrl]);

  function esquecer() {
    setEncerrada(chaveDaUrl);
    setFixado(null); setAceita(null); setRecusa(null);
    montado.current = null; teveItens.current = false;
    try { router.setParams(Object.fromEntries(PARAMETROS_DA_MUDANCA.map((x) => [x, undefined])) as any); } catch {}
  }
  /** Volta ao Caixa de sempre, com a venda que estava guardada. */
  function encerrar() {
    esquecer();
    if (fixadoBruto) p.limpar();
    p.retomar();
  }
  function desistir() {
    const id = pedido ? pedido.produto : null;
    encerrar();
    if (id) { try { router.push(rotaDoHistorico({ produto: id }) as any); } catch {} }
  }

  // Carrinho esvaziado à mão ou loja trocada no meio: o campo não sobrevive.
  const teveItens = useRef(false);
  const lojaMudou = !!fixadoBruto && !!p.companyId && fixadoBruto.pedido.loja !== p.companyId;
  useEffect(() => {
    if (lojaMudou) { encerrar(); return; }
    if (!fixado) return;
    if (p.itens.length > 0) teveItens.current = true;
    else if (teveItens.current) encerrar();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixado, p.itens.length, lojaMudou]);

  function lancarEsta() {
    // Só começa se a venda que está na tela ficou mesmo guardada.
    if (p.temItens && !p.guardar()) { setRecusa(T.naoGuardou); return; }
    setRecusa(null);
    setAceita(chaveDaUrl);
  }
  function trocarDeLoja() {
    if (!pedido || !p.trocarDeLoja) return;
    try { window.sessionStorage.setItem("aura_post_switch_redirect", window.location.pathname + window.location.search); } catch {}
    Promise.resolve(p.trocarDeLoja(pedido.loja)).catch(() => {});
  }

  const noCarrinho = !!fixado && p.itens.some((i) => i.productId === fixado.linha);
  const estado: EstadoDaMudanca | null = !ativa ? null : outraLoja ? "outra_loja" : fixado ? "pronta" : perguntando ? "perguntando" : erro ? "erro" : "carregando";
  return {
    ativa, estado, noCarrinho,
    nome: fixado ? fixado.nome : produto ? produto.name : "",
    /** Recusa do servidor ou o que impediu de abrir. */
    aviso: recusa || (outraLoja ? T.outraLoja : erro),
    controle: (ativa ? {
      naVenda: fixado && noCarrinho ? fixado.pedido.mudanca : null,
      produto: pedido!.produto, variacao: pedido!.variacao,
      aoErro: (err: any) => setRecusa(String(err?.data?.error || "").trim() || T.recusada),
      aoVender: () => { esquecer(); qc.invalidateQueries({ queryKey: ["historico-produto"] }); },
    } : null) as ControleDaMudanca | null,
    lancarEsta, continuarAOutra: encerrar, encerrar, desistir, trocarDeLoja,
    tentarDeNovo: () => { q.refetch(); },
  };
}
