// ============================================================
// ExportarExameSheet — escolha do formato ao tocar em "Exportar"
//
// Pedido da Sensei (08/12/2026): Excel (planilha de sempre) ou Word (a
// "Solicitação de Diplomas (Kyu)" da JKA-SP preenchida no modelo).
// Na aba Exames (vários exames) o Word não aparece: o modelo é por exame.
// ============================================================
import React from "react";
import { StyleSheet, Text, View, Pressable, type TextStyle, type ViewStyle } from "react-native";
import { Icon } from "@/components/Icon";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { KarateColors, KarateFonts, ShojiPalette } from "@/constants/karateTheme";

export type FormatoExport = "excel" | "word";

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (f: FormatoExport) => void;
}

const OPCOES: { key: FormatoExport; titulo: string; detalhe: string; icon: string }[] = [
  {
    key: "excel",
    titulo: "Excel",
    detalhe: "Planilha com nome, faixa original, faixa nova, data, sensei examinador e resultado.",
    icon: "download",
  },
  {
    key: "word",
    titulo: "Word — Solicitação de Diplomas (Kyu)",
    detalhe: "Modelo da JKA-SP preenchido: dojô, professor, supervisor, examinador, data, correio e aprovados por kyu.",
    icon: "file-text",
  },
];

export function ExportarExameSheet({ visible, onClose, onPick }: Props) {
  return (
    <ResponsiveSheet visible={visible} onClose={onClose} maxWidth={440} sheetStyle={s.sheet}>
      <View style={s.header}>
        <Text style={s.titulo}>Exportar exame</Text>
        <Text style={s.sub}>Escolha o formato do arquivo.</Text>
      </View>
      <View style={s.lista}>
        {OPCOES.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => onPick(o.key)}
            style={({ pressed }) => [s.opcao, pressed && s.opcaoPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Exportar em ${o.titulo}`}
          >
            <Icon name={o.icon as any} size={18} color={KarateColors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.opcaoTitulo}>{o.titulo}</Text>
              <Text style={s.opcaoDetalhe}>{o.detalhe}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View style={s.rodape}>
        <Pressable onPress={onClose} style={s.cancelar} accessibilityRole="button">
          <Text style={s.cancelarTxt}>Cancelar</Text>
        </Pressable>
      </View>
    </ResponsiveSheet>
  );
}

const s = StyleSheet.create({
  sheet: {
    backgroundColor: ShojiPalette.paperWarm,
    borderColor: ShojiPalette.line2,
    borderTopWidth: 2,
    borderTopColor: KarateColors.primary,
  } as ViewStyle,
  header: { paddingHorizontal: 17, paddingTop: 13, paddingBottom: 5, gap: 4 } as ViewStyle,
  titulo: { fontFamily: KarateFonts.heading, fontWeight: "600", fontSize: 16.5, color: KarateColors.ink } as TextStyle,
  sub: { fontSize: 12.5, color: KarateColors.ink3 } as TextStyle,
  lista: { paddingHorizontal: 13, paddingVertical: 8, gap: 8 } as ViewStyle,
  opcao: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 12,
    borderWidth: 1, borderColor: ShojiPalette.line2, borderRadius: 10, backgroundColor: "#fff",
  } as ViewStyle,
  opcaoPressed: { opacity: 0.7 } as ViewStyle,
  opcaoTitulo: { fontSize: 14, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  opcaoDetalhe: { fontSize: 12, color: KarateColors.ink3, marginTop: 2, lineHeight: 16 } as TextStyle,
  rodape: { paddingHorizontal: 13, paddingBottom: 13, alignItems: "flex-end" } as ViewStyle,
  cancelar: { paddingVertical: 8, paddingHorizontal: 12 } as ViewStyle,
  cancelarTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
});
