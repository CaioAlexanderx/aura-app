// ============================================================
// DojoPageHeader — cabeçalho ÚNICO das telas do Aura Karatê (título +
// descrição + abas + ações). #1520 (polish mobile), 09/12/2026.
//
// Por quê: cada tela do dojô montava o próprio cabeçalho (eyebrow com o
// nome do dojô, título, descrição e abas sublinhadas) FORA da área que
// rola. No celular esse bloco parado, somado ao topo do shell, comia
// metade da tela — em Meus Alunos cabiam dois alunos (retrato do Kondei
// em 375px, 09/12).
//
// Como fica:
//   • tablet/computador: igual ao que já existia (sem regressão).
//   • celular (< 600): título menor numa linha com as ações à direita,
//     sem eyebrow e sem descrição, e as abas viram um SELETOR de uma linha
//     só (rola de lado se não couber; nunca quebra em duas linhas).
//
// As abas são opcionais; quem não tem abas usa só título/ações.
// ============================================================
import React, { type ReactNode } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet,
  type ViewStyle, type TextStyle,
} from "react-native";
import { KarateColors, KarateFonts, KarateRadius } from "@/constants/karateTheme";
import { useDojoLayout } from "@/hooks/useDojoLayout";

export type DojoPageTab<K extends string = string> = {
  key: K;
  label: string;
  /** rótulo curto para o celular (opcional) */
  short?: string;
  /** número no selo (some quando 0/undefined) */
  badge?: number | null;
  badgeLabel?: string;
};

export type DojoPageHeaderProps<K extends string = string> = {
  title: string;
  /** linha pequena acima do título (ex.: nome do dojô) — só tablet/computador */
  eyebrow?: string;
  /** texto de apoio — só tablet/computador */
  lead?: string;
  tabs?: DojoPageTab<K>[];
  activeTab?: K;
  onTabChange?: (k: K) => void;
  /** botões à direita do título */
  actions?: ReactNode;
};

export function DojoPageHeader<K extends string = string>({
  title, eyebrow, lead, tabs, activeTab, onTabChange, actions,
}: DojoPageHeaderProps<K>) {
  const { isPhone } = useDojoLayout();

  if (isPhone) {
    return (
      <View style={styles.headPhone}>
        <View style={styles.titleRow}>
          <Text style={styles.titlePhone} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>
        {tabs && tabs.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.segScroll}
            contentContainerStyle={styles.seg}
            accessibilityRole="tablist"
          >
            {tabs.map((t) => {
              const on = t.key === activeTab;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => onTabChange?.(t.key)}
                  style={[styles.segItem, on && styles.segItemOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t.label}
                >
                  <Text style={[styles.segTxt, on && styles.segTxtOn]} numberOfLines={1}>{t.short || t.label}</Text>
                  {!!t.badge && t.badge > 0 && (
                    <View style={styles.badge} accessibilityLabel={t.badgeLabel}>
                      <Text style={styles.badgeTxt}>{t.badge > 99 ? "99+" : t.badge}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View style={styles.head}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {!!eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {!!lead && <Text style={styles.lead}>{lead}</Text>}
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {tabs && tabs.length > 0 && (
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((t) => {
            const on = t.key === activeTab;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tab, on && styles.tabOn]}
                onPress={() => onTabChange?.(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <View style={styles.tabLabelRow}>
                  <Text style={[styles.tabTxt, on && styles.tabTxtOn]}>{t.label}</Text>
                  {!!t.badge && t.badge > 0 && (
                    <View style={styles.badge} accessibilityLabel={t.badgeLabel}>
                      <Text style={styles.badgeTxt}>{t.badge > 99 ? "99+" : t.badge}</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // ── tablet/computador: cópia fiel do cabeçalho que as telas já tinham ──
  head: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 } as ViewStyle,
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: KarateColors.ink3, fontFamily: KarateFonts.mono } as TextStyle,
  title: { fontSize: 24, fontFamily: KarateFonts.heading, fontWeight: "400", color: KarateColors.ink, marginTop: 2 } as TextStyle,
  lead: { fontSize: 13, color: KarateColors.ink3, marginTop: 4, lineHeight: 18, maxWidth: 460 } as TextStyle,
  tabs: { flexDirection: "row", gap: 6, marginTop: 12, borderBottomWidth: 1, borderBottomColor: KarateColors.border, flexWrap: "wrap" } as ViewStyle,
  tab: { paddingVertical: 9, paddingHorizontal: 14, borderTopLeftRadius: KarateRadius.sm, borderTopRightRadius: KarateRadius.sm, borderBottomWidth: 2, borderBottomColor: "transparent" } as ViewStyle,
  tabOn: { borderBottomColor: KarateColors.primary, backgroundColor: KarateColors.primarySoft } as ViewStyle,
  tabLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 } as ViewStyle,
  tabTxt: { fontSize: 13, fontWeight: "600", color: KarateColors.ink3 } as TextStyle,
  tabTxtOn: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,

  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 } as ViewStyle,
  actions: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 } as ViewStyle,

  badge: { backgroundColor: KarateColors.primary, borderRadius: 999, minWidth: 17, height: 17, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" } as ViewStyle,
  badgeTxt: { fontSize: 10, fontWeight: "600", color: "#fdf8f2" } as TextStyle,

  // ── celular ──
  headPhone: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 10 } as ViewStyle,
  titlePhone: { flex: 1, fontSize: 21, fontFamily: KarateFonts.heading, fontWeight: "400", color: KarateColors.ink } as TextStyle,
  segScroll: { flexGrow: 0 } as ViewStyle,
  seg: { flexDirection: "row", gap: 3, padding: 3, borderRadius: 12, backgroundColor: KarateColors.bg2, minWidth: "100%" as any } as ViewStyle,
  segItem: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 9 } as ViewStyle,
  segItemOn: { backgroundColor: "#fdf8f2", shadowColor: "#2b2620", shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } as ViewStyle,
  segTxt: { fontSize: 13.5, fontWeight: "600", color: KarateColors.ink3 } as TextStyle,
  segTxtOn: { color: KarateColors.ink, fontWeight: "700" } as TextStyle,
});

export default DojoPageHeader;
