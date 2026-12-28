// Peças pequenas do Calendário do Financeiro: ícone, linha do dia, campos e a
// moldura das janelas (balão junto do dia no computador, folha no celular).
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { ResponsiveSheet, SHEET_NARROW_BP } from "@/components/ResponsiveSheet";
import { DateInput, formatIsoToBr } from "@/components/inputs/DateInput";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { dataValida, dinheiro, type ItemDoDia } from "./regras";
import { ICONES, T, TONS, type NomeDoIcone } from "./tema";

const IS_WEB = Platform.OS === "web";

/** Valor solto, sem "R$", como nas linhas do calendário. */
export function useDinheiro() {
  const { ocultos, m } = useValoresOcultos();
  return {
    ocultos,
    /** "R$ 129,90" ou "R$ ••••". */
    reais: (n: number) => m("R$ " + dinheiro(n)),
    /** "129,90" ou "••••". */
    curto: (n: number) => (ocultos ? "••••" : dinheiro(n)),
  };
}

export function Icone({ nome, tam, cor, traco = 2 }: { nome: NomeDoIcone; tam: number; cor: string; traco?: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none">
      <Path d={ICONES[nome]} stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A linha colorida de um item: 23px na grade, 34px na lista do dia. */
export function ChipDoDia({ item, onPress, grande, arrastavel }: { item: ItemDoDia; onPress: () => void; grande?: boolean; arrastavel?: any }) {
  const d = useDinheiro();
  const tom = TONS[item.tom];
  const aria = item.rotulo + ", " + d.reais(item.valor) + (item.loja ? ", " + item.loja : "") + (item.tom === "atraso" ? ", atrasado" : item.tom === "feito" ? ", já resolvido" : "");
  return (
    <Pressable ref={arrastavel} onPress={onPress} accessibilityRole="button" accessibilityLabel={aria} testID={"cal-item-" + item.chave}
      style={({ hovered }: any) => [s.chip, grande && s.chipGrande, { backgroundColor: tom.fundo, borderColor: tom.borda }, hovered && ({ filter: "brightness(1.08)" } as any)]}>
      <Icone nome={tom.icone} tam={grande ? 13 : 12} cor={tom.cor} traco={2.4} />
      {item.loja && !grande ? <View style={s.loja}><Text style={s.lojaTxt}>{item.loja.trim().charAt(0).toUpperCase()}</Text></View> : null}
      <Text numberOfLines={1} style={[s.chipNome, grande && { fontSize: 13 }, { color: tom.nome }, item.tom === "atraso" && { fontWeight: "700" }]}>
        {item.nome}{grande && item.loja ? " · " + item.loja : ""}
      </Text>
      <Text style={[s.chipValor, grande && { fontSize: 12 }, { color: tom.nome }]}>{d.curto(item.valor)}</Text>
    </Pressable>
  );
}

export function Fechar({ onPress, compacto }: { onPress: () => void; compacto?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Fechar" testID="cal-fechar"
      style={[s.fechar, compacto && { width: 44, height: 44, borderRadius: 12 }]}>
      <Text style={{ fontSize: compacto ? 16 : 15, color: T.tinta2 }}>✕</Text>
    </Pressable>
  );
}

export function Rotulo({ children }: { children: ReactNode }) { return <Text style={s.rotulo}>{children}</Text>; }

/** Botão de escolha (tipo, repete, forma de pagamento). */
export function Escolha({ nome, ligado, onPress, altura = 30, cor, fundo, cheio, grupo }: {
  nome: string; ligado: boolean; onPress: () => void; altura?: number; cor?: string; fundo?: string; cheio?: boolean; grupo?: string;
}) {
  const forte = cor || Colors.violet;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: ligado }} aria-pressed={ligado}
      accessibilityLabel={grupo ? grupo + ": " + nome : nome}
      style={[s.escolha, { height: altura, borderColor: ligado ? forte : T.linha, backgroundColor: ligado ? fundo || T.violetaD : "transparent" },
        altura >= 38 && { borderRadius: 10, borderWidth: 1.5 }, altura >= 44 && { borderRadius: 12 }, cheio && { flex: 1 }]}>
      <Text style={{ fontSize: altura >= 38 ? 13 : 12, fontWeight: altura >= 38 ? "700" : "600", color: ligado ? cor || Colors.violet3 : T.tinta3 }}>{nome}</Text>
    </Pressable>
  );
}

export function Botao({ nome, onPress, tipo = "neutro", compacto, flex, desligado, testID }: {
  nome: string; onPress: () => void; tipo?: "forte" | "verde" | "neutro" | "vazio"; compacto?: boolean; flex?: number; desligado?: boolean; testID?: string;
}) {
  const estilo = {
    forte: { backgroundColor: Colors.violet, borderColor: Colors.violet, borderWidth: 1 },
    verde: { backgroundColor: T.verdeD, borderColor: T.verde, borderWidth: 1.5 },
    neutro: { backgroundColor: T.campo, borderColor: T.linha, borderWidth: 1 },
    vazio: { backgroundColor: "transparent", borderColor: T.linha, borderWidth: 1 },
  }[tipo];
  const cor = tipo === "forte" ? "#fff" : tipo === "verde" ? T.verdeT : compacto ? Colors.ink : T.tinta2;
  const forte = tipo === "forte" || tipo === "verde";
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={nome} testID={testID}
      style={[s.botao, compacto && { height: 50, borderRadius: 14 }, estilo, flex ? { flex } : null, desligado && { opacity: 0.55 }]}>
      <Text style={{ color: cor, fontWeight: forte ? "700" : "600", fontSize: compacto ? (forte ? 15 : 14) : forte ? 13.5 : 12.5 }}>{nome}</Text>
    </Pressable>
  );
}

export function LinkTexto({ nome, onPress, testID }: { nome: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ paddingVertical: 6, alignSelf: "flex-start" }}>
      <Text style={{ color: Colors.violet3, fontSize: 12.5, fontWeight: "600" }}>{nome}</Text>
    </Pressable>
  );
}

/** Campo de data: o do navegador na web, digitado no app nativo. */
export function CampoData({ valor, onMudar, rotulo, compacto, max }: { valor: string; onMudar: (iso: string) => void; rotulo: string; compacto?: boolean; max?: string }) {
  const [digitado, setDigitado] = useState(formatIsoToBr(valor));
  if (!IS_WEB) {
    return <DateInput value={digitado} onChangeText={setDigitado} onValidChange={(iso) => { if (iso) onMudar(iso); }} accessibilityLabel={rotulo} style={[s.campo, compacto && s.campoGrande]} />;
  }
  return (
    <input type="date" aria-label={rotulo} data-testid="cal-data" value={valor} max={max}
      onChange={(e: any) => { if (e.target.value === "" || dataValida(e.target.value)) onMudar(e.target.value); }}
      style={{ width: "100%", boxSizing: "border-box", height: compacto ? 48 : 42, padding: "0 12px", borderRadius: compacto ? 12 : 10, border: "1px solid " + T.linha, background: T.campo, color: Colors.ink, fontSize: compacto ? 16 : 14, fontFamily: "inherit", colorScheme: Colors.bg3 === "#ffffff" ? "light" : "dark" } as any} />
  );
}

/** Lista suspensa: a do navegador na web, botões no app nativo. */
export function CampoLista({ valor, opcoes, onMudar, rotulo, compacto }: { valor: string; opcoes: { valor: string; nome: string }[]; onMudar: (v: string) => void; rotulo: string; compacto?: boolean }) {
  if (!IS_WEB) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {opcoes.map((o) => <Escolha key={o.valor} nome={o.nome} ligado={o.valor === valor} onPress={() => onMudar(o.valor)} altura={38} grupo={rotulo} />)}
      </ScrollView>
    );
  }
  return (
    <select aria-label={rotulo} data-testid="cal-categoria" value={valor} onChange={(e: any) => onMudar(e.target.value)}
      style={{ width: "100%", height: compacto ? 48 : 42, padding: "0 8px", borderRadius: compacto ? 12 : 10, border: "1px solid " + T.linha, background: T.campo, color: Colors.ink, fontSize: compacto ? 16 : 13.5, fontFamily: "inherit" } as any}>
      {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
    </select>
  );
}

export function CampoTexto({ valor, onMudar, rotulo, exemplo, onEnter, dinheiro: ehDinheiro, compacto, foco }: {
  valor: string; onMudar: (v: string) => void; rotulo: string; exemplo?: string; onEnter?: () => void; dinheiro?: boolean; compacto?: boolean; foco?: boolean;
}) {
  return (
    <TextInput value={valor} onChangeText={onMudar} onSubmitEditing={onEnter} blurOnSubmit={false} placeholder={exemplo} placeholderTextColor={T.tinta3}
      accessibilityLabel={rotulo} keyboardType={ehDinheiro ? "number-pad" : "default"} autoFocus={foco} testID={"cal-campo-" + rotulo}
      style={[s.campo, compacto && s.campoGrande, ehDinheiro && { fontFamily: Fonts.mono, fontSize: compacto ? 16 : 15 }]} />
  );
}

/** Chave liga/desliga (42x24). */
export function Chave({ ligada, onPress, rotulo, desligado }: { ligada: boolean; onPress: () => void; rotulo: string; desligado?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="switch" accessibilityState={{ checked: ligada, disabled: !!desligado }} aria-checked={ligada}
      accessibilityLabel={rotulo} hitSlop={10} testID={"cal-chave-" + rotulo}
      style={[s.trilho, { backgroundColor: ligada ? Colors.violet : T.campo, borderColor: ligada ? Colors.violet : T.linha }, desligado && { opacity: 0.5 }]}>
      <View style={[s.bola, { left: ligada ? 20 : 2, backgroundColor: ligada ? "#fff" : T.tinta3 }]} />
    </Pressable>
  );
}

// ── Moldura das janelas ─────────────────────────────────────
type Lugar = { left: number; top: number };

/** Onde pôr o balão: dentro da casa do dia, para o lado e a altura em que cabe. Pura. */
export function lugarDoBalao(casa: { left: number; right: number; top: number }, tela: { w: number; h: number }, balao: { w: number; h: number }): Lugar {
  const m = 12;
  let left = casa.left + 8;
  if (left + balao.w > tela.w - m) left = casa.right - 8 - balao.w;
  left = Math.max(m, Math.min(left, tela.w - m - balao.w));
  let top = casa.top + 32;
  if (top + balao.h > tela.h - m) top = casa.top + 28 - balao.h;
  if (top < m) top = Math.max(m, tela.h - m - balao.h);
  return { left, top };
}

function casaNaTela(ancora: string | null) {
  if (!IS_WEB || !ancora || typeof document === "undefined") return null;
  const el = document.querySelector('[data-cal-dia="' + ancora + '"]');
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (!r || !r.width || r.bottom < 0 || r.top > window.innerHeight) return null;
  return { left: r.left, right: r.right, top: r.top };
}

/**
 * Celular: folha de baixo. Computador: balão junto do dia (o elemento com
 * `data-cal-dia="AAAA-MM-DD"` na tela); sem o dia na tela, diálogo no centro.
 * Os dois usam o Modal, que sai da casca do app: nada fica preso no painel.
 */
export function Moldura({ visivel, ancora, largura, rotulo, onFechar, children }: {
  visivel: boolean; ancora: string | null; largura: number; rotulo: string; onFechar: () => void; children: (compacto: boolean) => ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const compacto = width < SHEET_NARROW_BP;
  const [alt, setAlt] = useState(360);
  const [casa, setCasa] = useState<ReturnType<typeof casaNaTela>>(null);
  const medir = useCallback(() => setCasa(casaNaTela(ancora)), [ancora]);
  useEffect(() => { if (visivel) medir(); }, [visivel, medir, width, height]);

  if (compacto) {
    return (
      <ResponsiveSheet visible={visivel} onClose={onFechar} sheetStyle={{ borderColor: T.linhaForte }}>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 20 }}>
          <View role="group" aria-label={rotulo} style={{ gap: 14 }}>{children(true)}</View>
        </ScrollView>
      </ResponsiveSheet>
    );
  }
  const maxH = height - 24;
  const lugar = casa ? lugarDoBalao(casa, { w: width, h: height }, { w: largura, h: Math.min(alt, maxH) }) : null;
  return (
    <Modal visible={visivel} transparent animationType="none" onRequestClose={onFechar} {...({ "aria-label": rotulo } as any)}>
      <View style={[{ flex: 1 }, !lugar && { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(3,5,14,0.45)" }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onFechar} focusable={false} accessible={false} testID="cal-fundo" {...({ tabIndex: -1, "aria-hidden": true } as any)} />
        <View onLayout={(e) => setAlt(e.nativeEvent.layout.height)} testID="cal-balao"
          style={[s.balao, { width: largura, maxHeight: maxH }, lugar && { position: "absolute", ...lugar }]}>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>{children(false)}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 4, width: "100%", height: 23, paddingHorizontal: 6, borderRadius: 7, borderWidth: 1 },
  chipGrande: { height: 34, gap: 6, paddingHorizontal: 10, borderRadius: 9 },
  chipNome: { flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: "500" },
  chipValor: { flexShrink: 0, fontFamily: Fonts.mono, fontSize: 10.5, fontWeight: "500" },
  loja: { minWidth: 14, height: 14, borderRadius: 4, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  lojaTxt: { fontSize: 9, lineHeight: 11, fontWeight: "800", color: T.tinta2 },
  fechar: { width: 30, height: 30, borderRadius: 8, backgroundColor: T.campo, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  rotulo: { fontSize: 11, fontWeight: "600", letterSpacing: 0.3, textTransform: "uppercase", color: T.tinta3 },
  escolha: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
  botao: { height: 40, borderRadius: 10, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  campo: { width: "100%", height: 42, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: T.linha, backgroundColor: T.campo, color: Colors.ink, fontSize: 14 },
  campoGrande: { height: 48, borderRadius: 12, fontSize: 16 },
  trilho: { width: 42, height: 24, borderRadius: 12, borderWidth: 1, flexShrink: 0 },
  bola: { position: "absolute", top: 2, width: 18, height: 18, borderRadius: 9 },
  balao: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linhaForte, borderRadius: 16, overflow: "hidden", ...(IS_WEB ? ({ boxShadow: T.sombra } as any) : { elevation: 12 }) },
});
