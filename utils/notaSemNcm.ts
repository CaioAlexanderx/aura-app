// ============================================================
// AURA. — Nota pendente por falta de NCM (22/12/2026)
//
// O produto sem NCM não vai mais para a nota como "00000000": a venda fecha
// normal e a nota espera, sem número, até o NCM ser preenchido na própria tela
// (components/nfe55/NotaPendente). O servidor (services/ncmDaNota.js) devolve
// 422 com o código abaixo e a lista de produtos.
// ============================================================
import type { NcmGerado, NcmMaterial } from "@/utils/ncm";

export const CODIGO_SEM_NCM = "NFCE_PRODUTO_SEM_NCM";

/** `sem_cadastro`: vendido só pelo valor (30/12/2026). A nota pede também o nome, e ele vira produto. */
export type ProdutoSemNcm = {
  product_id: string | null; nome: string | null;
  sem_cadastro?: boolean; item_id?: string | null; preco?: number | string | null;
};
/** NCM do item digitado: vale só para a nota que vai sair. */
export type NcmAvulso = { nome: string; ncm: string };

export const TEXTOS_NOTA_PENDENTE = {
  titulo: "Nota fiscal pendente",
  faltaUm: "Falta o NCM. Preencha aqui mesmo.",
  faltaDestes: "Falta o NCM destes produtos. Preencha aqui mesmo.",
  faltaNomeUm: "Faltam o nome e o NCM. Preencha aqui mesmo.",
  faltaNomeDestes: "Falta o nome ou o NCM destes itens. Preencha aqui mesmo.",
  placeholder: "NCM (8 números)",
  gerar: "Gerar",
  naTabela: "Na tabela oficial:",
  inexistente: "Esse NCM não existe na tabela oficial. Confira na nota do fornecedor.",
  semTabela: "Não deu para conferir o NCM agora. Tente de novo.",
  deNovo: "Tentar de novo",
  faltamNumeros: (n: number) => (n === 1 ? "Falta 1 número." : `Faltam ${n} números.`),
  ondeAchar: "Está na nota do fornecedor, ao lado do nome do produto.",
  soNestaNota: "Item digitado, sem cadastro: o NCM vale só para esta nota.",
  deQueMaterial: "De que material é?",
  deQueTecido: "De que tecido é?",
  naoSei: "Não sei",
  salvarEEmitir: "Salvar e emitir a nota",
  emitir: "Emitir a nota",
  salvarEContinuar: "Salvar e continuar",
  emitindo: "Emitindo…",
  faltamProdutos: (n: number) => (n === 1 ? "Falta 1 produto." : `Faltam ${n} produtos.`),
  ficaRegistrado: "Fica registrado que foi você que preencheu.",
  emitida: (n: string | number) => `Nota fiscal #${n} emitida.`,
  salvo: (n: number) => (n > 1
    ? "NCM salvo nos produtos. Vale para as próximas vendas."
    : "NCM salvo no produto. Vale para as próximas vendas."),
  verOQueFalta: "Ver o que falta",
  // Venda sem cadastro (textos da Nina, 30/12/2026).
  oQueFoiVendido: "O que foi vendido",
  exemploDoNome: "vestido azul",
  precisaDoNome: "A nota precisa do nome do que foi vendido.",
  ficaGuardado: (preco: string) => `Fica guardado no Estoque como produto, com este nome e ${preco}.`,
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
  return !!nota && nota.status === "pendente" && /faltam? o (nome (e|ou) o )?NCM|está sem NCM/i.test(nota.error_message || "");
}

/** Embaixo de "Nota fiscal pendente", a frase começa direto pelo que falta. */
export function motivoDaPendente(mensagem: string | null | undefined): string {
  return String(mensagem || "").replace(/^A nota ficou pendente: (.)/, (_t, letra) => letra.toUpperCase());
}

/** Só o que falta, sem mandar ao cadastro: a própria tela resolve. */
export function soOQueFalta(mensagem: string | null | undefined): string {
  return motivoDaPendente(mensagem)
    .replace(/ Preencha no cadastro (do produto|de cada produto) e emita a nota\.$/, "")
    .replace(/ Preencha e emita a nota\.$/, "")
    .replace(/ (Cadastre no Estoque com o NCM, troque|"[^"]*" foi digitado na venda, sem cadastro: cadastre no Estoque com o NCM, troque) o item na venda e emita a nota\.$/, "");
}

const ROTULOS: Record<NcmMaterial, string> = {
  algodao: "Algodão", viscose: "Viscose", sintetico: "Sintético", couro: "Couro", tecido: "Tecido", outro: "Outro material",
};

export function rotuloDoMaterial(m: NcmMaterial, g: NcmGerado): string {
  const fibra = g.tipo === "pergunta" && g.sobre === "fibra";
  if (m === "sintetico") return fibra ? "Poliéster ou outro sintético" : g.group === "bolsa" ? "Sintético (plástico)" : ROTULOS.sintetico;
  if (m === "outro") return fibra ? (g.group === "acessorio" ? ROTULOS.outro : "Linho ou outro") : "Outro material (palha, por exemplo)";
  return ROTULOS[m];
}

/** O que a sugestão supôs, dito junto da descrição. `fibra`: só quando foi "Não sei". */
export function avisoDoNcm(tecido: "malha" | "plano" | null, fibra: NcmMaterial | null): string {
  const f = fibra === "algodao" ? "algodão" : fibra ? "poliéster" : null;
  const t = tecido === "plano" ? "tecido plano" : tecido;
  if (t && f) return `Supomos ${t} e ${f}: confira antes de emitir.`;
  if (f) return `Supomos ${f}: confira antes de emitir.`;
  if (tecido === "plano") return "Supomos tecido plano, não malha: confira.";
  return t ? "Supomos malha, não tecido plano: confira." : "";
}

/** "Posição > Grupo > Folha" da tabela, sem os termos de Portugal que ela traz. */
export function descricaoOficial(d: string | null | undefined): { folha: string; posicao: string } {
  const partes = String(d || "").replace(/\s*\([^)]*\*\)/g, "").split(" > ").map((x) => x.trim().replace(/\.$/, "")).filter(Boolean);
  const [posicao, ...resto] = partes;
  if (!resto.length) return { folha: posicao || "", posicao: "" };
  return { folha: resto.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(", "), posicao };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id do cadastro. A variação chega como "<id>__<variação>"; linha avulsa não tem cadastro. */
export function idDoCadastro(id: string | null | undefined): string | null {
  const base = String(id || "").split("__")[0];
  return UUID.test(base) ? base : null;
}

/** Como a nota pendente volta para o /emit pela lista de Notas: com o que ela já guardou. */
export function corpoDaPendente(nota: any): any {
  const lista = (v: any) => {
    if (Array.isArray(v)) return v;
    try { const p = JSON.parse(String(v || "")); return Array.isArray(p) ? p : null; } catch { return null; }
  };
  const payments = lista(nota.payment_method);
  return {
    nota_pendente_id: nota.id,
    ...(nota.sale_id ? { sale_id: nota.sale_id } : {}),
    tipo: "nfce",
    items: lista(nota.items) || [],
    customer_cpf: nota.customer_cpf || undefined,
    customer_name: nota.customer_name || undefined,
    ...(payments ? { payments } : { payment_method: nota.payment_method || undefined }),
  };
}
