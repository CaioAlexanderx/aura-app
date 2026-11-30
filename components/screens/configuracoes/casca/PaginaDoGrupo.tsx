// ============================================================
// Configurações: a página de um grupo (PR A, 29/11/2026)
//
// Cabeçalho (voltar, título, etiqueta de alcance, frase), o índice em chips
// (quando não cabe à direita) e o conteúdo do grupo. No desktop largo o índice
// "Nesta página" fica na casca, ao lado.
// ============================================================
import React from "react";
import { View } from "react-native";
import { CabecalhoGrupo } from "./CabecalhoGrupo";
import { ConteudoDoGrupo } from "./ConteudoDosGrupos";
import { mostraEscolhaDaLoja } from "./contexto";
import { NestaPagina } from "./NestaPagina";
import { grupoDaChave, type ChaveGrupo } from "./grupos";
import { secoesVisiveis } from "./busca";
import { useCasca } from "./cascaContext";

export function PaginaDoGrupo({ chave }: { chave: ChaveGrupo }) {
  const { ctx, modo, empresasDoDono } = useCasca();
  const g = grupoDaChave(chave);
  if (!g) return null;
  const secoes = secoesVisiveis(chave, ctx);
  // Visão consolidada: "Escolha a loja" tem o próprio cabeçalho, no lugar do título do grupo e do índice.
  const escolha = mostraEscolhaDaLoja(chave, ctx.consolidado, empresasDoDono.length);
  return (
    <View testID={"cfg-grupo-" + chave} style={{ gap: modo === "celular" ? 14 : 20, paddingTop: modo === "celular" ? 0 : 8, minWidth: 0 }}>
      {!escolha ? <CabecalhoGrupo g={g} /> : null}
      {!escolha && modo !== "largo" && secoes.length > 1 ? <NestaPagina secoes={secoes} variante="chips" /> : null}
      <ConteudoDoGrupo chave={chave} />
    </View>
  );
}
