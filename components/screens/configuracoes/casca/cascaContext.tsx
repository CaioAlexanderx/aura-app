// ============================================================
// Configurações: contexto da casca (PR A, 29/11/2026)
//
// A casca (app/(tabs)/configuracoes/_layout.tsx) calcula uma vez o acesso, a
// largura da área e o modo (celular, médio, largo). Os grupos e o início leem
// daqui, sem refazer consulta nem refetch.
//
// Breakpoints pela largura REAL da área (não da janela: o app tem uma barra
// lateral própria à esquerda no desktop):
//   >= 1120  menu + conteúdo + índice "Nesta página" à direita
//   768-1119 menu + conteúdo, com o índice em chips presos no topo
//   <  768   celular: o início é a lista; o grupo é página própria com "‹ Configurações"
// ============================================================
import React, { createContext, useContext } from "react";
import type { ContextoDeAcesso } from "./contexto";

export type ModoDaCasca = "celular" | "medio" | "largo";

export const LARGURA_LARGO = 1120;
export const LARGURA_MEDIO = 768;

export function modoPorLargura(largura: number): ModoDaCasca {
  if (largura >= LARGURA_LARGO) return "largo";
  if (largura >= LARGURA_MEDIO) return "medio";
  return "celular";
}

export type ValorDaCasca = {
  ctx: ContextoDeAcesso;
  /** Lojas de que a pessoa é dona (E-mails no consolidado). */
  empresasDoDono: any[];
  largura: number;
  modo: ModoDaCasca;
  /** Nome da loja atual (ou "Todas as lojas" no consolidado). */
  nomeDaLoja: string;
  /** Rota onde a pessoa volta depois de trocar de loja (o grupo atual). */
  rotaAtual: string;
};

const CascaCtx = createContext<ValorDaCasca | null>(null);

export function CascaProvider({ valor, children }: { valor: ValorDaCasca; children?: React.ReactNode }) {
  return <CascaCtx.Provider value={valor}>{children}</CascaCtx.Provider>;
}

export function useCasca(): ValorDaCasca {
  const v = useContext(CascaCtx);
  if (!v) throw new Error("useCasca fora da casca de Configurações");
  return v;
}

/** Igual a useCasca, mas devolve null fora da casca (as peças e os blocos também montam soltos nos testes). */
export function useCascaSeHouver(): ValorDaCasca | null {
  return useContext(CascaCtx);
}
