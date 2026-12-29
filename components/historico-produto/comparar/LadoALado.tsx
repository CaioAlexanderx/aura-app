// "Lado a lado com outro produto": a frase, a tabela e as barras gêmeas.
import { useState } from "react";
import { Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LinkDeRota } from "@/components/screens/configuracoes/casca/cfgUi";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { numero } from "@/components/painel-vidro/pecas";
import { Skeleton } from "@/components/Skeleton";
import type { AlvoDoHistorico } from "@/services/historicoProdutoApi";
import { SEM_QUEBRA, mini, sub } from "../pecas";
import type { Par, ProdutoCurto } from "./tipos";
import type { Mascara } from "./regras";
import { atalhos, barrasDoPar, fraseDoPar, linhasDoPar, mesmaMedida } from "./regrasDoPar";
import { useLadoALado } from "./useComparar";
import { BuscarOutro } from "./BuscarOutro";
import { Faixa, NaoAbriu, Subtitulo, apagado, web } from "./pecasDoComparar";

const DIREITA: any = { flex: 1, minWidth: 0, textAlign: "right" };

function Celula({ texto, melhor, apagada }: { texto: string; melhor: boolean; apagada?: boolean }) {
  return (
    <View {...web({ role: "cell" })} accessibilityLabel={melhor ? texto + ", melhor nesta linha" : undefined} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
      <Text style={[numero(14, 18), { flexShrink: 1, textAlign: "right" }, web({ whiteSpace: "normal" }), apagada ? { color: C.ink2 } : null]}>
        {/* Dentro do texto: quando ele quebra em duas linhas, o ponto fica junto da primeira palavra. */}
        {melhor ? <View {...web({ "aria-hidden": true })} testID="comparar-ponto" style={[{ width: 6, height: 6, marginRight: 6, borderRadius: 3, backgroundColor: C.acc2 }, web({ verticalAlign: "middle" })]} /> : null}
        {texto}
      </Text>
    </View>
  );
}

function Tabela({ par, m }: { par: Par; m: Mascara }) {
  const linha = { flexDirection: "row" as const, gap: 10, borderBottomWidth: 1 };
  return (
    <View>
      <View {...web({ role: "table" })} accessibilityLabel="Lado a lado" testID="comparar-tabela">
        <View {...web({ role: "row" })} style={[linha, { paddingBottom: 8, borderBottomColor: C.line2 }]}>
          <View {...web({ role: "cell" })} style={{ flex: 1.1, minWidth: 0 }} />
          <Text {...web({ role: "columnheader" })} style={tx(14, C.ink, "800", { lineHeight: 18, ...DIREITA })}>Este produto</Text>
          <Text {...web({ role: "columnheader" })} style={tx(14, C.ink2, "800", { lineHeight: 18, ...DIREITA })}>{par.outro.nome}</Text>
        </View>
        {linhasDoPar(par, m).map((l) => (
          <View key={l.rotulo} {...web({ role: "row" })} style={[linha, { paddingVertical: 9, borderBottomColor: C.line }]}>
            <Text {...web({ role: "rowheader" })} style={[sub(), { flex: 1.1, minWidth: 0 }]}>{l.rotulo}</Text>
            <Celula texto={l.este} melhor={l.melhor === "este"} />
            <Celula texto={l.outro} melhor={l.melhor === "outro"} apagada />
          </View>
        ))}
      </View>
      <Text style={[mini(), { paddingTop: 8 }]}>O ponto marca quem foi melhor em cada linha.</Text>
    </View>
  );
}

function Legenda({ cor, opacidade = 1, children }: { cor: string; opacidade?: number; children: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
      <View {...web({ "aria-hidden": true })} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: cor, opacity: opacidade }} />
      <Text style={mini(C.ink3, "400", { flexShrink: 1 })}>{children}</Text>
    </View>
  );
}

function BarrasGemeas({ par }: { par: Par }) {
  const { titulo, aria, barras } = barrasDoPar(par);
  if (!barras.length) return null;
  const larga = barras.length > 8 ? 7 : 14;
  // Muitos meses: as barras encolhem para caber, sem rolar.
  const muitas = barras.length > 14;
  const barra = (altura: number, cor: string, opacidade: number) => (
    <View style={{ flexGrow: 0, flexShrink: 1, flexBasis: larga, minWidth: 1, height: altura, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: cor, opacity: opacidade }} />
  );
  return (
    <>
      <Text style={mini(C.ink3, "600")}>{titulo}</Text>
      <View testID="comparar-barras" accessibilityRole="image" accessibilityLabel={aria} style={{ flexDirection: "row", alignItems: "flex-end", gap: muitas ? 2 : 4 }}>
        {barras.map((b, i) => (
          <View key={i} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 5 }}>
            <View style={{ width: "100%", height: 88, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: muitas ? 1 : 3 }}>
              {barra(b.este, C.acc2, b.vazioEste ? 0.3 : 1)}
              {barra(b.outro, C.ink3, b.vazioOutro ? 0.25 : 0.75)}
            </View>
            <Text style={mini(C.ink3, "400", { height: 14, fontSize: 10.5, lineHeight: 14, ...SEM_QUEBRA })}>{b.rotulo || " "}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4, columnGap: 16 }}>
        <Legenda cor={C.acc2}>Este produto</Legenda>
        <Legenda cor={C.ink3} opacidade={0.75}>{par.outro.nome}</Legenda>
      </View>
    </>
  );
}

const focar = (testID: string) => {
  if (typeof document !== "undefined") setTimeout(() => { (document.querySelector('[data-testid="' + testID + '"]') as HTMLElement | null)?.focus?.(); }, 0);
};

export function LadoALado({ alvo, vizinhos, outro, onEscolher, rotaDe, m, celular }: {
  alvo: AlvoDoHistorico; vizinhos: ProdutoCurto[]; outro: ProdutoCurto | null; onEscolher: (p: ProdutoCurto) => void;
  rotaDe: (p: { id: string; loja: string | null }) => string; m: Mascara; celular: boolean;
}) {
  const [buscando, setBuscando] = useState(false);
  const lado = useLadoALado(alvo, outro ? outro.id : null);
  const par = lado.data;
  function escolher(p: ProdutoCurto) { setBuscando(false); onEscolher(p); focar("comparar-com-" + p.id); }
  function cancelar() { setBuscando(false); focar("comparar-buscar"); }
  return (
    <View testID="comparar-lado" style={{ gap: celular ? 12 : 14 }}>
      <View style={{ marginBottom: -4 }}><Subtitulo celular={celular}>Lado a lado com outro produto</Subtitulo></View>
      <Faixa rotulo="Escolher o outro produto" celular={celular}>
        {atalhos(vizinhos, outro).map((v) => (
          <Pilula key={v.id} on={v.id === outro?.id} onPress={() => escolher(v)} testID={"comparar-com-" + v.id} extra={web({ "aria-pressed": v.id === outro?.id })}>{v.nome}</Pilula>
        ))}
        <Pilula onPress={() => setBuscando(!buscando)} testID="comparar-buscar" extra={web({ "aria-expanded": buscando })}>Buscar outro</Pilula>
      </Faixa>
      {buscando ? <BuscarOutro alvo={alvo} onEscolher={escolher} onCancelar={cancelar} /> : null}
      {lado.isError ? <NaoAbriu onTentar={() => lado.refetch()} testID="comparar-lado-erro" /> : null}
      {outro && !par && !lado.isError ? <Skeleton width="100%" height={260} /> : null}
      {par ? (
        <View style={[{ gap: celular ? 12 : 14 }, apagado(lado.isPlaceholderData)]}>
          <Text testID="comparar-frase" accessibilityLiveRegion="polite" style={tx(14, C.ink, "600", { lineHeight: 21 })}>{fraseDoPar(par)}</Text>
          <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", rowGap: 24, columnGap: 40, alignItems: "flex-start" }}>
            <View style={celular ? null : { flexGrow: 1.3, flexShrink: 1, flexBasis: 440, minWidth: 0 }}><Tabela par={par} m={m} /></View>
            <View style={celular ? { gap: 12, paddingTop: 6 } : { flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0, gap: 14, paddingTop: 2 }}>
              {mesmaMedida(par) ? <BarrasGemeas par={par} /> : null}
              <LinkDeRota href={rotaDe(par.outro)} testID="comparar-abrir-outro" estiloWeb={{ display: "inline-flex", alignSelf: "flex-start", maxWidth: "100%" }} style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={tx(13.5, Colors.violet3, "600")}>{"Abrir o histórico de " + par.outro.nome}</Text>
              </LinkDeRota>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
