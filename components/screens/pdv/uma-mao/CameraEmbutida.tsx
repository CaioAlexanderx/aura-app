// A câmera do Caixa de uma mão, dentro da tela. Lê uma etiqueta e desliga: fica
// a última imagem, e um toque liga de novo.
import { createElement, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Traco } from "@/components/painel-vidro/pecas";
import { WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useLeitorDaCamera } from "@/components/screens/pdv/useLeitorDaCamera";
import { TEXTOS_DE_UMA_MAO as T } from "@/utils/caixaDeUmaMao";

const CAMERA = "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z M12 17a4 4 0 100-8 4 4 0 000 8z";
const CHEIO: any = { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" };
const CANTOS = [
  { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 14 },
  { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 14 },
  { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 14 },
  { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 14 },
];

export function CameraEmbutida({ ligada, procurando, altura, onLeitura, onErro, onLigar }: {
  ligada: boolean;
  /** A etiqueta já foi lida e a peça está vindo. */
  procurando: boolean;
  altura: number;
  onLeitura: (code: string) => void;
  onErro: (e: any) => void;
  onLigar: () => void;
}) {
  const parada = useRef<any>(null);
  const [temImagem, setTemImagem] = useState(false);
  const { videoRef, pronta, leBarras } = useLeitorDaCamera({
    ligada, onLeitura, onErro,
    aoLer: (video) => {
      const tela = parada.current as HTMLCanvasElement | null;
      if (!tela || !video?.videoWidth) return;
      tela.width = Math.min(640, video.videoWidth);
      tela.height = Math.round((tela.width * video.videoHeight) / video.videoWidth);
      tela.getContext("2d")?.drawImage(video, 0, 0, tela.width, tela.height);
      setTemImagem(true);
    },
  });
  const texto = procurando ? T.procurando : !ligada ? T.parada : !pronta ? T.abrindo : leBarras ? T.aponte : T.aponteSoQr;
  return (
    <Pressable onPress={onLigar} disabled={ligada || procurando} accessibilityRole="button" accessibilityLabel={texto} testID="uma-mao-camera"
      style={{ height: altura, borderRadius: 24, overflow: "hidden", backgroundColor: "#0b0718", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(196,181,253,.35)" }}>
      {WEB ? createElement("canvas", { ref: parada, "aria-hidden": true, style: { ...CHEIO, opacity: temImagem && !ligada ? 0.55 : 0 } }) : null}
      {WEB && ligada ? createElement("video", { ref: videoRef, muted: true, playsInline: true, autoPlay: true, "aria-hidden": true, style: { ...CHEIO, opacity: pronta ? 1 : 0 } }) : null}
      {ligada ? (
        <View style={{ position: "absolute", top: "14%", bottom: "30%", left: "16%", right: "16%", pointerEvents: "none" } as any}>
          {CANTOS.map((c, i) => <View key={i} style={[{ position: "absolute", width: 26, height: 26, borderColor: "#c4b5fd" }, c]} />)}
        </View>
      ) : altura < 104 ? null : (
        <View style={{ marginBottom: 30, width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.6)" }}>
          <Traco d={CAMERA} tam={24} cor="#e9e3ff" />
        </View>
      )}
      <View style={{ position: "absolute", left: 12, right: 12, bottom: 12, alignItems: "center", pointerEvents: "none" } as any}>
        <Text testID="uma-mao-camera-texto" accessibilityLiveRegion="polite" style={[tx(14.5, "#fff", "700", { lineHeight: 20, textAlign: "center" }), { backgroundColor: "rgba(9,6,26,.72)", borderRadius: 14, overflow: "hidden", paddingHorizontal: 14, paddingVertical: 6 }]}>{texto}</Text>
      </View>
    </Pressable>
  );
}
