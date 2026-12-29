// A pergunta do motivo embaixo do estoque, no cadastro do produto. Ela não é
// uma etapa: o Salvar funciona igual com ou sem resposta.
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import type { SentidoDaMudanca } from "./tipos";
import type { Escolhas, Pergunta } from "./regras/motivoNoCadastro";
import { AVISO } from "./pecas";

/** Espera parar de digitar: passar de 4 para 12 não pergunta pelo 1 do meio. */
export const ESPERA_DA_PERGUNTA_MS = 700;

export function MotivoNoCadastro({ perguntas, escolhas, puladas, onEscolher, onPular }: {
  perguntas: Pergunta[]; escolhas: Escolhas; puladas: SentidoDaMudanca[];
  onEscolher: (s: SentidoDaMudanca, motivo: string | null) => void; onPular: (s: SentidoDaMudanca) => void;
}) {
  const agora = JSON.stringify(perguntas.map((p) => p.sentido + p.texto));
  const [parada, setParada] = useState("[]");
  useEffect(() => {
    if (agora === "[]") { setParada(agora); return; }
    const t = setTimeout(() => setParada(agora), ESPERA_DA_PERGUNTA_MS);
    return () => clearTimeout(t);
  }, [agora]);
  // Já aberta, acompanha o número sem piscar; nova, só depois da espera.
  const abertas = (JSON.parse(parada) as string[]).map((x) => x.slice(0, 5));
  const visiveis = perguntas.filter((p) => abertas.includes(p.sentido) && !puladas.includes(p.sentido));
  return (
    <View {...({ "aria-live": "polite" } as any)} style={visiveis.length ? { gap: 10, marginBottom: 14 } : undefined}>
      {visiveis.map((p) => (
        <View key={p.sentido} testID={"cadastro-motivo-" + p.sentido} accessibilityLabel={p.texto} {...((WEB ? { role: "group" } : {}) as any)}
          style={{ padding: 12, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: AVISO.borda, backgroundColor: AVISO.fundo }}>
          <Text style={tx(14, AVISO.cor, "700", { lineHeight: 20 })}>{p.texto}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            {p.motivos.map((m) => {
              const on = escolhas[p.sentido] === m.chave;
              return <Pilula key={m.chave} on={on} onPress={() => onEscolher(p.sentido, on ? null : m.chave)} testID={"cadastro-motivo-" + p.sentido + "-" + m.chave} extra={WEB ? ({ "aria-pressed": on } as any) : undefined}>{m.texto}</Pilula>;
            })}
            <Pressable onPress={() => onPular(p.sentido)} accessibilityRole="button" accessibilityLabel="Pular o motivo" testID={"cadastro-motivo-" + p.sentido + "-pular"} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
              <Text style={tx(13.5, Colors.violet3, "600")}>Pular</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}
