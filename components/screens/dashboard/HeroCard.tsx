import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Platform, Pressable, Alert } from "react-native";
import { Colors, Glass, IS_LIGHT_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { Sparkline } from "./Sparkline";
import { IS_WIDE, IS_WEB, fmt, webOnly, GRAD } from "./types";
import { OlhoValores } from "@/components/OlhoValores";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { MASCARA_MOEDA } from "@/utils/valoresOcultos";
import { GraficoDoMei } from "./GraficoDoMei";
import type { GraficoMei } from "@/utils/painelMei";

type Props = {
  net: number;
  sparkNet?: number[];
  revenue?: number;
  expenses?: number;
  projection?: number;
  netDelta?: number;
  // F1-3 (Painel do MEI, 21/12/2026): na loja MEI, o ano contra o limite no
  // lugar da linha dos 7 dias. null/ausente = a linha de hoje (consolidado,
  // loja fora do MEI, demonstração ou servidor sem os 12 meses).
  mei?: GraficoMei | null;
  // Toque no gráfico do ano: abre o Financeiro em Retirada. Ausente (sem
  // acesso ao Financeiro) = não clicável e sem a setinha.
  onAbrirMei?: () => void;
};

// 16/09/2026 (Fase 0) — a explicação do saldo ocupava duas linhas fixas
// dentro do hero. Virou ícone de ajuda: no toque/clique alterna um
// popover (web, também aberto por hover) ou um Alert (nativo) com o
// mesmo texto de sempre. Não achei um Tooltip genérico reaproveitável no
// repo — TooltipBanner é o coach mark de primeira visita por tela, outra
// coisa — então o popover é local a este card.
const SALDO_HELP_TITLE = "Saldo líquido · este mês";
const SALDO_HELP_TEXT =
  "Receita total = tudo que entrou no mês: vendas do Caixa, pedidos do Canal Digital e lançamentos manuais (o mesmo “Entrou” do Financeiro). Em Vendas você vê só a parte do Caixa.";

function SaldoHelpHint() {
  const [open, setOpen] = useState(false);

  function onPress() {
    if (IS_WEB) { setOpen(function(v) { return !v; }); return; }
    Alert.alert(SALDO_HELP_TITLE, SALDO_HELP_TEXT);
  }

  return (
    <View style={{ position: "relative" }}>
      <Pressable
        onPress={onPress}
        onHoverIn={IS_WEB ? function() { setOpen(true); } : undefined}
        onHoverOut={IS_WEB ? function() { setOpen(false); } : undefined}
        accessibilityRole="button"
        accessibilityLabel="O que é o saldo líquido"
        hitSlop={8}
      >
        <Icon name="info" size={13} color="rgba(255,255,255,0.78)" />
      </Pressable>
      {IS_WEB && open && (
        <View style={s.tipBox}>
          <Text style={s.tipText}>{SALDO_HELP_TEXT}</Text>
        </View>
      )}
    </View>
  );
}

// Count-up animation for the hero value — rAF on web, instant on native.
function useCountUp(target: number, dur = 1400) {
  const [val, setVal] = useState(0);
  const startRef = useRef<number | null>(null);
  useEffect(() => {
    if (Platform.OS !== "web") { setVal(target); return; }
    startRef.current = null;
    let raf = 0;
    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const p = Math.min(1, (now - (startRef.current || now)) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * target * 100) / 100);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return val;
}

export function HeroCard({ net, sparkNet, revenue, expenses, projection, netDelta, mei, onAbrirMei }: Props) {
  const isPositive = net >= 0;
  const { ocultos, m } = useValoresOcultos();
  const animated = useCountUp(Math.abs(net || 0));
  const abs = Math.abs(animated);

  const intPart = Math.floor(abs).toLocaleString("pt-BR");
  const cents = (abs % 1).toFixed(2).slice(2).padEnd(2, "0");

  const deltaColor = isPositive ? Colors.green : Colors.red;

  // Em light, gradiente violeta denso pede borda branca mais forte (30%)
  // pra não sumir; em dark, 14% mantém o look glássico.
  const heroBorderColor = IS_LIGHT_MODE ? "rgba(255,255,255,0.30)" : "rgba(255,255,255,0.14)";

  // Em dark, já há glow violeta inline; em light, soma o cardShadow genérico
  // pra elevar do fundo cinza-violete.
  const heroBoxShadow = IS_LIGHT_MODE
    ? `0 20px 50px -20px rgba(124,58,237,0.55), inset 0 1px 0 rgba(255,255,255,0.18), ${Glass.cardShadow}`
    : "0 20px 50px -20px rgba(124,58,237,0.45), inset 0 1px 0 rgba(255,255,255,0.08)";

  const webCard = webOnly({
    background: Glass.heroGrad,
    backdropFilter: "blur(18px) saturate(150%)",
    WebkitBackdropFilter: "blur(18px) saturate(150%)",
    boxShadow: heroBoxShadow,
    overflow: "hidden",
    position: "relative",
  });
  const webLabel = webOnly({
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
  });

  return (
    <View style={[s.hero, { borderColor: heroBorderColor }, Platform.OS === "web" ? (webCard as any) : { backgroundColor: Colors.bg3 }]}>
      {Platform.OS === "web" && (
        <>
          <span
            aria-hidden
            style={{
              position: "absolute", top: "-60%", right: "-30%", width: "80%", height: "220%",
              background: `radial-gradient(ellipse, ${GRAD.violet3}44, transparent 60%)`,
              pointerEvents: "none", animation: "auraHeroShift 12s ease-in-out infinite",
            } as any}
          />
          <span
            aria-hidden
            style={{
              position: "absolute", inset: 0 as any,
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "linear-gradient(135deg, #000, transparent 70%)",
              WebkitMaskImage: "linear-gradient(135deg, #000, transparent 70%)",
              pointerEvents: "none",
            } as any}
          />
        </>
      )}

      <View style={s.grid}>
        <View style={{ flex: 1.2, minWidth: 0 }}>
          <View style={[s.labelRow, Platform.OS === "web" ? (webLabel as any) : null]}>
            <View style={s.labelBar} />
            <Text style={s.label}>Saldo líquido · este mês</Text>
            <SaldoHelpHint />
            <OlhoValores color="rgba(255,255,255,0.78)" size={16} />
          </View>

          {ocultos ? (
            <View style={s.valueRow}>
              <Text style={[s.valueBig, { color: "#fff" }]}>{MASCARA_MOEDA}</Text>
            </View>
          ) : (
            <View style={s.valueRow}>
              <Text style={[s.cur, { color: isPositive ? "#fff" : "#ffb4b4" }]}>R$ </Text>
              <Text style={[s.valueBig, { color: isPositive ? "#fff" : "#ffb4b4" }]}>{isPositive ? "" : "-"}{intPart}</Text>
              <Text style={[s.cents, { color: isPositive ? "#fff" : "#ffb4b4" }]}>,{cents}</Text>
            </View>
          )}

          {typeof netDelta === "number" && Math.abs(netDelta) > 0.0001 && (
            <View style={[s.deltaChip, { backgroundColor: netDelta >= 0 ? "rgba(52,211,153,0.2)" : "rgba(255,180,180,0.22)", borderColor: netDelta >= 0 ? "rgba(52,211,153,0.4)" : "rgba(255,180,180,0.45)" }]}>
              <Text style={{ color: netDelta >= 0 ? "#b9f6ca" : "#ffb4b4", fontSize: 11, fontWeight: "700" }}>
                {netDelta >= 0 ? "+" : ""}{netDelta.toFixed(1)}% vs. mês anterior
              </Text>
            </View>
          )}

          <View style={s.metaRow}>
            {typeof revenue === "number" && (
              <View style={s.metaItem}>
                {/* 29/08/2026 — QA de coerencia: era so "Receita", mesmo rotulo
                    que /vendas usa pra outro numero. Aqui e tudo que entrou. */}
                <Text style={s.metaK}>Receita total</Text>
                <Text style={s.metaV}>{m(fmt(revenue))}</Text>
              </View>
            )}
            {typeof expenses === "number" && (
              <View style={s.metaItem}>
                <Text style={s.metaK}>Despesas</Text>
                <Text style={s.metaV}>{m(fmt(expenses))}</Text>
              </View>
            )}
            {typeof projection === "number" && projection > 0 && (
              <View style={s.metaItem}>
                <Text style={s.metaK}>Projeção fim do mês</Text>
                <Text style={[s.metaV, { color: "#e9d5ff" }]}>{m(fmt(projection))}</Text>
              </View>
            )}
          </View>

        </View>

        {mei ? (
          <View style={s.sparkWrap} testID="hero-mei">
            <GraficoDoMei g={mei} ocultos={ocultos} onAbrir={onAbrirMei} />
          </View>
        ) : sparkNet && sparkNet.length >= 2 && (
          <View style={s.sparkWrap}>
            <Sparkline
              data={sparkNet}
              width={IS_WIDE ? 380 : 260}
              height={IS_WIDE ? 130 : 70}
              rainbow
              glow
              strokeWidth={2.5}
            />
          </View>
        )}
      </View>
    </View>
  );
}

// Hero ink stays WHITE in both themes because Glass.heroGrad is a dense
// violet gradient in both modes. Keeping white ink preserves visual identity
// of the "saldo" hero across themes. borderColor agora é theme-aware.
const s = StyleSheet.create({
  hero: {
    borderRadius: 22, padding: IS_WIDE ? 28 : 18,
    borderWidth: 1,
    marginBottom: 24,
  },
  grid: { flexDirection: IS_WIDE ? "row" : "column", gap: 24, alignItems: IS_WIDE ? "center" : "stretch", position: "relative", zIndex: 2 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  labelBar: { width: 20, height: 1, backgroundColor: "rgba(255,255,255,0.6)" },
  label: { fontSize: 10, fontWeight: "700", color: "rgba(255,255,255,0.82)", letterSpacing: 1.6, textTransform: "uppercase" },
  valueRow: { flexDirection: "row", alignItems: "baseline", marginTop: 12, marginBottom: 14 },
  cur: { fontSize: IS_WIDE ? 22 : 16, opacity: 0.75, fontWeight: "500" },
  valueBig: { fontSize: IS_WIDE ? 52 : 38, fontWeight: "700", letterSpacing: -1.2, lineHeight: IS_WIDE ? 54 : 40 },
  cents: { fontSize: IS_WIDE ? 24 : 18, opacity: 0.8, fontWeight: "500" },
  deltaChip: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginBottom: 16 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 20, marginTop: 4 },
  metaItem: { gap: 3 },
  metaK: { fontSize: 9, fontWeight: "700", color: "rgba(255,255,255,0.7)", letterSpacing: 1.2, textTransform: "uppercase" },
  metaV: { fontSize: 13, color: "#fff", fontWeight: "700" },
  sparkWrap: { flex: 1, alignItems: IS_WIDE ? "flex-end" : "flex-start", justifyContent: "center" },
  tipBox: {
    position: "absolute", top: 20, left: 0, zIndex: 20,
    width: 260, padding: 12, borderRadius: 12,
    backgroundColor: "rgba(20,14,40,0.97)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
    ...(Platform.OS === "web" ? (webOnly({ boxShadow: "0 12px 30px rgba(0,0,0,0.4)" }) as any) : null),
  },
  tipText: { fontSize: 11, lineHeight: 16, color: "#fff" },
});
