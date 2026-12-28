// ============================================================
// Excluir carnê — Aura · Crediário (28/12/2026)
//
// A exclusão nunca é negada (Caio). Com valor em aberto, a lojista escolhe:
// registrar o recebimento ou excluir permanentemente. Carnê quitado: só
// confirma. View fixa, como o ConfirmDialog (Esc e setas são do shell).
// ============================================================
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { textosDaExclusao, type CarneParaExcluir } from "@/utils/crediarioExcluirCarne";
import { CorDaFicha } from "./fichaStyles";

type Props = {
  carne: CarneParaExcluir | null;
  excluindo: boolean;
  fmt: (n: number) => string;
  onReceber: () => void;
  onExcluir: () => void;
  onCancelar: () => void;
};

export function ExcluirCarneDialog({ carne, excluindo, fmt, onReceber, onExcluir, onCancelar }: Props) {
  if (!carne) return null;
  const t = textosDaExclusao(carne, fmt);
  return (
    <View style={[s.overlay, { position: (Platform.OS === "web" ? "fixed" : "absolute") as any }]} testID="excluir-carne">
      <Pressable style={s.fundo} onPress={onCancelar} disabled={excluindo} accessibilityLabel="Fechar" />
      <View style={s.caixa} accessibilityRole="alert">
        <ScrollView contentContainerStyle={s.conteudo}>
          <Text style={s.titulo}>{t.titulo}</Text>
          <Text style={s.texto}>{t.texto}</Text>

          {t.apoioReceber && (
            <View style={s.opcao}>
              <Pressable
                style={[s.botao, { backgroundColor: Colors.violet }, excluindo && s.parado]}
                onPress={onReceber} disabled={excluindo}
                accessibilityRole="button" testID="excluir-carne-receber"
              >
                <Text style={s.botaoT}>Registrar recebimento</Text>
              </Pressable>
              <Text style={s.apoio}>{t.apoioReceber}</Text>
            </View>
          )}

          <View style={s.opcao}>
            <Pressable
              style={[s.botao, s.botaoExcluir, excluindo && s.parado]}
              onPress={onExcluir} disabled={excluindo}
              accessibilityRole="button" testID="excluir-carne-excluir"
            >
              {excluindo ? <ActivityIndicator size="small" color={CorDaFicha.vermelhoTexto} /> : <Text style={[s.botaoT, { color: CorDaFicha.vermelhoTexto }]}>{t.rotuloExcluir}</Text>}
            </Pressable>
            {t.apoioExcluir && <Text style={s.apoio}>{t.apoioExcluir}</Text>}
          </View>

          <Pressable style={s.cancelar} onPress={onCancelar} disabled={excluindo} accessibilityRole="button" testID="excluir-carne-cancelar">
            <Text style={s.cancelarT}>Cancelar</Text>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { top: 0, left: 0, right: 0, bottom: 0, justifyContent: "center", alignItems: "center", padding: 16, zIndex: 9999 },
  fundo: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  caixa: {
    backgroundColor: Colors.bg3, borderRadius: 20, borderWidth: 1, borderColor: Colors.border2,
    width: "100%", maxWidth: 400, maxHeight: "90%", overflow: "hidden",
  },
  conteudo: { padding: 24, gap: 18 },
  titulo: { fontFamily: Fonts.body, fontSize: 18, fontWeight: "700", color: Colors.ink },
  texto: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: CorDaFicha.secundario, marginTop: -8 },
  opcao: { gap: 6 },
  botao: { minHeight: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  botaoT: { fontFamily: Fonts.body, fontSize: 14.5, fontWeight: "700", color: "#fff" },
  // Um botão cheio só: o que apaga a dívida fica no contorno (Nina, 28/12).
  botaoExcluir: { borderWidth: 1.5, borderColor: CorDaFicha.vermelhoTexto },
  parado: { opacity: 0.6 },
  apoio: { fontFamily: Fonts.body, fontSize: 12.5, lineHeight: 18, color: CorDaFicha.secundario },
  cancelar: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  cancelarT: { fontFamily: Fonts.body, fontSize: 14, fontWeight: "600", color: CorDaFicha.secundario },
});
