// Caixa novo: a barra no pé da lista. As teclas são as de hoje (pecasDaBarra); no
// fim dela, os Atalhos e o estado do leitor, do caixa e da internet.
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { pecasDaBarra, type MomentoDaBarra } from "../BarraDeTeclas";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { CODIGO_VISIVEL_MS, leitorStatusA11y, leitorStatusText } from "../ScannerStatusChip";
import { TEXTOS_DOS_ATALHOS } from "../textosDosAtalhos";
import { Selo, Tecla } from "./pecas";
import { semQuebra, v } from "./visual";

export type EstadoDoCaixa = {
  semInternet: boolean; lendo: boolean; ultimoCodigo: string | null;
  /** null = a loja não abre nem fecha caixa (ou ainda está carregando). */
  aberto: boolean | null;
  abrir: (() => void) | null;
  notaAutomatica: boolean;
};

export function textoDoEstado(e: EstadoDoCaixa, codigo: string | null): { tom: "bom" | "atenc"; texto: string } {
  if (e.semInternet) return { tom: "atenc", texto: T.semInternet };
  if (e.aberto === false) return { tom: "atenc", texto: T.caixaFechado };
  const leitor = codigo || (e.lendo ? T.lendo : leitorStatusText(false));
  return { tom: e.lendo ? "bom" : "atenc", texto: e.aberto ? leitor + " · " + T.caixaAberto : leitor };
}

function Estado({ e }: { e: EstadoDoCaixa }) {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    setCodigo(e.ultimoCodigo);
    if (!e.ultimoCodigo) return;
    const t = setTimeout(() => setCodigo(null), CODIGO_VISIVEL_MS);
    return () => clearTimeout(t);
  }, [e.ultimoCodigo]);
  const { tom, texto } = textoDoEstado(e, codigo);
  const selo = <Selo tom={tom} texto={texto} />;
  const label = texto + ". " + leitorStatusA11y(e.lendo, codigo);
  return e.abrir
    ? <Pressable onPress={e.abrir} testID="caixa-novo-estado" accessibilityRole="button" accessibilityLabel={label + ". " + (e.aberto ? T.fecharCaixa : T.abrirCaixa)} style={{ minHeight: 36, justifyContent: "center" }}>{selo}</Pressable>
    : <View testID="caixa-novo-estado" accessibilityLabel={label}>{selo}</View>;
}

export function Barra({ momento, atalhos, estado, lados }: { momento: MomentoDaBarra | null; atalhos: { aberta: boolean; alternar: () => void }; estado: EstadoDoCaixa; lados: number }) {
  const teclado = useTemTeclado();
  const pecas = teclado && momento ? pecasDaBarra(momento) : [];
  const id = momento?.tipo === "texto" ? "pdv-dica-da-busca" : momento?.tipo === "item" ? "pdv-dica-do-item" : undefined;
  return (
    <View testID="pdv-barra-de-teclas" style={{ flexShrink: 0, marginHorizontal: lados, minHeight: 54, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18, rowGap: 6 }}>
      <View testID={id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18, rowGap: 6, flexShrink: 1 }}>
        {pecas.map((p) => (
          <View key={p.texto} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            {p.teclas.map((t, i) => (t.palavra
              ? <Text key={i} style={tx(13, C.ink3)}>{t.palavra}</Text>
              : <EtiquetaDeTecla key={i} campo={t.campo} acao={t.acao} texto={t.texto} style={v.tecla as any} />))}
            <Text style={tx(13, C.ink3, "400", semQuebra)}>{p.texto}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginLeft: "auto", flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 6 } as any}>
        {teclado ? (
          <Pressable onPress={atalhos.alternar} testID="pdv-botao-atalhos" accessibilityRole="button" accessibilityLabel={TEXTOS_DOS_ATALHOS.botaoA11y} aria-expanded={atalhos.aberta}
            style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 7 }}>
            <Text style={tx(13, C.ink3, "600")}>{TEXTOS_DOS_ATALHOS.botao}</Text>
            <Tecla acao="legenda" />
          </Pressable>
        ) : null}
        {estado.notaAutomatica ? <Selo tom="neutro" texto={T.notaAutomatica} /> : null}
        <Estado e={estado} />
      </View>
    </View>
  );
}
