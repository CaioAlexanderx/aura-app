// ============================================================
// Vendas — cabeçalho e abas no vidro (lucro por venda, 09/12/2026)
//
// Quadro aprovado (Main.dc.html / Celular.dc.html): meta em DM Mono
// ("Conferência do caixa · <loja>"), título "Vendas." com o gradiente do
// tema e o ponto violeta, subtítulo com os números da aba e, à direita, as
// ações (pílula "Atualizar" e o botão sólido "Baixar planilha"). As abas são
// pílulas (.pill.sm, a ativa .on) num tablist: as setas do teclado andam
// entre elas. Comum às cinco abas; o conteúdo de cada uma não muda.
// Substitui o ScreenHero/ScreenTabs só nesta tela.
// ============================================================
import React from "react";
import { View, Text, ScrollView } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { Pilula } from "./vendasVidro";

export type AbaDeVendasItem = { key: string; label: string; testID?: string };

export function CabecalhoDeVendas({ meta, subtitle, actions, celular }: {
  meta: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  celular?: boolean;
}) {
  return (
    <View testID="vendas-cabecalho" style={{ flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: celular ? 12 : 20 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: celular ? "100%" : 420, minWidth: 0, gap: celular ? 8 : 10 }}>
        <Meta tamanho={celular ? 11 : 12} testID="vendas-meta">{meta}</Meta>
        <TituloCfg tamanho={celular ? 40 : 60} testID="vendas-titulo">Vendas</TituloCfg>
        {subtitle ? (
          <Text testID="vendas-subtitulo" style={tx(celular ? 14 : 16.5, C.ink2, "400", { lineHeight: celular ? 20 : 24, maxWidth: 720 })}>{subtitle}</Text>
        ) : null}
      </View>
      {actions ? <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flexWrap: "wrap" }}>{actions}</View> : null}
    </View>
  );
}

/**
 * Abas em pílula. Setas (esquerda/direita, cima/baixo), Home e End trocam de
 * aba e levam o foco junto. No celular, sem `quebraNoCelular`, as pílulas
 * rolam de lado (como antes); com ela, quebram em linhas.
 */
export function AbasDeVendas({ tabs, active, onSelect, quebraNoCelular, celular }: {
  tabs: AbaDeVendasItem[];
  active: string;
  onSelect: (k: string) => void;
  quebraNoCelular?: boolean;
  celular?: boolean;
}) {
  function aoTeclar(e: any) {
    const tecla = e && (e.key || (e.nativeEvent && e.nativeEvent.key));
    const i = tabs.findIndex((t) => t.key === active);
    const n = tabs.length;
    let j = -1;
    if (tecla === "ArrowRight" || tecla === "ArrowDown") j = (i + 1) % n;
    else if (tecla === "ArrowLeft" || tecla === "ArrowUp") j = (i + n - 1) % n;
    else if (tecla === "Home") j = 0;
    else if (tecla === "End") j = n - 1;
    if (j < 0 || n === 0) return;
    if (e.preventDefault) e.preventDefault();
    const proxima = tabs[j];
    onSelect(proxima.key);
    try {
      const el = typeof document !== "undefined" ? document.getElementById("aba-vendas-" + proxima.key) : null;
      if (el && (el as any).focus) (el as any).focus();
    } catch { /* sem foco */ }
  }

  const pilulas = tabs.map((t) => {
    const on = t.key === active;
    return (
      <Pilula
        key={t.key}
        peq
        on={on}
        role="tab"
        testID={t.testID}
        onPress={() => onSelect(t.key)}
        extra={{ nativeID: "aba-vendas-" + t.key, ...(WEB ? { tabIndex: on ? 0 : -1, "aria-selected": on } : {}) }}
      >
        {t.label}
      </Pilula>
    );
  });

  const lista = {
    accessibilityRole: "tablist" as any,
    accessibilityLabel: "Abas de Vendas",
    ...(WEB ? { onKeyDown: aoTeclar } : {}),
  };

  if (celular && !quebraNoCelular) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        <View testID="vendas-abas" {...(lista as any)} style={{ flexDirection: "row", gap: 8 }}>{pilulas}</View>
      </ScrollView>
    );
  }
  return (
    <View testID="vendas-abas" {...(lista as any)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {pilulas}
    </View>
  );
}
