import type { ReactNode } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import { DateInput } from "@/components/inputs/DateInput";
import { C, WEB, estiloMeta, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { IconeBusca, Pilula } from "./vendasVidro";
import {
  addMonths, spCurrentMonth, MONTH_NAMES,
  type PeriodKey, type MonthAnchor,
} from "@/utils/vendasPeriodo";

// ============================================================
// AURA. — Barra de filtros de /vendas (I0.6, 16/09/2026)
//
// Extraida de app/(tabs)/vendas.tsx: em telas largas (>=1024px) a tela
// gastava a dobra inteira so com filtros (periodo numa linha, mes
// noutra, status noutra, busca noutra) e a lista de vendas comecava fora
// da tela em 1920x911. A linguagem visual (pilulas) nao mudou — so a
// disposicao: em telas largas periodo+mes+status+busca cabem numa unica
// linha; em telas estreitas mantem a pilha (rotulos incluidos).
//
// Nenhuma mudanca de comportamento dos filtros: mesmas opcoes, mesmos
// callbacks, mesma logica de mes/personalizado.
//
// 09/12/2026 (lucro por venda): a cara do quadro aprovado — pílulas
// (.pill.sm, a escolhida .on), o mês numa pílula "‹ Dezembro de 2026 ›" e a
// busca "dry" redonda. Mesmo comportamento. `aoLadoDaBusca`: no celular o
// quadro põe o botão "Planilha" ao lado da busca.
// ============================================================

export type StatusKey = "all" | "active" | "cancelled";

export const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: "today", label: "Hoje" },
  { key: "week", label: "Semana" },
  { key: "month", label: "Mês" },
  { key: "custom", label: "Personalizado" },
  { key: "all", label: "Tudo" },
];

export const STATUS_OPTIONS: Array<{ key: StatusKey; label: string }> = [
  { key: "all", label: "Todas" },
  { key: "active", label: "Ativas" },
  { key: "cancelled", label: "Canceladas" },
];

type VendasFiltrosProps = {
  /** true em telas largas (>=1024px): periodo/mes/status/busca numa linha so. */
  wide: boolean;
  period: PeriodKey;
  onPeriodChange: (p: PeriodKey) => void;
  monthAnchor: MonthAnchor;
  onMonthAnchorChange: (m: MonthAnchor) => void;
  customFromBr: string;
  onCustomFromBrChange: (v: string) => void;
  customToBr: string;
  onCustomToBrChange: (v: string) => void;
  onCustomFromIsoChange: (v: string | null) => void;
  onCustomToIsoChange: (v: string | null) => void;
  status: StatusKey;
  onStatusChange: (s: StatusKey) => void;
  search: string;
  onSearchChange: (v: string) => void;
  /** Ao lado da busca (celular: o botão "Planilha"). */
  aoLadoDaBusca?: ReactNode;
};

export function VendasFiltros(props: VendasFiltrosProps) {
  const {
    wide, period, onPeriodChange, monthAnchor, onMonthAnchorChange,
    customFromBr, onCustomFromBrChange, customToBr, onCustomToBrChange,
    onCustomFromIsoChange, onCustomToIsoChange,
    status, onStatusChange, search, onSearchChange, aoLadoDaBusca,
  } = props;

  const nowMonth = spCurrentMonth();
  const isCurrentMonth = monthAnchor.y === nowMonth.y && monthAnchor.m === nowMonth.m;

  const periodChips = (
    <View style={s.chipRow} testID="vendas-filtro-periodo">
      {PERIOD_OPTIONS.map(function(opt) {
        return (
          <Pilula key={opt.key} peq on={period === opt.key} onPress={function() { onPeriodChange(opt.key); }}>{opt.label}</Pilula>
        );
      })}
    </View>
  );

  const statusChips = (
    <View style={s.chipRow} testID="vendas-filtro-status">
      {STATUS_OPTIONS.map(function(opt) {
        return (
          <Pilula key={opt.key} peq on={status === opt.key} onPress={function() { onStatusChange(opt.key); }}>{opt.label}</Pilula>
        );
      })}
    </View>
  );

  const seta = function(lado: "<" | ">", desligada: boolean, onPress: () => void, label: string) {
    return (
      <Pressable
        onPress={onPress}
        disabled={desligada}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ hovered }: any) => [s.monthArrow, hovered && !desligada ? { backgroundColor: C.sel } : null, desligada ? { opacity: 0.4 } : null]}
      >
        <Text style={tx(15, C.ink, "700", { lineHeight: 18 })}>{lado === "<" ? "‹" : "›"}</Text>
      </Pressable>
    );
  };

  const monthNav = period === "month" && (
    <View style={s.monthWrap} testID="vendas-filtro-mes">
      <View style={s.monthPill}>
        {seta("<", false, function() { onMonthAnchorChange(addMonths(monthAnchor, -1)); }, "Mês anterior")}
        <Text style={tx(13, C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)} numberOfLines={1}>
          {MONTH_NAMES[monthAnchor.m]} de {monthAnchor.y}
        </Text>
        {seta(">", isCurrentMonth, function() { if (!isCurrentMonth) onMonthAnchorChange(addMonths(monthAnchor, 1)); }, "Próximo mês")}
      </View>
      {!isCurrentMonth && (
        <Pressable onPress={function() { onMonthAnchorChange(spCurrentMonth()); }} accessibilityRole="button" style={{ minHeight: 36, justifyContent: "center" }}>
          <Text style={tx(13, C.acc, "600")}>Voltar pro mês atual</Text>
        </Pressable>
      )}
    </View>
  );

  const customRow = period === "custom" && (
    <View style={s.customRow} testID="vendas-filtro-personalizado">
      <View style={s.customField}>
        <Text style={estiloMeta(11)}>De</Text>
        <DateInput
          value={customFromBr}
          onChangeText={onCustomFromBrChange}
          onValidChange={onCustomFromIsoChange}
          style={s.customInput}
        />
      </View>
      <View style={s.customField}>
        <Text style={estiloMeta(11)}>Até</Text>
        <DateInput
          value={customToBr}
          onChangeText={onCustomToBrChange}
          onValidChange={onCustomToIsoChange}
          style={s.customInput}
        />
      </View>
    </View>
  );

  const searchBox = (wideStyle?: object) => (
    <View style={[superficie("dry", 999), s.searchWrap, wideStyle]} testID="vendas-filtro-busca">
      <IconeBusca size={wide ? 18 : 16} />
      <TextInput
        style={[tx(15, C.ink), s.searchInput, WEB ? ({ outlineStyle: "none" } as any) : null]}
        value={search}
        onChangeText={onSearchChange}
        placeholder={wide ? "Buscar cliente ou vendedor(a)" : "Buscar"}
        accessibilityLabel="Buscar cliente ou vendedor(a)"
        placeholderTextColor={C.ink3}
        {...(WEB ? ({ type: "search" } as any) : {})}
      />
      {search.length > 0 && (
        <Pressable onPress={function() { onSearchChange(""); }} style={s.clearBtn} accessibilityRole="button" accessibilityLabel="Limpar a busca">
          <Text style={tx(16, C.ink3, "600", { lineHeight: 18 })}>×</Text>
        </Pressable>
      )}
    </View>
  );

  // ── Telas largas (>=1024px): periodo, mes, status e busca numa linha so.
  // Os rotulos "PERIODO"/"STATUS" somem — o contexto ja fica obvio pelas
  // proprias pilulas ("Hoje", "Ativas" etc). "Personalizado" (2 campos de
  // data) nao cabe na linha e desce pra uma linha propria abaixo.
  if (wide) {
    return (
      <View style={s.filtersWrapWide} testID="vendas-filtros">
        <View style={s.rowWide}>
          {periodChips}
          {monthNav}
          {statusChips}
          {searchBox(s.searchGrow)}
          {aoLadoDaBusca || null}
        </View>
        {customRow}
      </View>
    );
  }

  // ── Telas estreitas: pilha (periodo -> mes/personalizado -> status -> busca).
  return (
    <View style={s.filtersWrap} testID="vendas-filtros">
      <View style={s.filterGroup}>
        <Text style={estiloMeta(11)}>Período</Text>
        {periodChips}
        {monthNav}
        {customRow}
      </View>

      <View style={s.filterGroup}>
        <Text style={estiloMeta(11)}>Status</Text>
        {statusChips}
      </View>

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        {searchBox({ flex: 1, minWidth: 0 })}
        {aoLadoDaBusca || null}
      </View>
    </View>
  );
}

const s: Record<string, any> = {
  filtersWrap: { gap: 12 },
  filterGroup: { gap: 8 },
  filtersWrapWide: { gap: 10 },
  rowWide: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  searchGrow: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 220 },

  chipRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },

  monthWrap: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  monthPill: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 4, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignSelf: "flex-start" },
  monthArrow: { width: 28, height: 28, borderRadius: 999, alignItems: "center", justifyContent: "center" },

  customRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  customField: { flex: 1, gap: 4 },
  customInput: { backgroundColor: C.fld, borderWidth: 1, borderColor: C.fldb, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: C.ink, fontSize: 14 },

  searchWrap: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingLeft: 16, paddingRight: 8 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0, borderWidth: 0, backgroundColor: "transparent" },
  clearBtn: { width: 30, height: 30, borderRadius: 999, alignItems: "center", justifyContent: "center" },
};

export default VendasFiltros;
