// ============================================================
// AURA. — Peças do "Pronto para emitir?" do cupom fiscal (F1-8)
// Botão, pílula, aviso, campo e a linha de ajuda que toda tela do fluxo
// leva. Alvo de toque de 44 px; nada depende de passar o mouse.
// ============================================================
import { Children, type ReactNode } from "react";
import { View, Text, Pressable, TextInput, StyleSheet, ActivityIndicator, Linking, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { waAura } from "@/constants/suporteAura";
import { mensagemDeAjuda, type Prontidao } from "@/utils/nfceAtivacao";
import type { Passo } from "@/constants/nfceEstados";

export type Tom = "roxo" | "ambar" | "verde" | "neutro";
const COR: Record<Tom, string> = { roxo: Colors.violet3, ambar: Colors.amber, verde: Colors.green, neutro: Colors.ink2 };
const FUNDO: Record<Tom, string> = { roxo: Colors.violetD, ambar: Colors.amberD, verde: Colors.greenD, neutro: Colors.bg4 };

export function Pilula({ tom, texto, icone, testID }: { tom: Tom; texto: string; icone?: string; testID?: string }) {
  return (
    <View style={[st.pill, { backgroundColor: FUNDO[tom] }]} testID={testID}>
      {icone ? <Icon name={icone} size={11} color={COR[tom]} /> : null}
      <Text style={[st.pillT, { color: COR[tom] }]}>{texto}</Text>
    </View>
  );
}

export function Aviso({ tom, icone, titulo, children, testID }: { tom: Tom; icone: string; titulo: string; children?: ReactNode; testID?: string }) {
  return (
    <View style={[st.aviso, { backgroundColor: FUNDO[tom], borderColor: COR[tom] + "66" }]} testID={testID} accessibilityLiveRegion="polite">
      <Icon name={icone} size={18} color={COR[tom]} />
      <View style={st.flex}>
        <Text style={st.avisoT}>{titulo}</Text>
        {typeof children === "string" ? <Text style={st.avisoP}>{children}</Text> : children}
      </View>
    </View>
  );
}

export function Botao({ rotulo, onPress, tipo = "pri", icone, depois, disabled, carregando, cheio, testID }: {
  rotulo: string; onPress: () => void; tipo?: "pri" | "sec" | "ok" | "leve"; icone?: string; depois?: string;
  disabled?: boolean; carregando?: boolean; cheio?: boolean; testID?: string;
}) {
  const off = !!(disabled || carregando);
  const claro = tipo === "pri" || tipo === "ok";
  const cor = claro ? "#fff" : tipo === "leve" ? Colors.violet3 : Colors.ink;
  return (
    <Pressable
      onPress={off ? undefined : onPress} disabled={off} testID={testID}
      accessibilityRole="button" accessibilityState={{ disabled: off, busy: !!carregando }}
      style={[st.btn, tipo === "pri" && st.btnPri, tipo === "ok" && st.btnOk, tipo === "sec" && st.btnSec, tipo === "leve" && st.btnLeve, cheio && st.cheio, off && { opacity: 0.5 }]}
    >
      {carregando ? <ActivityIndicator size="small" color={cor} /> : icone ? <Icon name={icone} size={14} color={cor} /> : null}
      <Text style={[st.btnT, { color: cor }]}>{rotulo}</Text>
      {depois ? <Icon name={depois} size={14} color={cor} /> : null}
    </Pressable>
  );
}

/** "**negrito**" do arquivo de estados vira negrito na tela. */
export function TextoRico({ texto, style }: { texto: string; style?: any }) {
  return (
    <Text style={style}>
      {texto.split("**").map((t, i) => (i % 2 ? <Text key={i} style={st.forte}>{t}</Text> : t))}
    </Text>
  );
}

export function abrirLink(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") { window.open(url, "_blank", "noopener,noreferrer"); return; }
  Linking.openURL(url).catch(() => {});
}

export function LinkExterno({ rotulo, url }: { rotulo: string; url: string }) {
  return (
    <Pressable onPress={() => abrirLink(url)} accessibilityRole="link" style={st.link}>
      <Text style={st.linkT}>{rotulo}</Text>
      <Icon name="external_link" size={13} color={Colors.violet3} />
    </Pressable>
  );
}

export function ListaDePassos({ passos, testID }: { passos: Passo[]; testID?: string }) {
  return (
    <View style={{ gap: 12 }} testID={testID}>
      {passos.map((p, i) => (
        <View key={i} style={st.passo}>
          <View style={st.passoN}><Text style={st.passoNT}>{i + 1}</Text></View>
          <View style={st.flex}>
            <TextoRico texto={p.texto} style={st.passoT} />
            {p.link ? <LinkExterno {...p.link} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Toda tela do fluxo leva esta linha (texto aprovado pelo dono). */
export function LinhaDeAjudaNfce({ prontidao, onde }: { prontidao: Prontidao | null; onde: string }) {
  return (
    <View style={st.ajuda} testID="nfce-ajuda">
      <Icon name="info" size={16} color={Colors.violet3} />
      <Text style={st.ajudaT}>Em caso de dúvidas, acione seu contador ou o suporte Aura</Text>
      <Pressable onPress={() => abrirLink(waAura(mensagemDeAjuda(prontidao, onde)))} accessibilityRole="link" accessibilityLabel="WhatsApp da Aura" style={st.wa} testID="nfce-ajuda-whatsapp">
        <Icon name="message_circle" size={15} color={Colors.green} />
        <Text style={st.waT}>WhatsApp da Aura</Text>
      </Pressable>
    </View>
  );
}

export function Segmentos({ prontos, total }: { prontos: number; total: number }) {
  return (
    <View style={st.segs} accessibilityElementsHidden>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[st.seg, i < prontos && st.segOn]} />)}
    </View>
  );
}

export function Erro({ texto, testID }: { texto?: string | null; testID?: string }) {
  if (!texto) return null;
  return (
    <View style={st.erro} accessibilityRole="alert" testID={testID}>
      <Icon name="x_circle" size={13} color={Colors.red} />
      <Text style={st.erroT}>{texto}</Text>
    </View>
  );
}

export function Campo({ rotulo, valor, onChange, editavel = true, erro, ajuda, origem, placeholder, numerico, mono, secreto, maxLength, depois, testID, style }: {
  rotulo: string; valor: string; onChange?: (v: string) => void; editavel?: boolean; erro?: string | null; ajuda?: string;
  origem?: { texto: string; tom: "verde" | "ambar" } | null; placeholder?: string; numerico?: boolean; mono?: boolean;
  secreto?: boolean; maxLength?: number; depois?: ReactNode; testID?: string; style?: any;
}) {
  return (
    <View style={[st.campo, style]}>
      <Text style={st.rotulo}>{rotulo}</Text>
      {editavel ? (
        <View>
          <TextInput
            value={valor} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={Colors.ink3}
            accessibilityLabel={rotulo} testID={testID} maxLength={maxLength} secureTextEntry={secreto}
            autoCapitalize="none" autoCorrect={false} autoComplete="off" inputMode={numerico ? "numeric" : "text"}
            style={[st.input, mono && st.mono, !!depois && { paddingRight: 48 }, !!erro && { borderColor: Colors.red }]}
          />
          {depois}
        </View>
      ) : (
        <View style={st.leitura} testID={testID}><Text style={[st.leituraT, mono && st.mono]}>{valor || "—"}</Text></View>
      )}
      {origem ? (
        <View style={st.origem}>
          <Icon name={origem.tom === "verde" ? "check" : "info"} size={12} color={COR[origem.tom]} />
          <Text style={[st.origemT, { color: COR[origem.tom] }]}>{origem.texto}</Text>
        </View>
      ) : null}
      {ajuda ? <Text style={st.ajudaCampo}>{ajuda}</Text> : null}
      <Erro texto={erro} testID={testID ? testID + "-erro" : undefined} />
    </View>
  );
}

export function Caixinha({ marcada, onPress, titulo, texto, erro, testID }: { marcada: boolean; onPress: () => void; titulo: string; texto?: string; erro?: string | null; testID?: string }) {
  return (
    <View>
      <Pressable
        onPress={onPress} testID={testID} accessibilityRole="checkbox" accessibilityState={{ checked: marcada }} aria-checked={marcada}
        style={[st.chk, marcada && st.chkOn, !!erro && { borderColor: Colors.red }]}
      >
        <View style={[st.chkQ, marcada && st.chkQOn]}>{marcada ? <Icon name="check" size={12} color="#fff" /> : null}</View>
        <View style={st.flex}>
          <Text style={st.chkT}>{titulo}</Text>
          {texto ? <Text style={st.chkP}>{texto}</Text> : null}
        </View>
      </Pressable>
      <Erro texto={erro} />
    </View>
  );
}

export function Opcao({ ativa, onPress, titulo, texto, testID }: { ativa: boolean; onPress: () => void; titulo: string; texto: string; testID?: string }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="radio" accessibilityState={{ checked: ativa }} aria-checked={ativa} style={[st.opc, ativa && st.opcOn]}>
      <View style={[st.rad, ativa && { borderColor: Colors.violet3 }]}>{ativa ? <View style={st.radIn} /> : null}</View>
      <View style={st.flex}>
        <Text style={st.opcT}>{titulo}</Text>
        <Text style={st.chkP}>{texto}</Text>
      </View>
    </Pressable>
  );
}

/** Lado a lado no computador, um embaixo do outro no celular. */
export function Linha({ estreito, children }: { estreito: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: estreito ? "column" : "row", gap: estreito ? 0 : 12 }}>
      {Children.toArray(children)}
    </View>
  );
}

export const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  forte: { color: Colors.ink, fontWeight: "700" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" },
  pillT: { fontSize: 11.5, fontWeight: "700" },
  aviso: { flexDirection: "row", gap: 12, alignItems: "flex-start", borderWidth: 1, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 15 },
  avisoT: { fontSize: 13.5, fontWeight: "700", color: Colors.ink, marginBottom: 2 },
  avisoP: { fontSize: 13, color: Colors.ink2, lineHeight: 19 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: "transparent" },
  btnPri: { backgroundColor: Colors.violet },
  btnOk: { backgroundColor: "#059669", minWidth: 200 },
  btnSec: { backgroundColor: Colors.bg4, borderColor: Colors.border },
  btnLeve: { paddingHorizontal: 8 },
  btnT: { fontSize: 13.5, fontWeight: "700" },
  cheio: { width: "100%" },
  link: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, alignSelf: "flex-start" },
  linkT: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
  passo: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  passoN: { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center", marginTop: 1 },
  passoNT: { fontSize: 12, fontWeight: "700", color: Colors.violet3 },
  passoT: { fontSize: 13, color: Colors.ink2, lineHeight: 19.5 },
  ajuda: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 14, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3 },
  ajudaT: { flexGrow: 30, flexShrink: 1, flexBasis: 200, fontSize: 12.5, color: Colors.ink2, lineHeight: 18 },
  wa: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: Colors.green + "80", flexGrow: 1, maxWidth: 360 },
  waT: { fontSize: 12.5, fontWeight: "600", color: Colors.green },
  segs: { flex: 1, flexDirection: "row", gap: 4 },
  seg: { flex: 1, height: 7, borderRadius: 4, backgroundColor: Colors.bg4 },
  segOn: { backgroundColor: "#34d399" },
  erro: { flexDirection: "row", gap: 7, alignItems: "flex-start", marginTop: 7 },
  erroT: { flex: 1, fontSize: 12.5, color: Colors.red, lineHeight: 18 },
  campo: { marginBottom: 12, minWidth: 0 },
  rotulo: { fontSize: 12, fontWeight: "700", color: Colors.ink, marginBottom: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, backgroundColor: Colors.bg2, color: Colors.ink, fontSize: 16, width: "100%" },
  mono: { fontVariant: ["tabular-nums"], letterSpacing: 0.3 },
  leitura: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: Colors.bg4 },
  leituraT: { fontSize: 14, fontWeight: "600", color: Colors.ink },
  origem: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 },
  origemT: { fontSize: 11.5, flexShrink: 1 },
  ajudaCampo: { fontSize: 12, color: Colors.ink3, marginTop: 6, lineHeight: 17 },
  chk: { flexDirection: "row", gap: 12, alignItems: "flex-start", borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14, minHeight: 44, backgroundColor: Colors.bg3 },
  chkOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  chkQ: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.ink3, alignItems: "center", justifyContent: "center", marginTop: 1 },
  chkQOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chkT: { fontSize: 13.5, fontWeight: "700", color: Colors.ink, lineHeight: 19 },
  chkP: { fontSize: 12.5, color: Colors.ink2, marginTop: 2, lineHeight: 18 },
  opc: { flex: 1, flexDirection: "row", gap: 12, alignItems: "flex-start", borderWidth: 1.5, borderColor: Colors.border, borderRadius: 14, padding: 16, backgroundColor: Colors.bg3, minHeight: 44 },
  opcOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  opcT: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  rad: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.ink3, alignItems: "center", justifyContent: "center", marginTop: 1 },
  radIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.violet3 },
  // blocos dos passos
  q: { fontSize: 17, fontWeight: "700", color: Colors.ink, letterSpacing: -0.2, marginBottom: 4 },
  qs: { fontSize: 13.5, color: Colors.ink2, lineHeight: 20, marginBottom: 18, maxWidth: 680 },
  bloco: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 16, marginBottom: 14 },
  blocoH: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 },
  blocoT: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  blocoS: { fontSize: 12, color: Colors.ink3, marginTop: 2, lineHeight: 17 },
  porque: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
  porqueT: { fontSize: 13, color: Colors.ink2, lineHeight: 19.5 },
  mudo: { fontSize: 12, color: Colors.ink3, lineHeight: 17 },
});
