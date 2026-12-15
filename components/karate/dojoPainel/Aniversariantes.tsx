// ============================================================
// Painel do dojô — linhas do card "Aniversariantes do mês"
//
// Pedido da Sensei (15/12): foto de cada aniversariante e, NO DIA do
// aniversário, chapéu de festa na foto + destaque na linha e um recado
// no topo do card. O resto do mês segue discreto ("dia 15").
//
// is_today vem do backend (fuso de SP, 29/02 comemora em 28/02 nos anos
// não bissextos). Backend antigo (sem o campo) → cálculo local pelo
// relógio do aparelho, só pra não perder o destaque durante o deploy.
// ============================================================
import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, Animated, Easing, Platform, StyleSheet, ViewStyle, TextStyle, ImageStyle } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import type { DojoBirthdayStudent } from "@/services/karateDojoDashboardApi";
import { todayISO } from "@/components/karate/dojoTurmas/helpers";

const VISIVEIS = 5;
const AVATAR = 30;

/** Aniversário é hoje? Usa o backend; sem o campo, compara MM-DD com o aparelho. */
export function ehAniversarioHoje(s: DojoBirthdayStudent): boolean {
  if (typeof s.is_today === "boolean") return s.is_today;
  const bd = String(s.birth_date ?? "").slice(5, 10);
  return !!bd && bd === todayISO().slice(5, 10);
}

/** Quem faz aniversário hoje vem primeiro (nunca cai no "+N mais"); resto por dia. */
export function ordenarAniversariantes(list: DojoBirthdayStudent[]): DojoBirthdayStudent[] {
  return [...list].sort((a, b) => {
    const ha = ehAniversarioHoje(a) ? 0 : 1;
    const hb = ehAniversarioHoje(b) ? 0 : 1;
    if (ha !== hb) return ha - hb;
    return (a.day ?? 99) - (b.day ?? 99);
  });
}

function iniciais(nome: string): string {
  const partes = String(nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const a = partes[0][0] ?? "";
  const b = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (a + b).toUpperCase();
}

function primeiroNome(nome: string): string {
  return String(nome ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Chapéu de festa (cone listrado + pompom), desenhado em SVG. */
function ChapeuFesta({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 1.15} viewBox="0 0 20 23">
      {/* cone */}
      <Path d="M10 3 L18 21 Q10 23.5 2 21 Z" fill="#7c3aed" />
      {/* listras */}
      <Path d="M7.6 8.4 L12.4 8.4 L13.3 10.5 L6.7 10.5 Z" fill="#facc15" />
      <Path d="M5.4 13.4 L14.6 13.4 L15.6 15.6 L4.4 15.6 Z" fill="#facc15" />
      {/* barra */}
      <Path d="M2 21 Q10 23.5 18 21 L18 20 Q10 22.4 2 20 Z" fill="#ef4444" />
      {/* pompom */}
      <Circle cx={10} cy={3} r={2.6} fill="#ef4444" />
    </Svg>
  );
}

function Avatar({ s, festa }: { s: DojoBirthdayStudent; festa: boolean }) {
  const [erro, setErro] = useState(false);
  const balanco = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!festa) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(balanco, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(balanco, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== "web" }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [festa, balanco]);

  const rot = balanco.interpolate({ inputRange: [0, 1], outputRange: ["14deg", "28deg"] });
  const foto = s.photo_url && !erro ? s.photo_url : null;

  return (
    <View style={styles.avatarWrap}>
      {foto ? (
        <Image
          source={{ uri: foto }}
          style={[styles.avatar, festa && styles.avatarFesta]}
          onError={() => setErro(true)}
          accessibilityLabel={`Foto de ${s.full_name}`}
        />
      ) : (
        <View style={[styles.avatar, styles.avatarIniciais, festa && styles.avatarFesta]}>
          <Text style={styles.iniciais}>{iniciais(s.full_name)}</Text>
        </View>
      )}
      {festa && (
        <Animated.View style={[styles.chapeu, { transform: [{ rotate: rot }] }]} pointerEvents="none">
          <ChapeuFesta />
        </Animated.View>
      )}
    </View>
  );
}

export function AniversariantesLista({ students, count }: { students: DojoBirthdayStudent[]; count: number }) {
  const ordenados = ordenarAniversariantes(students);
  const lista = ordenados.slice(0, VISIVEIS);
  const hoje = ordenados.filter(ehAniversarioHoje);

  if (lista.length === 0) {
    return <Text style={styles.vazio}>Nenhum aniversariante este mês.</Text>;
  }

  const nomesHoje = hoje.map((s) => primeiroNome(s.full_name));
  const recado = nomesHoje.length === 0 ? null
    : nomesHoje.length === 1 ? `Hoje é aniversário de ${nomesHoje[0]}!`
    : `Hoje é aniversário de ${nomesHoje.slice(0, -1).join(", ")} e ${nomesHoje[nomesHoje.length - 1]}!`;

  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      {recado && (
        <View style={styles.recado} accessibilityRole="text">
          <Text style={styles.recadoEmoji}>🎉</Text>
          <Text style={styles.recadoTxt}>{recado} Não esqueça de dar os parabéns.</Text>
          <Text style={styles.recadoEmoji}>🎂</Text>
        </View>
      )}
      {lista.map((s) => {
        const festa = ehAniversarioHoje(s);
        return (
          <View key={s.id} style={[styles.row, festa && styles.rowFesta]}>
            <Avatar s={s} festa={festa} />
            <Text style={[styles.nome, festa && styles.nomeFesta]} numberOfLines={1}>{s.full_name}</Text>
            {festa ? (
              <View style={styles.chipHoje}><Text style={styles.chipHojeTxt}>Hoje! 🎈</Text></View>
            ) : (
              <Text style={styles.dia}>dia {s.day}</Text>
            )}
          </View>
        );
      })}
      {count > lista.length && <Text style={styles.mais}>+{count - lista.length} mais</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 2, paddingHorizontal: 4, borderRadius: KarateRadius.md } as ViewStyle,
  rowFesta: {
    backgroundColor: "rgba(124,58,237,0.08)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.28)",
    paddingVertical: 6,
  } as ViewStyle,
  avatarWrap: { width: AVATAR, height: AVATAR, position: "relative" } as ViewStyle,
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: KarateColors.bg2 } as ImageStyle,
  avatarIniciais: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: KarateColors.line } as ViewStyle,
  avatarFesta: { borderWidth: 2, borderColor: "#7c3aed" } as ImageStyle,
  iniciais: { fontSize: 11, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  chapeu: { position: "absolute", top: -17, right: -10 } as ViewStyle,
  nome: { flex: 1, fontSize: 12.5, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  nomeFesta: { fontWeight: "800" } as TextStyle,
  dia: { fontSize: 11, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  chipHoje: { backgroundColor: "#7c3aed", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 } as ViewStyle,
  chipHojeTxt: { fontSize: 11, fontWeight: "800", color: "#fff" } as TextStyle,
  recado: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(250,204,21,0.18)", borderRadius: KarateRadius.md,
    paddingVertical: 8, paddingHorizontal: 10, marginBottom: 4,
  } as ViewStyle,
  recadoEmoji: { fontSize: 16 } as TextStyle,
  recadoTxt: { flex: 1, fontSize: 12, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  mais: { fontSize: 11, fontWeight: "600", color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  vazio: { fontSize: 12, color: KarateColors.ink3, marginTop: 2 } as TextStyle,
});
