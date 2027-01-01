// O quadro da foto: a mesma peça no cartão do produto e na miniatura da venda.
import { memo, useState } from "react";
import { Image, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { estiloDaFoto, fotoCarregou, fotoFalhou, fotoVista } from "./fotoDoProduto";
import { peca } from "./visual";

const inicial = (nome: string) => String(nome || "").trim().charAt(0).toUpperCase();

/** Sem foto (ou com a foto quebrada): a inicial do nome. A foto só é pedida perto da tela. */
export const Foto = memo(function Foto({ uri, nome, raio, letra, apagada, testID }: { uri?: string | null; nome: string; raio: number; letra: number; apagada?: boolean; testID?: string }) {
  const [, refazer] = useState(0);
  const falhou = () => { fotoFalhou(uri!); refazer((n) => n + 1); };
  const tem = !!uri && fotoVista(uri) !== "falhou";
  return (
    <View {...peca(tem ? "foto" : "letra")} testID={testID} style={{ position: "relative", width: "100%", aspectRatio: 1, borderRadius: raio, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: C.chip, opacity: apagada ? 0.42 : 1 }}>
      <Text aria-hidden style={tx(letra, C.acc, "800")}>{inicial(nome)}</Text>
      {!tem ? null : WEB ? (
        <img key={uri!} loading="lazy" decoding="async" src={uri!} alt="" draggable={false} onError={falhou} onLoad={(e) => fotoCarregou(e.currentTarget, uri!)}
          style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", backgroundColor: "#fff", ...estiloDaFoto(uri!) }} />
      ) : <Image source={{ uri: uri! }} onError={falhou} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", backgroundColor: "#fff" }} resizeMode="cover" />}
    </View>
  );
});
