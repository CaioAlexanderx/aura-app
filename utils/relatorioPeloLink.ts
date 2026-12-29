// ============================================================
// AURA. — Relatório de produtos aberto por um link (29/12/2026)
//
//   /financeiro?tab=relatorios&categoria=<id ou nome>&de=<dia>&ate=<dia>&ordem=<ordem>
//
// Um lugar só para montar e ler o endereço ("Ver a categoria toda", no
// histórico do produto). Abre em Personalizado, com um produto por linha. O
// último modelo escolhido pela pessoa não muda: só os chips gravam.
// ============================================================
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { dataValida } from "@/components/calendario-financeiro/regras";
import { COLUNAS, FILTROS_VAZIOS, ORDENS_DE_CUSTO, type ColunaId, type EstadoRelatorio, type OrdemApi } from "@/utils/relatorioProdutos";

export type PedidoDoRelatorio = { categoria: string | null; de: string | null; ate: string | null; ordem: OrdemApi };
/** Saem do endereço quando o pedido é atendido. */
export const PARAMS_DO_RELATORIO = ["categoria", "de", "ate", "ordem"];

const ORDENS = ["nome", ...Object.values(COLUNAS).map((c) => c.ordem).filter(Boolean)] as OrdemApi[];

export function rotaDoRelatorioDeProdutos(p: PedidoDoRelatorio): string {
  const q = [["categoria", p.categoria], ["de", p.de], ["ate", p.ate], ["ordem", p.ordem]].filter((x) => !!x[1]);
  return "/financeiro?tab=relatorios" + q.map((x) => "&" + x[0] + "=" + encodeURIComponent(x[1] as string)).join("");
}

/** O pedido escrito no endereço; sem nenhum, null. Data ou ordem estranha fica de fora. */
export function lerPedidoDoRelatorio(params: Record<string, unknown>): PedidoDoRelatorio | null {
  const categoria = valorDoLink(params.categoria) || null;
  const de = valorDoLink(params.de), ate = valorDoLink(params.ate);
  const datas = dataValida(de) && dataValida(ate) && de <= ate;
  const ordem = valorDoLink(params.ordem) as OrdemApi | undefined;
  const vale = !!ordem && ORDENS.includes(ordem);
  if (!categoria && !datas && !vale) return null;
  return { categoria, de: datas ? (de as string) : null, ate: datas ? (ate as string) : null, ordem: vale ? ordem! : "vendidos" };
}

export function estadoDoPedido(p: PedidoDoRelatorio): EstadoRelatorio {
  const deCusto = ORDENS_DE_CUSTO.includes(p.ordem);
  const daOrdem = (Object.keys(COLUNAS) as ColunaId[]).filter((c) => COLUNAS[c].ordem === p.ordem);
  const colunas: ColunaId[] = ["estoque", "vendidos", "faturamento", ...(p.ordem === "lucro" || p.ordem === "margem" ? (["lucro", "margem"] as ColunaId[]) : daOrdem)];
  return {
    escolha: "personalizado", agrupar: "produto",
    // Por lucro ou margem, só quem vendeu e tem custo entra na fila, como em Comparar.
    filtros: { ...FILTROS_VAZIOS, categoria: p.categoria, ...(deCusto ? { vendeu: true, sem_custo: false } : null) },
    colunas: Array.from(new Set(colunas)), ordem: p.ordem, direcao: p.ordem === "nome" ? "asc" : "desc",
  };
}
