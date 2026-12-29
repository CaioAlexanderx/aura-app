// Resultado: Hoje, 7 dias ou Mês, com as barras e os números de apoio.
import { Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { OlhoValores } from "@/components/OlhoValores";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { BarrasDoResultado } from "./BarrasDoResultado";
import { NumeroQueConta, enche } from "./movimento";
import { CabecaDoCartao, Cartao, LinkTexto, Selo, Traco, numero } from "./pecas";
import { PERIODOS_DO_PAINEL, reaisComSinal, type PeriodoDoPainel, type ResultadoDoPeriodo } from "./regras/resultado";
import { ICONE, TOM, cheia } from "./tons";

/** O que já foi recebido e pago: a barra dividida e os dois valores, com seta. */
function EntrouSaiu({ entrou, saiu, chave, m }: { entrou: number; saiu: number; chave: string; m: (t: string) => string }) {
  const lado = (tom: "bom" | "ruim", icone: string, valor: number, fim: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <Traco d={icone} tam={13} cor={TOM[tom].texto} traco={2.6} />
      <NumeroQueConta valor={valor} chave={chave} formata={(v) => m(reaisComSinal(v || 0)) + fim} style={tx(13, TOM[tom].texto, "600", { lineHeight: 18 })} />
    </View>
  );
  return (
    <View testID="resultado-entrou-saiu" style={{ gap: 7, marginTop: 4 }}>
      <View {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ flexDirection: "row", gap: 3, height: 10 }}>
        {entrou > 0 ? <View style={[{ flexGrow: entrou, flexShrink: 1, flexBasis: 0, minWidth: 6, borderRadius: 5 }, cheia("bom"), enche()]} /> : null}
        {saiu > 0 ? <View style={[{ flexGrow: saiu, flexShrink: 1, flexBasis: 0, minWidth: 6, borderRadius: 5 }, cheia("ruim"), enche(0.12)]} /> : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", rowGap: 4, columnGap: 14 }}>
        {lado("bom", ICONE.entra, entrou, " recebidos")}
        {lado("ruim", ICONE.sai, saiu, " pagos")}
      </View>
    </View>
  );
}

/** Na coluna estreita, quebra antes de "até o dia 29" e de "recebidas ou a receber", nunca no meio. */
const juntoNoFim = (t: string): string => t.replace(/até o dia \d+|recebidas? ou a receber/, (fim) => fim.replace(/ /g, "\u00A0"));

export function Resultado({ r, escopo, entra, periodo, onPeriodo, onVer, celular }: {
  r: ResultadoDoPeriodo;
  /** De quem são os números (a loja, ou todas): trocou, eles contam de novo do zero. */
  escopo: string;
  entra?: number;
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
  const cor = (v: number | null) => (v != null && v < 0 && !ocultos ? { color: TOM.ruim.texto } : null);
  const chave = escopo + periodo;
  // O selo também conta o valor.
  const selo = ocultos ? null : r.selo;
  return (
    <Cartao nivel="principal" celular={celular} entra={entra} gap={14} rotulo="Resultado" testID="painel-resultado"
      style={celular ? null : { flexGrow: 1.25, flexShrink: 1, flexBasis: 440 }}>
      <CabecaDoCartao celular={celular} mb={celular ? 0 : 4}>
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
      </CabecaDoCartao>
      <View style={{ flexDirection: "row", rowGap: celular ? 14 : 18, columnGap: celular ? 14 : 26, flexWrap: "wrap", alignItems: "flex-end" }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: celular ? 220 : 270, minWidth: 0, gap: 6 }}>
          <Text style={tx(13, C.ink3)}>{r.rotulo}</Text>
          <NumeroQueConta testID="resultado-valor" valor={r.valor} chave={chave} formata={dinheiro} style={[numero(celular ? 36 : 46, celular ? 40 : 50), cor(r.valor)]} />
          {selo ? (
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 6, columnGap: 8, minHeight: 24 }}>
              <Selo tom={selo.tom} seta={selo.seta} testID="resultado-selo">{selo.texto}</Selo>
              {r.contra ? <Text testID="resultado-contra" style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{r.contra}</Text> : null}
            </View>
          ) : null}
          {r.entrouSaiu && !ocultos ? <EntrouSaiu key={chave} {...r.entrouSaiu} chave={chave} m={m} /> : null}
          {r.sub.length ? (
            <Text testID="resultado-sub" style={tx(13, C.ink2, "400", { lineHeight: 18 })}>
              {r.sub.map((s) => (typeof s === "number" ? m(reaisComSinal(s)) : s)).join("")}
            </Text>
          ) : null}
        </View>
        {r.barras.length ? <BarrasDoResultado key={chave} barras={r.barras} legenda={r.legenda} aria={r.aria} celular={celular} /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14 }}>
        {r.apoios.map((k) => (
          <View key={k.rotulo} testID={"apoio-" + k.rotulo} style={{ flexGrow: 1, flexShrink: 1, flexBasis: celular ? 132 : 130, minWidth: 0, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {k.ponto ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: TOM.bom.cheio }} /> : null}
              <Text style={tx(celular ? 12 : 13, C.ink3)}>{k.rotulo}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 4, columnGap: 8 }}>
              <NumeroQueConta valor={k.valor} chave={chave} formata={dinheiro} style={[numero(celular ? 17 : 22, celular ? 22 : 26), cor(k.valor)]} />
              {k.selo && !ocultos ? <Selo peq tom={k.selo.tom} seta={k.selo.seta} testID={"apoio-selo-" + k.rotulo} style={{ alignSelf: "center" }}>{k.selo.texto}</Selo> : null}
            </View>
            {k.contra && !ocultos ? <Text testID={"apoio-contra-" + k.rotulo} style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{juntoNoFim(k.contra)}</Text> : null}
            {k.ajuda ? <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{juntoNoFim(k.ajuda)}</Text> : null}
          </View>
        ))}
      </View>
      {onVer ? <LinkTexto onPress={() => onVer(r.rota)} celular={celular} testID="resultado-ver">{r.link}</LinkTexto> : null}
    </Cartao>
  );
}
