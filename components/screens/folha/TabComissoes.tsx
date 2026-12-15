// ============================================================
// AURA. — Folha › Comissões
//
// 14/12/2026 (pedido do Caio):
//   • Período livre: Semana, Quinzena, Mês, Mês anterior e Personalizado
//     (mesma pílula/seta/DateInput do filtro de período de /vendas).
//   • Crediário pelo que a cliente PAGA: o backend (services/commission.js)
//     devolve a base separada em à vista / crediário recebido / trocas. A
//     venda no crediário aparece como "vendido no crediário" só para
//     informação — a comissão dela entra conforme as parcelas são pagas.
//   • Venda cancelada não conta mais.
//   • Freelancer: mesma regra de comissão, com selo e período de fechamento
//     próprio (semanal, quinzenal, mensal, bimestral).
// ============================================================
import { useState, useMemo } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, Switch, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { request } from "@/services/api";
import { toast } from "@/components/Toast";
import { Icon } from "@/components/Icon";
import { DateInput, formatIsoToBr } from "@/components/inputs/DateInput";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { C, WEB, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { COMMISSION_PERIOD_OPTIONS } from "./types";
import type { CommissionPeriod } from "./types";
import {
  COMISSAO_PRESETS, faixaDoPreset, andarAncora, podeAvancar, navegavel, rotuloDaFaixa, hojeSP, bimestreDe,
  type ComissaoPreset,
} from "@/utils/comissaoPeriodo";

var fmt = function(n: number) { return "R$ " + (n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

export function TabComissoes() {
  var { company } = useAuthStore();
  var qc = useQueryClient();
  var [preset, setPreset] = useState<ComissaoPreset>("mes");
  var [ancora, setAncora] = useState<string>(function() { return hojeSP(); });
  var [fromBr, setFromBr] = useState("");
  var [toBr, setToBr] = useState("");
  var [fromIso, setFromIso] = useState<string | null>(null);
  var [toIso, setToIso] = useState<string | null>(null);

  var faixa = useMemo(function() {
    return faixaDoPreset(preset, ancora, { from: fromIso, to: toIso });
  }, [preset, ancora, fromIso, toIso]);

  var { data: summaryData, isLoading } = useQuery({
    queryKey: ["commission-summary", company?.id, faixa?.from, faixa?.to],
    queryFn: function() {
      return request("/companies/" + company!.id + "/employees/commission/summary?from=" + faixa!.from + "&to=" + faixa!.to);
    },
    enabled: !!company?.id && !!faixa,
    staleTime: 30000,
  });

  var patchMutation = useMutation({
    mutationFn: function(body: { empId: string; commission_enabled?: boolean; commission_rate?: number; commission_period?: CommissionPeriod }) {
      return request("/companies/" + company!.id + "/employees/" + body.empId + "/commission", {
        method: "PATCH", body: { commission_enabled: body.commission_enabled, commission_rate: body.commission_rate, commission_period: body.commission_period },
      });
    },
    onSuccess: function() { qc.invalidateQueries({ queryKey: ["commission-summary", company?.id] }); qc.invalidateQueries({ queryKey: ["employees", company?.id] }); },
    onError: function(err: any) { toast.error(err?.message || "Erro"); },
  });

  var summary = (summaryData as any) || {};
  var employees = summary.employees || [];
  var totals = summary.totals || {};

  function escolher(p: ComissaoPreset) {
    setPreset(p);
    if (p !== "personalizado") setAncora(hojeSP());
  }

  function usarBimestre() {
    var b = bimestreDe(hojeSP());
    setFromBr(formatIsoToBr(b.from)); setFromIso(b.from);
    setToBr(formatIsoToBr(b.to)); setToIso(b.to);
  }

  var seta = function(lado: "<" | ">", desligada: boolean, onPress: () => void, label: string) {
    return (
      <Pressable
        onPress={onPress}
        disabled={desligada}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={function(st: any) { return [s.arrow, st.hovered && !desligada ? { backgroundColor: C.sel } : null, desligada ? { opacity: 0.4 } : null]; }}
      >
        <Text style={tx(15, C.ink, "700", { lineHeight: 18 })}>{lado === "<" ? "‹" : "›"}</Text>
      </Pressable>
    );
  };

  var personalizadoInvalido = preset === "personalizado" && fromIso && toIso && toIso < fromIso;

  return (
    <View>
      <View style={s.filtros} testID="comissao-filtro-periodo">
        <View style={s.chipRow}>
          {COMISSAO_PRESETS.map(function(opt) {
            return (
              <Pilula key={opt.key} peq on={preset === opt.key} testID={"comissao-preset-" + opt.key} onPress={function() { escolher(opt.key); }}>{opt.label}</Pilula>
            );
          })}
        </View>

        {navegavel(preset) && faixa && (
          <View style={s.navPill} testID="comissao-navegador">
            {seta("<", false, function() { setAncora(andarAncora(preset, ancora, -1)); }, "Período anterior")}
            <Text style={tx(13, C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)} numberOfLines={1}>{rotuloDaFaixa(preset, faixa)}</Text>
            {seta(">", !podeAvancar(preset, ancora), function() { if (podeAvancar(preset, ancora)) setAncora(andarAncora(preset, ancora, 1)); }, "Próximo período")}
          </View>
        )}

        {preset === "mes_anterior" && faixa && (
          <Text style={tx(13, C.ink, "600")}>{rotuloDaFaixa(preset, faixa)}</Text>
        )}

        {preset === "personalizado" && (
          <View style={{ gap: 6 }}>
            <View style={s.customRow} testID="comissao-personalizado">
              <View style={s.customField}>
                <Text style={estiloMeta(11)}>De</Text>
                <DateInput value={fromBr} onChangeText={setFromBr} onValidChange={setFromIso} style={s.customInput} />
              </View>
              <View style={s.customField}>
                <Text style={estiloMeta(11)}>Até</Text>
                <DateInput value={toBr} onChangeText={setToBr} onValidChange={setToIso} style={s.customInput} />
              </View>
            </View>
            <Pressable onPress={usarBimestre} accessibilityRole="button" style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
              <Text style={tx(12, C.acc, "600")}>Usar o bimestre atual</Text>
            </Pressable>
            {personalizadoInvalido && <Text style={tx(12, C.erro, "600")}>A data final é antes da inicial.</Text>}
          </View>
        )}
      </View>

      {faixa && totals.commission_total > 0 && (
        <View style={s.totalCard}>
          <View style={s.totalRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.totalLabel}>COMISSÃO NO PERÍODO</Text>
              <Text style={[s.totalValue, { color: Colors.green }]}>{fmt(totals.commission_total)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.totalLabel}>VENDEDORES COM COMISSÃO</Text>
              <Text style={s.totalValue}>{totals.employees_with_commission}/{totals.employees_total}</Text>
            </View>
          </View>
          {totals.crediario_vendido_total > 0 && (
            <Text style={s.totalHint}>
              {fmt(totals.crediario_vendido_total)} foram vendidos no crediário neste período. A comissão dessas vendas entra aos poucos, conforme a cliente paga as parcelas.
            </Text>
          )}
        </View>
      )}

      {!faixa && preset === "personalizado" && (
        <View style={s.empty}><Text style={s.emptyText}>Escolha a data inicial e a final</Text></View>
      )}

      {faixa && isLoading && <View style={{ padding: 40, alignItems: "center" }}><ActivityIndicator color={Colors.violet3} /></View>}

      {faixa && !isLoading && employees.length === 0 && (
        <View style={s.empty}><Icon name="dollar" size={28} color={Colors.ink3} /><Text style={s.emptyText}>Nenhum funcionário cadastrado</Text></View>
      )}

      {faixa && employees.map(function(e: any) {
        var commEnabled = e.commission_enabled || false;
        var rate = parseFloat(e.commission_rate) || 0;
        var b = e.breakdown || {};
        var base = parseFloat(e.commission_base != null ? e.commission_base : e.total_revenue) || 0;
        var sales = parseInt(e.total_sales) || 0;
        var commAmount = parseFloat(e.commission_amount) || 0;
        var freelancer = e.employment_type === "freelancer";
        var periodo: CommissionPeriod = e.commission_period || "mensal";

        return (
          <View key={e.employee_id} style={s.empCard} testID={"comissao-card-" + e.employee_id}>
            <View style={s.empHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <Text style={s.empName}>{e.employee_name}</Text>
                  {freelancer && <View style={s.badge}><Text style={s.badgeText}>Freelancer</Text></View>}
                </View>
                <Text style={s.empRole}>{e.role || "Vendedor"}</Text>
              </View>
              <Switch
                value={commEnabled}
                onValueChange={function(v) { patchMutation.mutate({ empId: e.employee_id, commission_enabled: v }); }}
                trackColor={{ true: Colors.green, false: Colors.bg4 }}
                thumbColor="#fff"
              />
            </View>

            {commEnabled && (
              <View style={{ gap: 10 }}>
                <View style={s.rateRow}>
                  <Text style={s.rateLabel}>Taxa de comissão</Text>
                  <View style={s.rateInputRow}>
                    <TextInput
                      style={s.rateInput}
                      value={String(rate)}
                      onChangeText={function(v) {
                        var n = parseFloat(v.replace(",", "."));
                        if (!isNaN(n) && n >= 0 && n <= 100) {
                          patchMutation.mutate({ empId: e.employee_id, commission_rate: n });
                        }
                      }}
                      keyboardType="decimal-pad"
                      maxLength={5}
                    />
                    <Text style={s.ratePercent}>%</Text>
                  </View>
                </View>

                <View style={s.rateRow}>
                  <Text style={s.rateLabel}>Fecha a comissão</Text>
                  <View style={s.periodRow} testID={"comissao-fechamento-" + e.employee_id}>
                    {COMMISSION_PERIOD_OPTIONS.map(function(o) {
                      var on = periodo === o.key;
                      return (
                        <Pressable
                          key={o.key}
                          onPress={function() { if (!on) patchMutation.mutate({ empId: e.employee_id, commission_period: o.key }); }}
                          style={[s.periodChip, on && s.periodChipOn]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                        >
                          <Text style={[s.periodChipText, on && s.periodChipTextOn]}>{o.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={s.empStats}>
                  <View style={s.empStat}>
                    <Text style={s.empStatValue}>{sales}</Text>
                    <Text style={s.empStatLabel}>Vendas</Text>
                  </View>
                  <View style={s.empStat}>
                    <Text style={s.empStatValue}>{fmt(base)}</Text>
                    <Text style={s.empStatLabel}>Base da comissão</Text>
                  </View>
                  <View style={[s.empStat, { backgroundColor: Colors.greenD }]}>
                    <Text style={[s.empStatValue, { color: Colors.green }]}>{fmt(commAmount)}</Text>
                    <Text style={s.empStatLabel}>Comissão</Text>
                  </View>
                </View>

                <View style={s.breakdown} testID={"comissao-detalhe-" + e.employee_id}>
                  <Linha label="Vendas à vista (dinheiro, Pix, cartão)" valor={b.a_vista || 0} />
                  <Linha label="Recebido do crediário no período" valor={b.crediario_recebido || 0} />
                  {(b.trocas_qtd || 0) > 0 && <Linha label="Ajuste de trocas" valor={b.trocas_ajuste || 0} />}
                  {(b.crediario_vendido || 0) > 0 && (
                    <Text style={s.breakHint}>
                      Vendeu {fmt(b.crediario_vendido)} no crediário neste período — a comissão entra quando a cliente pagar.
                    </Text>
                  )}
                </View>
              </View>
            )}

            {!commEnabled && (
              <Text style={s.disabledHint}>Comissão desativada para este vendedor</Text>
            )}
          </View>
        );
      })}

      <View style={s.infoCard}>
        <Icon name="info" size={12} color={Colors.violet3} />
        <Text style={s.infoText}>
          Como a comissão é calculada: venda à vista conta no dia da venda. Venda no crediário conta conforme a cliente paga — cada parcela recebida entra no período em que foi paga (a entrada conta na hora). Venda cancelada não conta, e troca ajusta pela diferença.
        </Text>
      </View>
    </View>
  );
}

function Linha({ label, valor }: { label: string; valor: number }) {
  return (
    <View style={s.breakRow}>
      <Text style={s.breakLabel}>{label}</Text>
      <Text style={[s.breakValue, valor < 0 && { color: Colors.red }]}>{fmt(valor)}</Text>
    </View>
  );
}

var s = StyleSheet.create({
  filtros: { gap: 10, marginBottom: 16 },
  chipRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  navPill: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 4, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignSelf: "flex-start" },
  arrow: { width: 28, height: 28, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  customRow: { flexDirection: "row", gap: 10 },
  customField: { flex: 1, gap: 4 },
  customInput: { backgroundColor: C.fld, borderWidth: 1, borderColor: C.fldb, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: C.ink, fontSize: 14 },
  totalCard: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: Colors.border2, marginBottom: 16, gap: 10 },
  totalRow: { flexDirection: "row", gap: 16 },
  totalLabel: { fontSize: 9, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  totalValue: { fontSize: 20, fontWeight: "800", color: Colors.ink },
  totalHint: { fontSize: 11, color: Colors.ink3, lineHeight: 16 },
  empty: { alignItems: "center", paddingVertical: 40, gap: 8 },
  emptyText: { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  empCard: { backgroundColor: Colors.bg3, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 10, gap: 10 },
  empHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  empName: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  empRole: { fontSize: 11, color: Colors.ink3, marginTop: 1 },
  badge: { backgroundColor: Colors.violetD, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 10, color: Colors.violet3, fontWeight: "700" },
  rateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  rateLabel: { fontSize: 12, color: Colors.ink3, fontWeight: "500" },
  rateInputRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  rateInput: { width: 60, backgroundColor: Colors.bg4, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 10, paddingVertical: 6, fontSize: 14, color: Colors.ink, textAlign: "center", fontWeight: "700" },
  ratePercent: { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  periodRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  periodChip: { borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg4, paddingHorizontal: 10, paddingVertical: 5, minHeight: 30, justifyContent: "center" },
  periodChipOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  periodChipText: { fontSize: 11, color: Colors.ink3, fontWeight: "600" },
  periodChipTextOn: { color: Colors.violet3 },
  empStats: { flexDirection: "row", gap: 6 },
  empStat: { flex: 1, alignItems: "center", backgroundColor: Colors.bg4, borderRadius: 8, paddingVertical: 8 },
  empStatValue: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  empStatLabel: { fontSize: 8, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.3, marginTop: 2 },
  breakdown: { gap: 4, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 8 },
  breakRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  breakLabel: { fontSize: 11, color: Colors.ink3, flex: 1 },
  breakValue: { fontSize: 11, color: Colors.ink, fontWeight: "600" },
  breakHint: { fontSize: 10, color: Colors.ink3, fontStyle: "italic", marginTop: 2, lineHeight: 14 },
  disabledHint: { fontSize: 11, color: Colors.ink3, fontStyle: "italic" },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: Colors.violetD, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: Colors.border2, marginTop: 8 },
  infoText: { fontSize: 11, color: Colors.ink3, flex: 1, lineHeight: 16 },
});

export default TabComissoes;
