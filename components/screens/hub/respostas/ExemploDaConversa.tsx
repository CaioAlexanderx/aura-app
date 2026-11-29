// ============================================================
// ExemploDaConversa — a conversa de exemplo ao lado das opções (artboard RespostaAuto)
//
// Só mostra, não se toca: o João Pedro pergunta do crediário, a Aura responde as parcelas e o Pix, e a pergunta
// de produto fica para a lojista ("Para responder"). Nome e valores são de exemplo. A leitura de tela recebe o
// quadro como uma região só (sem botões que não fazem nada).
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { Superficie, V, t } from "@/components/whatsapp/waVidro";
import { MONO, K, web } from "../conversasUi";

function Bolha({ lado, aura, largura, hora, children, testID }: {
  lado: "in" | "out"; aura?: boolean; largura?: number; hora: string; children: React.ReactNode; testID?: string;
}) {
  const sai = lado === "out";
  return (
    <View style={{ flexDirection: "row", justifyContent: sai ? "flex-end" : "flex-start" }}>
      <View
        testID={testID}
        style={[{
          maxWidth: "88%", paddingTop: 10, paddingHorizontal: 14, paddingBottom: 8, borderRadius: 20, borderWidth: 1,
          borderBottomLeftRadius: sai ? 20 : 6, borderBottomRightRadius: sai ? 6 : 20,
          borderColor: aura ? K.bolhaAuraBorda : sai ? K.bolhaOutBorda : K.bolhaInBorda,
          backgroundColor: aura ? K.bolhaAuraFb : sai ? K.bolhaOutFb : K.bolhaInFb,
        }, largura ? { width: largura } : null, web({ backgroundImage: aura ? K.bolhaAura : sai ? K.bolhaOut : K.bolhaIn })]}
      >
        {aura && <Text style={t(11.5, K.auraQuem, "700", { lineHeight: 16, letterSpacing: 0.7, textTransform: "uppercase", marginBottom: 4 })}>Resposta da Aura</Text>}
        {children}
        <Text style={[t(12, V.ink3, "400", { lineHeight: 16 }), { textAlign: "right", marginTop: 4 }]}>{hora}</Text>
      </View>
    </View>
  );
}

export function ExemploDaConversa({ largo, loja }: { largo: boolean; loja?: string }) {
  const corpo = t(15, V.ink, "400", { lineHeight: 22 });
  return (
    <Superficie variante="glass" raio={30} padding={0} gap={0} testID="respostas-exemplo" style={largo ? { flex: 1, minWidth: 0 } : { width: "100%" }}>
      <View accessible accessibilityLabel="Exemplo de conversa: a cliente pergunta do crediário e a Aura responde as parcelas e o Pix; a pergunta de produto fica para você." accessibilityRole="image" style={{ flex: largo ? 1 : undefined }}>
        <View style={{ paddingVertical: 16, paddingHorizontal: 22, borderBottomWidth: 1, borderBottomColor: V.rule, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#3b82f6" }, web({ backgroundImage: "linear-gradient(150deg,#bfdbfe,#3b82f6)" })]}>
            <Text style={t(14, V.avTxt, "700", { lineHeight: 18 })}>JP</Text>
          </View>
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text style={t(17, V.ink, "700", { lineHeight: 22 })}>João Pedro</Text>
            <Text style={t(13, V.ok, "400", { lineHeight: 18 })}>Conversa aberta · crediário com 2 parcelas</Text>
          </View>
        </View>
        <View style={{ flex: largo ? 1 : undefined, gap: 10, paddingVertical: 18, paddingHorizontal: largo ? 22 : 14 }}>
          <Bolha lado="in" hora="14:02"><Text style={corpo}>boa tarde, quanto falta do meu crediário?</Text></Bolha>
          <Bolha lado="out" aura hora="14:02" testID="respostas-exemplo-parcelas">
            <Text style={corpo}>{`Oi, João. No seu crediário da ${(loja || "").trim() || "sua loja"} estão em aberto:\n· Parcela 3 de 5, R$ 89,90, venceu em 29/11\n· Parcela 4 de 5, R$ 89,90, vence em 29/12\nQuer o Pix da parcela 3?`}</Text>
          </Bolha>
          <Bolha lado="in" hora="14:03"><Text style={corpo}>quero</Text></Bolha>
          <Bolha lado="out" aura largura={largo ? 330 : undefined} hora="14:03" testID="respostas-exemplo-pix">
            <Text style={t(15, V.ink, "700", { lineHeight: 22 })}>Pix da parcela 3 de 5 · R$ 89,90</Text>
            <Text style={[t(12.5, V.ink2, "400", { lineHeight: 18 }), { fontFamily: MONO, marginTop: 4 } as any]}>00020126580014BR.GOV.BCB.PIX0136…</Text>
            <View style={{ marginTop: 8, minHeight: 38, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: K.auraDivisor }}>
              <Text style={t(14, V.ink, "700", { lineHeight: 20 })}>Copiar código Pix</Text>
            </View>
          </Bolha>
          <Bolha lado="in" hora="14:05"><Text style={corpo}>vcs tem aquela saia em G ainda?</Text></Bolha>
          <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: V.dryLine, backgroundColor: V.fill }]} testID="respostas-exemplo-fica">
            <Text style={[t(14, V.ink2, "400", { lineHeight: 20 }), { flex: 1, minWidth: 200 }]}>A Aura não responde produto: essa fica com você. A conversa fica com a marca "Para responder".</Text>
            <View style={{ minHeight: 36, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center", borderColor: V.lineOn, backgroundColor: V.on }}>
              <Text style={t(13, V.onTxt, "600", { lineHeight: 18 })}>Responder</Text>
            </View>
          </View>
        </View>
      </View>
      <View style={{ paddingVertical: 12, paddingHorizontal: 22, borderTopWidth: 1, borderTopColor: V.rule }}>
        <Text testID="respostas-rodape" style={t(13, V.ink3, "400", { lineHeight: 19 })}>Cada resposta da Aura conta como resposta do mês, igual às suas.</Text>
      </View>
    </Superficie>
  );
}
