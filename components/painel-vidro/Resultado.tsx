// Resultado: Hoje, 7 dias ou Mês, com as barras e os números de apoio.
import { Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { OlhoValores } from "@/components/OlhoValores";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { BarrasDoResultado } from "./BarrasDoResultado";
import { Cartao, LinkTexto, numero } from "./pecas";
import { PERIODOS_DO_PAINEL, reaisComSinal, type PeriodoDoPainel, type ResultadoDoPeriodo } from "./regras/resultado";

export function Resultado({ r, periodo, onPeriodo, onVer, celular }: {
  r: ResultadoDoPeriodo;
  periodo: PeriodoDoPainel;
  /** Sem ela (demonstração), só o mês. */
  onPeriodo?: (p: PeriodoDoPainel) => void;
  /** Sem acesso às Vendas, o link não existe. */
  onVer?: (rota: string) => void;
  celular: boolean;
}) {
  const { m, ocultos } = useValoresOcultos();
  const dinheiro = (v: number | null) => (v == null ? "–" : m(reaisComSinal(v)));
  // Olho fechado: a cor também conta o valor.
  const cor = (v: number | null) => (v != null && v < 0 && !ocultos ? { color: C.erro } : null);
  return (
    <Cartao variante="glass" celular={celular} gap={celular ? 12 : 14} rotulo="Resultado" testID="painel-resultado"
      style={celular ? null : { flexGrow: 1.25, flexShrink: 1, flexBasis: 440 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Meta tamanho={celular ? 11 : 12} testID="resultado-meta" style={{ flexShrink: 1 }}>{r.meta}</Meta>
          <OlhoValores size={16} color={C.ink3} />
        </View>
        {onPeriodo ? (
          <View accessibilityLabel="Período" {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", gap: 6 }}>
            {PERIODOS_DO_PAINEL.map((p) => (
              <Pilula key={p.chave} peq={!celular} on={p.chave === periodo} onPress={() => onPeriodo(p.chave)} testID={"resultado-" + p.chave}
                extra={WEB ? { "aria-pressed": p.chave === periodo } : undefined}>{p.nome}</Pilula>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: celular ? 14 : 22, flexWrap: "wrap", alignItems: "flex-end" }}>
        <View style={{ flexShrink: 1, minWidth: 0, gap: 4 }}>
          <Text style={tx(13, C.ink3)}>{r.rotulo}</Text>
          <Text testID="resultado-valor" style={[numero(celular ? 36 : 46, celular ? 40 : 50), cor(r.valor)]}>{dinheiro(r.valor)}</Text>
          {r.sub.length ? (
            <Text testID="resultado-sub" style={tx(13, C.ink2, "400", { lineHeight: 18 })}>
              {r.sub.map((s) => (typeof s === "number" ? m(reaisComSinal(s)) : s)).join("")}
            </Text>
          ) : null}
        </View>
        {r.barras.length ? <BarrasDoResultado barras={r.barras} aria={r.aria} celular={celular} /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14 }}>
        {r.apoios.map((k) => (
          <View key={k.rotulo} testID={"apoio-" + k.rotulo} style={{ flexGrow: 1, flexShrink: 1, flexBasis: celular ? 96 : 130, minWidth: 0, gap: 3 }}>
            <Text style={tx(celular ? 12 : 13, C.ink3)}>{k.rotulo}</Text>
            <Text style={[numero(celular ? 17 : 22, celular ? 22 : 26), cor(k.valor)]}>{dinheiro(k.valor)}</Text>
            {k.ajuda ? <Text style={tx(12.5, C.ink3)}>{k.ajuda}</Text> : null}
          </View>
        ))}
      </View>
      {onVer ? <LinkTexto onPress={() => onVer(r.rota)} celular={celular} testID="resultado-ver">{r.link}</LinkTexto> : null}
    </Cartao>
  );
}
