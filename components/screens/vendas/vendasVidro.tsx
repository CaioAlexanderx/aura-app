// ============================================================
// Vendas — peças da linguagem vidro (lucro por venda, 09/12/2026)
//
// Tradução para RN Web das classes do quadro aprovado (vidro.css do canvas
// "Vendas com lucro por venda"): .pill / .pill.sm / .pill.on, .btn1 (o único
// botão sólido da tela), .kpi, .aviso, .semc, .troca, .canc, .loja, .num e o
// cabeçalho de tabela em DM Mono. Os tokens (escuro e claro) são os de
// Configurações (casca/cfgVisual) — nada de token novo aqui, só as duas cores
// dos selos de troca e cancelada, que o quadro escreve fixas (#fdba74 e
// #fca5a5) e que no tema claro ganham o par legível.
// ============================================================
import React from "react";
import { View, Text, Pressable } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { C, ESCURO, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";

/** .troca e .canc do quadro (escuro) e o par legível no claro. */
export const COR_TROCA = ESCURO ? "#fdba74" : "#c2410c";
export const FUNDO_TROCA = ESCURO ? "rgba(251,146,60,.14)" : "rgba(251,146,60,.14)";
export const COR_CANC = ESCURO ? "#fca5a5" : "#b91c1c";
export const FUNDO_CANC = ESCURO ? "rgba(248,113,113,.12)" : "rgba(248,113,113,.12)";
/** .aviso / .semc: âmbar sobre o --warn do tema. */
export const FUNDO_AVISO = "rgba(252,211,77,.08)";
export const BORDA_AVISO = ESCURO ? "rgba(252,211,77,.22)" : "rgba(161,98,7,.28)";
export const FUNDO_SEMC = ESCURO ? "rgba(252,211,77,.1)" : "rgba(252,211,77,.18)";

/** .num: números tabulares, à direita, sem quebrar. */
export const NUM: any = { textAlign: "right", ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : {}) };

/** Cabeçalho da tabela (table.tv th): DM Mono, caixa alta, espaçado. */
export const TH: any = { fontFamily: MONO, fontWeight: "500", fontSize: 11.5, letterSpacing: 11.5 * 0.12, textTransform: "uppercase", color: C.ink3, lineHeight: 16 };

// ── Ícones do quadro ────────────────────────────────────────────────
export function IconeDownload({ size = 16, cor = "#fff" }: { size?: number; cor?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </Svg>
  );
}

export function IconeBusca({ size = 18, cor = C.ink3 }: { size?: number; cor?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2} strokeLinecap="round">
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
    </Svg>
  );
}

// ── .pill / .pill.sm / .pill.on ─────────────────────────────────────
type PilulaProps = {
  children?: React.ReactNode;
  onPress?: () => void;
  peq?: boolean;
  on?: boolean;
  disabled?: boolean;
  testID?: string;
  label?: string;
  role?: "button" | "tab";
  estilo?: any;
  /** Props extras de web (nativeID, onKeyDown, tabIndex, aria-*). */
  extra?: any;
  cor?: string;
};

export function Pilula({ children, onPress, peq, on, disabled, testID, label, role = "button", estilo, extra, cor }: PilulaProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole={role as any}
      accessibilityLabel={label}
      accessibilityState={role === "tab" ? { selected: !!on } : { disabled: !!disabled }}
      {...(extra || {})}
      style={({ hovered }: any) => [{
        minHeight: peq ? 36 : 44, paddingHorizontal: peq ? 13 : 16, borderRadius: 999, borderWidth: 1,
        borderColor: on ? C.selb : C.line2, backgroundColor: on ? C.sel : hovered && !disabled ? C.sel : C.d2,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: disabled ? 0.5 : 1,
      }, WEB ? ({ cursor: disabled ? "default" : "pointer" } as any) : null, estilo]}
    >
      {typeof children === "string"
        ? <Text style={tx(peq ? 13 : 14, cor || C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)}>{children}</Text>
        : children}
    </Pressable>
  );
}

// ── .btn1: o único botão sólido ─────────────────────────────────────
export function IconeSeta({ size = 16, cor = "#fff" }: { size?: number; cor?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 12h14M13 6l6 6-6 6" />
    </Svg>
  );
}

export function BotaoSolido({ children, onPress, disabled, testID, compacto, label, seta }: {
  children: string; onPress?: () => void; disabled?: boolean; testID?: string; compacto?: boolean; label?: string;
  /** Seta no lugar da de baixar. */
  seta?: boolean;
}) {
  const bola = compacto ? 32 : 34;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!disabled }}
      style={[{
        borderRadius: 999, minHeight: compacto ? 46 : 50, paddingLeft: compacto ? 16 : 22, paddingRight: compacto ? 6 : 8,
        flexDirection: "row", alignItems: "center", gap: compacto ? 10 : 12, backgroundColor: "#7c3aed", opacity: disabled ? 0.6 : 1,
        alignSelf: "flex-start",
      }, WEB ? ({
        backgroundImage: GRAD_BTN, cursor: disabled ? "default" : "pointer",
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}
    >
      <Text style={tx(compacto ? 14 : 15, "#fff", "700", WEB ? { whiteSpace: "nowrap" } : undefined)}>{children}</Text>
      <View style={{ width: bola, height: bola, borderRadius: bola / 2, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        {seta ? <IconeSeta size={16} /> : <IconeDownload size={compacto ? 14 : 16} />}
      </View>
    </Pressable>
  );
}

// ── Selos (.semc .troca .canc .loja) ────────────────────────────────
export function SeloSemCusto({ testID }: { testID?: string }) {
  return (
    <View testID={testID} style={{ height: 24, paddingHorizontal: 9, borderRadius: 999, justifyContent: "center", backgroundColor: FUNDO_SEMC, alignSelf: "flex-end" }}>
      <Text numberOfLines={1} style={tx(12, C.warn, "700", { lineHeight: 16 })}>sem custo</Text>
    </View>
  );
}

export function Selo({ texto, tipo, testID }: { texto: string; tipo: "troca" | "canc" | "loja"; testID?: string }) {
  const cor = tipo === "troca" ? COR_TROCA : tipo === "canc" ? COR_CANC : C.chipt;
  const fundo = tipo === "troca" ? FUNDO_TROCA : tipo === "canc" ? FUNDO_CANC : C.chip;
  return (
    <View testID={testID} style={{ height: 22, paddingHorizontal: 8, borderRadius: 999, justifyContent: "center", backgroundColor: fundo, maxWidth: 180 }}>
      <Text numberOfLines={1} style={tx(11.5, cor, "700", { lineHeight: 15 })}>{texto}</Text>
    </View>
  );
}

// ── .kpi ────────────────────────────────────────────────────────────
export function Kpi({ rotulo, valor, ajuda, cor, tamanho = 30, testID }: {
  rotulo: string; valor: string; ajuda?: string; cor?: string; tamanho?: number; testID?: string;
}) {
  return (
    <View testID={testID} style={{ gap: 4, minWidth: 0 }}>
      <Text style={tx(13, C.ink3)}>{rotulo}</Text>
      <Text numberOfLines={1} style={tx(tamanho, cor || C.ink, "800", { letterSpacing: -tamanho * 0.03, lineHeight: Math.round(tamanho * 1.1) })}>{valor}</Text>
      {ajuda ? <Text style={tx(12.5, C.ink3)}>{ajuda}</Text> : null}
    </View>
  );
}

// ── .aviso ──────────────────────────────────────────────────────────
export function AvisoAmbar({ children, direita, testID, compacto }: { children?: React.ReactNode; direita?: React.ReactNode; testID?: string; compacto?: boolean }) {
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, paddingVertical: 10, paddingHorizontal: compacto ? 12 : 16,
        borderRadius: 16, backgroundColor: FUNDO_AVISO, borderWidth: 1, borderColor: BORDA_AVISO,
      }}
    >
      <View style={{ flex: 1, minWidth: 180 }}>
        {typeof children === "string" ? <Text style={tx(compacto ? 13 : 13.5, C.warn, "400", { lineHeight: 19 })}>{children}</Text> : children}
      </View>
      {direita || null}
    </View>
  );
}

/** .lnk âmbar ("Cadastrar custos"). */
export function LinkAmbar({ children, onPress, testID, peq }: { children: string; onPress: () => void; testID?: string; peq?: boolean }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="link" style={{ minHeight: peq ? 28 : 36, justifyContent: "center", paddingHorizontal: 2 }}>
      <Text style={tx(peq ? 13 : 14, C.warn, "700", { lineHeight: 18, textDecorationLine: "underline" })}>{children}</Text>
    </Pressable>
  );
}

/** Cor do lucro e da margem: .up (verde do tema) ou vermelho quando negativo. */
export function corDoLucro(v: number | null | undefined): string {
  return v != null && Number(v) < 0 ? C.erro : C.ok;
}
