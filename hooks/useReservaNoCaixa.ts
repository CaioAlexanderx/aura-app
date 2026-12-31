// ============================================================
// AURA. — A reserva do "Quero essa" no Caixa (31/12/2026)
//
// "Virar venda" põe a peça e o tamanho certos no carrinho, com o vínculo que
// vai na venda (utils/reservasNoCarrinho), e liga o cadastro de quem reservou.
// Sem cadastro com aquele telefone, abre o cadastro rápido de sempre, já
// preenchido: nada é criado sozinho, e fechar a janela não para a venda.
// "Venda condicional" abre a condicional de sempre com a peça e a pessoa; a
// reserva só é marcada depois que ela foi guardada, e o carrinho não muda.
//
// A consulta das reservas mora no cartão (components/reservas): o Caixa não
// redesenha a cada minuto por causa dela.
// ============================================================
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { rotuloDaVarianteDoSeletor } from "@/components/VariantPickerModal";
import { primeiroNome, T } from "@/components/reservas/textos";
import { chaveDasReservas } from "@/hooks/useReservas";
import { companiesApi } from "@/services/api";
import { reservasApi, type Reserva, type ReservasDaLoja } from "@/services/reservasApi";
import { nomeParaComparar } from "@/utils/clienteRepetido";
import { precoDaVariante, promoDoItem } from "@/utils/precoEfetivo";
import { falhaDeConexao } from "@/utils/leituraRapida";
import { outrasDoLink, type ComLink } from "@/utils/reservaPeloLink";
import type { ReservasNoCarrinho } from "@/utils/reservasNoCarrinho";
import { normalizarTelefone } from "@/utils/telefone";

type Cliente = { id: string; name: string; phone?: string | null };
type Variacao = { id: string; label: string; price: number; stock: number; promoDe?: number };
export type InicialDoCadastro = { nome: string; telefone: string };

type Params = {
  companyId: string | null | undefined;
  /** Condicional, venda no lugar ou venda sendo gravada: nada entra no carrinho. */
  barrada: () => boolean;
  produtos: any[];
  clientes: Cliente[];
  clientesEnabled: boolean;
  clienteDaVenda: { id: string | null; nome: string | null };
  moda: boolean;
  selectCustomer: (id: string, nome: string, telefone: string | null) => void;
  addToCart: (p: any, v?: any) => void;
  registrar: (reservaId: string, linha: string) => void;
  /** As duas perguntas de sempre ao lançar (vencido, separado em pedido). true = perguntou. */
  perguntar: (produto: any, v: Variacao | null, lancar: () => void, reservaId: string) => boolean;
  abrirCadastro: (inicial: InicialDoCadastro) => void;
  /** No celular, desce até o carrinho. */
  mostrarCarrinho: () => void;
  aoGuardarCondicional: (c: any, nome: string) => void;
};

/** O cadastro com o telefone da reserva. Dois com o mesmo número: o de mesmo primeiro nome. */
export function clienteDoTelefone(clientes: Cliente[], r: Pick<Reserva, "nome" | "telefone">): Cliente | null {
  const tel = normalizarTelefone(r.telefone).digitos;
  if (tel.length < 10) return null;
  const achados = (clientes || []).filter((c) => c && normalizarTelefone(c.phone).digitos === tel);
  const nome = nomeParaComparar(primeiroNome(r.nome));
  return achados.find((c) => nomeParaComparar(primeiroNome(c.name)) === nome) || achados[0] || null;
}

export function useReservaNoCaixa(params: Params) {
  const qc = useQueryClient();
  // A busca da variação é rápida, mas o Caixa pode mudar no meio: vale o de agora.
  const agora = useRef(params);
  agora.current = params;
  const buscando = useRef(false);
  const [condicional, setCondicional] = useState<{ reserva: Reserva; loja: string; doCaixa: any } | null>(null);

  /** A peça da reserva na lista da loja aberta, com o preço de hoje. null: já avisou. */
  async function acharPeca(r: Reserva): Promise<{ produto: any; variacao: Variacao | null } | null> {
    const { companyId, produtos, moda } = agora.current;
    const produto = produtos.find((p) => p && String(p.id) === r.produto.id);
    if (!produto) { toast.error(T.semProduto(moda, r.peca_em)); return null; }
    if (!r.variant_id) {
      // Virou produto com tamanhos depois da reserva: a pessoa escolhe na grade.
      if (produto.has_variants) { toast.error(T.semVariacao); return null; }
      return { produto, variacao: null };
    }
    let lista: any[];
    try {
      lista = ((await companiesApi.variants(companyId as string, r.produto.id)) as any)?.variants || [];
    } catch (e) {
      toast.error(falhaDeConexao(e) ? "Sem conexão agora. Tente de novo." : T.naoDeu);
      return null;
    }
    if (agora.current.companyId !== companyId) return null;
    const v = lista.find((x) => x && x.id === r.variant_id && x.is_active !== false && !x.nao_vende);
    if (!v) { toast.error(T.semVariacao); return null; }
    const preco = precoDaVariante(v, produto);
    return {
      produto,
      variacao: {
        id: v.id, label: rotuloDaVarianteDoSeletor(v, produto.color, produto.size), price: preco.price, stock: Number(v.stock_qty) || 0,
        ...(preco.promoDe != null ? { promoDe: preco.promoDe } : {}),
      },
    };
  }

  async function uma<R>(fn: () => Promise<R>): Promise<R | null> {
    if (buscando.current) return null;
    buscando.current = true;
    try { return await fn(); } finally { buscando.current = false; }
  }

  function ligarCliente(r: Reserva) {
    const { clienteDaVenda: atual, clientes, clientesEnabled, selectCustomer, abrirCadastro } = agora.current;
    const achado = clienteDoTelefone(clientes, r);
    if (atual.id) {
      if (!achado || achado.id !== atual.id) toast.info(T.outraCliente(atual.nome || "outra pessoa"));
      return;
    }
    if (achado) selectCustomer(achado.id, achado.name, achado.phone || null);
    else if (clientesEnabled) abrirCadastro({ nome: r.nome, telefone: r.telefone });
  }

  /** true quando a peça entrou no carrinho ou uma pergunta foi aberta. */
  const vender = (r: Reserva) => uma(async () => {
    if (agora.current.barrada()) return false;
    const peca = await acharPeca(r);
    if (!peca || agora.current.barrada()) return false;
    const { produto, variacao } = peca;
    const lancar = () => {
      const p = agora.current;
      if (variacao) p.addToCart(produto, variacao);
      else p.addToCart(produto);
      p.registrar(r.id, variacao ? `${produto.id}__${variacao.id}` : String(produto.id));
      ligarCliente(r);
      p.mostrarCarrinho();
    };
    if (!agora.current.perguntar(produto, variacao, lancar, r.id)) lancar();
    return true;
  }).then((ok) => ok === true);

  const abrirCondicional = (r: Reserva) => uma(async () => {
    const loja = agora.current.companyId;
    if (!loja || agora.current.barrada()) return false;
    const peca = await acharPeca(r);
    if (!peca || agora.current.barrada()) return false;
    const { produto, variacao } = peca;
    const promo = variacao ? null : promoDoItem(produto);
    const cliente = clienteDoTelefone(agora.current.clientes, r);
    setCondicional({
      reserva: r, loja,
      doCaixa: {
        daReserva: true,
        cliente: cliente ? { id: cliente.id, name: cliente.name, phone: cliente.phone || null } : null,
        novoCliente: { nome: r.nome, tel: r.telefone },
        linhas: [{
          productId: variacao ? `${produto.id}__${variacao.id}` : String(produto.id),
          name: variacao ? `${produto.name} (${variacao.label})` : produto.name,
          price: variacao ? variacao.price : promo ? promo.por : Number(produto.price) || 0,
          qty: 1, unit: produto.unit,
        }],
        foraDaCondicional: 0,
      },
    });
    return true;
  }).then((ok) => ok === true);

  /** Tira as reservas da lista na hora e confere com o servidor. */
  function sairamDaLista(loja: string | null | undefined, ids: string[]) {
    if (!loja) return;
    qc.setQueryData<ReservasDaLoja | null>(chaveDasReservas(loja), (d) => (d ? { ...d, itens: d.itens.filter((x) => !ids.includes(x.id)) } : d));
    qc.invalidateQueries({ queryKey: chaveDasReservas(loja) });
  }

  /** A condicional foi guardada com a peça: a reserva sai da lista. */
  async function virouCondicional(loja: string, ids: string[]) {
    if (!ids.length) return;
    const feitas = await Promise.all(ids.map((id) => reservasApi.condicional(loja, id).then(() => true, (e: any) => e?.status >= 400 && e?.status < 500)));
    sairamDaLista(loja, ids.filter((_, i) => feitas[i]));
    if (feitas.includes(false)) toast.warning(T.condicionalSemMarcar);
  }

  /** A venda saiu (ou foi recusada porque a reserva já tem outra, sem `venda`). */
  async function aoVender(venda: string | null, todas: string[]) {
    const loja = agora.current.companyId;
    if (!loja) return;
    const resto = todas.slice(1);
    const falhou = venda && resto.length
      ? (await Promise.all(resto.map((id) => reservasApi.venda(loja, id, venda).then(() => null, () => id)))).filter(Boolean) as string[]
      : [];
    sairamDaLista(loja, todas.filter((id) => !falhou.includes(id)));
    if (falhou.length) toast.warning(T.naoLigouAVenda);
  }

  /** As reservas do link que são de outra venda. O nome vem da lista que o cartão já buscou: nenhuma consulta nova. */
  function outras(produto: ComLink & { id: string }, variantId: string | null, linha: string, noCarrinho: ReservasNoCarrinho, propria?: string) {
    if (produto.linkReservedQty === undefined && produto.linkReservedByVariant === undefined) return null;
    const lista = qc.getQueryData<ReservasDaLoja | null>(chaveDasReservas(agora.current.companyId))?.itens || [];
    return outrasDoLink({ produto, variantId, linha, noCarrinho, propria, lista, agora: Date.now() });
  }

  return {
    vender, abrirCondicional, virouCondicional, aoVender, outras,
    /** null = janela fechada. */
    condicional: condicional && condicional.loja === params.companyId ? {
      doCaixa: condicional.doCaixa,
      onClose: () => setCondicional(null),
      onCriada: (c: any) => {
        const { reserva, loja } = condicional;
        setCondicional(null);
        params.aoGuardarCondicional(c, reserva.nome);
        void virouCondicional(loja, [reserva.id]);
      },
    } : null,
  };
}
