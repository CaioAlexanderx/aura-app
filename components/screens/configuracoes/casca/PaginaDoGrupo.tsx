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
import { NestaPagina } from "./NestaPagina";
import { grupoDaChave, type ChaveGrupo } from "./grupos";
import { secoesVisiveis } from "./busca";
import { useCasca } from "./cascaContext";

export function PaginaDoGrupo({ chave }: { chave: ChaveGrupo }) {
  const { ctx, modo } = useCasca();
  const g = grupoDaChave(chave);
  if (!g) return null;
  const secoes = secoesVisiveis(chave, ctx);
  return (
    <View testID={"cfg-grupo-" + chave} style={{ gap: modo === "celular" ? 14 : 20, paddingTop: modo === "celular" ? 0 : 8, minWidth: 0 }}>
      <CabecalhoGrupo g={g} />
      {modo !== "largo" && secoes.length > 1 ? <NestaPagina secoes={secoes} variante="chips" /> : null}
      <ConteudoDoGrupo chave={chave} />
    </View>
  );
}
