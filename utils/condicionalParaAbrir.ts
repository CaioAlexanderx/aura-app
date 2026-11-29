// ============================================================
// AURA. — "Ver a condicional" do Caixa: o recado que atravessa a navegação (29/11/2026)
//
// O aviso "Condicional C-XXXX guardada" leva a /vendas?tab=condicionais&condicional=<id>&loja=<id>.
// Só o parâmetro da URL não bastou na Aura QA (Caixa recarregado, Vendas ainda não montada: a
// pessoa caía na lista, sem a gaveta). O parâmetro é lido numa tela que o expo-router também limpa
// da URL logo depois de ler, e a aba só monta quando o interruptor da loja e o módulo respondem.
//
// Por isso o aviso também deixa aqui, em memória, o pedido "abra esta condicional": a aba Condicionais
// consome ao montar (e a tela de Vendas já abre na aba certa). Vale 30 s, para um pedido esquecido
// nunca abrir uma gaveta de surpresa mais tarde. Funções puras, sem React.
// ============================================================

export const VALIDADE_DO_PEDIDO_MS = 30_000;

type Pedido = { id: string; loja: string | null; em: number };

let pendente: Pedido | null = null;

/** O aviso do Caixa pede: abra esta condicional quando a aba montar. */
export function pedirParaAbrirCondicional(id: string | null | undefined, loja: string | null | undefined, agora: number = Date.now()): void {
  const limpo = String(id || "").trim();
  if (!limpo || limpo === "undefined" || limpo === "null") { pendente = null; return; }
  pendente = { id: limpo, loja: loja ? String(loja) : null, em: agora };
}

/** Olha sem consumir (a tela de Vendas decide a aba inicial por aqui). */
export function espiarCondicionalParaAbrir(agora: number = Date.now()): { id: string; loja: string | null } | null {
  if (!pendente) return null;
  if (agora - pendente.em > VALIDADE_DO_PEDIDO_MS) { pendente = null; return null; }
  return { id: pendente.id, loja: pendente.loja };
}

/** A aba Condicionais consome: devolve o pedido (se ainda vale) e o apaga. */
export function consumirCondicionalParaAbrir(agora: number = Date.now()): { id: string; loja: string | null } | null {
  const p = espiarCondicionalParaAbrir(agora);
  pendente = null;
  return p;
}

/** Só para os testes. */
export function __zerarCondicionalParaAbrir(): void { pendente = null; }

/** O id da condicional recém-guardada, venha a resposta com `id` ou embrulhada (`condicional.id`, `condicional_id`). */
export function idDaCondicionalGuardada(c: any): string | null {
  const candidato = c && (c.id ?? (c.condicional && c.condicional.id) ?? c.condicional_id);
  const s = candidato == null ? "" : String(candidato).trim();
  return s && s !== "undefined" && s !== "null" ? s : null;
}
