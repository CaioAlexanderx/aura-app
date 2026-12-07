// ============================================================
// AURA. — Conexão com o ChatGPT: textos e regras puras (07/12/2026)
//
// Os textos do mockup aprovado (docs/mockups/chatgpt-conexao-aura.html) que
// dependem do dado: nome e descrição de cada item, a frase do "Fica de fora",
// a etiqueta "Sem Financeiro", as datas do cartão de conexão e a loja que
// abre marcada. Sem React e sem rede, para testar sem montar tela.
// ============================================================

export type DefDoItem = {
  /** Nome no consentimento ("Vendas"). */
  nome: string;
  /** Descrição curta ao lado do nome ("resumo e histórico"). */
  descricao: string;
  /** Ícone (chave de ICONES_IA). */
  icone: string;
  /** "o Financeiro", "as Notas fiscais": para a frase do "Fica de fora". */
  comArtigo: string;
};

// O contrato não fixa as chaves dos itens: aceitamos o nome da ferramenta, o
// do módulo e as formas mais prováveis. Chave desconhecida vira o próprio
// texto, com a primeira letra maiúscula e sem descrição.
const ITENS: Record<string, DefDoItem> = {
  vendas: { nome: "Vendas", descricao: "resumo e histórico", icone: "vendas", comArtigo: "as Vendas" },
  produtos: { nome: "Produtos", descricao: "o que vende mais e o que vende menos", icone: "produtos", comArtigo: "os Produtos" },
  estoque: { nome: "Estoque", descricao: "o que tem e o que está acabando", icone: "estoque", comArtigo: "o Estoque" },
  clientes: { nome: "Clientes", descricao: "nome e histórico de compras", icone: "clientes", comArtigo: "os Clientes" },
  fiscal: { nome: "Notas fiscais", descricao: "conferência das notas emitidas", icone: "notas", comArtigo: "as Notas fiscais" },
  financeiro: { nome: "Financeiro", descricao: "resumo de entradas e saídas", icone: "financeiro", comArtigo: "o Financeiro" },
  contas_a_receber: { nome: "Contas a receber e crediário", descricao: "quem deve e quanto", icone: "receber", comArtigo: "as Contas a receber" },
  relatorio: { nome: "Relatório gerencial", descricao: "o retrato do mês", icone: "relatorio", comArtigo: "o Relatório gerencial" },
};

const SINONIMOS: Record<string, string> = {
  venda: "vendas", sales: "vendas", historico_vendas: "vendas",
  produto: "produtos", products: "produtos",
  inventario: "estoque", inventory: "estoque",
  cliente: "clientes", customers: "clientes",
  notas: "fiscal", notas_fiscais: "fiscal", nfe: "fiscal", nfce: "fiscal",
  finance: "financeiro", financas: "financeiro",
  contas_receber: "contas_a_receber", receber: "contas_a_receber", crediario: "contas_a_receber", contas_a_receber_e_crediario: "contas_a_receber", accounts_receivable: "contas_a_receber",
  relatorio_gerencial: "relatorio", relatorios: "relatorio", report: "relatorio",
};

/** "Contas-a-Receber" → "contas_a_receber". */
export function normalizarChave(chave: unknown): string {
  return String(chave == null ? "" : chave)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function chaveCanonica(chave: unknown): string {
  const k = normalizarChave(chave);
  return SINONIMOS[k] || k;
}

export function defDoItem(chave: unknown): DefDoItem {
  const k = chaveCanonica(chave);
  const d = ITENS[k];
  if (d) return d;
  const solto = String(chave == null ? "" : chave).replace(/[_-]+/g, " ").trim();
  const nome = solto ? solto.charAt(0).toUpperCase() + solto.slice(1) : "Outros dados";
  return { nome, descricao: "", icone: "relatorio", comArtigo: nome };
}

/** "Sem Financeiro": a etiqueta do cartão de conexão para cada item de fora. */
export function etiquetaDoItemDeFora(chave: unknown): string {
  return "Sem " + defDoItem(chave).nome;
}

/** Junta com vírgula e "nem" ("o Financeiro nem as Notas fiscais"). */
function juntarComNem(partes: string[]): string {
  if (partes.length <= 1) return partes[0] || "";
  return partes.slice(0, -1).join(", ") + " nem " + partes[partes.length - 1];
}

/**
 * A frase pêssego embaixo dos itens que ficaram de fora:
 * "Seu acesso na equipe não inclui o Financeiro. Se precisar, peça para quem cuida da loja liberar."
 * O `motivo` do item é a permissão que falta (chave); sem ele, vale o próprio item.
 */
export function fraseDoFicaDeFora(itens: Array<{ chave: string; liberado: boolean; motivo?: string | null }>): string | null {
  const fora = itens.filter((i) => !i.liberado);
  if (fora.length === 0) return null;
  // Motivo já escrito como frase pelo backend: vale como veio.
  const frases: string[] = [];
  fora.forEach((i) => {
    const m = String(i.motivo || "").trim();
    if (/\s/.test(m) && m.length > 24 && frases.indexOf(m) < 0) frases.push(m);
  });
  if (frases.length > 0) return frases.join(" ");
  const vistos: string[] = [];
  fora.forEach((i) => {
    const base = i.motivo && String(i.motivo).trim() ? i.motivo : i.chave;
    const txt = defDoItem(base).comArtigo;
    if (vistos.indexOf(txt) < 0) vistos.push(txt);
  });
  return "Seu acesso na equipe não inclui " + juntarComNem(vistos) + ". Se precisar, peça para quem cuida da loja liberar.";
}

const NUMERAIS = ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];

/** "Os números das duas somados" (quantas lojas entram no "Todas as lojas"). */
export function textoDoTodas(qtdLojas: number): string {
  const n = Math.max(0, Math.floor(qtdLojas || 0));
  if (n >= 2 && n < NUMERAIS.length) return "Os números das " + NUMERAIS[n] + " somados";
  return "Os números de todas somados";
}

/** A loja que abre marcada: a loja em que a pessoa está, senão a primeira. */
export function escopoInicial(lojas: Array<{ id: string }>, lojaAtual?: string | null): string | null {
  if (!lojas || lojas.length === 0) return null;
  if (lojaAtual && lojas.some((l) => l.id === lojaAtual)) return lojaAtual;
  return lojas[0].id;
}

/** "MA" de "Marina Alves"; "B" de "Bia". */
export function iniciais(nome: unknown): string {
  const partes = String(nome == null ? "" : nome).trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const a = partes[0].charAt(0);
  const b = partes.length > 1 ? partes[partes.length - 1].charAt(0) : "";
  return (a + b).toUpperCase();
}

export function primeiroNome(nome: unknown): string {
  return String(nome == null ? "" : nome).trim().split(/\s+/)[0] || "";
}

/** Papel da pessoa na loja, para a linha de quem está logado ("Dona", "Vendedora"). */
export function rotuloDoPapel(memberRole: unknown): string {
  const r = String(memberRole == null ? "" : memberRole).trim();
  const k = r.toLowerCase();
  if (!r || k === "owner") return "Dona";
  if (k === "admin") return "Administradora";
  if (k === "member" || k === "colaborador") return "Equipe";
  return r.charAt(0).toUpperCase() + r.slice(1);
}

/** O papel abaixo do nome no cartão da conexão: "dona", "administradora",
 *  ou o rótulo da loja com a primeira letra minúscula. Sem papel, nada. */
export function papelAbaixoDoNome(papel: unknown): string | null {
  const r = String(papel == null ? "" : papel).trim();
  if (!r) return null;
  const rotulo = rotuloDoPapel(r);
  return rotulo.charAt(0).toLowerCase() + rotulo.slice(1);
}

// ── Datas do cartão de conexão (fuso dos lojistas) ───────────────────
const FUSO = "America/Sao_Paulo";

function partesDaData(d: Date): { dia: string; mes: string; ano: string; hora: string; minuto: string } {
  const f = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const p: Record<string, string> = {};
  f.formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  return { dia: p.day, mes: p.month, ano: p.year, hora: p.hour === "24" ? "00" : p.hour, minuto: p.minute };
}

function dataValida(iso: unknown): Date | null {
  if (!iso) return null;
  const d = new Date(String(iso));
  return isNaN(d.getTime()) ? null : d;
}

/** "02/12/2026". */
export function textoDaData(iso: unknown): string {
  const d = dataValida(iso);
  if (!d) return "—";
  const p = partesDaData(d);
  return p.dia + "/" + p.mes + "/" + p.ano;
}

/** "Hoje, 09:14", "Ontem, 17:40", "28/11/2026" ou "Ainda não usou". */
export function textoDoUltimoUso(iso: unknown, agora: Date = new Date()): string {
  const d = dataValida(iso);
  if (!d) return "Ainda não usou";
  const p = partesDaData(d);
  const dia = p.dia + "/" + p.mes + "/" + p.ano;
  const hoje = partesDaData(agora);
  const ontem = partesDaData(new Date(agora.getTime() - 24 * 60 * 60 * 1000));
  const hora = p.hora + ":" + p.minuto;
  if (dia === hoje.dia + "/" + hoje.mes + "/" + hoje.ano) return "Hoje, " + hora;
  if (dia === ontem.dia + "/" + ontem.mes + "/" + ontem.ano) return "Ontem, " + hora;
  return dia;
}

/** O escopo de "Todas as lojas" (o cartão fala "das lojas" em vez de "da loja"). */
export function ehTodasAsLojas(escopo: unknown): boolean {
  return normalizarChave(escopo) === "todas_as_lojas" || normalizarChave(escopo) === "todas";
}
