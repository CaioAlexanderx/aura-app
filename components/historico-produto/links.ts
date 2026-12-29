// ============================================================
// AURA. — Histórico do produto: endereços (28/12/2026)
//
// Um lugar só para montar e ler o endereço da tela e o de cada acontecimento.
// Toda venda abre AQUELA venda (/vendas?venda=<id>), nunca a lista.
// ============================================================
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { dataValida, diasEntre } from "@/components/calendario-financeiro/regras";
import { diaSP } from "@/utils/planilhaDeVendas";

export const MOD_HISTORICO = "estoque.historico_produto";
export const ROTA_HISTORICO = "/estoque/historico";
export type PeriodoDoHistorico =
  | { tipo: "30" | "90" | "tudo" }
  | { tipo: "faixa"; de: string; ate: string };

export type PedidoDoHistorico = {
  produto: string;
  periodo?: PeriodoDoHistorico;
  /** A loja do `produto`. Sem ela, a loja aberta. */
  loja?: string | null;
  /** Soma as lojas em que a pessoa vê o Estoque. */
  todas?: boolean;
  /** A venda que fica destacada na lista. */
  venda?: string | null;
};

function endereco(rota: string, params: Array<[string, string | null | undefined]>): string {
  const q = params.filter((p) => !!p[1]).map((p) => p[0] + "=" + encodeURIComponent(p[1] as string));
  return rota + (q.length ? "?" + q.join("&") : "");
}

export function rotaDoHistorico(p: PedidoDoHistorico): string {
  const per = p.periodo;
  return endereco(ROTA_HISTORICO, [
    ["produto", p.produto],
    ["periodo", per && per.tipo !== "30" && per.tipo !== "faixa" ? per.tipo : null],
    ["de", per && per.tipo === "faixa" ? per.de : null],
    ["ate", per && per.tipo === "faixa" ? per.ate : null],
    ["loja", p.loja],
    ["escopo", p.todas ? "todas" : null],
    ["venda", p.venda],
  ]);
}

/** Vindo de uma venda: o menor período que ainda mostra aquela venda. */
export function periodoDaVenda(quando: string | null | undefined, hoje: string): PeriodoDoHistorico {
  const dias = quando ? diasEntre(diaSP(quando), hoje) : 0;
  return { tipo: dias < 30 ? "30" : dias < 90 ? "90" : "tudo" };
}

/** O pedido escrito no endereço; sem produto, null. Texto estranho vira o padrão (30 dias). */
export function lerPedido(params: Record<string, unknown>): PedidoDoHistorico | null {
  const produto = valorDoLink(params.produto);
  if (!produto) return null;
  const de = valorDoLink(params.de);
  const ate = valorDoLink(params.ate);
  const tipo = valorDoLink(params.periodo);
  const periodo: PeriodoDoHistorico = dataValida(de) && dataValida(ate) && de <= ate
    ? { tipo: "faixa", de, ate }
    : { tipo: tipo === "90" || tipo === "tudo" ? tipo : "30" };
  return {
    produto, periodo, loja: valorDoLink(params.loja) || null, todas: valorDoLink(params.escopo) === "todas",
    venda: valorDoLink(params.venda) || null,
  };
}

// ── Para onde cada coisa leva ───────────────────────────────
/** Em "Todas as lojas" a venda precisa dizer de que loja é. */
export function rotaDaVenda(vendaId: string, loja?: string | null): string {
  return endereco("/vendas", [["venda", vendaId], ["loja", loja]]);
}
/** O pedido da loja online abre na fila dele, com a folha do pedido por cima. */
export const rotaDoPedidoOnline = (pedidoId: string): string => endereco("/canal", [["tab", "pedidos"], ["order_id", pedidoId]]);
export const rotaDoCliente = (clienteId: string): string => endereco("/clientes", [["cliente", clienteId]]);
/** `campo`: o cadastro já abre na escolha da categoria. */
export const rotaDeEditar = (produtoId: string, campo?: "categoria"): string => endereco("/estoque", [["editar", produtoId], ["campo", campo]]);
