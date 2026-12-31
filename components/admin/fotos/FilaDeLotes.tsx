// A fila do que as lojas mandaram, com o tempo que falta (30/12/2026).
import { Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import type { LoteNaFila } from "@/services/mandaFotoApi";
import { pluralize } from "@/utils/plural";
import { tempoAteOPrazo } from "@/utils/mandaFotoEquipe";

export function FilaDeLotes({ lotes, agora, onAbrir }: { lotes: LoteNaFila[]; agora: Date; onAbrir: (id: string) => void }) {
  if (!lotes.length) {
    return (
      <View testID="fotos-fila-vazia" style={{ borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, padding: 20, gap: 4 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: Colors.ink }}>Nada na fila.</Text>
        <Text style={{ fontSize: 13, color: Colors.ink3, lineHeight: 19 }}>Quando uma loja mandar fotos ou uma lista, aparece aqui.</Text>
      </View>
    );
  }
  return (
    <View testID="fotos-fila" style={{ gap: 10 }}>
      {lotes.map((l) => {
        const t = tempoAteOPrazo(l.prazo, agora);
        const cor = t.tom === "ruim" ? Colors.red : t.tom === "atenc" ? Colors.amber : Colors.ink3;
        return (
          <Pressable key={l.id} onPress={() => onAbrir(l.id)} accessibilityRole="button" testID={"fotos-lote-" + l.id}
            style={({ hovered }: any) => ({ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 6, borderRadius: 14, borderWidth: 1, borderColor: t.tom === "ruim" ? Colors.red : Colors.border, backgroundColor: hovered ? Colors.bg4 : Colors.bg3, padding: 14 })}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 3 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: Colors.ink }}>{l.loja.nome}</Text>
              <Text style={{ fontSize: 12.5, color: Colors.ink3 }}>
                {[l.origem === "lista" ? "Lista colada" : l.origem === "caderno" ? "Caderno de fiado" : null, l.fotos ? pluralize(l.fotos, "foto") : null, l.pecas ? pluralize(l.pecas, "peça") + " no rascunho" : null, l.fiados ? pluralize(l.fiados, "linha") + " no rascunho" : null].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: "700", color: Colors.violet3 }}>{l.status === "montando" ? "Em montagem" : "Novo"}</Text>
            <Text testID={"fotos-tempo-" + l.id} style={{ fontSize: 13, fontWeight: "800", color: cor, minWidth: 96, textAlign: "right" }}>{t.texto}</Text>
            <Icon name="chevron_right" size={16} color={Colors.ink3} />
          </Pressable>
        );
      })}
    </View>
  );
}
