// ============================================================
// Configurações: bloco de um grupo (PR A, 29/11/2026)
//
// A moldura de cada seção: título (h2 do quadro), id/âncora para o índice
// "Nesta página" e os marcadores data-tour dos ajustes que moram nele (o
// FocoNaSecao procura o marcador, rola e destaca). Os cartões de hoje entram
// dentro, sem mudança; B e C trocam o miolo pelo desenho novo.
//
// Cada ajuste sem alvo próprio ganha um marcador "configuracoes.<chave>"
// num invólucro sem estilo: todos medem o mesmo retângulo do bloco.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { tourTarget } from "@/utils/tourTarget";
import { C, WEB, tx } from "./cfgVisual";
import { alvoDoAjuste } from "./ajustes";
import { ajustesVisiveis } from "./busca";
import type { ContextoDeAcesso } from "./contexto";

export const prefixoDoBloco = "cfg-";

type Props = {
  id: string;
  titulo?: string;
  /** Contexto de acesso: só os ajustes visíveis ganham marcador. */
  ctx: ContextoDeAcesso;
  children?: React.ReactNode;
};

export function Bloco({ id, titulo, ctx, children }: Props) {
  // Ajustes do bloco que ainda não têm marcador dentro do componente.
  const alvos = ajustesVisiveis(ctx).filter((a) => a.secao === id && !a.alvo).map(alvoDoAjuste);
  const miolo = alvos.reduceRight<React.ReactNode>((filho, alvo) => <View {...tourTarget(alvo)}>{filho}</View>, children);
  return (
    <View
      nativeID={prefixoDoBloco + id}
      testID={"cfg-bloco-" + id}
      style={[{ gap: 10, minWidth: 0 }, WEB ? ({ scrollMarginTop: 76 } as any) : null]}
    >
      {titulo ? (
        <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={tx(19, C.ink, "700", { letterSpacing: -0.285 })}>{titulo}</Text>
      ) : null}
      {miolo}
    </View>
  );
}
