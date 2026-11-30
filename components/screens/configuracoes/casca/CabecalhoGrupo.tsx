// ============================================================
// Configurações: cabeçalho de um grupo (PR A, 29/11/2026)
//
// "‹ Configurações" (volta ao início), o título com o ponto violeta, a
// etiqueta de alcance ("Vale para Lume Moda") e a frase do grupo. No
// celular o título é menor e a frase só aparece onde não há etiqueta.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { C, alvo, tx } from "./cfgVisual";
import { EtiquetaDeAlcance, IconeCfg, LinkDeRota, TituloCfg } from "./cfgUi";
import { ICONES_EXTRAS, ROTA_BASE, type GrupoDef } from "./grupos";
import { useCasca } from "./cascaContext";

/** Texto da etiqueta de alcance, ou null quando o grupo não tem (cada bloco diz o seu). */
export function textoDoAlcance(g: GrupoDef, nomeDaLoja: string, dono: boolean, consolidado: boolean): string | null {
  if (g.alcance !== "loja") return null;
  if (consolidado) return null;
  if (g.chave === "avisos") return dono ? "Vale para " + nomeDaLoja + " · só o dono mexe" : "Vale para este aparelho";
  return "Vale para " + nomeDaLoja;
}

export function CabecalhoGrupo({ g }: { g: GrupoDef }) {
  const { ctx, nomeDaLoja, modo } = useCasca();
  const cel = modo === "celular";
  const alcance = textoDoAlcance(g, nomeDaLoja, ctx.dono, ctx.consolidado);
  const subSolta = g.alcance === "nenhum" && !!g.frase;
  return (
    <View testID="cfg-cabecalho" style={{ gap: cel ? 10 : 12 }}>
      <LinkDeRota href={ROTA_BASE} testID="cfg-voltar" label="Voltar para Configurações" estiloWeb={{ alignSelf: "flex-start" }} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: cel ? 44 : alvo(28) }}>
        <IconeCfg prim={ICONES_EXTRAS.voltar} size={cel ? 16 : 14} cor={C.acc} espessura={2.2} />
        <Text style={tx(cel ? 14 : 13, C.acc, "600")}>Configurações</Text>
      </LinkDeRota>
      <TituloCfg tamanho={cel ? 36 : 50} testID="cfg-titulo">{g.nome}</TituloCfg>
      {alcance ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <EtiquetaDeAlcance icone={ICONES_EXTRAS.loja} testID="cfg-alcance">{alcance}</EtiquetaDeAlcance>
          {!cel && g.frase ? <Text style={tx(14, C.ink3, "400", { lineHeight: 20 })}>{g.frase}</Text> : null}
        </View>
      ) : null}
      {subSolta ? <Text style={tx(15, C.ink2, "400", { lineHeight: 21, maxWidth: 640 })}>{g.frase}</Text> : null}
    </View>
  );
}
