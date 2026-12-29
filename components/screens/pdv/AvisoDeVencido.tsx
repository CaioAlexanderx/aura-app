// ============================================================
// AURA. — Caixa · "Produto vencido" (perfumaria, fase 1, 18/12/2026)
//
// Mesmo desenho do AvisoDeReserva: WebPortal no web, role="dialog",
// Esc = "Não vender". Aberto, o leitor do Caixa fica desligado
// (scannerListening) e o Enter do bipe é segurado (seguraEnterDesligado),
// então um bipe não aperta "A embalagem está no prazo" sem querer.
// Textos do parecer fiscal da Célia (18/12): "Só avisar" = "Confira a
// validade" + "A embalagem está no prazo" / "Não vender"; "Não deixar
// vender" = "Produto vencido" + "Entendi", sem opção de vender.
// ============================================================
import { useEffect } from "react";
import { View, Text, Pressable, StyleSheet, Platform, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";
import { TEXTOS_DO_VENCIDO as T, type AvisoDeVencidoDados } from "@/utils/vencidoNoCaixa";

export function AvisoDeVencido({ aviso, onNaoVender, onVender }: {
  aviso: AvisoDeVencidoDados | null;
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

  // No celular os botões ficam um embaixo do outro, na largura do cartão.
  const estreita = useWindowDimensions().width < 600;

  if (!aviso) return null;
  const trava = aviso.modo === "trava";
  const titulo = trava ? T.tituloTrava : T.tituloAvisa;
  const dialogo = Platform.OS === "web" ? ({ role: "dialog", "aria-modal": true, "aria-label": titulo } as any) : {};
  const acoes = (
    <View style={estreita ? s.acoesEmPe : s.acoes} testID="aviso-vencido-acoes">
      {trava ? (
        <Pressable onPress={onNaoVender} style={[s.btn, s.btnPri]} testID="aviso-vencido-entendi" accessibilityRole="button">
          <Text style={s.btnPriTxt}>{T.entendi}</Text>
        </Pressable>
      ) : (
        <>
          <Pressable onPress={onNaoVender} style={[s.btn, s.btnSec]} testID="aviso-vencido-nao" accessibilityRole="button">
            <Text style={s.btnSecTxt}>{T.naoVender}</Text>
          </Pressable>
          <Pressable onPress={onVender} style={[s.btn, s.btnPri]} testID="aviso-vencido-no-prazo" accessibilityRole="button">
            <Text style={s.btnPriTxt}>{T.noPrazo}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
  const conteudo = (
    <View style={s.fundo} testID="aviso-vencido">
      <Pressable style={StyleSheet.absoluteFill} onPress={onNaoVender} accessibilityLabel={T.naoVender} />
      <View style={s.caixa} {...dialogo} accessibilityRole="alert">
        <Icon name="alert" size={16} color={Colors.red} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.nome} numberOfLines={2}>{aviso.nome}</Text>
          <Text style={s.tit} testID="aviso-vencido-titulo">{titulo}</Text>
          <Text style={s.txt} testID="aviso-vencido-texto">
            {trava ? T.trava(aviso.lote, aviso.validade) : T.avisa(aviso.lote, aviso.validade)}
          </Text>
          {!estreita && acoes}
        </View>
        {estreita && acoes}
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
    width: "100%", maxWidth: 520, flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-start",
    padding: 14, borderRadius: 12, backgroundColor: Colors.bg3,
    borderWidth: 1, borderColor: Colors.red,
  },
  nome: { fontSize: 12, color: Colors.ink3, fontWeight: "600", marginBottom: 2 },
  txt: { fontSize: 13, color: Colors.ink, lineHeight: 19 },
  tit: { fontSize: 14, color: Colors.ink, fontWeight: "700", marginBottom: 2 },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  acoesEmPe: { width: "100%", gap: 8 },
  btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  btnSec: { backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(120,100,240,0.36)" },
  btnSecTxt: { fontSize: 13.5, color: Colors.ink, fontWeight: "500" },
  btnPri: { backgroundColor: Colors.violet },
  btnPriTxt: { fontSize: 13.5, color: "#fff", fontWeight: "700" },
});

export default AvisoDeVencido;
