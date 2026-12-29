// ============================================================
// AURA. — Atalhos do Painel: o catálogo e quem vê cada um (28/12/2026)
//
// Cada atalho abre a JANELA da ação, nunca a tela geral. Quem não tem o módulo
// (plano, liberação da loja ou permissão) simplesmente não vê o atalho: nada
// de cadeado. `escolha` já fica pronta para a personalização por pessoa
// (entrega 3); sem ela, valem os de fábrica, na ordem do catálogo.
// ============================================================
export type ChaveDeAtalho =
  | "produto" | "chegou" | "etiquetas" | "importar" | "receber" | "troca"
  | "cliente" | "despesa" | "fiado" | "nota";

export type AtalhoDoPainel = {
  chave: ChaveDeAtalho;
  nome: string;
  /** O que abre, embaixo do nome. */
  abre: string;
  /** Traço do ícone (24 x 24). */
  icone: string;
  mod: string;
  link: string;
  /** Cor só onde ela diz alguma coisa: dinheiro que entra ou que sai. Sem ela, violeta. */
  tom?: "bom" | "ruim";
  /** Muda o estoque: quem está em "Estoque só consulta" não vê. */
  mexeNoEstoque?: boolean;
};

export const MAX_DE_ATALHOS = 8;
export const LINK_NOVA_VENDA = "/pdv";

export const CATALOGO_DE_ATALHOS: AtalhoDoPainel[] = [
  { chave: "produto", nome: "Novo produto", abre: "Abre o cadastro no Estoque", icone: "M12 5v14 M5 12h14", mod: "estoque", link: "/estoque?novo=produto", mexeNoEstoque: true },
  { chave: "chegou", nome: "Chegou mercadoria", abre: "Nota, planilha ou lista", icone: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12", mod: "estoque", link: "/estoque?chegou=mercadoria", mexeNoEstoque: true },
  { chave: "etiquetas", nome: "Etiquetas", abre: "Abre a impressão", icone: "M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z M7 7h.01", mod: "estoque", link: "/estoque?aba=etiquetas", mexeNoEstoque: true },
  { chave: "importar", nome: "Importar produtos", abre: "Planilha, lista ou nota", icone: "M12 16V4 M7 9l5-5 5 5 M5 20h14", mod: "estoque", link: "/estoque?novo=varios", mexeNoEstoque: true },
  { chave: "receber", nome: "Receber parcela", abre: "Busca o cliente no Crediário", icone: "M19 5L5 19 M6.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M17.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z", mod: "crediario", link: "/crediario?receber=1", tom: "bom" },
  { chave: "troca", nome: "Trocar ou devolver", abre: "Abre a troca no Caixa", icone: "M17 1l4 4-4 4 M3 11V9a4 4 0 014-4h14 M7 23l-4-4 4-4 M21 13v2a4 4 0 01-4 4H3", mod: "pdv", link: "/pdv?troca=1" },
  { chave: "cliente", nome: "Novo cliente", abre: "Abre o cadastro", icone: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2 M9 11a4 4 0 100-8 4 4 0 000 8z M19 8v6 M22 11h-6", mod: "clientes", link: "/clientes?novo=cliente" },
  { chave: "despesa", nome: "Nova despesa", abre: "Abre o lançamento", icone: "M7 17L17 7 M8 7h9v9", mod: "financeiro", link: "/financeiro?novo=despesa", tom: "ruim" },
  { chave: "fiado", nome: "Vender a prazo", abre: "Novo lançamento no Crediário", icone: "M12 22a10 10 0 100-20 10 10 0 000 20z M12 6v6l4 2", mod: "crediario", link: "/crediario?novo=1" },
  { chave: "nota", nome: "Emitir nota", abre: "Abre a nota fiscal", icone: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8", mod: "nfe", link: "/nfe?tab=nfce" },
];

export function atalhosDoPainel(p: {
  visiveis: Set<string>;
  /** Perfil "Estoque só consulta", ou a permissão ainda carregando. */
  semMexerNoEstoque?: boolean;
  /** Os que a pessoa escolheu, na ordem dela. null = os de fábrica. */
  escolha?: ChaveDeAtalho[] | null;
}): AtalhoDoPainel[] {
  const dela = CATALOGO_DE_ATALHOS.filter((a) => p.visiveis.has(a.mod) && !(a.mexeNoEstoque && p.semMexerNoEstoque));
  const lista = p.escolha
    ? p.escolha.map((chave) => dela.find((a) => a.chave === chave)).filter((a): a is AtalhoDoPainel => !!a)
    : dela;
  return lista.slice(0, MAX_DE_ATALHOS);
}
