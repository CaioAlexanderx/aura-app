// ============================================================
// AURA. — Manda foto: escolher, enviar e acompanhar (30/12/2026)
//
// O mesmo bloco serve a tela da loja e a página que o código abre no
// celular. As miniaturas vêm do aparelho; o total que "Recebemos" diz vem do
// servidor quando há (conta também as do celular).
// ============================================================
import { useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LUZ } from "@/components/painel-vidro/tons";
import { Traco } from "@/components/painel-vidro/pecas";
import { TEXTOS_ENVIO } from "@/utils/mandaFoto";
import { escolherFotos } from "./fotoNoAparelho";
import type { FilaDeFotos, FotoDaFila, RetratoDaFila } from "./filaDeFotos";
import { BotaoCheio, D, LinkVioleta, PilulaComIcone, cartaoDeVidro, ehToque } from "./pecas";

/** Os botões. Com `camera`, ela vem na frente; sem, a galeria é o botão cheio.
 *  `discreto`: a tela já tem outro botão cheio (um caderno para conferir), e nenhum daqui é. */
export function EscolherFotos({ fila, camera = ehToque(), mais, discreto, testID }: { fila: FilaDeFotos; camera?: boolean; mais?: boolean; discreto?: boolean; testID?: string }) {
  const [semCamera, setSemCamera] = useState(false);
  const Primeiro = discreto ? PilulaComIcone : BotaoCheio;
  async function abrir(pelaCamera: boolean) {
    const fotos = await escolherFotos({ camera: pelaCamera });
    if (fotos.length) { setSemCamera(false); fila.adicionar(fotos); }
    else if (pelaCamera) setSemCamera(true);
  }
  if (!camera) {
    return (
      <View testID={testID} style={{ gap: 10 }}>
        <Primeiro d={D.galeria} onPress={() => { abrir(false); }} testID="manda-foto-galeria">{mais ? "Escolher mais fotos" : "Escolher fotos"}</Primeiro>
      </View>
    );
  }
  return (
    <View testID={testID} style={{ gap: 10 }}>
      <Primeiro d={D.camera} estica onPress={() => { abrir(true); }} testID="manda-foto-camera">{mais ? "Tirar mais uma foto" : "Tirar foto"}</Primeiro>
      <PilulaComIcone d={D.galeria} estica onPress={() => { abrir(false); }} testID="manda-foto-galeria">Escolher da galeria</PilulaComIcone>
      {semCamera ? (
        <Text testID="manda-foto-sem-camera" accessibilityLiveRegion="polite" style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>
          A câmera não abriu? Tire as fotos pelo celular, como sempre, e toque em Escolher da galeria.
        </Text>
      ) : null}
    </View>
  );
}

const ESTADO: Record<FotoDaFila["estado"], string> = { espera: "Esperando a vez", enviando: "Enviando", foi: "Enviada", falhou: "Não foi" };

function Miniatura({ foto, ordem }: { foto: FotoDaFila; ordem: number }) {
  const falhou = foto.estado === "falhou";
  return (
    <View testID={"manda-foto-item-" + foto.estado} accessible accessibilityLabel={"Foto " + ordem + ": " + ESTADO[foto.estado]}
      style={{ width: 64, height: 64, borderRadius: 14, overflow: "hidden", backgroundColor: C.d2, borderWidth: 1, borderColor: falhou ? LUZ.linha : C.line2, alignItems: "center", justifyContent: "center" }}>
      {foto.miniatura ? <Image source={{ uri: foto.miniatura }} resizeMode="cover" style={{ position: "absolute", left: 0, top: 0, width: 64, height: 64, opacity: foto.estado === "foi" ? 1 : 0.55 }} /> : null}
      {foto.estado === "enviando" ? <ActivityIndicator size="small" color={C.acc} /> : null}
      {foto.estado === "foi" || falhou ? (
        <View style={{ position: "absolute", right: 4, bottom: 4, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: falhou ? C.ink : "#047857" }}>
          <Traco d={falhou ? "M18 6L6 18 M6 6l12 12" : D.certo} tam={12} cor={falhou ? C.bg : "#fff"} traco={3} />
        </View>
      ) : null}
    </View>
  );
}

/** O andamento e as que falharam. Vazio enquanto ninguém escolheu foto. */
export function AndamentoDoEnvio({ fila, retrato }: { fila: FilaDeFotos; retrato: RetratoDaFila }) {
  const { fotos, foram, falharam, enviando, motivo, podeRepetir } = retrato;
  if (!fotos.length) return null;
  const parte = Math.round((foram / fotos.length) * 100);
  return (
    <View testID="manda-foto-andamento" style={[cartaoDeVidro, { padding: 16, gap: 12, borderRadius: 24 }]}>
      <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
        <Text testID="manda-foto-progresso" style={tx(15, C.ink, "700")}>
          {enviando ? TEXTOS_ENVIO.enviando(foram + falharam, fotos.length) : falharam ? TEXTOS_ENVIO.foramDe(foram, fotos.length) : TEXTOS_ENVIO.foram(foram)}
        </Text>
        {enviando ? (
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: parte }} style={{ height: 6, borderRadius: 3, backgroundColor: C.line, overflow: "hidden" }}>
            <View style={[{ height: 6, borderRadius: 3, backgroundColor: "#7c3aed", width: "100%" }, WEB ? ({ transformOrigin: "0 50%", transform: [{ scaleX: parte / 100 }], transition: "transform .3s" } as any) : { width: (parte + "%") as any }]} />
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {fotos.map((f, i) => <Miniatura key={f.id} foto={f} ordem={i + 1} />)}
      </View>
      {falharam > 0 && !enviando ? (
        <View testID="manda-foto-falhas" accessibilityLiveRegion="polite" style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={tx(14, C.ink, "700")}>{TEXTOS_ENVIO.falharam(falharam)}</Text>
          {motivo ? <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{motivo}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 4 }}>
            {podeRepetir ? <PilulaComIcone d={D.denovo} onPress={() => { fila.tentarDeNovo(); }} testID="manda-foto-de-novo">Tentar de novo</PilulaComIcone> : null}
            <LinkVioleta onPress={() => fila.esquecerFalhas()} testID="manda-foto-esquecer">{falharam === 1 ? "Deixar esta de fora" : "Deixar estas de fora"}</LinkVioleta>
          </View>
        </View>
      ) : null}
    </View>
  );
}
