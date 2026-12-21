// ============================================================
// AURA. — Gráfico do ano no cartão principal do Painel, loja MEI (F1-3)
//
// Mockup aprovado em 21/12/2026 (reforma-2027/f1-3-painel-mei): no lugar da
// linha dos últimos 7 dias, o faturamento do ano subindo mês a mês até o
// limite, que fica como teto pontilhado. Só números:
//   MEI 2026 ›
//   R$ 52.900 de R$ 81.000            65%
// A cor da curva e do percentual vem do alert_level do servidor (branco,
// creme, âmbar, laranja; sem vermelho). Com o olho fechado somem o valor, o
// percentual e a curva; ficam o teto e o limite.
//
// Tocar no gráfico inteiro abre o Financeiro, em Retirada (onAbrir). Sem
// acesso ao Financeiro o Painel não passa onAbrir: o gráfico não é clicável
// e a setinha some. Nada de passar o mouse: serve igual no celular.
// Como a linha de hoje (Sparkline), o desenho é só da versão web.
// ============================================================
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Icon } from "@/components/Icon";
import { IS_WEB } from "./types";
import { MASCARA_MOEDA } from "@/utils/valoresOcultos";
import {
  ALTURA, LARGURA, MESES_DO_EIXO, corDoAlerta, desenhoDoMei, rotuloDoMei, xDoMes, type GraficoMei,
} from "@/utils/painelMei";

type Props = {
  g: GraficoMei;
  ocultos: boolean;
  onAbrir?: () => void;
};

const TINTA_FRACA = "rgba(255,255,255,0.7)";

export function GraficoDoMei({ g, ocultos, onAbrir }: Props) {
  const cor = corDoAlerta(g.alertLevel);
  const r = rotuloDoMei(g);
  const d = desenhoDoMei(g);

  const corpo = (
    <>
      <View style={s.k}>
        <Text style={s.kT} testID="grafico-mei-titulo">{r.titulo}</Text>
        {onAbrir ? <Icon name="chevron_right" size={11} color={TINTA_FRACA} /> : null}
      </View>
      <View style={s.l}>
        <Text style={s.v} testID="grafico-mei-valor">
          {ocultos ? MASCARA_MOEDA : r.valor} <Text style={s.vS}>{r.limite}</Text>
        </Text>
        {ocultos ? null : <Text style={[s.p, { color: cor }]} testID="grafico-mei-pct">{r.pct}</Text>}
      </View>
      {IS_WEB ? (
        <svg
          viewBox={"0 0 " + LARGURA + " " + ALTURA}
          role="img"
          aria-label="Faturamento do ano contra o limite"
          style={{ display: "block", width: "100%", height: "auto", overflow: "visible" } as any}
          data-testid="grafico-mei-svg"
        >
          <line x1={0} x2={LARGURA} y1={d.yLimite} y2={d.yLimite} stroke="#fff" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="5 6" data-testid="grafico-mei-teto" />
          <line x1={0} x2={LARGURA} y1={d.base} y2={d.base} stroke="#fff" strokeOpacity={0.18} />
          {!ocultos && d.area ? <path d={d.area} fill={cor} opacity={0.14} /> : null}
          {!ocultos && d.linha ? (
            <path d={d.linha} fill="none" stroke={cor} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" data-testid="grafico-mei-curva" />
          ) : null}
          {!ocultos ? <circle cx={d.ponto.x} cy={d.ponto.y} r={5.5} fill={cor} stroke="#fff" strokeWidth={1.5} data-testid="grafico-mei-ponto" /> : null}
          {MESES_DO_EIXO.map(([m, nome]) => (
            <text
              key={nome}
              x={xDoMes(m)}
              y={125}
              fill="#fff"
              fillOpacity={0.62}
              fontSize={11}
              textAnchor={m === 0 ? "start" : m === 11 ? "end" : "middle"}
            >
              {nome}
            </text>
          ))}
        </svg>
      ) : null}
    </>
  );

  if (!onAbrir) return <View style={s.g} testID="grafico-mei">{corpo}</View>;
  return (
    <Pressable
      style={s.g}
      onPress={onAbrir}
      accessibilityRole="link"
      accessibilityLabel="Faturamento do ano contra o limite"
      testID="grafico-mei"
    >
      {corpo}
    </Pressable>
  );
}

const s = StyleSheet.create({
  g: { width: "100%", maxWidth: 400 },
  k: { flexDirection: "row", alignItems: "center", gap: 5 },
  kT: { fontSize: 9, fontWeight: "700", color: TINTA_FRACA, letterSpacing: 1.2, textTransform: "uppercase" },
  l: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginTop: 3, marginBottom: 4 },
  v: { fontSize: 19, fontWeight: "800", letterSpacing: -0.4, color: "#fff", fontVariant: ["tabular-nums"], flexShrink: 1 },
  vS: { fontSize: 13, fontWeight: "600", letterSpacing: 0, color: "rgba(255,255,255,0.72)" },
  p: { fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
