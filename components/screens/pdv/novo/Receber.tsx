// Caixa novo: o passo Receber dentro do cartão da venda, no lugar das formas. As
// teclas e as regras estão em hooks/useReceber; aqui só se mostra e se clica.
import { forwardRef } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import type { FormaDoPasso } from "@/hooks/useReceber";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { TEXTOS_DO_RECEBER as R } from "@/utils/receberNoCaixa";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { TEXTOS_DA_BARRA } from "../textosDosAtalhos";
import { TEXTOS_DA_TELA_FINAL as TF } from "../textosDaTelaFinal";
import { fmtCurrency } from "../types";
import { BotaoCheio } from "./pecas";
import { peca, semQuebra, v, vidro } from "./visual";

export type PropsDoReceber = {
  /** O que falta cobrar. */
  total: number;
  formas: FormaDoPasso[];
  escolhida: string | null;
  /** Quantas vezes o Enter veio sem forma: a cada uma o contorno acende de novo. */
  chamada: number;
  ocupado: boolean;
  onEscolher: (k: string) => void;
  onVoltar: () => void;
  onRegistrar: () => void;
  onDividir: (() => void) | null;
};

const IconeDividir = ({ cor }: { cor: string }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 4v6M12 10l-6 6v4M12 10l6 6v4" /></Svg>
);

/** `parte`: com vale ou crédito na venda, o que falta cobrar não é o total de cima. */
export const Receber = forwardRef<any, PropsDoReceber & { parte: boolean; baixo: boolean; estreito: boolean }>(
  function Receber({ total, formas, escolhida, chamada, ocupado, onEscolher, onVoltar, onRegistrar, onDividir, parte, baixo, estreito }, ref) {
    const teclado = useTemTeclado();
    const forma = formas.find((f) => f.key === escolhida) || null;
    const chamando = chamada > 0 && !forma;
    const recado = forma ? R.escolhido(forma.label) : chamando ? R.escolha(formas.length) : R.aperte;
    const linha = (on: boolean): any => ({
      position: "relative", minHeight: baixo ? 46 : 50, paddingHorizontal: baixo ? 5 : 7, borderRadius: 18, borderWidth: 1, borderColor: on ? C.selb : C.line2, backgroundColor: on ? C.sel : C.d2,
      flexDirection: "row", alignItems: "center", gap: estreito ? 10 : 12, minWidth: 0, ...(WEB ? { cursor: ocupado ? "default" : "pointer" } : { flexBasis: "47%", flexGrow: 1 }),
    });
    const quadro: any = { width: baixo ? 34 : 36, height: baixo ? 34 : 36, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden" };
    const nome = (t: string) => <Text style={[tx(15, C.ink, "700", semQuebra), { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>{t}</Text>;
    return (
      <View
        ref={ref} testID="pdv-receber" style={{ gap: baixo ? 8 : 12, ...(WEB ? { outlineStyle: "none" } : null) } as any}
        {...(WEB ? ({ tabIndex: -1, role: "group", "aria-label": R.receber + " " + fmtCurrency(total) + ". " + R.pergunta } as any) : null)}
      >
        <View {...peca("pergunta")}>
          {parte ? <Text style={tx(13.5, C.ink2, "600")} testID="pdv-receber-total">{R.receber + " " + fmtCurrency(total)}</Text> : null}
          <Text style={tx(baixo ? 20 : 23, C.ink, "800", { letterSpacing: baixo ? -0.7 : -0.8, lineHeight: baixo ? 25 : 28 })}>{R.pergunta.slice(0, -1)}<Text style={{ color: C.acc2 }}>{R.pergunta.slice(-1)}</Text></Text>
        </View>
        <View testID="receber-formas" style={(WEB ? { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 } : { flexDirection: "row", flexWrap: "wrap", gap: 8 }) as any}>
          {formas.map((f, i) => {
            const on = f.key === escolhida;
            return (
              <Pressable
                key={f.key} testID={"receber-forma-" + f.key} onPress={() => { if (!ocupado) onEscolher(f.key); }}
                accessibilityRole="button" accessibilityLabel={f.label} {...peca("aperta", f.key)}
                {...(WEB ? ({ "aria-pressed": on } as any) : { accessibilityState: { selected: on } })} style={linha(on)}
              >
                {chamando ? <View key={chamada} {...peca("chama")} pointerEvents="none" testID="receber-brilho" /> : null}
                <Text aria-hidden style={[tx(15, on ? "#fff" : C.chipt, "700", { lineHeight: quadro.height }), quadro, { textAlign: "center", backgroundColor: on ? "#7c3aed" : C.chip }]}>{String(i + 1)}</Text>
                {nome(f.label)}
              </Pressable>
            );
          })}
          {onDividir ? (
            <Pressable testID="receber-dividir" onPress={onDividir} disabled={ocupado} accessibilityRole="button" accessibilityLabel={T.dividir} {...peca("aperta", "dividir")} style={[linha(false), WEB && formas.length % 2 === 0 ? { gridColumn: "1 / -1" } : null]}>
              <View style={[quadro, { backgroundColor: C.chip }]}><IconeDividir cor={C.chipt} /></View>
              {nome(T.dividir)}
            </Pressable>
          ) : null}
        </View>
        <Text {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" as const })} testID="pdv-receber-recado"
          style={[tx(13, forma || chamando ? C.ink2 : C.ink3, forma || chamando ? "600" : "400", { lineHeight: 18 }), { minHeight: 18 }]}>{recado}</Text>
        <View style={{ flexDirection: "row", gap: estreito ? 8 : 10 }}>
          <Pilula onPress={onVoltar} disabled={ocupado} testID="pdv-receber-voltar" label={TEXTOS_DA_BARRA.voltarAVenda} extra={peca("aperta")} estilo={[{ minHeight: 52, paddingHorizontal: estreito ? 14 : 18, flexShrink: 0 }, vidro]}>
            <Text style={tx(14, C.ink, "600", semQuebra)}>{T.voltar}</Text>
            {teclado ? <EtiquetaDeTecla campo="limparBusca" style={v.tecla as any} /> : null}
          </Pilula>
          <BotaoCheio testID="receber-registrar" texto={ocupado ? TF.botaoFinalizando : T.registrar} tecla="Enter" onPress={onRegistrar} desligado={!forma && !ocupado} ocupado={ocupado} estreito={estreito} />
        </View>
      </View>
    );
  },
);

export default Receber;
