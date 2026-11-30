// ============================================================
// Configurações: a logo da loja ou, sem ela, as iniciais (.logo do quadro)
//
// Quadrado de cantos redondos com a logo (fundo branco, para PNG transparente
// aparecer) ou as duas iniciais da loja sobre o degradê âmbar. A segunda loja
// da lista usa o degradê verde, como no quadro "Plano e conta".
// ============================================================
import React from "react";
import { View, Text, Image } from "react-native";
import { tx, WEB } from "./cfgVisual";
import { siglaDaLoja } from "./TrocaDeLoja";

const DEGRADES = [
  { fundo: "#f59e0b", imagem: "linear-gradient(150deg,#fde68a,#f59e0b)" },
  { fundo: "#22c55e", imagem: "linear-gradient(150deg,#bbf7d0,#22c55e)" },
];

export function LogoCfg({ nome, url, tamanho = 40, cor = 0, testID }: { nome: string; url?: string | null; tamanho?: number; cor?: number; testID?: string }) {
  const raio = tamanho >= 80 ? 24 : tamanho >= 56 ? 18 : tamanho <= 36 ? 11 : 12;
  const d = DEGRADES[cor % DEGRADES.length];
  if (url) {
    return (
      <View testID={testID} style={{ width: tamanho, height: tamanho, borderRadius: raio, overflow: "hidden", backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Image source={{ uri: url }} accessibilityLabel={"Logo de " + nome} style={{ width: tamanho, height: tamanho }} resizeMode="contain" />
      </View>
    );
  }
  return (
    <View
      testID={testID}
      accessibilityLabel={"Iniciais de " + nome}
      style={[{ width: tamanho, height: tamanho, borderRadius: raio, alignItems: "center", justifyContent: "center", backgroundColor: d.fundo, flexShrink: 0 }, WEB ? ({ backgroundImage: d.imagem } as any) : null]}
    >
      <Text style={tx(tamanho >= 80 ? 28 : tamanho >= 56 ? 18 : tamanho <= 36 ? 13 : 15, "#1b1338", "800")}>{siglaDaLoja(nome)}</Text>
    </View>
  );
}
