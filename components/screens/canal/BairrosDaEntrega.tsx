// ============================================================
// Canal Digital · Entrega · taxa e tempo por bairro (tq-46, 29/12/2026)
//
// A lista que a cliente vê no checkout. Cada linha: bairro, taxa e tempo.
// Linha incompleta ou repetida avisa ali mesmo e fica fora do que é salvo.
// ============================================================
import { useMemo } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { Icon } from "@/components/Icon";
import { useAccent, type AccentTokens } from "@/contexts/AccentTheme";
import { usePaletaDoCanal, type PaletaDoCanalTokens } from "./paletaDoCanal";
import { avisosDosBairros, type LinhaDeBairro } from "./entrega";

type Props = { linhas: LinhaDeBairro[]; aoMudar: (linhas: LinhaDeBairro[]) => void };

export function BairrosDaEntrega({ linhas, aoMudar }: Props) {
  const accent = useAccent();
  const p = usePaletaDoCanal();
  const s = useMemo(() => estilos(accent, p), [accent, p]);
  const avisos = avisosDosBairros(linhas);
  const mudar = (i: number, parte: Partial<LinhaDeBairro>) =>
    aoMudar(linhas.map((l, k) => (k === i ? { ...l, ...parte } : l)));

  return (
    <View>
      {linhas.map((l, i) => {
        const nome = l.nome.trim() || `bairro ${i + 1}`;
        return (
          <View key={i} style={s.bloco} testID={`bairro-${i}`}>
            <View style={s.linha}>
              <View style={[s.campo, s.campoNome]}>
                <TextInput
                  style={s.input}
                  value={l.nome}
                  onChangeText={(v) => mudar(i, { nome: v })}
                  placeholder="Bairro"
                  placeholderTextColor={p.ink3}
                  accessibilityLabel={`Nome do bairro ${i + 1}`}
                  maxLength={80}
                />
              </View>
              <View style={[s.campo, s.campoTaxa]}>
                <Text style={s.prefixo}>R$</Text>
                <TextInput
                  style={s.input}
                  value={l.taxa}
                  onChangeText={(v) => mudar(i, { taxa: v })}
                  placeholder="0,00"
                  placeholderTextColor={p.ink3}
                  accessibilityLabel={`Taxa de ${nome}`}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={[s.campo, s.campoTempo]}>
                <TextInput
                  style={s.input}
                  value={l.tempo}
                  onChangeText={(v) => mudar(i, { tempo: v })}
                  placeholder="25 a 40 min"
                  placeholderTextColor={p.ink3}
                  accessibilityLabel={`Tempo de ${nome}`}
                  maxLength={60}
                />
              </View>
              <Pressable
                onPress={() => aoMudar(linhas.filter((_, k) => k !== i))}
                style={s.remover}
                accessibilityRole="button"
                accessibilityLabel={`Remover ${nome}`}
              >
                <Icon name="x" size={14} color={p.ink3} />
              </Pressable>
            </View>
            {avisos[i] ? <Text style={s.aviso} accessibilityRole="alert">{avisos[i]}</Text> : null}
          </View>
        );
      })}
      <Pressable
        style={s.adicionar}
        onPress={() => aoMudar([...linhas, { nome: "", taxa: "", tempo: "" }])}
        accessibilityRole="button"
      >
        <Icon name="plus" size={14} color={accent.primaryStrong} />
        <Text style={s.adicionarTexto}>Adicionar bairro</Text>
      </Pressable>
    </View>
  );
}

function estilos(accent: AccentTokens, p: PaletaDoCanalTokens) {
  return StyleSheet.create({
    bloco: { marginTop: 8 },
    // No celular o nome ocupa a linha e a taxa, o tempo e o X descem juntos.
    linha: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
    campo: {
      flexDirection: "row", alignItems: "center", height: 44, paddingHorizontal: 10,
      backgroundColor: p.bg4, borderRadius: 10, borderWidth: 1, borderColor: p.border,
    },
    campoNome: { flexGrow: 2, flexShrink: 1, flexBasis: 200 },
    campoTaxa: { flexGrow: 1, flexShrink: 1, flexBasis: 96 },
    campoTempo: { flexGrow: 1, flexShrink: 1, flexBasis: 110 },
    prefixo: { fontSize: 13, color: p.ink3, fontWeight: "700", marginRight: 8 },
    input: { flex: 1, minWidth: 0, height: "100%", paddingVertical: 0, fontSize: 13, color: p.ink, fontWeight: "500" },
    remover: {
      width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center",
      backgroundColor: p.bg4, borderWidth: 1, borderColor: p.border,
    },
    aviso: { fontSize: 11, lineHeight: 15, color: p.redInk, marginTop: 4 },
    adicionar: {
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44,
      borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: p.border,
      backgroundColor: p.bg4, marginTop: 10, marginBottom: 6,
    },
    adicionarTexto: { fontSize: 12, color: accent.primaryStrong, fontWeight: "700" },
  });
}
