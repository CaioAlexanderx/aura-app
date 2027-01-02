// Caixa novo: a venda registrada, na mesma tela. Só o arranjo: a conta, a nota, a
// impressão e cada bloco vêm prontos de SaleComplete, os mesmos da tela de antes.
// O comum fica à vista; o que é de caso rola dentro da placa, e "Nova venda" fica fixa.
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { C, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM, cartaoPrincipal, type Tom } from "@/components/painel-vidro/tons";
import { Cantos } from "@/components/casca/pecas";
import { TEXTOS_DO_CAIXA_NOVO as T, ehCelularNoCaixa, medidasDoCaixaNovo } from "@/utils/caixaNovo";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { TEXTOS_DA_TELA_FINAL as TF } from "../textosDaTelaFinal";
import { DesenhoDoConvite } from "@/components/nfe55/ConviteNotaFiscal";
import { ConviteDaNota } from "./ConviteDaNota";
import { BotaoCheio, Selo } from "./pecas";
import { peca, semQuebra, v, vidro } from "./visual";

export type LinhaDaConta = { rotulo: string; valor: string; testID?: string; riscado?: boolean; bom?: boolean };
export type PropsDaPlaca = {
  numero: { rotulo: string; valor: string; temNumero: boolean; copiar: () => void };
  total: string;
  selos: { tom: Tom; texto: string; testID?: string; label?: string }[];
  /** Subtotal, cupom, desconto, frete, entrega, comprador, quem vendeu. */
  linhas: LinhaDaConta[];
  /** O que vem antes dos botões: sem internet, vale-presente e papel de entrega. */
  antes: ReactNode;
  nota: ReactNode;
  /** null = a venda ainda não tem cupom (sem internet). */
  imprimir: { texto: string; fazer: () => void; largo: boolean } | null;
  /** O que é de caso, embaixo dos botões. */
  depois: ReactNode;
  recado: string;
  onNovaVenda: () => void;
};

/** Cresce até caber numa linha da placa. */
export const corpoDoValor = (texto: string, baixo: boolean, celular = false) => celular ? (texto.length <= 9 ? 50 : texto.length <= 12 ? 42 : texto.length <= 14 ? 36 : 29) : Math.min(baixo ? 48 : 60, texto.length <= 9 ? 60 : texto.length <= 11 ? 52 : texto.length <= 12 ? 46 : texto.length <= 14 ? 40 : 32);

const sobe = (atraso: number): any => (WEB ? { animationDelay: atraso + "s" } : null);

/** Com a placa rolando, a barra de rolagem ocupa um pedaço da largura: o pé perde o mesmo, e "Nova venda" termina onde os outros botões terminam. */
function useMesmaLargura(rola: RefObject<any>, pe: RefObject<any>, lados: number) {
  useEffect(() => {
    const el = rola.current, baixo = pe.current;
    if (!WEB || !el?.firstElementChild || !baixo?.style || typeof ResizeObserver === "undefined") return;
    // O navegador avisa com a conta já feita: ler a largura aqui não custa nada.
    const o = new ResizeObserver(() => { baixo.style.paddingRight = lados + Math.max(0, el.offsetWidth - el.clientWidth) + "px"; });
    o.observe(el);
    o.observe(el.firstElementChild);
    return () => o.disconnect();
  }, [rola, pe, lados]);
}

export function Placa(p: PropsDaPlaca) {
  const { width, height } = useWindowDimensions();
  const { estreito, baixo } = medidasDoCaixaNovo(width, height);
  const celular = ehCelularNoCaixa(width);
  const lados = celular ? 20 : baixo ? 26 : 32;
  const corpo = corpoDoValor(p.total, baixo, celular);
  const rola = useRef<any>(null), pe = useRef<any>(null);
  useMesmaLargura(rola, pe, lados);
  return (
    <View {...peca("quadro")} style={{ position: "relative", width: "100%", maxWidth: 440, maxHeight: "100%", minHeight: 0, flexShrink: 1, padding: baixo ? 10 : 14 }}>
      {WEB ? <Cantos /> : null}
      <View testID="venda-placa" {...peca("placa")} {...(WEB ? ({ role: "region", "aria-label": T.registrada } as any) : null)} style={[cartaoPrincipal(28), { flexShrink: 1, minHeight: 0, overflow: "hidden" }]}>
        <ScrollView ref={rola} {...peca("rola acaba")} testID="venda-placa-rola" style={{ flexGrow: 0, flexShrink: 1, minHeight: 0 }} contentContainerStyle={{ paddingTop: baixo ? 20 : 30, paddingHorizontal: lados, paddingBottom: 14 }}>
          <Pressable onPress={p.numero.copiar} testID="venda-numero" accessibilityRole="button" accessibilityLabel={p.numero.rotulo + ": " + p.numero.valor + ". Copiar o código completo"} {...peca("fim")} style={{ alignSelf: "flex-start", minHeight: 24, justifyContent: "center" }}>
            <Text style={{ fontFamily: MONO, fontSize: 13, lineHeight: 20, color: C.ink3, letterSpacing: 0.3 } as any}>{p.numero.temNumero ? T.vendaNumero(p.numero.valor.replace(/^N/, "n")) : p.numero.rotulo + " " + p.numero.valor}</Text>
          </Pressable>
          <Text {...peca("fim")} {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : null)} style={[tx(baixo ? 24 : 30, C.ink, "800", { letterSpacing: baixo ? -0.9 : -1.15, lineHeight: baixo ? 30 : 36 }), { marginTop: baixo ? 0 : 4 }, sobe(0.05)]}>{T.registrada}<Text style={{ color: C.acc2 }}>.</Text></Text>
          <Text testID="venda-total" numberOfLines={1} {...peca("valor", "total")} style={[tx(corpo, C.ink, "800", { letterSpacing: -0.045 * corpo, lineHeight: Math.round(corpo * 1.12), ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : null) }), { alignSelf: "flex-start", marginTop: baixo ? 6 : 14, marginBottom: baixo ? 8 : 12 }]}>{p.total}</Text>
          <View {...peca("fim")} style={[{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: p.linhas.length ? 12 : baixo ? 16 : 24 }, sobe(0.12)]} testID="venda-selos">
            {p.selos.map((x, i) => <Selo key={i} tom={x.tom} texto={x.texto} testID={x.testID} label={x.label} />)}
          </View>
          {p.linhas.length ? (
            <View {...peca("fim")} testID="venda-conta" style={[{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, marginBottom: baixo ? 14 : 18 }, sobe(0.15)]}>
              {p.linhas.map((l, i) => (
                <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 4 }}>
                  <Text style={tx(13.5, C.ink3, "400", semQuebra)}>{l.rotulo}</Text>
                  <Text testID={l.testID} numberOfLines={2} style={[tx(13.5, l.riscado ? C.ink3 : l.bom ? TOM.bom.texto : C.ink, l.riscado ? "400" : "600"), { flexShrink: 1, textAlign: "right" }, l.riscado ? { textDecorationLine: "line-through" } : null]}>{l.valor}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <View {...peca("fim blocos")} style={sobe(0.18)}>{p.antes}</View>
          <View {...peca("fim dois")} style={[WEB ? ({ display: "grid", gridTemplateColumns: celular ? "minmax(0,1.06fr) minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1.22fr)", gap: 10 } as any) : { gap: 10 }, sobe(0.18)]}>
            <View {...peca("nota")}><DesenhoDoConvite.Provider value={ConviteDaNota}>{p.nota}</DesenhoDoConvite.Provider></View>
            {p.imprimir ? (
              <Pressable onPress={p.imprimir.fazer} testID="venda-imprimir" accessibilityRole="button" {...peca(p.imprimir.largo ? "aperta larga" : "aperta")}
                style={{ minHeight: 48, paddingHorizontal: 6, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, ...vidro, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 } as any}>
                <Text style={tx(13.5, C.ink, "600", semQuebra)} numberOfLines={1}>{p.imprimir.texto}</Text>
                <EtiquetaDeTecla acao="imprimir" style={v.tecla as any} />
              </Pressable>
            ) : null}
          </View>
          <View {...peca("fim blocos")} style={sobe(0.24)}>{p.depois}</View>
        </ScrollView>
        <View ref={pe} {...peca("fim")} style={[{ flexShrink: 0, paddingTop: 6, paddingHorizontal: lados, paddingBottom: baixo ? 16 : 24 }, sobe(0.24)]}>
          <View style={{ flexDirection: "row" }}>
            <BotaoCheio testID="venda-nova" texto={TF.novaVenda} tecla="Enter" onPress={p.onNovaVenda} estreito={estreito} />
          </View>
          <View testID="venda-pode-bipar" style={{ marginTop: baixo ? 8 : 14 }}>
            <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{p.recado}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

export default Placa;
