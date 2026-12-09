// ============================================================
// KarateSheet — moldura ÚNICA de janela/formulário do Aura Karatê.
// #1520 (polish mobile), 09/12/2026.
//
// Por quê: as ~60 janelas do Karatê eram, cada uma, um <Modal> com um
// cartão centralizado (maxHeight 92%) e o rodapé de ações dentro dele. No
// celular isso dava três problemas: (1) a janela não usava a tela toda,
// (2) o teclado subia por cima e o "Salvar" sumia, (3) o X tinha 30px.
//
// Como fica:
//   • celular (< 600, régua de useDojoLayout): TELA CHEIA. Cabeçalho com
//     título e X de 44px no topo, conteúdo rolando no meio e o rodapé
//     (footer) PRESO embaixo. No web a moldura acompanha a parte visível
//     da tela (useVisualViewport), então o rodapé sobe junto com o teclado.
//   • tablet e computador: o cartão centralizado de sempre (sem regressão
//     visual), com o mesmo cabeçalho/rodapé.
//
// Uso:
//   <KarateSheet visible={v} onClose={fechar} title="Novo aluno"
//     footer={<>…botões…</>}>
//     …campos…
//   </KarateSheet>
//
// O conteúdo NÃO precisa de ScrollView próprio: a moldura já rola.
// ============================================================
import React, { type ReactNode } from "react";
import {
  Modal, View, Text, TouchableOpacity, ScrollView, KeyboardAvoidingView,
  Platform, StyleSheet, type ViewStyle, type TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateFonts } from "@/constants/karateTheme";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { useVisualViewport } from "@/hooks/useVisualViewport";

export type KarateSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** linha menor abaixo do título (opcional) */
  subtitle?: string;
  /** ações fixas no rodapé (Cancelar / Salvar…) */
  footer?: ReactNode;
  /** algo à direita do título, antes do X (ex.: botão Editar) */
  headerRight?: ReactNode;
  children: ReactNode;
  /** largura máxima do cartão no tablet/computador (padrão 620) */
  maxWidth?: number;
  /** false = o conteúdo cuida da própria rolagem (listas longas) */
  scroll?: boolean;
  testID?: string;
};

const SAFE_BOTTOM: any = Platform.OS === "web" ? { paddingBottom: "max(10px, env(safe-area-inset-bottom))" } : null;

export function KarateSheet({
  visible, onClose, title, subtitle, footer, headerRight, children,
  maxWidth = 620, scroll = true, testID,
}: KarateSheetProps) {
  const { isPhone } = useDojoLayout();
  const vv = useVisualViewport(visible && isPhone);

  const head = (
    <View style={[styles.head, isPhone && styles.headPhone]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.title, isPhone && styles.titlePhone]} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
        {!!subtitle && <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>}
      </View>
      {headerRight}
      <TouchableOpacity
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        style={styles.closeBtn}
        testID={testID ? `${testID}-fechar` : undefined}
      >
        <Icon name="close" size={20} color={KarateColors.ink2} />
      </TouchableOpacity>
    </View>
  );

  const body = scroll ? (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.body, isPhone && styles.bodyPhone]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.scroll, styles.noScroll]}>{children}</View>
  );

  const foot = footer ? (
    <View style={[styles.foot, isPhone && styles.footPhone, isPhone && SAFE_BOTTOM]}>{footer}</View>
  ) : null;

  if (isPhone) {
    // No web, a moldura ocupa só a parte visível (acima do teclado).
    const box: ViewStyle | null = vv
      ? ({ position: "absolute", left: 0, right: 0, top: vv.offsetTop, height: vv.height } as ViewStyle)
      : null;
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose} transparent={Platform.OS === "web"}>
        <KeyboardAvoidingView
          style={[styles.full, box]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          testID={testID}
        >
          {head}
          {body}
          {foot}
        </KeyboardAvoidingView>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { maxWidth }]} testID={testID}>
          {head}
          {body}
          {foot}
        </View>
      </View>
    </Modal>
  );
}

/** Rodapé padrão: botões dividindo a largura (Cancelar 1 : Salvar 2). */
export function KarateSheetActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: "#fdf8f2" } as ViewStyle,
  backdrop: {
    flex: 1, backgroundColor: "rgba(28,23,20,0.45)",
    alignItems: "center", justifyContent: "center", padding: 16,
  } as ViewStyle,
  card: {
    width: "100%", maxHeight: "92%", backgroundColor: "#fdf8f2",
    borderRadius: 16, overflow: "hidden",
  } as ViewStyle,

  head: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingLeft: 16, paddingRight: 8, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: KarateColors.border,
  } as ViewStyle,
  headPhone: { paddingTop: Platform.OS === "web" ? 8 : 12 } as ViewStyle,
  title: { fontSize: 16, fontWeight: "800", color: KarateColors.ink } as TextStyle,
  titlePhone: { fontSize: 17 } as TextStyle,
  subtitle: { fontSize: 12.5, color: KarateColors.ink3, marginTop: 2, fontFamily: KarateFonts.body } as TextStyle,
  closeBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" } as ViewStyle,

  scroll: { flexShrink: 1, flexGrow: 1 } as ViewStyle,
  noScroll: { minHeight: 0 } as ViewStyle,
  body: { padding: 16, gap: 12 } as ViewStyle,
  bodyPhone: { paddingBottom: 24 } as ViewStyle,

  foot: {
    flexDirection: "row", gap: 10, padding: 12,
    borderTopWidth: 1, borderTopColor: KarateColors.border,
    backgroundColor: "#fdf8f2",
  } as ViewStyle,
  footPhone: { paddingHorizontal: 16, paddingTop: 10 } as ViewStyle,
  actions: { flexDirection: "row", gap: 10, flex: 1 } as ViewStyle,
});

export default KarateSheet;
