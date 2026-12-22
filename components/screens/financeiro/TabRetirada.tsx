import { useState, useMemo, useEffect, useRef } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, Platform, Switch } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import type { Transaction } from "./types";
import { fmt } from "./types";
import { useMeiNumeros } from "@/hooks/useMeiNumeros";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { dasParaConta, partesDoBoleto, AVISO_ATIVIDADE } from "@/utils/meiNumeros";
import { FechamentoMesMei } from "./FechamentoMesMei";
import { contaNaReceita } from "@/utils/valePresentePapel";

type Props = {
  transactions: Transaction[];
  // F6/QA (24/08/2026): quando renderizado dentro de /financeiro/retirada, a
  // ROTA ja escreve "Quanto posso retirar este mês?" e o subtitulo. Sem isto,
  // a tela abria com a mesma pergunta duas vezes seguidas, uma embaixo da
  // outra, e dois subtitulos dizendo a mesma coisa.
  hideHeading?: boolean;
  // F1-3 (Painel do MEI, 21/12/2026): quem chega pelo gráfico do ano no
  // Painel (?quadro=mei) cai direto no quadro "MEI - Informações importantes".
  focoNoQuadroMei?: boolean;
};
type Regime = "mei" | "simples";
var r2 = function(n: number) { return Math.round(n * 100) / 100; };

// F1-1 (reforma 2027): o DAS e o limite do MEI vêm do servidor
// (useMeiNumeros); sem resposta, R$ 81.000 e o boleto de 2026 do serviço (R$ 86,05).
var REGIME_CONFIG = {
  mei: { label: "MEI", dasRate: 0, needsProLabore: false },
  simples: { label: "Simples Nacional", dasFixed: 0, dasRate: 0.06, needsProLabore: true, revenueLimit: 4800000 },
};

function getDetectedRegime(): string | null {
  try { if (typeof localStorage === "undefined") return null; var cfg = JSON.parse(localStorage.getItem("aura_config") || "{}"); return cfg.detectedRegime || null; } catch { return null; }
}

// FIX 19/05/2026 (Caio): pro-labore deixa de ser auto-calculado como 28% da
// receita (raramente bate com o que o cliente retira de fato). Agora:
// - toggle "pro-labore ativo" do contrato social continua existindo
// - quando ativo, mostra um campo R$ manual obrigatorio (sem default automatico)
// - Fator R passa a refletir o valor real informado (nao um % artificial)
// Sem toggle ou sem valor: pro-labore = 0, retirada como distribuicao de lucro.
export function TabRetirada({ transactions, hideHeading, focoNoQuadroMei }: Props) {
  var { company } = useAuthStore();
  // F1-3: o regime também vem do cadastro lido do banco (perfil da empresa,
  // o mesmo cache do Painel): o login não traz o tax_regime.
  var { profile } = useCompanyProfile();
  // FIX M4 (24/08/2026): filtrava so por type, sem status. A "receita bruta"
  // da simulacao incluia lancamentos PENDENTES — dinheiro que ainda nao entrou
  // — e a retirada "segura" podia sugerir tirar caixa que nao existe. Agora
  // conta so o confirmado, igual ao summary das outras abas.
  var realIncome = useMemo(function() { return transactions.filter(function(t) { return contaNaReceita(t) && t.status === "confirmed"; }).reduce(function(s, t) { return s + t.amount; }, 0); }, [transactions]);
  var realExpenses = useMemo(function() { return transactions.filter(function(t) { return t.type === "expense" && t.status === "confirmed"; }).reduce(function(s, t) { return s + t.amount; }, 0); }, [transactions]);

  var detectedRegime = getDetectedRegime();
  var regime: Regime = (company as any)?.tax_regime === "mei" || (company as any)?.regime === "mei" || (profile as any)?.tax_regime === "mei" || detectedRegime === "mei" ? "mei" : "simples";
  var cfg = REGIME_CONFIG[regime];
  var mei = useMeiNumeros(regime === "mei");
  // INSS do ano ainda sem valor: nas contas entra só a parte conhecida do
  // boleto (ICMS/ISS/CBS+IBS) e a tela avisa — nunca um INSS inventado.
  var meiDasConfirmado = mei.boletoConfirmado;
  var meiLimite = mei.limite;

  var [customRevenue, setCustomRevenue] = useState("");
  var [customExpenses, setCustomExpenses] = useState("");
  var [proLaboreEnabled, setProLaboreEnabled] = useState(cfg.needsProLabore);
  var [customProLabore, setCustomProLabore] = useState("");

  var rev = r2(parseFloat(customRevenue.replace(/[^0-9.,]/g, "").replace(",", ".")) || realIncome);
  var exp = r2(parseFloat(customExpenses.replace(/[^0-9.,]/g, "").replace(",", ".")) || realExpenses);

  var das = r2(regime === "mei" ? dasParaConta(mei) : rev * cfg.dasRate);
  var lucroOp = r2(rev - exp - das);

  // Pro-labore manual (sem default automatico). Toggle off -> 0. Toggle on
  // sem valor digitado -> 0 (mostra hint pedindo pra preencher).
  var proLabore = 0, inss = 0, fatorR = 0;
  if (proLaboreEnabled && regime === "simples") {
    proLabore = r2(parseFloat(customProLabore.replace(/[^0-9.,]/g, "").replace(",", ".")) || 0);
    inss = r2(proLabore * 0.11);
    fatorR = rev > 0 ? Math.round((proLabore / rev) * 100) : 0;
  }
  var proLaboreMissing = proLaboreEnabled && regime === "simples" && proLabore === 0;

  var maxRetirada = r2(Math.max(0, lucroOp - proLabore - inss));
  var seguraRetirada = r2(Math.max(0, maxRetirada * 0.85));
  var idealRetirada = r2(Math.max(0, maxRetirada * 0.70));
  var caixaApos = r2(rev - exp - das - proLabore - inss - seguraRetirada);
  var hasData = rev > 0;

  // F1-3: chegou pelo gráfico do ano: rola até o quadro do MEI quando ele
  // aparece (o regime pode chegar depois da primeira pintura). Uma vez só.
  var rolou = useRef(false);
  useEffect(function() {
    if (!focoNoQuadroMei || regime !== "mei" || rolou.current) return;
    if (typeof document === "undefined") return;
    var t = setTimeout(function() {
      var el: any = document.getElementById("quadro-mei");
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        rolou.current = true;
      }
    }, 60);
    return function() { clearTimeout(t); };
  }, [focoNoQuadroMei, regime]);

  // F1-3: o quadro do MEI (limite do ano, boleto) aparece mesmo sem receita
  // no mês; só a estimativa anual, feita sobre a receita do mês, depende dela.
  // F1-5 (22/12/2026): logo abaixo dele, o fechamento do mês (com nota e sem
  // nota). O cartão some sozinho fora do MEI (e_mei do servidor) e em
  // "Todas as lojas".
  var quadroMei = regime === "mei" ? (
    <>
    <View style={s.meiInfo} nativeID="quadro-mei" testID="quadro-mei">
      <Text style={s.meiInfoTitle}>MEI - Informações importantes</Text>
      {meiDasConfirmado ? (
        <Text style={s.meiInfoText}>{"•"} DAS fixo de {fmt(das)}/mes ({partesDoBoleto(mei)})</Text>
      ) : (
        <Text style={s.meiInfoText}>{"•"} DAS de {mei.boletoAno}: o INSS ainda vai sair com o novo salário mínimo; o resto soma {fmt(das)} ({partesDoBoleto(mei, { comInss: false })})</Text>
      )}
      <Text style={s.meiInfoText}>{"•"} Limite{mei.ano ? " de " + mei.ano : ""}: {fmt(meiLimite)}/ano ({fmt(r2(mei.limiteAnual / 12))})/mes</Text>
      {mei.faturamentoDoAno !== null && (
        <Text style={s.meiInfoText}>{"•"} Vendas de {mei.ano} até hoje: {fmt(mei.faturamentoDoAno)}{mei.usadoPct !== null ? " (" + Math.floor(mei.usadoPct) + "% do limite)" : ""}</Text>
      )}
      {hasData && <Text style={s.meiInfoText}>{"•"} Receita anual estimada: {fmt(r2(rev * 12))} {rev * 12 > mei.limiteAnual ? "(ACIMA DO LIMITE!)" : "(dentro do limite)"}</Text>}
      {mei.mensagem && <Text style={s.meiInfoText}>{"•"} {mei.mensagem}</Text>}
      {!mei.atividadeConfirmada && <Text style={s.meiInfoText}>{"•"} {AVISO_ATIVIDADE}</Text>}
    </View>
    <FechamentoMesMei ativo />
    </>
  ) : null;

  return (
    <View>
      <View style={s.header}>
        {!hideHeading && (
          <>
            <Text style={s.headerTitle}>Quanto você pode retirar?</Text>
            <Text style={s.headerDesc}>Simulação com base no que entrou, no que saiu e no seu regime tributário.</Text>
          </>
        )}
        <View style={s.regimeInfo}>
          <View style={s.regimeBadge}><Text style={s.regimeText}>{cfg.label}</Text></View>
          <Text style={s.regimeHint}>{regime === "mei" ? (meiDasConfirmado ? "DAS fixo de " + fmt(das) + " por mês. Sem obrigação de pró-labore." : "DAS de " + mei.boletoAno + ": o INSS sai com o novo salário mínimo. Sem obrigação de pró-labore.") : "DAS de 6% sobre a receita."}</Text>
        </View>
        {regime === "simples" && (
          <View style={s.proLaboreToggle}>
            <View style={{ flex: 1 }}>
              <Text style={s.proLaboreLabel}>Pró-labore no contrato social</Text>
              <Text style={s.proLaboreHint}>{proLaboreEnabled ? "Informe o valor mensal abaixo — o Fator R é calculado em cima dele." : "Sem pró-labore — retirada como distribuição de lucro"}</Text>
            </View>
            <Switch value={proLaboreEnabled} onValueChange={setProLaboreEnabled} trackColor={{ true: Colors.green, false: Colors.bg4 }} />
          </View>
        )}
        {proLaboreEnabled && regime === "simples" && (
          <View style={s.proLaboreInputWrap}>
            <Text style={s.proLaboreInputLabel}>Pró-labore mensal (R$)</Text>
            <TextInput style={[s.proLaboreInput, proLaboreMissing && s.proLaboreInputMissing]} value={customProLabore} onChangeText={setCustomProLabore} placeholder="0,00" placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" />
            {proLaboreMissing ? (
              <Text style={s.proLaboreInputHint}>Informe o valor mensal para calcular o Fator R e o INSS.</Text>
            ) : proLabore > 0 ? (
              <Text style={s.proLaboreInputOk}>INSS estimado: {fmt(inss)} · Fator R: {fatorR}%</Text>
            ) : null}
          </View>
        )}
      </View>

      <View style={s.inputRow}>
        <View style={{ flex: 1 }}><Text style={s.inputLabel}>Receita bruta</Text><TextInput style={s.input} value={customRevenue} onChangeText={setCustomRevenue} placeholder={realIncome > 0 ? fmt(realIncome) : "0,00"} placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" />{realIncome > 0 && !customRevenue && <Text style={s.inputHint}>Valor dos seus lançamentos</Text>}</View>
        <View style={{ flex: 1 }}><Text style={s.inputLabel}>Despesas operacionais</Text><TextInput style={s.input} value={customExpenses} onChangeText={setCustomExpenses} placeholder={realExpenses > 0 ? fmt(realExpenses) : "0,00"} placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" />{realExpenses > 0 && !customExpenses && <Text style={s.inputHint}>Valor dos seus lançamentos</Text>}</View>
      </View>

      {hasData && (
        <View>
          <View style={s.levelsCard}>
            <View style={s.levelMain}><Text style={s.levelMainLabel}>RETIRADA SEGURA</Text><Text style={[s.levelMainValue, { color: seguraRetirada > 0 ? Colors.green : Colors.red }]}>{fmt(seguraRetirada)}</Text><Text style={s.levelMainSub}>{regime === "mei" ? "sem comprometer o caixa" : proLaboreEnabled ? "sem pressionar caixa, mantendo enquadramento fiscal" : "sem comprometer o caixa"}</Text></View>
            <View style={s.levelsRow}>
              <View style={s.levelItem}><View style={[s.levelDot, { backgroundColor: Colors.green }]} /><Text style={s.levelLabel}>Ideal</Text><Text style={[s.levelValue, { color: Colors.green }]}>{fmt(idealRetirada)}</Text><Text style={s.levelHint}>conservador</Text></View>
              <View style={[s.levelItem, s.levelItemBorder]}><View style={[s.levelDot, { backgroundColor: Colors.amber }]} /><Text style={s.levelLabel}>Segura</Text><Text style={[s.levelValue, { color: Colors.amber }]}>{fmt(seguraRetirada)}</Text><Text style={s.levelHint}>equilíbrio</Text></View>
              <View style={s.levelItem}><View style={[s.levelDot, { backgroundColor: Colors.red }]} /><Text style={s.levelLabel}>Máxima</Text><Text style={[s.levelValue, { color: Colors.red }]}>{fmt(maxRetirada)}</Text><Text style={s.levelHint}>sem folga</Text></View>
            </View>
          </View>

          <View style={s.impactCard}><Text style={s.impactTitle}>Se você retirar o valor seguro:</Text>
            <View style={s.impactRow}><Text style={s.impactLabel}>Caixa após retirada</Text><Text style={[s.impactValue, { color: caixaApos >= 0 ? Colors.green : Colors.red }]}>{fmt(caixaApos)}</Text></View>
            <View style={s.impactRow}><Text style={s.impactLabel}>Reserva tributaria ({regime === "mei" ? (meiDasConfirmado ? "DAS fixo" : "DAS sem o INSS, a confirmar") : "DAS 6%"})</Text><Text style={[s.impactValue, { color: Colors.amber }]}>{fmt(das)}</Text></View>
            {proLaboreEnabled && regime === "simples" && proLabore > 0 && <View style={s.impactRow}><Text style={s.impactLabel}>Pro-labore + INSS</Text><Text style={s.impactValue}>{fmt(r2(proLabore + inss))}</Text></View>}
            <View style={[s.impactRow, { borderBottomWidth: 0 }]}><Text style={s.impactLabel}>Status</Text><View style={[s.impactBadge, { backgroundColor: caixaApos >= 0 ? Colors.greenD : Colors.redD }]}><Text style={[s.impactBadgeText, { color: caixaApos >= 0 ? Colors.green : Colors.red }]}>{caixaApos >= 0 ? "Saudavel" : "Risco"}</Text></View></View>
          </View>

          <View style={s.messageCard}><Text style={s.messageText}>{seguraRetirada > 0 ? "Hoje você pode retirar " + fmt(seguraRetirada) + " com seguranca. Acima de " + fmt(maxRetirada) + ", sua folga de caixa comeca a ficar apertada." : "Com o cenário atual não dá pra retirar: suas despesas e obrigações consomem tudo que entra."}</Text></View>

          <View style={s.waterfall}><Text style={s.wfTitle}>Como calculamos</Text>
            <View style={s.wfSection}><Text style={s.wfSectionLabel}>Resultado do negócio</Text></View>
            <WRow label="(+) Receita bruta" value={rev} color={Colors.green} />
            {exp > 0 && <WRow label="(-) Despesas operacionais" value={exp} color={Colors.red} />}
            <WRow label={regime === "mei" ? (meiDasConfirmado ? "(-) DAS fixo mensal" : "(-) DAS sem o INSS (a confirmar)") : "(-) DAS estimado (" + (cfg.dasRate*100).toFixed(0) + "%)"}  value={das} color={Colors.red} />
            <WRow label="= Lucro operacional" value={lucroOp} bold />
            {proLaboreEnabled && regime === "simples" && proLabore > 0 && <View><View style={s.wfSection}><Text style={s.wfSectionLabel}>Obrigações do sócio</Text></View><WRow label={"(-) Pro-labore (Fator R " + fatorR + "%)"} value={proLabore} color={Colors.amber} /><WRow label="(-) INSS (11%)" value={inss} color={Colors.red} /></View>}
            <View style={s.wfSection}><Text style={s.wfSectionLabel}>Resultado final</Text></View>
            <WRow label="Retirada segura (85%)" value={seguraRetirada} highlight color={Colors.green} />
          </View>

          {proLaboreEnabled && regime === "simples" && proLabore > 0 && (
            <View style={s.fatorCard}><View style={s.fatorTop}><View><Text style={s.fatorTitle}>Monitor Fator R</Text><Text style={s.fatorValue}>{fatorR}%</Text></View><View style={[s.fatorBadge, { backgroundColor: fatorR >= 28 ? Colors.greenD : Colors.redD }]}><Text style={[s.fatorBadgeText, { color: fatorR >= 28 ? Colors.green : Colors.red }]}>{fatorR >= 28 ? "Anexo III" : "Risco Anexo V"}</Text></View></View>
              <View style={s.fatorBar}><View style={[s.fatorFill, { width: Math.min(fatorR, 100) + "%", backgroundColor: fatorR >= 28 ? Colors.green : Colors.red }]} /><View style={s.fatorMark} /></View>
              <View style={s.fatorLabels}><Text style={s.fatorLabelLeft}>0%</Text><Text style={s.fatorLabel28}>28%</Text><Text style={s.fatorLabelRight}>100%</Text></View>
              <Text style={s.fatorHint}>{fatorR >= 28 ? "Pro-labore " + (fatorR - 28) + " pontos acima do mínimo. Folga para Anexo III." : "Pro-labore " + (28 - fatorR) + " pontos abaixo do mínimo. Considere aumentar para evitar Anexo V."}</Text>
            </View>
          )}

          {quadroMei}

          <View style={s.disclaimer}><Text style={s.disclaimerIcon}>!</Text><Text style={s.disclaimerText}>São estimativas para te ajudar a decidir, calculadas sobre os lançamentos registrados e o pró-labore informado. Não substituem seu contador.</Text></View>
        </View>
      )}
      {!hasData && quadroMei}
    </View>
  );
}

function WRow({ label, value, color, bold, highlight }: { label: string; value: number; color?: string; bold?: boolean; highlight?: boolean }) {
  return <View style={[st.wRow, bold && st.wRowBold, highlight && st.wRowHighlight]}><Text style={[st.wLabel, bold && st.wLabelBold, highlight && st.wLabelHL]}>{label}</Text><Text style={[st.wValue, bold && st.wValueBold, color ? { color } : {}]}>{fmt(value)}</Text></View>;
}
var st = StyleSheet.create({ wRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: Colors.border }, wRowBold: { backgroundColor: Colors.bg4, borderBottomWidth: 0, borderRadius: 10, marginTop: 4, marginBottom: 4 }, wRowHighlight: { backgroundColor: Colors.violetD, borderBottomWidth: 0, borderRadius: 10, marginTop: 8, borderWidth: 1, borderColor: Colors.border2 }, wLabel: { fontSize: 13, color: Colors.ink3, fontWeight: "500" }, wLabelBold: { color: Colors.ink, fontWeight: "600" }, wLabelHL: { color: Colors.ink, fontWeight: "700" }, wValue: { fontSize: 14, color: Colors.ink, fontWeight: "600" }, wValueBold: { fontSize: 16, fontWeight: "800" } });

var s = StyleSheet.create({
  header: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: Colors.border2, marginBottom: 20, gap: 8 },
  headerTitle: { fontSize: 20, color: Colors.ink, fontWeight: "800" },
  headerDesc: { fontSize: 12, color: Colors.ink3, lineHeight: 18 },
  regimeInfo: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: Colors.bg4, borderRadius: 10, padding: 10, marginTop: 4 },
  regimeBadge: { backgroundColor: Colors.violetD, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  regimeText: { fontSize: 11, fontWeight: "600", color: Colors.violet3 },
  regimeHint: { fontSize: 11, color: Colors.ink3, flex: 1 },
  proLaboreToggle: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: Colors.bg4, borderRadius: 10, padding: 12, marginTop: 8, borderWidth: 1, borderColor: Colors.border },
  proLaboreLabel: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  proLaboreHint: { fontSize: 10, color: Colors.ink3, marginTop: 2 },
  proLaboreInputWrap: { backgroundColor: Colors.bg4, borderRadius: 10, padding: 12, marginTop: 8, borderWidth: 1, borderColor: Colors.border, gap: 6 },
  proLaboreInputLabel: { fontSize: 11, color: Colors.ink3, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.3 },
  proLaboreInput: { backgroundColor: Colors.bg3, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: Colors.ink, fontWeight: "600" },
  proLaboreInputMissing: { borderColor: Colors.amber },
  proLaboreInputHint: { fontSize: 10, color: Colors.amber, fontStyle: "italic" },
  proLaboreInputOk: { fontSize: 10, color: Colors.violet3 },
  inputRow: { flexDirection: "row", gap: 12, marginBottom: 20 },
  inputLabel: { fontSize: 12, color: Colors.ink3, fontWeight: "600", marginBottom: 6 },
  input: { backgroundColor: Colors.bg3, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: Colors.ink, fontWeight: "600" },
  inputHint: { fontSize: 10, color: Colors.violet3, marginTop: 4, fontStyle: "italic" },
  levelsCard: { backgroundColor: Colors.bg3, borderRadius: 20, borderWidth: 1, borderColor: Colors.border2, marginBottom: 20, overflow: "hidden" },
  levelMain: { alignItems: "center", paddingVertical: 28, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: Colors.border },
  levelMainLabel: { fontSize: 11, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 },
  levelMainValue: { fontSize: 40, fontWeight: "800", letterSpacing: -1, marginBottom: 6 },
  levelMainSub: { fontSize: 12, color: Colors.ink3, textAlign: "center" },
  levelsRow: { flexDirection: "row" },
  levelItem: { flex: 1, alignItems: "center", paddingVertical: 16, gap: 4 },
  levelItemBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: Colors.border },
  levelDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  levelLabel: { fontSize: 10, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5 },
  levelValue: { fontSize: 16, fontWeight: "800" },
  levelHint: { fontSize: 9, color: Colors.ink3 },
  impactCard: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: Colors.border, marginBottom: 20 },
  impactTitle: { fontSize: 14, color: Colors.ink, fontWeight: "700", marginBottom: 12 },
  impactRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  impactLabel: { fontSize: 13, color: Colors.ink3 },
  impactValue: { fontSize: 14, color: Colors.ink, fontWeight: "600" },
  impactBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  impactBadgeText: { fontSize: 11, fontWeight: "700" },
  messageCard: { backgroundColor: Colors.violetD, borderRadius: 14, padding: 18, borderWidth: 1, borderColor: Colors.border2, marginBottom: 20 },
  messageText: { fontSize: 13, color: Colors.ink, lineHeight: 20, fontWeight: "500" },
  waterfall: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: Colors.border, marginBottom: 20 },
  wfTitle: { fontSize: 14, color: Colors.ink, fontWeight: "700", marginBottom: 12, paddingHorizontal: 10 },
  wfSection: { paddingVertical: 6, paddingHorizontal: 10 },
  wfSectionLabel: { fontSize: 10, color: Colors.violet3, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8 },
  fatorCard: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: Colors.border, marginBottom: 20, gap: 12 },
  fatorTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fatorTitle: { fontSize: 12, color: Colors.ink3, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  fatorValue: { fontSize: 28, fontWeight: "800", color: Colors.ink },
  fatorBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  fatorBadgeText: { fontSize: 12, fontWeight: "700" },
  fatorBar: { height: 12, backgroundColor: Colors.bg4, borderRadius: 6, overflow: "visible", position: "relative" as any },
  fatorFill: { height: 12, borderRadius: 6 },
  fatorMark: { position: "absolute", left: "28%", top: -3, width: 3, height: 18, backgroundColor: Colors.ink, borderRadius: 1.5 },
  fatorLabels: { flexDirection: "row", justifyContent: "space-between" },
  fatorLabelLeft: { fontSize: 9, color: Colors.ink3 },
  fatorLabel28: { fontSize: 9, color: Colors.ink, fontWeight: "700", marginLeft: "23%" },
  fatorLabelRight: { fontSize: 9, color: Colors.ink3 },
  fatorHint: { fontSize: 12, color: Colors.ink3, lineHeight: 18 },
  meiInfo: { backgroundColor: Colors.bg3, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 20, gap: 6 },
  meiInfoTitle: { fontSize: 14, color: Colors.ink, fontWeight: "700", marginBottom: 4 },
  meiInfoText: { fontSize: 12, color: Colors.ink3, lineHeight: 18 },
  disclaimer: { flexDirection: "row", gap: 8, backgroundColor: Colors.amberD, borderRadius: 12, padding: 14 },
  disclaimerIcon: { fontSize: 14, color: Colors.amber, fontWeight: "700" },
  disclaimerText: { fontSize: 11, color: Colors.amber, flex: 1, lineHeight: 16 },
});

export default TabRetirada;
