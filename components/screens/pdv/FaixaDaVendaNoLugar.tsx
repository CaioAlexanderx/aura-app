// ============================================================
// AURA. — Caixa · "Lançar a venda" no lugar de uma mudança à mão (28/12/2026)
//
//   FaixaDaVendaNoLugar     no topo do Caixa, enquanto a venda é montada
//   VendaLancadaNoLugar     na tela final: "Venda nº 1341 lançada…"
//   PerguntaDaVendaComecada já havia um carrinho: pergunta antes de mexer
// ============================================================
import { useEffect, useRef, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { WebPortal } from "@/components/WebPortal";
import { TEXTOS_DA_MUDANCA as T } from "@/utils/vendaNoLugar";
import type { EstadoDaMudanca } from "@/hooks/useVendaNoLugarNoCaixa";

const web: any = Platform.OS === "web" ? { cursor: "pointer" } : null;
function Botao({ cheio, onPress, testID, travado, children }: { cheio?: boolean; onPress: () => void; testID: string; travado?: boolean; children: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} disabled={travado} accessibilityRole="button" style={[s.botao, cheio && s.botaoCheio, travado && { opacity: 0.5 }, web]}>
      <Text style={[s.botaoTxt, cheio && { color: "#fff" }]}>{children}</Text>
    </Pressable>
  );
}
function Faixa({ testID, titulo, children, botoes }: { testID: string; titulo: string; children?: ReactNode; botoes?: ReactNode }) {
  return (
    <View testID={testID} style={[s.faixa, { scrollMarginTop: 14 } as any]} {...({ role: "status", "aria-live": "polite" } as any)}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 }}>
        <Text style={s.titulo}>{titulo}</Text>
        {children}
      </View>
      {botoes ? <View style={s.acoes}>{botoes}</View> : null}
    </View>
  );
}

export function FaixaDaVendaNoLugar({ estado, nome, noCarrinho, aviso, ocupado, onDesistir, onTrocarDeLoja, onTentarDeNovo }: {
  estado: EstadoDaMudanca | null; nome: string; noCarrinho: boolean; aviso: string | null; ocupado?: boolean;
  onDesistir: () => void; onTrocarDeLoja: () => void; onTentarDeNovo: () => void;
}) {
  // No celular a rolagem da tela anterior continua valendo no Caixa: sem isto a
  // faixa abre fora da vista. De novo quando o produto entra e a tela muda de altura.
  const naTela = !!estado && estado !== "perguntando";
  useEffect(() => {
    if (!naTela || typeof document === "undefined") return;
    const t = setTimeout(() => {
      const el: any = document.querySelector("[data-testid='caixa-no-lugar']");
      if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
    }, 60);
    return () => clearTimeout(t);
  }, [naTela, estado]);
  if (!naTela) return null;
  return (
    <Faixa testID="caixa-no-lugar" titulo={estado === "carregando" ? T.carregando : T.titulo}
      botoes={<>
        {estado === "outra_loja" ? <Botao cheio testID="caixa-no-lugar-trocar" onPress={onTrocarDeLoja}>{T.trocarDeLoja}</Botao> : null}
        {estado === "erro" ? <Botao cheio testID="caixa-no-lugar-tentar" onPress={onTentarDeNovo}>{T.tentar}</Botao> : null}
        <Botao testID="caixa-no-lugar-desistir" onPress={onDesistir} travado={ocupado}>{T.desistir}</Botao>
      </>}>
      {aviso ? <Text testID="caixa-no-lugar-aviso" style={s.aviso}>{aviso}</Text>
        : estado === "pronta" ? <Text testID="caixa-no-lugar-corpo" style={s.corpo}>{noCarrinho ? T.corpo(nome) : T.semOProduto(nome)}</Text> : null}
    </Faixa>
  );
}

export function VendaLancadaNoLugar({ texto, onVoltar }: { texto: string; onVoltar: () => void }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
      <Faixa testID="venda-no-lugar-feita" titulo={texto} botoes={<Botao testID="venda-no-lugar-voltar" onPress={onVoltar}>{T.voltarAoHistorico}</Botao>} />
    </View>
  );
}

export function PerguntaDaVendaComecada({ visivel, aviso, onLancar, onContinuar }: { visivel: boolean; aviso: string | null; onLancar: () => void; onContinuar: () => void }) {
  const caixa = useRef<any>(null);
  const continuar = useRef(onContinuar);
  continuar.current = onContinuar;
  useEffect(() => {
    if (!visivel || typeof document === "undefined") return;
    const antes = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => caixa.current?.focus?.(), 0);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); continuar.current(); return; }
      if (e.key !== "Tab" || !caixa.current) return;
      // O foco fica na janela.
      const alvos = Array.from(caixa.current.querySelectorAll("[tabindex='0'],button")) as HTMLElement[];
      if (!alvos.length) return;
      const i = alvos.indexOf(document.activeElement as HTMLElement);
      const fora = e.shiftKey ? i <= 0 : i === alvos.length - 1;
      if (i < 0 || fora) { e.preventDefault(); alvos[e.shiftKey ? alvos.length - 1 : 0].focus(); }
    };
    document.addEventListener("keydown", tecla, true);
    return () => { clearTimeout(t); document.removeEventListener("keydown", tecla, true); antes?.focus?.(); };
  }, [visivel]);
  if (!visivel) return null;
  return (
    <WebPortal active>
      <View style={s.fundo}>
        <View ref={caixa} testID="caixa-no-lugar-pergunta" style={s.janela} {...({ role: "dialog", "aria-modal": true, "aria-label": T.perguntaTitulo, tabIndex: -1 } as any)}>
          <Text style={s.tituloDaJanela}>{T.perguntaTitulo}</Text>
          <Text style={[s.corpo, { fontSize: 15, lineHeight: 21 }]}>{T.perguntaCorpo}</Text>
          {aviso ? <Text testID="caixa-no-lugar-pergunta-aviso" style={s.aviso}>{aviso}</Text> : null}
          <View style={{ gap: 10, marginTop: 6 }}>
            <Botao cheio testID="caixa-no-lugar-lancar" onPress={onLancar}>{T.lancarEsta}</Botao>
            <Botao testID="caixa-no-lugar-continuar" onPress={onContinuar}>{T.continuarAOutra}</Botao>
          </View>
        </View>
      </View>
    </WebPortal>
  );
}

const s = StyleSheet.create({
  faixa: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 14, borderRadius: 16, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2 },
  titulo: { fontSize: 14, fontWeight: "700", color: Colors.ink, lineHeight: 20 },
  corpo: { fontSize: 13.5, color: Colors.ink2, marginTop: 2, lineHeight: 19 },
  aviso: { fontSize: 13.5, color: Colors.red, marginTop: 2, lineHeight: 19, fontWeight: "600" },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, flexShrink: 1, minWidth: 0, maxWidth: "100%" },
  botao: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center" },
  botaoCheio: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  botaoTxt: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  fundo: { flex: 1, width: "100%", minHeight: "100%" as any, padding: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" },
  janela: { width: "100%", maxWidth: 420, gap: 10, padding: 22, borderRadius: 22, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border2 },
  tituloDaJanela: { fontSize: 19, fontWeight: "700", color: Colors.ink },
});
