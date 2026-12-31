// ============================================================
// AURA. — Caixa · aviso ao vender peça reservada (A4, p-63d)
//
// Mockup "Pedido separado de venda", parte 1 ("Vender a peça reservada").
// Aparece quando o toque na grade ou o bipe ia lançar uma peça que está
// separada em pedido e o carrinho passaria do que está livre. Nunca trava:
// "Vender mesmo assim" lança como sempre; "Não vender" só fecha.
// Sem campo de texto e aberto por cima do Caixa: WebPortal no web (o z-index
// do react-native-web prende overlay fixo no shell). role="dialog" +
// aria-modal: os atalhos do Caixa param enquanto ele está na tela. Esc =
// "Não vender".
// 31/12/2026: a luz violeta dos outros avisos, sem a moldura e o triângulo âmbar.
// Os dois botões ficam lado a lado também no celular: a linha deles usa a caixa
// inteira, e não a coluna que sobra ao lado do ícone.
// ============================================================
import { useEffect } from "react";
import { View, Text, Pressable, StyleSheet, Platform, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { WebPortal } from "@/components/WebPortal";
import { CSS_DO_MOVIMENTO, Feixe, marca } from "@/components/painel-vidro/movimento";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { LUZ } from "@/components/painel-vidro/tons";
import { ESCURO, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TEXTOS_DA_RESERVA as T } from "@/utils/reservaDoPedido";

const SACOLA = "M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z M3 6h18 M16 10a4 4 0 01-8 0";

export type AvisoDeReservaDados = {
  nome: string;
  estoque: number;
  reservado: number;
  /** Reserva pelo link "Quero essa" (utils/reservaPeloLink.ts): o texto dela no lugar do texto do pedido. */
  doLink?: { quem: string; estoque: string };
};

export function AvisoDeReserva({ aviso, onNaoVender, onVender }: {
  aviso: AvisoDeReservaDados | null;
  onNaoVender: () => void;
  onVender: () => void;
}) {
  useEffect(() => {
    if (!aviso || Platform.OS !== "web" || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onNaoVender();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [aviso, onNaoVender]);

  const celular = useWindowDimensions().width < 500;

  if (!aviso) return null;
  const dialogo = Platform.OS === "web" ? ({ role: "dialog", "aria-modal": true, "aria-label": aviso.doLink?.quem || T.avisoTitulo } as any) : {};
  const conteudo = (
    <View style={s.fundo} testID="aviso-reserva">
      <Pressable style={StyleSheet.absoluteFill} onPress={onNaoVender} accessibilityLabel={T.naoVender} />
      <View style={s.caixa} {...dialogo} {...marca("luz-forte")} accessibilityRole="alert">
        {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
        <Feixe raio={16} />
        <View style={s.linha}>
          <IconeNoTom d={SACOLA} tom="acao" lado={36} raio={12} tam={17} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.nome} numberOfLines={1}>{aviso.nome}</Text>
            <Text style={s.txt}>
              <Text style={s.tit}>{aviso.doLink ? aviso.doLink.quem : T.avisoTitulo}</Text>
              {aviso.doLink ? ` ${aviso.doLink.estoque}` : T.avisoTexto(aviso.estoque)}
            </Text>
          </View>
        </View>
        <View style={[s.acoes, celular ? null : s.acoesLargas]} testID="aviso-reserva-acoes">
          <Pressable onPress={onNaoVender} style={[s.btn, celular && s.btnCelular, s.btnSec]} testID="aviso-reserva-nao" accessibilityRole="button">
            <Text style={s.btnSecTxt}>{T.naoVender}</Text>
          </Pressable>
          <Pressable onPress={onVender} style={[s.btn, celular && s.btnCelular, s.btnPri]} testID="aviso-reserva-vender" accessibilityRole="button">
            <Text style={s.btnPriTxt}>{T.venderMesmoAssim}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
  return Platform.OS === "web" ? <WebPortal active>{conteudo}</WebPortal> : conteudo;
}

const s = StyleSheet.create({
  fundo: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 120,
    backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: 16,
  },
  caixa: {
    width: "100%", maxWidth: 520,
    position: "relative", padding: 16, borderRadius: 16, borderWidth: 1, borderColor: LUZ.linha,
    // Sólido: a janela flutua sobre a grade.
    backgroundColor: ESCURO ? "#1b1238" : "#ffffff",
  },
  linha: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  nome: { fontSize: 12, color: Colors.ink3, fontWeight: "600", marginBottom: 2 },
  txt: { fontSize: 13, color: Colors.ink, lineHeight: 19 },
  tit: { fontWeight: "700" },
  acoes: { flexDirection: "row", gap: 8, marginTop: 12 },
  // Na tela larga, embaixo do texto: os 36 do ícone e os 10 do respiro.
  acoesLargas: { marginLeft: 46, marginTop: 10 },
  btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  btnCelular: { flexGrow: 1, flexShrink: 1, paddingHorizontal: 10 },
  btnSec: { backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(120,100,240,0.36)" },
  btnSecTxt: { textAlign: "center", fontSize: 13.5, color: Colors.ink, fontWeight: "500" },
  btnPri: { backgroundColor: Colors.violet },
  btnPriTxt: { textAlign: "center", fontSize: 13.5, color: "#fff", fontWeight: "700" },
});

export default AvisoDeReserva;
