// ============================================================
// Configurações: busca e visibilidade (PR A, 29/11/2026)
//
// A busca do início procura no nome do ajuste, nas palavras parecidas e no
// nome do grupo, sem acento ("cartao" acha "Cartão") e sem hífen ("e-mail"
// acha "email"). Cada resultado leva a /configuracoes/<grupo>?foco=<ajuste>,
// o foco que já existe (FocoNaSecao).
//
// Visibilidade: tudo sai de um ContextoDeAcesso. Sem acesso, o ajuste some do
// menu, do índice, do início e da busca, sem cadeado. Contagem e estado só
// com dado já carregado. Função pura: sem React, sem rede.
// ============================================================
import { AJUSTES, PLANOS_ROTULO, textoDaEquipe, textoDeConvites, textoDePessoas, type AjusteDef } from "./ajustes";
import { GRUPOS, grupoDaChave, rotaDoGrupo, type ChaveGrupo, type GrupoDef, type SecaoDoGrupo } from "./grupos";
import type { ContextoDeAcesso, EstadoDoAjuste } from "./contexto";
import { lerPrazoDoValeEmDias, lerValeTrocaLigado } from "@/utils/valeTroca";
import { lerImpressaoAutomaticaLigada } from "@/utils/impressaoAutomatica";

/** Minúsculas, sem acento e sem hífen: a forma em que a busca compara. */
export function normalizar(s: unknown): string {
  return String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// ── Visibilidade ─────────────────────────────────────────────────────
export function ajustesVisiveis(c: ContextoDeAcesso): AjusteDef[] {
  return AJUSTES.filter((a) => a.quando(c));
}

/** Em visão consolidada, os grupos "Da loja" abrem em "Escolha a loja", exceto E-mails sem loja de que a pessoa é dona. */
export function grupoVisivel(chave: ChaveGrupo, c: ContextoDeAcesso): boolean {
  const g = grupoDaChave(chave);
  if (!g) return false;
  // Aparelhos: só pelo módulo, também no consolidado (abre com todas as lojas).
  if (c.consolidado && g.secao === "Da loja" && chave !== "aparelhos") {
    if (chave === "avisos") return c.empresasDoDono > 0 || c.avisoNoCelular;
    return c.lojas > 0;
  }
  return ajustesVisiveis(c).some((a) => a.grupo === chave);
}

export function gruposVisiveis(c: ContextoDeAcesso): GrupoDef[] {
  return GRUPOS.filter((g) => grupoVisivel(g.chave, c));
}

export function gruposDaSecao(secao: "Da loja" | "Seus", c: ContextoDeAcesso): GrupoDef[] {
  return gruposVisiveis(c).filter((g) => g.secao === secao);
}

/** Seções (blocos) do grupo que a pessoa vê: o índice "Nesta página". */
export function secoesVisiveis(chave: ChaveGrupo, c: ContextoDeAcesso): SecaoDoGrupo[] {
  const g = grupoDaChave(chave);
  if (!g) return [];
  const vis = ajustesVisiveis(c).filter((a) => a.grupo === chave);
  return g.secoes.filter((s) => vis.some((a) => a.secao === (s.junto || s.id)));
}

// ── Busca ────────────────────────────────────────────────────────────
export type ResultadoDaBusca = {
  ajuste: AjusteDef;
  grupoNome: string;
  href: string;
  estado: EstadoDoAjuste | null;
};

export function rotaDoAjuste(a: AjusteDef): string {
  return rotaDoGrupo(a.grupo) + "?foco=" + encodeURIComponent(a.id);
}

export function buscar(c: ContextoDeAcesso, consulta: string, limite = 8): ResultadoDaBusca[] {
  const termos = normalizar(consulta).split(" ").filter(Boolean);
  if (termos.length === 0) return [];
  const pontuados: Array<{ a: AjusteDef; pontos: number; ordem: number }> = [];
  ajustesVisiveis(c).forEach((a, ordem) => {
    const g = grupoDaChave(a.grupo);
    const nome = normalizar(a.nome);
    const palavras = normalizar(a.palavras);
    const todo = nome + " " + palavras + " " + normalizar(g ? g.nome : "");
    if (!termos.every((t) => todo.includes(t))) return;
    // Nome primeiro, depois as palavras parecidas, depois o grupo.
    const pontos = termos.reduce((soma, t) => soma + (nome.startsWith(t) ? 3 : nome.includes(t) ? 2 : palavras.includes(t) ? 1 : 0), 0);
    pontuados.push({ a, pontos, ordem });
  });
  pontuados.sort((x, y) => y.pontos - x.pontos || x.ordem - y.ordem);
  return pontuados.slice(0, limite).map(({ a }) => ({
    ajuste: a,
    grupoNome: (grupoDaChave(a.grupo) || { nome: "" }).nome,
    href: rotaDoAjuste(a),
    estado: a.estado ? a.estado(c) : null,
  }));
}

export function textoDaContagem(n: number): string {
  return n === 1 ? "1 ajuste encontrado" : n + " ajustes encontrados";
}

/** "Experimente": só as palavras que, para esta pessoa, acham alguma coisa. */
export const SUGESTOES_DE_BUSCA = ["estoque", "cartão", "etiqueta", "e-mail"];
export function sugestoesComResultado(c: ContextoDeAcesso): string[] {
  return SUGESTOES_DE_BUSCA.filter((s) => buscar(c, s, 1).length > 0);
}

// ── Textos do trilho e do início (só com dado carregado) ─────────────
const DIAS_PLURAL: Record<number, string> = { 0: "domingos", 1: "segundas", 2: "terças", 3: "quartas", 4: "quintas", 5: "sextas", 6: "sábados" };

function contagemLigadas(c: ContextoDeAcesso): number | null {
  if (!c.pdv) return null;
  const funcoes = ajustesVisiveis(c).filter((a) => a.grupo === "funcoes");
  return funcoes.filter((a) => {
    const e = a.estado ? a.estado(c) : null;
    return e != null && !e.desligado;
  }).length;
}

/** Legenda de cada grupo no trilho e na lista do celular. */
export function resumoDoGrupo(g: GrupoDef, c: ContextoDeAcesso): string {
  if (c.consolidado && g.chave === "aparelhos") return "Todas as lojas";
  if (c.consolidado && g.secao === "Da loja") return "Escolha a loja";
  if (g.chave === "conta") return (PLANOS_ROTULO[c.plano] || "Seu plano") + " · seu acesso";
  if (g.chave === "funcoes") {
    const n = contagemLigadas(c);
    if (n == null) return g.resumo;
    return n === 0 ? "Nenhuma ligada" : n === 1 ? "1 ligada" : n + " ligadas";
  }
  if (g.chave === "equipe") return textoDaEquipe(c) || g.resumo;
  if (g.chave === "avisos" && c.relatorio && c.relatorio.ligado && c.relatorio.dia != null && DIAS_PLURAL[c.relatorio.dia]) {
    return "Relatório às " + DIAS_PLURAL[c.relatorio.dia];
  }
  return g.resumo;
}

const NOMES_CURTOS: Record<string, string> = { "venda-condicional": "Condicional", "frete-e-entrega": "Frete" };

export type EtiquetaDoCartao = { texto: string; desligado?: boolean };

/** Etiquetas do cartão do início. Sem dado carregado, sem etiqueta. */
export function etiquetasDoGrupo(chave: ChaveGrupo, c: ContextoDeAcesso): EtiquetaDoCartao[] {
  const out: EtiquetaDoCartao[] = [];
  const pdv = c.pdv;
  if (chave === "caixa" && pdv) {
    if (pdv.require_customer === true) out.push({ texto: "Identificar cliente" });
    if (lerValeTrocaLigado(null, pdv as any)) out.push({ texto: "Vale-troca " + lerPrazoDoValeEmDias(pdv as any) + " dias" });
    if (!(pdv as any).allow_sale_without_stock) out.push({ texto: "Sem estoque desligado", desligado: true });
  } else if (chave === "funcoes" && pdv) {
    const todas = ajustesVisiveis(c).filter((a) => a.grupo === "funcoes" && a.id !== "termos-da-garantia");
    const ligadas = todas.filter((a) => { const e = a.estado ? a.estado(c) : null; return e != null && !e.desligado; });
    ligadas.slice(0, 3).forEach((a) => out.push({ texto: NOMES_CURTOS[a.id] || a.nome }));
    const desligadas = todas.length - ligadas.length;
    if (desligadas > 0) out.push({ texto: "+" + desligadas + (desligadas === 1 ? " desligada" : " desligadas"), desligado: true });
  } else if (chave === "impressao" && pdv) {
    const d = (pdv as any).label_design;
    if (d === "classico") out.push({ texto: "Etiqueta Clássico" });
    else if (d === "editorial") out.push({ texto: "Etiqueta Editorial" });
    if (lerImpressaoAutomaticaLigada(pdv)) out.push({ texto: "Cupom automático" });
  } else if (chave === "loja") {
    if (c.frente) out.push({ texto: c.frente });
    if (c.regime) out.push({ texto: c.regime });
  } else if (chave === "equipe") {
    const e = c.equipeLida;
    if (e) {
      out.push({ texto: textoDePessoas(e.ativas) });
      if (e.pendentes > 0) out.push({ texto: textoDeConvites(e.pendentes), desligado: true });
    } else if (c.pessoas != null) out.push({ texto: textoDaEquipe(c)! });
  } else if (chave === "avisos" && c.relatorio && c.relatorio.ligado && c.relatorio.dia != null && c.relatorio.hora != null && DIAS_PLURAL[c.relatorio.dia]) {
    out.push({ texto: "Relatório às " + DIAS_PLURAL[c.relatorio.dia] + ", " + c.relatorio.hora + "h" });
  } else if (chave === "conta") {
    if (PLANOS_ROTULO[c.plano]) out.push({ texto: PLANOS_ROTULO[c.plano] });
    if (c.lojas > 1) out.push({ texto: c.lojas + " lojas" });
  }
  return out;
}

// ── "Ficam na própria tela" ──────────────────────────────────────────
export type AtalhoDeTela = { chave: string; nome: string; rota: string };
const ATALHOS: Array<AtalhoDeTela & { modulo: string }> = [
  { chave: "nfe", nome: "Nota fiscal", rota: "/nfe", modulo: "nfe" },
  { chave: "whatsapp", nome: "WhatsApp da loja", rota: "/whatsapp", modulo: "whatsapp" },
  { chave: "crediario", nome: "Regras do crediário", rota: "/crediario/settings", modulo: "crediario.config" },
  { chave: "canal", nome: "Loja online", rota: "/canal", modulo: "canal" },
];
/** Só os módulos que a pessoa vê. */
export function atalhosDasTelas(c: ContextoDeAcesso): AtalhoDeTela[] {
  if (c.consolidado) return [];
  return ATALHOS.filter((a) => c.modulos.has(a.modulo)).map(({ chave, nome, rota }) => ({ chave, nome, rota }));
}

export function numeroPorExtenso(n: number): string {
  return ["nenhum", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito"][n] || String(n);
}
