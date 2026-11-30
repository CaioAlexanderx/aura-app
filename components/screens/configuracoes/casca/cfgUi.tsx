// ============================================================
// Configurações: peças visuais da casca (PR A, 29/11/2026)
//
// Ícone em SVG (os desenhos do quadro), meta, título com o ponto violeta,
// link de rota (um <a> de verdade no web, para abrir em outra aba e para o
// leitor de tela) e a etiqueta de alcance. Só aparência: nada daqui grava.
// ============================================================
import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import Svg, { Path, Rect, Circle } from "react-native-svg";
import { useRouter } from "expo-router";
import { C, ESTILO_PONTO, WEB, estiloMeta, estiloTitulo, tx } from "./cfgVisual";
import type { PrimitivaDeIcone } from "./grupos";

export function IconeCfg({ prim, size = 18, cor = "currentColor", espessura = 1.8 }: { prim: PrimitivaDeIcone[]; size?: number; cor?: string; espessura?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round" strokeLinejoin="round">
      {prim.map((p, i) => p.t === "path"
        ? <Path key={i} d={p.d} />
        : p.t === "rect"
          ? <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} />
          : <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} />)}
    </Svg>
  );
}

export function Meta({ children, tamanho = 12, style, testID }: { children?: React.ReactNode; tamanho?: number; style?: any; testID?: string }) {
  return <Text testID={testID} style={[estiloMeta(tamanho), style]}>{children}</Text>;
}

/** Título grande com o ponto violeta ("Sua loja."). */
export function TituloCfg({ children, tamanho = 50, testID }: { children?: React.ReactNode; tamanho?: number; testID?: string }) {
  return (
    <Text accessibilityRole="header" {...({ "aria-level": 1 } as any)} testID={testID} style={estiloTitulo(tamanho)}>
      {children}
      <Text style={ESTILO_PONTO}>.</Text>
    </Text>
  );
}

/** Abre a rota com o clique normal; com Ctrl, Cmd ou botão do meio, deixa o navegador abrir em outra aba. */
export function cliqueNormal(e: any): boolean {
  if (!e) return true;
  if (e.defaultPrevented) return false;
  if (typeof e.button === "number" && e.button !== 0) return false;
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
}

type LinkProps = {
  href: string;
  children?: React.ReactNode;
  /** Estilo do conteúdo; função recebe { hovered } (o mouse em cima, no web). */
  style?: any;
  /** Estilo do <a> no web (display, largura). */
  estiloWeb?: any;
  atual?: boolean;
  testID?: string;
  label?: string;
  aoAbrir?: () => void;
  externo?: boolean;
  /** Atributos data-* no <a> (web). */
  dados?: Record<string, string>;
};

/** <a href> no web (clique leva pela rota do app, sem recarregar); Pressable no resto. */
export function LinkDeRota({ href, children, style, estiloWeb, atual, testID, label, aoAbrir, externo, dados }: LinkProps) {
  const router = useRouter();
  const [hovered, setHovered] = useState(false);
  const estilo = typeof style === "function" ? style({ hovered }) : style;
  const abrir = () => {
    if (aoAbrir) aoAbrir();
    if (!externo) (router as any).push(href as any);
  };
  if (WEB) {
    const A: any = "a";
    return (
      <A
        href={href}
        data-testid={testID}
        aria-current={atual ? "page" : undefined}
        aria-label={label}
        {...(dados || {})}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e: any) => { if (!cliqueNormal(e)) return; if (externo) return; e.preventDefault(); abrir(); }}
        style={{ display: "flex", textDecoration: "none", color: "inherit", minWidth: 0, ...estiloWeb }}
      >
        <View style={[{ flex: 1, minWidth: 0 }, estilo]} pointerEvents="none">{children}</View>
      </A>
    );
  }
  return (
    <Pressable onPress={abrir} accessibilityRole="link" accessibilityLabel={label} accessibilityState={{ selected: !!atual }} testID={testID} style={estilo}>
      {children}
    </Pressable>
  );
}

/** .scope: "Vale para Lume Moda" */
export function EtiquetaDeAlcance({ children, icone, testID }: { children?: React.ReactNode; icone?: PrimitivaDeIcone[]; testID?: string }) {
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 30, paddingHorizontal: 12, borderRadius: 999, backgroundColor: C.chip, alignSelf: "flex-start" }}>
      {icone ? <IconeCfg prim={icone} size={14} cor={C.chipt} espessura={2} /> : null}
      <Text style={tx(13, C.chipt, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </View>
  );
}

/** .tag / .tag.off */
export function Etiqueta({ texto, desligado }: { texto: string; desligado?: boolean }) {
  return (
    <View style={[{ height: 26, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center", backgroundColor: C.chip }, desligado && { backgroundColor: "transparent", borderWidth: 1, borderColor: C.line2 }]}>
      <Text numberOfLines={1} style={tx(12.5, desligado ? C.ink3 : C.chipt, "600")}>{texto}</Text>
    </View>
  );
}

/** .pill / .pill.sm (botão). */
export function PilulaCfg({ children, onPress, peq, testID }: { children?: React.ReactNode; onPress?: () => void; peq?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ hovered }: any) => [{
        minHeight: peq ? 36 : 44, paddingHorizontal: peq ? 13 : 16, borderRadius: 999, borderWidth: 1, borderColor: C.line2,
        backgroundColor: hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8,
      }]}
    >
      <Text style={tx(peq ? 13 : 14, C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

/** .lnk: link de texto em violeta (aceita ícone à esquerda). */
export function TextoLink({ children, onPress, testID, tamanho = 14, minHeight = 44 }: { children?: React.ReactNode; onPress?: () => void; testID?: string; tamanho?: number; minHeight?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" testID={testID} style={{ minHeight, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 2 }}>
      <Text style={tx(tamanho, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}
