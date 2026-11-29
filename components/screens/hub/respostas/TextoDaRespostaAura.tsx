// ============================================================
// TextoDaRespostaAura — o texto de uma resposta da Aura na bolha
//
// Se o servidor manda o Pix inteiro na mensagem ("Pix copia e cola" e o código longo), o código aparece
// truncado numa linha só, como no exemplo da aba; o texto guardado segue inteiro (só a exibição trunca).
// ============================================================
import React from "react";
import { Text } from "react-native";
import { MONO, Tx, K } from "../conversasUi";

const CODIGO_PIX = /^0002\d{2}.{36,}$/;

/** "00020126580014BR.GOV.BCB.PIX0136…": o começo do código, numa linha. */
export function truncarCodigoPix(linha: string): string {
  return `${linha.slice(0, 32)}…`;
}

export function TextoDaRespostaAura({ texto }: { texto: string }) {
  const linhas = String(texto || "").split("\n");
  return (
    <>
      {linhas.map((l, i) => {
        const cod = CODIGO_PIX.test(l.trim());
        return cod ? (
          <Text key={i} numberOfLines={1} testID="hub-msg-codigo-pix" style={{ fontFamily: MONO, fontSize: 12.5, lineHeight: 18, color: K.ink2, marginTop: 2 } as any}>{truncarCodigoPix(l.trim())}</Text>
        ) : (
          <Tx key={i} style={{ fontSize: 15, lineHeight: 22 }}>{l === "" ? " " : l}</Tx>
        );
      })}
    </>
  );
}
