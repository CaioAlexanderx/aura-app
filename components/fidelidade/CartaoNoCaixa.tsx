// ============================================================
// AURA. — O cartão fidelidade no Caixa (31/12/2026)
//
// Uma linha, com cliente na venda e na tela da venda registrada. A consulta sai
// à parte: enquanto não chega, falha ou falta internet, nada aparece e a venda
// segue. O prêmio não mexe no total.
// ============================================================
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { CSS_DO_MOVIMENTO, Feixe, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { Traco } from "@/components/painel-vidro/pecas";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { primeiroNome } from "@/components/reservas/textos";
import { useCartaoDoCliente } from "@/hooks/useFidelidade";
import { TEXTOS_DA_FIDELIDADE as T, fraseDoCartao } from "@/utils/fidelidade";
import { EntregarOMimo } from "./EntregarOMimo";
import { PRESENTE } from "./pecas";

export function CartaoNoCaixa({ loja, cliente, nome, venda, onJanela }: {
  loja: string; cliente: string; nome: string | null | undefined;
  /** A venda que acabou de ser registrada: a conta é lida de novo, já com ela. */
  venda?: string;
  /** A confirmação abriu ou fechou: aberta, segura o leitor e os atalhos do Caixa. */
  onJanela: (aberta: boolean) => void;
}) {
  const dados = useCartaoDoCliente(loja, cliente, venda);
  const [confirmar, setConfirmar] = useState(false);
  // Some a linha (caiu a internet, o cartão mudou), some a janela.
  const aberta = confirmar && !!dados?.cartao.completou;
  useEffect(() => { onJanela(aberta); return () => onJanela(false); }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dados) return null;
  const quem = primeiroNome(nome || "");
  const frase = fraseDoCartao(quem, dados.cartao);
  if (!dados.cartao.completou) {
    return (
      <View testID="cartao-no-caixa" style={[s.linha, venda ? { alignSelf: "stretch" } : null]}>
        <Traco d={PRESENTE} tam={14} cor={Colors.violet3} />
        <Text style={s.txt}>{frase}</Text>
      </View>
    );
  }
  return (
    <>
      <View testID="cartao-no-caixa" {...marca("luz")} style={[estiloDaLuz, s.completo, venda ? { alignSelf: "stretch" } : null]}>
        {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
        <Feixe raio={16} />
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <View style={{ marginTop: 2 }}><Traco d={PRESENTE} tam={16} cor={Colors.violet3} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={s.titulo}>{frase}</Text>
            <Text testID="cartao-premio" style={s.premio}>{dados.premio}</Text>
          </View>
        </View>
        <Pressable onPress={() => setConfirmar(true)} accessibilityRole="button" testID="entregar-mimo" style={s.botao}>
          <Text style={s.botaoTxt}>{T.entregar}</Text>
        </Pressable>
      </View>
      {aberta ? <EntregarOMimo loja={loja} cliente={cliente} venda={venda} nome={quem} premio={dados.premio || ""} onFechar={() => setConfirmar(false)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 4, marginBottom: 10 },
  txt: { flex: 1, minWidth: 0, fontSize: 13, color: Colors.ink2, lineHeight: 18 },
  completo: { position: "relative", padding: 12, gap: 10, marginBottom: 12 },
  titulo: { fontSize: 14, fontWeight: "700", color: Colors.ink, lineHeight: 20 },
  premio: { fontSize: 13, color: Colors.ink2, lineHeight: 18, ...(WEB ? ({ overflowWrap: "anywhere" } as any) : {}) },
  botao: { minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.violetD },
  botaoTxt: { fontSize: 14, fontWeight: "700", color: Colors.violet3 },
});
