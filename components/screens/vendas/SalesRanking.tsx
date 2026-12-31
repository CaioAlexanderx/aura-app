import { useState } from "react";
import { View, Text, StyleSheet, Pressable, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { EmptyState } from "@/components/EmptyState";
import { ListSkeleton } from "@/components/ListSkeleton";
import { DateInput } from "@/components/inputs/DateInput";

var isWeb = Platform.OS === "web";

type RankedEmployee = {
  position: number; id: string; full_name: string; job_role: string;
  total_sales: number; total_revenue: number; avg_ticket: number;
  trend_pct: number; share_pct: number; is_top: boolean; medal: string | null;
  /** Só em "Todas as lojas": as lojas em que a pessoa vende. */
  lojas?: string[];
};

type UnassignedData = {
  total_sales: number; total_revenue: number; avg_ticket: number; share_pct: number;
} | null;

type RankingData = {
  period: { start: string; end: string; label: string };
  total_revenue: number; total_sales: number; total_employees: number;
  ranking: RankedEmployee[]; unassigned: UnassignedData;
  employee_of_month: RankedEmployee | null;
};

var fmt = function(n: number) { return "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
var fmtK = function(n: number) { return n >= 1000 ? "R$ " + (n / 1000).toFixed(1).replace(".", ",") + "k" : fmt(n); };

var PERIODS = [
  { key: "week", label: "Semana" },
  { key: "month", label: "Mes" },
  { key: "year", label: "Ano" },
  { key: "custom", label: "Personalizado" },
];

// SP = UTC-3 fixo (DST abolido em 2019). Meia-noite SP do dia D = D as 03:00
// UTC. Mesma conta do periodToRange de app/(tabs)/vendas.tsx.
//
// NAO da pra mandar "YYYY-MM-DD" cru pro backend: employeesRanking faz
// new Date(start_date).toISOString(), e o browser le data-only como meia-noite
// UTC -- a janela inteira andaria 3h pra tras e o ranking pegaria as vendas
// da noite do dia anterior. E a armadilha de fuso que ja mordeu este repo
// algumas vezes; por isso mandamos timestamp completo, ja em UTC.
//
// `addDays` existe por causa do fim EXCLUSIVO da query do backend
// (created_at >= start AND created_at < end): passando a meia-noite SP do dia
// SEGUINTE em `end`, a data final que o lojista escolheu entra inteira.
function spMidnightUTC(isoDate: string, addDays: number): string {
  var p = isoDate.split("-");
  return new Date(Date.UTC(
    parseInt(p[0], 10),
    parseInt(p[1], 10) - 1,
    parseInt(p[2], 10) + addDays,
    3, 0, 0
  )).toISOString();
}

var MEDAL_EMOJI: Record<string, string> = { gold: "🥇", silver: "🥈", bronze: "🥉" };
var MEDAL_BG: Record<string, string> = { gold: "#FDE68A", silver: "#E5E7EB", bronze: "#FDBA74" };
var MEDAL_BORDER: Record<string, string> = { gold: "#F59E0B", silver: "#9CA3AF", bronze: "#F97316" };

// Embaixo do nome: o cargo ou, em "Todas as lojas", a loja (31/12/2026).
function linhaDoNome(emp: RankedEmployee): string {
  return emp.lojas && emp.lojas.length > 0 ? emp.lojas.join(" · ") : emp.job_role || "Vendedor";
}

export function SalesRanking() {
  var { company, consolidatedView } = useAuthStore();
  // "Todas as lojas": o servidor soma, e a mesma pessoa (mesmo CPF) vem numa linha só.
  var onde = consolidatedView ? "/me" : company?.id ? "/companies/" + company.id : null;
  var [period, setPeriod] = useState("month");
  // Periodo personalizado: BR (dd/mm/aaaa) pro input + ISO (YYYY-MM-DD) pra
  // logica, mesmo par de estados que a listagem de Vendas usa.
  var [customFromBr, setCustomFromBr] = useState("");
  var [customToBr, setCustomToBr] = useState("");
  var [customFromIso, setCustomFromIso] = useState<string | null>(null);
  var [customToIso, setCustomToIso] = useState<string | null>(null);

  var isCustom = period === "custom";
  // Comparar "YYYY-MM-DD" como string funciona (formato lexicograficamente
  // ordenado); evita criar Date so pra comparar.
  var customInverted = isCustom && !!customFromIso && !!customToIso && customFromIso > customToIso;
  var customIncomplete = isCustom && (!customFromIso || !customToIso);
  // Backend responde 400 em custom sem as duas datas -- so dispara quando
  // o intervalo esta completo e na ordem certa.
  var canQuery = !!onde && !customIncomplete && !customInverted;

  var query = isCustom && customFromIso && customToIso
    ? "period=custom"
      + "&start_date=" + encodeURIComponent(spMidnightUTC(customFromIso, 0))
      + "&end_date=" + encodeURIComponent(spMidnightUTC(customToIso, 1))
    : "period=" + period;

  var { data, isLoading } = useQuery<RankingData>({
    queryKey: ["employees-ranking", onde, period, isCustom ? customFromIso : null, isCustom ? customToIso : null],
    queryFn: function() { return request<RankingData>(onde + "/employees/ranking?" + query); },
    enabled: canQuery,
    staleTime: 120_000,
    retry: 1,
  });

  var ranking = data?.ranking || [];
  var unassigned = data?.unassigned;
  var totalRevenue = data?.total_revenue || 0;
  var totalSales = data?.total_sales || 0;
  var hasData = totalSales > 0;
  var top3 = ranking.slice(0, 3);

  return (
    <View>
      {/* Seletor de periodo — sempre visivel */}
      <View style={s.periodBar}>
        {PERIODS.map(function(p) {
          return <Pressable key={p.key} onPress={function() { setPeriod(p.key); }} style={[s.periodBtn, period === p.key && s.periodBtnActive, isWeb && { transition: "all 0.15s" } as any]}>
            <Text style={[s.periodText, period === p.key && s.periodTextActive]}>{p.label}</Text>
          </Pressable>;
        })}
      </View>

      {/* Intervalo do periodo personalizado */}
      {isCustom && (
        <View style={s.customRow}>
          <View style={s.customField}>
            <Text style={s.customLabel}>De</Text>
            <DateInput
              value={customFromBr}
              onChangeText={setCustomFromBr}
              onValidChange={setCustomFromIso}
              style={s.customInput}
            />
          </View>
          <View style={s.customField}>
            <Text style={s.customLabel}>Até</Text>
            <DateInput
              value={customToBr}
              onChangeText={setCustomToBr}
              onValidChange={setCustomToIso}
              style={s.customInput}
            />
          </View>
        </View>
      )}

      {customInverted && (
        <View style={s.warningBanner}>
          <Icon name="alert" size={14} color={Colors.amber} />
          <Text style={s.warningText}>A data inicial esta depois da final. Inverta as duas para ver o ranking.</Text>
        </View>
      )}

      {customIncomplete && !customInverted && (
        <EmptyState
          icon="trophy"
          iconColor={Colors.amber}
          title="Escolha o período"
          subtitle="Preencha as datas de início e fim (dd/mm/aaaa) para montar o ranking do intervalo."
        />
      )}

      {isLoading && <ListSkeleton rows={3} showCards />}

      {!isLoading && !hasData && canQuery && (
        <EmptyState icon="trophy" iconColor={Colors.amber} title="Ranking de desempenho" subtitle={"Nenhuma venda registrada" + (period === "week" ? " esta semana" : period === "year" ? " este ano" : isCustom ? " no período escolhido" : " este mês") + ". Ao registrar uma venda no PDV, selecione o vendedor responsável."} />
      )}

      {!isLoading && hasData && data && (
        <>
          {/* KPIs — totais reais (com + sem vendedor) */}
          <View style={s.kpiRow}>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>Vendas</Text>
              <Text style={s.kpiVal}>{totalSales}</Text>
            </View>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>Faturamento</Text>
              <Text style={[s.kpiVal, { color: Colors.green }]}>{fmtK(totalRevenue)}</Text>
            </View>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>Ticket médio</Text>
              <Text style={s.kpiVal}>{totalSales > 0 ? fmt(totalRevenue / totalSales) : "R$ 0"}</Text>
            </View>
          </View>

          {/* Podium — top 3 */}
          {top3.length > 0 && (
            <View style={s.podium}>
              {top3.map(function(emp) {
                var medal = emp.medal || "";
                var bg = MEDAL_BG[medal] || Colors.bg4;
                var border = MEDAL_BORDER[medal] || Colors.border;
                var emoji = MEDAL_EMOJI[medal] || "";
                var trendColor = emp.trend_pct > 0 ? Colors.green : emp.trend_pct < 0 ? Colors.red : Colors.ink3;
                var trendArrow = emp.trend_pct > 0 ? "↑" : emp.trend_pct < 0 ? "↓" : "";
                return (
                  <View key={emp.id} style={[s.podiumCard, { borderColor: border }]}>
                    <Text style={s.podiumMedal}>{emoji}</Text>
                    <View style={[s.podiumAvatar, { backgroundColor: bg }]}>
                      <Text style={s.podiumInitial}>{(emp.full_name || "?")[0].toUpperCase()}</Text>
                    </View>
                    <Text style={s.podiumName} numberOfLines={1}>{emp.full_name}</Text>
                    <Text style={s.podiumRole} numberOfLines={1}>{linhaDoNome(emp)}</Text>
                    <Text style={[s.podiumRevenue, { color: Colors.green }]}>{fmtK(emp.total_revenue)}</Text>
                    <View style={s.podiumStats}>
                      <Text style={s.podiumStat}>{emp.total_sales} vendas</Text>
                      <Text style={[s.podiumTrend, { color: trendColor }]}>{trendArrow}{Math.abs(emp.trend_pct)}%</Text>
                    </View>
                    <View style={s.shareBar}>
                      <View style={[s.shareFill, { width: emp.share_pct + "%", backgroundColor: border }, isWeb && { transition: "width 0.4s" } as any]} />
                    </View>
                    <Text style={s.shareText}>{emp.share_pct}% do total</Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* Tabela completa */}
          <View style={s.tableCard}>
            <Text style={s.tableTitle}>Todos os vendedores</Text>
            {ranking.map(function(emp) {
              var trendColor = emp.trend_pct > 0 ? Colors.green : emp.trend_pct < 0 ? Colors.red : Colors.ink3;
              var trendArrow = emp.trend_pct > 0 ? "↑" : emp.trend_pct < 0 ? "↓" : "";
              return (
                <View key={emp.id} style={s.tableRow}>
                  <Text style={s.tablePos}>{emp.position}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.tableName} numberOfLines={1}>{emp.full_name}</Text>
                    <Text style={s.tableRole}>{linhaDoNome(emp)}</Text>
                  </View>
                  <View style={s.tableRight}>
                    <Text style={s.tableRevenue}>{fmtK(emp.total_revenue)}</Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <Text style={s.tableSales}>{emp.total_sales} vendas</Text>
                      <Text style={[s.tableTrend, { color: trendColor }]}>{trendArrow}{Math.abs(emp.trend_pct)}%</Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {/* Vendas sem vendedor atribuido */}
            {unassigned && unassigned.total_sales > 0 && (
              <View style={[s.tableRow, { borderBottomWidth: 0, opacity: 0.7 }]}>
                <Text style={[s.tablePos, { color: Colors.ink3 }]}>-</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[s.tableName, { color: Colors.ink3 }]}>Sem vendedor</Text>
                  <Text style={s.tableRole}>Vendas não atribuidas</Text>
                </View>
                <View style={s.tableRight}>
                  <Text style={[s.tableRevenue, { color: Colors.ink3 }]}>{fmtK(unassigned.total_revenue)}</Text>
                  <Text style={s.tableSales}>{unassigned.total_sales} vendas ({unassigned.share_pct}%)</Text>
                </View>
              </View>
            )}
          </View>

          {/* Alerta de vendas nao atribuidas */}
          {unassigned && unassigned.total_sales > 0 && (
            <View style={s.warningBanner}>
              <Icon name="alert" size={14} color={Colors.amber} />
              <Text style={s.warningText}>{unassigned.total_sales} venda{unassigned.total_sales > 1 ? "s" : ""} sem vendedor atribuido ({fmtK(unassigned.total_revenue)}). Atribua um vendedor no PDV para contabilizar no ranking.</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

var s = StyleSheet.create({
  periodBar: { flexDirection: "row", backgroundColor: Colors.bg3, borderRadius: 10, padding: 3, marginBottom: 16, borderWidth: 1, borderColor: Colors.border, gap: 3 },
  periodBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center" },
  periodBtnActive: { backgroundColor: Colors.violet },
  periodText: { fontSize: 12, color: Colors.ink3, fontWeight: "500" },
  periodTextActive: { color: "#fff", fontWeight: "700" },
  // Intervalo do periodo personalizado (mesmo visual dos filtros de Vendas)
  customRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  customField: { flex: 1, gap: 4 },
  customLabel: { fontSize: 9.5, color: Colors.ink3, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  customInput: { backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, color: Colors.ink, fontSize: 12 },
  kpiRow: { flexDirection: "row", gap: 8, marginBottom: 20 },
  kpiCard: { flex: 1, backgroundColor: Colors.bg3, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, alignItems: "center" },
  kpiLabel: { fontSize: 9, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.3 },
  kpiVal: { fontSize: 18, fontWeight: "800", color: Colors.ink, marginTop: 4 },
  podium: { flexDirection: "row", gap: 10, marginBottom: 20 },
  podiumCard: { flex: 1, backgroundColor: Colors.bg3, borderRadius: 16, padding: 14, alignItems: "center", borderWidth: 1.5, gap: 4 },
  podiumMedal: { fontSize: 24 },
  podiumAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  podiumInitial: { fontSize: 18, fontWeight: "800", color: Colors.ink },
  podiumName: { fontSize: 12, fontWeight: "700", color: Colors.ink, textAlign: "center" },
  podiumRole: { fontSize: 9, color: Colors.ink3 },
  podiumRevenue: { fontSize: 16, fontWeight: "800", marginTop: 2 },
  podiumStats: { flexDirection: "row", gap: 6, marginTop: 2 },
  podiumStat: { fontSize: 10, color: Colors.ink3 },
  podiumTrend: { fontSize: 10, fontWeight: "700" },
  shareBar: { height: 4, width: "100%", backgroundColor: Colors.bg4, borderRadius: 2, marginTop: 6, overflow: "hidden" },
  shareFill: { height: 4, borderRadius: 2 },
  shareText: { fontSize: 9, color: Colors.ink3, marginTop: 2 },
  tableCard: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: Colors.border, marginBottom: 12 },
  tableTitle: { fontSize: 13, fontWeight: "700", color: Colors.ink, marginBottom: 10, paddingHorizontal: 4 },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: Colors.border },
  tablePos: { width: 24, fontSize: 14, fontWeight: "800", color: Colors.ink3, textAlign: "center" },
  tableName: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  tableRole: { fontSize: 10, color: Colors.ink3, marginTop: 1 },
  tableRight: { alignItems: "flex-end" },
  tableRevenue: { fontSize: 13, fontWeight: "700", color: Colors.green },
  tableSales: { fontSize: 10, color: Colors.ink3 },
  tableTrend: { fontSize: 10, fontWeight: "700" },
  warningBanner: { flexDirection: "row", gap: 8, backgroundColor: Colors.amberD, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.amber + "33", alignItems: "flex-start" },
  warningText: { fontSize: 11, color: Colors.amber, flex: 1, lineHeight: 16 },
});

export default SalesRanking;
