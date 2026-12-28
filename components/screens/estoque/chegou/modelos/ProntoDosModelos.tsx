// ============================================================
// AURA. — "Chegou mercadoria" · Passo 4 da nota por modelo (28/12/2026)
// ============================================================
import { ScrollView, Text, View } from "react-native";
import { TEXTOS_CHEGOU as T } from "../textosChegou";
import { TM } from "./textosModelos";
import { C, MARCA, MONO, SERIFA, t } from "./visualModelos";
import { Botao, FaixaDoFornecedor, Traco } from "./pecas";
import { brl, linhasDoPronto } from "./vistaModelos";
import type { ConferenciaPorModelo } from "./tipos";

export function ProntoDosModelos({ conf, estreito, semCusto, numero, fornecedor, guardaOJeito, aoVerNovos, aoFechar }: {
  conf: ConferenciaPorModelo; estreito: boolean; semCusto: boolean; numero: string; fornecedor: string; guardaOJeito: boolean;
  /** Ausente = não cadastrou nada novo (ou a tela que abriu não mostra). */
  aoVerNovos?: () => void;
  aoFechar: () => void;
}) {
  const linhas = linhasDoPronto(conf);
  const selo = estreito ? 56 : 60;
  const sub = TM.prontoNota(numero, fornecedor, semCusto ? null : brl(conf.resumo.totalQueEntra));
  const largo: any = { width: "100%", maxWidth: 560 };
  const h = estreito ? 48 : 44;
  const botao: any = { borderRadius: estreito ? 12 : 11, ...(estreito ? { flex: 1 } : {}) };
  return (
    <ScrollView
      {...MARCA} testID="chegou-pronto" style={{ flex: 1 }}
      contentContainerStyle={(estreito ? { paddingTop: 36, paddingHorizontal: 16, paddingBottom: 18, gap: 12, alignItems: "center" } : { paddingTop: 40, paddingHorizontal: 24, paddingBottom: 36, gap: 14, alignItems: "center" }) as any}
    >
      <View style={{ width: selo, height: selo, borderRadius: selo / 2, backgroundColor: C.greenD, alignItems: "center", justifyContent: "center" }}>
        <Traco nome="check" tam={estreito ? 26 : 28} cor={C.greenT} grosso={2.4} />
      </View>
      <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={[t(estreito ? 32 : 36, C.ink, "400", { lineHeight: estreito ? 36 : 40, letterSpacing: -0.36, textAlign: "center" }), SERIFA]}>
        {estreito ? TM.prontoTituloCelular : TM.prontoTitulo}<Text style={{ color: estreito ? C.violet3 : C.violet }}>.</Text>
      </Text>
      <Text style={[t(estreito ? 12 : 12.5, C.ink3, "400", { textAlign: "center" }), MONO]}>{sub}</Text>
      <View style={[largo, { borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.card, paddingVertical: estreito ? 4 : 6, paddingHorizontal: estreito ? 14 : 16 }]}>
        {linhas.map((l, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.cel }} testID={l.fora ? "chegou-pronto-fora" : undefined}>
            <Traco nome={l.fora ? "minus" : "check"} tam={15} cor={l.fora ? C.ink3 : C.greenT} grosso={2.6} estilo={{ marginTop: 2 }} />
            <Text style={t(13.5, C.ink, "400", { lineHeight: 19, flex: 1, minWidth: 0 })}>{l.texto}</Text>
          </View>
        ))}
      </View>
      {guardaOJeito ? <FaixaDoFornecedor texto={TM.prontoAprende(fornecedor)} estreito={estreito} estilo={largo} /> : null}
      <Text style={t(12, C.ink3, "400", { textAlign: "center" })} testID="chegou-rodape-info">{T.prontoSemDobro}</Text>
      <View style={{ flexDirection: "row", gap: estreito ? 8 : 10, flexWrap: estreito ? "nowrap" : "wrap", justifyContent: "center", paddingTop: 4, width: estreito ? "100%" : "auto" }}>
        {aoVerNovos ? <Botao texto={estreito ? T.verNovosCelular : T.verNovos} ao={aoVerNovos} altura={h} tipo="suave" estilo={{ ...botao, paddingHorizontal: 18 }} estiloTexto={{ fontSize: estreito ? 14 : 13.5 }} testID="chegou-ver-novos" /> : null}
        <Botao texto={T.fechar} ao={aoFechar} altura={h} estilo={{ ...botao, paddingHorizontal: 22, borderWidth: 0, backgroundColor: C.violet }} estiloTexto={{ color: "#fff", fontWeight: "700", fontSize: estreito ? 14 : 13.5 }} testID="chegou-fechar-pronto" />
      </View>
    </ScrollView>
  );
}
