// ============================================================
// AURA. — Nova condicional · "Descartar esta condicional?" (QA rodada 2)
//
// O X (e o Cancelar do passo 1) com cliente ou peça já escolhidas não fecha
// direto: pergunta antes, com "Continuar" (volta ao que estava fazendo, é o
// botão principal) e "Descartar". Sem dado, fecha na hora.
// Web: WebPortal, por cima da própria janela (z-index maior).
// ============================================================
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { WebPortal } from "@/components/WebPortal";
import { TEXTOS_DA_NOVA as T } from "./textos";
import { e } from "./Casca";

const IS_WEB = Platform.OS === "web";

type Props = { onContinuar: () => void; onDescartar: () => void; /** Veio do Caixa: o texto diz que o carrinho segue como está. */ daCaixa?: boolean; /** Veio de uma reserva: ela continua valendo. */ daReserva?: boolean };

export function Descartar({ onContinuar, onDescartar, daCaixa, daReserva }: Props) {
  const conteudo = (
    <View style={s.overlay} testID="nova-descartar">
      <Pressable style={s.fundo} onPress={onContinuar} accessibilityLabel={T.descartarContinuar} />
      <View style={s.cartao} {...(IS_WEB ? ({ role: "alertdialog", "aria-modal": true, "aria-label": T.descartarTitulo } as any) : {})}>
        <Text style={s.titulo}>{T.descartarTitulo}</Text>
        <Text style={s.texto} testID="nova-descartar-texto">{daReserva ? T.descartarTextoReserva : daCaixa ? T.descartarTextoCaixa : T.descartarTexto}</Text>
        <View style={s.acoes}>
          <Pressable style={e.btnPri} onPress={onContinuar} accessibilityRole="button" testID="nova-descartar-continuar">
            <Text style={e.btnPriTxt}>{T.descartarContinuar}</Text>
          </Pressable>
          <Pressable style={[e.btnSec, s.btnDescartar]} onPress={onDescartar} accessibilityRole="button" testID="nova-descartar-sim">
            <Text style={[e.btnSecTxt, { color: Colors.red, fontWeight: "700" }]}>{T.descartar}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
  return IS_WEB ? <WebPortal active>{conteudo}</WebPortal> : conteudo;
}

const s = StyleSheet.create({
  overlay: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", zIndex: 120, padding: 16 },
  fundo: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)" },
  cartao: {
    width: "100%", maxWidth: 420, borderRadius: 16, padding: 20, gap: 8,
    backgroundColor: Colors.bg3, borderWidth: 1, borderColor: "rgba(124,58,237,0.3)",
  },
  titulo: { fontSize: 17, fontWeight: "700", color: Colors.ink },
  texto: { fontSize: 13.5, lineHeight: 20, color: Colors.ink2 },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  btnDescartar: { borderColor: Colors.red },
});
