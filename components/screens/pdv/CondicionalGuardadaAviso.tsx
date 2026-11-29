// ============================================================
// AURA. — Caixa · aviso "Condicional C-XXXX guardada" (29/11/2026)
//
// Canvas "Condicional no Caixa" (Nina), momento 3: depois de guardar pelo
// Opções › Condicional o carrinho esvazia e aparece, no alto, "Condicional
// C-0033 guardada para Marina. Nada foi cobrado.", com "Imprimir
// comprovante" e "Ver a condicional" (leva ao detalhe em Vendas ›
// Condicionais). Fecha no X ou sozinho depois de um tempo.
// ============================================================
import { useEffect } from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";
import { toast } from "@/components/Toast";
import { imprimirComprovanteDaCondicional } from "@/services/imprimirCondicional";
import { rotaDeVoltaDaCondicional } from "@/utils/condicionalNoCaixa";
import { pedirParaAbrirCondicional } from "@/utils/condicionalParaAbrir";
import { primeiroNome } from "./pedido/corpoDoPedido";
import { dataCurtaComPonto } from "@/components/screens/vendas/condicionais/regrasDasCondicionais";

export const TEXTOS_DA_CONDICIONAL_GUARDADA = {
  titulo: (numero: string, cliente: string | null) =>
    `Condicional ${numero} guardada${cliente ? " para " + (primeiroNome(cliente) || cliente) : ""}.`,
  /** "Nada foi cobrado. As 2 peças estão com ela até qua., 02/12." (contagem e data reais). */
  sub: (pecas: number, ate: string | null) =>
    "Nada foi cobrado. " + (pecas === 1 ? "A peça está" : `As ${pecas} peças estão`) + " com ela" + (ate ? " até " + ate : "") + ".",
  imprimir: "Imprimir comprovante",
  ver: "Ver a condicional",
  fechar: "Fechar",
  erroAoImprimir: "Não deu para imprimir agora. Tente de novo pela condicional.",
} as const;
const T = TEXTOS_DA_CONDICIONAL_GUARDADA;

type Props = {
  guardada: { id: string; numero: string; cliente: string | null; companyId: string; pecas: number; due: string | null };
  onFechar: () => void;
  /** Para os testes: quanto tempo até fechar sozinho (ms). 0 = não fecha sozinho. */
  fechaEmMs?: number;
};

export function CondicionalGuardadaAviso({ guardada, onFechar, fechaEmMs = 15000 }: Props) {
  useEffect(() => {
    if (!fechaEmMs) return;
    const t = setTimeout(onFechar, fechaEmMs);
    return () => clearTimeout(t);
  }, [guardada.id, fechaEmMs]);

  function imprimir() {
    // Direto do clique, antes de qualquer await (a janela da impressão precisa abrir aqui).
    imprimirComprovanteDaCondicional(guardada.companyId, guardada.id, "bobina").then((r: any) => {
      if (r && r.ok === false && r.error) toast.error(r.error);
    }).catch(() => toast.error(T.erroAoImprimir));
  }
  function ver() {
    // O link leva o id na URL e, por garantia, deixa o recado em memória: a aba Condicionais consome ao montar
    // (Vendas ainda não montada) e abre a gaveta da condicional recém-guardada, não a lista.
    pedirParaAbrirCondicional(guardada.id, guardada.companyId);
    onFechar();
    router.push(rotaDeVoltaDaCondicional(guardada.id, guardada.companyId) as any);
  }

  const conteudo = (
    <View style={s.overlay} pointerEvents="box-none" testID="condicional-guardada">
      <View style={s.cartao} accessibilityRole="alert" {...(Platform.OS === "web" ? ({ role: "status" } as any) : {})}>
        <View style={s.topo}>
          <Text style={s.titulo} testID="condicional-guardada-titulo">{T.titulo(guardada.numero, guardada.cliente)}</Text>
          <Pressable onPress={onFechar} style={s.fechar} accessibilityLabel={T.fechar} accessibilityRole="button" testID="condicional-guardada-fechar">
            <Icon name="x" size={14} color={Colors.ink3} />
          </Pressable>
        </View>
        <Text style={s.sub} testID="condicional-guardada-sub">{T.sub(guardada.pecas, guardada.due ? dataCurtaComPonto(guardada.due) : null)}</Text>
        <View style={s.acoes}>
          <Pressable onPress={imprimir} style={s.link} accessibilityRole="button" testID="condicional-guardada-imprimir">
            <Icon name="printer" size={14} color={Colors.violet3} />
            <Text style={s.linkTxt}>{T.imprimir}</Text>
          </Pressable>
          <Pressable onPress={ver} style={s.link} accessibilityRole="button" testID="condicional-guardada-ver">
            <Text style={s.linkTxt}>{T.ver}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
  return Platform.OS === "web" ? <WebPortal active>{conteudo}</WebPortal> : conteudo;
}

const s = StyleSheet.create({
  overlay: { position: "absolute" as any, top: 16, right: 16, left: 16, alignItems: "flex-end", zIndex: 130 },
  cartao: {
    width: "100%", maxWidth: 420, borderRadius: 16, padding: 14, gap: 6,
    backgroundColor: Colors.bg3, borderWidth: 1, borderColor: "rgba(110,231,183,0.4)",
    shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: 12 },
  },
  topo: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  titulo: { flex: 1, fontSize: 15, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 13, lineHeight: 19, color: Colors.ink2 },
  fechar: { width: 44, height: 44, marginTop: -10, marginRight: -10, alignItems: "center", justifyContent: "center" },
  acoes: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, marginTop: 2 },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  linkTxt: { fontSize: 13.5, fontWeight: "700", color: Colors.violet3 },
});

export default CondicionalGuardadaAviso;
