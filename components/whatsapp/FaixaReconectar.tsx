// ============================================================
// FaixaReconectar — "A conexão do número caiu" no topo do WhatsApp
//
// Aparece acima das abas, em todas elas, quando o número precisa ser
// ligado de novo (a conexão caiu: senha do Facebook trocada, ou o prazo
// da conexão venceu). Desenho: artboard "Conexao", cartão "A conexão do
// número caiu". A lojista não vê token, autorização nem "expirou".
//
// O servidor diz que precisa reconectar por `precisa_reconectar` (campo do
// backend da troca de token) ou pelo `token_expired` que já existia.
// Reconectar abre a janela pré-preenchida, com o mesmo número.
// ============================================================
import React from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { WaStatus } from "@/services/waApi";
import { useWaEmbeddedSignup } from "./useWaEmbeddedSignup";
import { QUADROS } from "./waConexaoErros";
import { Meta, Superficie, V, t } from "./waVidro";
import { WEB } from "./waVisual";

export function precisaReconectar(status: WaStatus | null | undefined): boolean {
  if (!status) return false;
  const s: any = status;
  return s.precisa_reconectar === true || s.token_expired === true;
}

interface Props {
  companyId: string;
  status: WaStatus | null;
  onChanged: () => void;
}

export function FaixaReconectar({ companyId, status, onChanged }: Props) {
  // Mesmo número: quem já estava no celular volta pela coexistência.
  const modo = (status as any)?.coexistence === false ? "padrao" : "coexistence";
  const { busy, btnDisabled, startSignup, causa } = useWaEmbeddedSignup(companyId, status, onChanged, modo, { funil: true });
  if (!precisaReconectar(status)) return null;
  const q = causa ? QUADROS[causa] : null;
  return (
    <Superficie variante="dry" padding={{ h: 22, v: 16 }} gap={10} raio={22} testID="wa-faixa-reconectar">
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1, flexBasis: 280, minWidth: 0, gap: 2 }}>
          <Meta>Conexão</Meta>
          <Text accessibilityRole="header" style={t(16, V.ink, "700")}>A conexão do número caiu.</Text>
          <Text style={t(14, V.ink2)} testID="wa-faixa-reconectar-texto">
            Reconectar leva um minuto, com o mesmo número; nada se perde.
          </Text>
          {!!q && <Text style={t(13.5, V.bad, "600")} testID="wa-faixa-reconectar-erro">{q.titulo}. {q.texto}</Text>}
        </View>
        <Pressable
          onPress={startSignup} disabled={!!btnDisabled} accessibilityRole="button" accessibilityState={{ disabled: !!btnDisabled }} testID="wa-faixa-reconectar-botao"
          style={[{
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, paddingHorizontal: 20,
            borderRadius: 999, backgroundColor: "#059669", opacity: btnDisabled ? 0.5 : 1,
          } as any, WEB ? { backgroundImage: "linear-gradient(135deg,#34d399,#059669)", boxShadow: "0 0 0 1.5px rgba(220,255,240,.8), inset 0 1px 0 rgba(255,255,255,.45), 0 12px 28px rgba(5,80,60,.5)" } as any : null]}
        >
          {busy && <ActivityIndicator size="small" color="#fff" />}
          <Text style={t(15, "#fff", "700")}>{busy ? "Reconectando…" : "Reconectar"}</Text>
        </Pressable>
      </View>
    </Superficie>
  );
}
