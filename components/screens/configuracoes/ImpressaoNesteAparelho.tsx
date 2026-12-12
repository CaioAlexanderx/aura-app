// ============================================================
// AURA. — "Neste computador / Neste celular" da impressão automática
// (p-159, 17/11/2026)
//
// Aparece junto do interruptor "Imprimir o cupom ao finalizar a venda"
// quando ele está ligado. Dois botões ("Imprimir aqui" / "Neste aparelho
// não") em vez de uma chave com negação, como no mockup aprovado (p-139).
// A escolha é deste aparelho e fica no navegador (utils/impressaoAutomatica);
// não passa pelo servidor.
// ============================================================
import { useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import {
  type EscolhaDoAparelho, ehCelular, lerEscolhaDoAparelho, gravarEscolhaDoAparelho,
  textoDaEscolha, TEXTOS_DA_IMPRESSAO,
} from "@/utils/impressaoAutomatica";
import { AjudaImprimirSemJanela } from "@/components/screens/configuracoes/AjudaImprimirSemJanela";
import { TEXTOS_DA_AJUDA } from "@/components/screens/configuracoes/textosDaAjudaSemJanela";
import { EtiquetaDeAlcance } from "@/components/screens/configuracoes/casca/cfgUi";
import type { PrimitivaDeIcone } from "@/components/screens/configuracoes/casca/grupos";

const ICONE_COMPUTADOR: PrimitivaDeIcone[] = [{ t: "rect", x: 3, y: 4, w: 18, h: 12, rx: 2 }, { t: "path", d: "M8 20h8M12 16v4" }];
const ICONE_CELULAR: PrimitivaDeIcone[] = [{ t: "rect", x: 7, y: 2, w: 10, h: 20, rx: 2 }, { t: "path", d: "M11 18h2" }];

/** Cores da linha. O padrão é o de sempre; o desenho novo de Configurações passa as dele. */
export type PaletaDoAparelho = {
  ink: string; ink3: string; borda: string; fundo: string; ligadoBorda: string; ligadoFundo: string; ligadoTexto: string; link: string;
};
export const PALETA_DO_APARELHO: PaletaDoAparelho = {
  ink: Colors.ink, ink3: Colors.ink3, borda: Colors.border, fundo: Colors.bg3,
  ligadoBorda: Colors.violet, ligadoFundo: Colors.violetD, ligadoTexto: Colors.violet3, link: Colors.violet3,
};

type Props = {
  companyId: string | null | undefined;
  paleta?: Partial<PaletaDoAparelho>;
  /** Etiqueta de alcance "Vale para este computador/celular" (o desenho novo de Configurações). */
  alcance?: boolean;
  /** Injetável para teste. */
  celular?: boolean;
  /** ap-24 (12/12/2026): no app para PC. Sem a ajuda do navegador (lá não tem janela) e o texto diz onde escolher a impressora. */
  desktop?: boolean;
};

export function ImpressaoNesteAparelho({ companyId, celular, paleta, alcance, desktop }: Props) {
  const s = useMemo(() => estilosDoAparelho({ ...PALETA_DO_APARELHO, ...(paleta || {}) }), [paleta]);
  const [ehCel] = useState(() => (typeof celular === "boolean" ? celular : ehCelular()));
  const [escolha, setEscolha] = useState<EscolhaDoAparelho>(() => lerEscolhaDoAparelho(companyId, ehCel));
  const [ajuda, setAjuda] = useState(false);

  function escolher(e: EscolhaDoAparelho) {
    setEscolha(e);
    gravarEscolhaDoAparelho(companyId, e);
  }

  const opcoes: Array<{ key: EscolhaDoAparelho; rotulo: string }> = [
    { key: "imprimir", rotulo: TEXTOS_DA_IMPRESSAO.imprimirAqui },
    { key: "nao", rotulo: TEXTOS_DA_IMPRESSAO.nesteAparelhoNao },
  ];

  return (
    <View testID="impressao-neste-aparelho" style={s.box}>
      <Text style={s.label}>{ehCel ? TEXTOS_DA_IMPRESSAO.tituloCelular : desktop ? TEXTOS_DA_IMPRESSAO.tituloDesktop : TEXTOS_DA_IMPRESSAO.tituloComputador}</Text>
      {alcance ? (
        <View style={{ marginTop: 6 }}>
          <EtiquetaDeAlcance testID="impressao-aparelho-alcance" icone={ehCel ? ICONE_CELULAR : ICONE_COMPUTADOR}>{ehCel ? "Vale para este celular" : "Vale para este computador"}</EtiquetaDeAlcance>
        </View>
      ) : null}
      <View style={s.linha}>
        {opcoes.map((o) => {
          const on = o.key === escolha;
          return (
            <Pressable
              key={o.key}
              testID={"impressao-aparelho-" + o.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => { if (!on) escolher(o.key); }}
              style={[s.chip, on && s.chipOn]}
            >
              <Text style={[s.chipTxt, on && s.chipTxtOn]}>{o.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text testID="impressao-aparelho-texto" style={s.efeito}>{desktop && !ehCel && escolha === "imprimir" ? TEXTOS_DA_IMPRESSAO.computadorImprimeDesktop : textoDaEscolha(escolha, ehCel)}</Text>
      {/* p-161 (17/11/2026): só no computador que imprime. */}
      {!ehCel && !desktop && escolha === "imprimir" && (
        <Pressable testID="impressao-ajuda-sem-janela" accessibilityRole="link" onPress={() => setAjuda(true)} style={s.ajuda}>
          <Text style={s.ajudaTxt}>{TEXTOS_DA_AJUDA.link}</Text>
        </Pressable>
      )}
      {ajuda && <AjudaImprimirSemJanela visivel={ajuda} onFechar={() => setAjuda(false)} />}
    </View>
  );
}

const estilosDoAparelho = (p: PaletaDoAparelho) => StyleSheet.create({
  box:       { marginTop: 4, marginBottom: 6 },
  label:     { fontSize: 12, color: p.ink, fontWeight: "600" },
  linha:     { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip:      { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: p.borda, backgroundColor: p.fundo },
  chipOn:    { borderColor: p.ligadoBorda, backgroundColor: p.ligadoFundo },
  chipTxt:   { fontSize: 12, color: p.ink, fontWeight: "600" },
  chipTxtOn: { color: p.ligadoTexto },
  efeito:    { fontSize: 11, color: p.ink3, marginTop: 8, lineHeight: 15 },
  ajuda:     { alignSelf: "flex-start", marginTop: 6, paddingVertical: 2 },
  ajudaTxt:  { fontSize: 12, color: p.link, fontWeight: "600", textDecorationLine: "underline" },
});
