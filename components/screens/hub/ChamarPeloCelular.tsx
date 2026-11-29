// ============================================================
// WhatsApp · Conversas — "Responder pelo celular" (Contador.dc.html, estado de 980).
//
// Quando o mês chega ao freio das respostas pela Aura, o campo de mensagem vira este
// bloco: as conversas continuam chegando, com a ficha de cada cliente, e o botão abre
// o WhatsApp da loja (wa.me) na conversa. O que a lojista já tinha digitado vai junto
// no `text`, para não se perder. A mesma peça serve à conversa fechada: falar primeiro
// é pelo celular, de graça.
// ============================================================
import { Linking, View } from "react-native";
import { tourTarget } from "@/utils/tourTarget";
import { K, Tx, Pilula, superficie } from "./conversasUi";

/** Só os dígitos, com o 55 na frente quando o número vem sem o país (10 ou 11 dígitos). */
export function digitosDoTelefone(bruto: string | null | undefined): string {
  const d = String(bruto || "").replace(/\D/g, "");
  if (!d) return "";
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}

/** https://wa.me/<número>?text=<texto>; sem número, null (o botão fica desligado). */
export function linkDoCelular(telefone: string | null | undefined, texto?: string | null): string | null {
  const d = digitosDoTelefone(telefone);
  if (!d) return null;
  const t = (texto || "").trim();
  return `https://wa.me/${d}${t ? `?text=${encodeURIComponent(t)}` : ""}`;
}

export function ChamarPeloCelular({ telefone, texto, variante, nome, mesNome, testID }: {
  telefone: string | null | undefined;
  /** O texto já digitado: vai junto para o WhatsApp do celular. */
  texto?: string;
  variante: "limite" | "fechada";
  /** Primeiro nome da cliente (só para o rótulo de acessibilidade). */
  nome?: string;
  /** Mês real do limite ("novembro"). */
  mesNome?: string;
  testID?: string;
}) {
  const link = linkDoCelular(telefone, texto);
  const limite = variante === "limite";
  const abrir = () => { if (link) Linking.openURL(link).catch(() => {}); };
  return (
    <View testID={testID || (limite ? "hub-limite-respostas" : "hub-fechada-celular")} accessibilityRole="alert" {...(limite ? {} : tourTarget("wa.convite"))}
      style={[superficie.seca(18), { padding: 14, gap: 10 }]}>
      <Tx style={{ fontSize: 15, fontWeight: "700", lineHeight: 21 }}>{limite ? `Você chegou ao limite de respostas pela Aura em ${mesNome || "este mês"}.` : "Esta conversa fechou para a Aura"}</Tx>
      <Tx style={{ fontSize: 14, color: K.ink2, lineHeight: 20 }}>
        {limite
          ? "As conversas continuam chegando aqui, com a ficha de cada cliente. Para responder, toque em \"Responder pelo celular\": o WhatsApp da loja abre na conversa. Volta no dia 1º."
          : "Um dia depois da última mensagem da cliente, a conversa fecha para a Aura. Para chamar de novo, mande pelo WhatsApp do celular, de graça. O que você mandar, e a resposta dela, aparecem aqui sozinhos."}
      </Tx>
      {limite && !!(texto || "").trim() && (
        <Tx testID="hub-limite-texto-junto" style={{ fontSize: 13, color: K.ink3, lineHeight: 18 }}>O texto que você escreveu vai junto, pronto para enviar.</Tx>
      )}
      <View style={{ flexDirection: "row" }}>
        <Pilula on testID={limite ? "hub-responder-pelo-celular" : "hub-abrir-no-celular"} disabled={!link} onPress={abrir}
          acessLabel={`${limite ? "Responder pelo celular" : "Abrir no meu WhatsApp"}${nome ? `, conversa com ${nome}` : ""}`}>
          {limite ? "Responder pelo celular" : "Abrir no meu WhatsApp"}
        </Pilula>
      </View>
    </View>
  );
}
