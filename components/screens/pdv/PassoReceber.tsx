// ============================================================
// O passo "Receber" do Caixa no computador (31/12/2026). Ocupa o lugar da
// busca e da grade; o carrinho continua à direita. As teclas e as regras estão
// em hooks/useReceber: aqui só se mostra e se clica.
// ============================================================
import { forwardRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Colors, Glass, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { CSS_DO_MOVIMENTO, marca } from "@/components/painel-vidro/movimento";
import { TEXTOS_DO_RECEBER as T } from "@/utils/receberNoCaixa";
import type { FormaDoPasso } from "@/hooks/useReceber";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { TEXTOS_DA_BARRA } from "./textosDosAtalhos";
import { fmtCurrency } from "./types";

const WEB = Platform.OS === "web";

type Props = {
  total: number;
  formas: FormaDoPasso[];
  escolhida: string | null;
  /** Quantas vezes o Enter veio sem forma: a cada uma o brilho acende de novo. */
  chamada: number;
  ocupado: boolean;
  onEscolher: (k: string) => void;
  onVoltar: () => void;
};

export const PassoReceber = forwardRef<View, Props>(function PassoReceber({ total, formas, escolhida, chamada, ocupado, onEscolher, onVoltar }, ref) {
  const forma = formas.find((f) => f.key === escolhida) || null;
  const recado = forma ? T.escolhido(forma.label) : chamada > 0 ? T.escolha(formas.length) : T.aperte;
  const vivo = WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" as const };
  return (
    <>
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
      <View
        ref={ref}
        testID="pdv-receber"
        style={s.caixa}
        {...(WEB ? ({ tabIndex: -1, role: "group", "aria-label": T.receber + " " + fmtCurrency(total) + ". " + T.pergunta } as any) : null)}
      >
        <Text style={s.rotulo} testID="pdv-receber-total">{T.receber + " " + fmtCurrency(total)}</Text>
        <Text style={s.titulo}>{T.pergunta}</Text>
        <View style={[s.formas, WEB && ({ gridTemplateColumns: "repeat(" + formas.length + ", minmax(0, 1fr))" } as any), formas.length > 4 && s.formasCinco]}>
          {formas.map((f, i) => {
            const on = f.key === escolhida;
            return (
              <Pressable
                key={f.key}
                testID={"receber-forma-" + f.key}
                onPress={() => { if (!ocupado) onEscolher(f.key); }}
                accessibilityRole="button"
                accessibilityLabel={f.label}
                {...(WEB ? ({ "aria-pressed": on, className: "caixa-chip" } as any) : { accessibilityState: { selected: on } })}
                style={[s.forma, on && s.formaOn, WEB && on ? ({ boxShadow: "0 0 18px rgba(124,58,237,0.38)" } as any) : null]}
              >
                {/* Enter sem forma: o contorno acende e apaga, uma vez por aperto. */}
                {chamada > 0 && !forma ? <View key={chamada} {...marca("brilho")} pointerEvents="none" style={s.brilho} testID="receber-brilho" /> : null}
                <Text style={[s.numero, on && s.numeroOn]} aria-hidden>{String(i + 1)}</Text>
                <Icon name={f.icon as any} size={18} color={on ? (IS_DARK_MODE ? "#fff" : Colors.violet) : Colors.ink2} />
                <Text style={[s.nome, formas.length > 4 && s.nomeCinco]} numberOfLines={1}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={s.pe}>
          <Text {...vivo} style={[s.recado, (forma || chamada > 0) && s.recadoForte]} testID="pdv-receber-recado">{recado}</Text>
          <Pressable onPress={onVoltar} disabled={ocupado} testID="pdv-receber-voltar" accessibilityRole="button" accessibilityLabel={TEXTOS_DA_BARRA.voltarAVenda} style={s.voltar}>
            <EtiquetaDeTecla campo="limparBusca" />
            <Text style={s.voltarTxt}>{TEXTOS_DA_BARRA.voltarAVenda}</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
});

const s = StyleSheet.create({
  caixa: {
    backgroundColor: WEB ? Glass.card : Colors.bg3, borderWidth: 1, borderColor: Colors.border2, borderRadius: 16,
    padding: 18, marginBottom: 14, ...(WEB ? { outlineStyle: "none" } : {}),
  } as any,
  rotulo: { fontSize: 14, color: Colors.ink2, fontWeight: "600" },
  titulo: { fontSize: 21, color: Colors.ink, fontWeight: "700", letterSpacing: -0.3, marginTop: 2, marginBottom: 14 },
  formas: (WEB
    ? { display: "grid", gap: 10 }
    : { flexDirection: "row", flexWrap: "wrap", gap: 10 }) as any,
  // Com o Crediário são cinco: em 1024 o nome só cabe inteiro com menos folga.
  formasCinco: { gap: 6 },
  nomeCinco: { fontSize: 13, letterSpacing: -0.2 },
  forma: {
    minHeight: 104, alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 2, borderRadius: 14,
    borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.bg3,
  },
  formaOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  numero: {
    fontSize: 17, lineHeight: 24, fontWeight: "700", color: Colors.ink, paddingHorizontal: 11, borderRadius: 7, overflow: "hidden",
    borderWidth: 1, borderBottomWidth: 2, borderColor: IS_DARK_MODE ? "rgba(255,255,255,0.18)" : "rgba(109,40,217,0.28)",
    backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.09)" : "rgba(109,40,217,0.08)",
  },
  numeroOn: { backgroundColor: Colors.violet, borderColor: Colors.violet, color: "#fff" },
  nome: { fontSize: 14, fontWeight: "600", color: Colors.ink },
  brilho: {
    position: "absolute", top: -2, right: -2, bottom: -2, left: -2, borderRadius: 14, opacity: 0,
    ...(WEB ? { boxShadow: "0 0 0 1.5px " + Colors.violet + ", 0 0 22px rgba(124,58,237,0.5)", animation: "pv-apaga 1.1s ease-out 1" } : {}),
  } as any,
  pe: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 16, rowGap: 8, marginTop: 14 },
  recado: { fontSize: 14, color: Colors.ink2, flexGrow: 1, flexShrink: 1 },
  recadoForte: { color: Colors.ink, fontWeight: "600" },
  voltar: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  voltarTxt: { fontSize: 13, color: Colors.violet3, fontWeight: "600" },
});

export default PassoReceber;
