// ============================================================
// AURA. — Nota pendente por falta de NCM (22/12/2026)
//
// O produto sem NCM não vai mais para a nota como "00000000": a venda fecha
// normal e a nota espera, sem número, até o NCM entrar no cadastro. O
// servidor (services/ncmDaNota.js) devolve 422 com o código abaixo e a lista
// de produtos; a frase dele é a que o lojista lê em todas as telas.
// ============================================================
export const CODIGO_SEM_NCM = "NFCE_PRODUTO_SEM_NCM";

export type ProdutoSemNcm = { product_id: string | null; nome: string };

export const TEXTOS_NOTA_PENDENTE = {
  titulo: "Nota fiscal pendente",
  preencher: "Preencher o NCM",
  emitir: "Emitir a nota",
  verOQueFalta: "Ver o que falta",
  destes: "Falta o NCM destes produtos:",
  semCadastro: "Digitado, sem cadastro: cadastre no Estoque com o NCM e troque o item na venda.",
  semPermissao: "Peça para quem cuida do estoque preencher o NCM.",
  eMais: (n: number) => `e mais ${n} ${n === 1 ? "produto" : "produtos"}`,
  produtoNaoAchado: "Não achei esse produto no estoque desta loja. Procure pelo nome na lista.",
} as const;

/** O erro do /emit é falta de NCM? Devolve os produtos (pode ser lista vazia); senão, null. */
export function semNcmDoErro(err: any): ProdutoSemNcm[] | null {
  const d = err && err.data;
  if (!d || d.code !== CODIGO_SEM_NCM) return null;
  return Array.isArray(d.produtos) ? d.produtos : [];
}

type NotaComMotivo = { status?: string | null; error_message?: string | null } | null | undefined;

/** A nota gravada espera o NCM? (A pendente da troca pode ter outro motivo.) */
export function esperaNcm(nota: NotaComMotivo): boolean {
  return !!nota && nota.status === "pendente" && /falta o NCM|está sem NCM/i.test(nota.error_message || "");
}

/** Dos itens da venda, os que a frase da nota cita. */
export function produtosCitados(
  mensagem: string | null | undefined,
  itens: { product_id?: string | null; product_name?: string | null }[] | null | undefined,
): ProdutoSemNcm[] {
  const m = mensagem || "";
  const vistos = new Set<string>();
  const achados: ProdutoSemNcm[] = [];
  for (const i of itens || []) {
    const nome = String(i.product_name || "").trim();
    const chave = i.product_id || nome;
    if (!nome || vistos.has(chave) || !m.includes(`"${nome}"`)) continue;
    vistos.add(chave);
    achados.push({ product_id: i.product_id || null, nome });
  }
  return achados;
}

/** Embaixo de "Nota fiscal pendente", a frase começa direto pelo que falta. */
export function motivoDaPendente(mensagem: string | null | undefined): string {
  return String(mensagem || "").replace(/^A nota ficou pendente: (.)/, (_t, letra) => letra.toUpperCase());
}

/** Quantos produtos aparecem por nome; o resto vira "e mais N produtos". */
export const MAX_PRODUTOS = 3;

/** Os que aparecem e quantos sobram. A frase gravada só cita 3 e diz "e mais N". */
export function produtosDoAviso(produtos: ProdutoSemNcm[], mensagem?: string | null): { linhas: ProdutoSemNcm[]; resto: number } {
  const linhas = produtos.slice(0, MAX_PRODUTOS);
  const naFrase = Number((/" e mais (\d+)\. /.exec(mensagem || "") || [])[1] || 0);
  return { linhas, resto: Math.max(produtos.length - linhas.length, linhas.length ? naFrase : 0) };
}

/** Só o que falta, sem dizer para preencher: quem lê não pode mexer no estoque. */
export function soOQueFalta(mensagem: string | null | undefined): string {
  return motivoDaPendente(mensagem).replace(/ Preencha no cadastro (do produto|de cada produto) e emita a nota\.$/, "");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id do cadastro. A variação chega como "<id>__<variação>"; linha avulsa não tem cadastro. */
export function idDoCadastro(id: string | null | undefined): string | null {
  const base = String(id || "").split("__")[0];
  return UUID.test(base) ? base : null;
}

/** Abre o Estoque com o cadastro do produto; do Caixa, volta para ele ao salvar. */
export function rotaDoCadastro(id: string, voltaAoCaixa = false): string {
  return `/estoque?produto=${encodeURIComponent(id)}${voltaAoCaixa ? "&depois=pdv" : ""}`;
}

/** Como a nota pendente do pedido online (sem venda) volta para o /emit. */
export function corpoDaPendente(nota: any): any {
  const lista = (v: any) => {
    if (Array.isArray(v)) return v;
    try { const p = JSON.parse(String(v || "")); return Array.isArray(p) ? p : null; } catch { return null; }
  };
  const payments = lista(nota.payment_method);
  return {
    nota_pendente_id: nota.id,
    tipo: "nfce",
    items: lista(nota.items) || [],
    customer_cpf: nota.customer_cpf || undefined,
    customer_name: nota.customer_name || undefined,
    ...(payments ? { payments } : { payment_method: nota.payment_method || undefined }),
  };
}
