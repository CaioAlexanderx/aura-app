// ============================================================
// AURA. — Venda concluída: os blocos do vale-presente (22/12/2026)
//
// Mockup v3, telas 1d e 4a. A tela final não perde nada: ganha um bloco
// quando a venda vendeu um vale ("Vale-presente criado", imprimir e enviar
// pelo WhatsApp da loja) e um por vale usado (quanto saiu e o saldo que
// sobra, porque o saldo não pode depender da memória de ninguém).
// ============================================================
import { View, Text, StyleSheet, Pressable, Linking, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { fmtReais } from "@/utils/precoNoCartao";
import { TEXTOS_DO_VALE, type ValeDevolvido, type ValeUsado } from "@/utils/valePresente";
import { linkDoWhatsAppDoVale, TEXTOS_DO_VALE_DEPOIS as T, valesUsados, valesVendidos, type ValesDeUmaVenda } from "@/utils/valePresentePapel";

/** Abre o WhatsApp da loja com o texto pronto. Dentro do clique (pop-up). */
function abrirWhatsApp(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") window.open(url, "_blank", "noopener");
  else Linking.openURL(url).catch(() => {});
}

export function ValeUsadoBox({ vale }: { vale: ValeUsado }) {
  return (
    <View style={s.box} testID={"vale-usado-" + vale.codigo}>
      <Text style={s.titulo}>Vale-presente <Text style={s.codigo}>{vale.codigo}</Text></Text>
      <View style={s.linha}><Text style={s.k}>{T.usadoAgora}</Text><Text style={s.v}>{fmtReais(vale.usado)}</Text></View>
      <View style={s.linha}><Text style={s.k}>{T.saldoQueSobra}</Text><Text testID="vale-saldo-que-sobra" style={s.v}>{fmtReais(vale.saldo)}</Text></View>
      {vale.saldo > 0 ? <Text style={s.sub}>{T.validoAte(vale)}</Text> : null}
    </View>
  );
}

/** Troca ou devolução de compra paga com vale: quanto voltou e o saldo.
 *  `soSaldo`: o valor que voltou já está na linha do resumo, logo acima. */
export function ValeDevolvidoBox({ vale, soSaldo }: { vale: ValeDevolvido; soSaldo?: boolean }) {
  return (
    <View style={s.box} testID={"vale-devolvido-" + vale.codigo}>
      <Text style={s.titulo}>Vale-presente <Text style={s.codigo}>{vale.codigo}</Text></Text>
      {soSaldo ? null : (
        <View style={s.linha}><Text style={s.k}>{T.deVolta}</Text><Text style={s.v}>{fmtReais(vale.devolvido)}</Text></View>
      )}
      <Text style={s.sub}>{TEXTOS_DO_VALE.saldoEValidade(vale.saldo, vale.valido_ate)}</Text>
    </View>
  );
}

export function ValeNaTelaFinal({ vales, nomeDaLoja, onImprimir }: {
  vales: ValesDeUmaVenda;
  nomeDaLoja: string | null | undefined;
  /** Chamado dentro do clique: a janela de impressão abre na hora. */
  onImprimir: () => void;
}) {
  const vendidos = valesVendidos(vales);
  const usados = valesUsados(vales);
  if (!vendidos.length && !usados.length) return null;
  return (
    <View style={s.fora}>
      {vendidos.length > 0 && (
        <View style={s.box} testID="vale-criado">
          <Text style={s.titulo}>{T.criado}</Text>
          {vendidos.map((v, i) => (
            <View key={v.codigo} style={s.vale}>
              <Text style={s.sub}>{T.valorECodigo(v)}<Text style={s.codigo}>{v.codigo}</Text></Text>
              {/* Um botão imprime o papel de todos os vales da venda. */}
              {i === 0 && (
                <Pressable onPress={onImprimir} style={s.botao} accessibilityRole="button" testID="vale-imprimir">
                  <Icon name="receipt" size={15} color={Colors.violet3} />
                  <Text style={s.botaoTxt}>{T.imprimir}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => abrirWhatsApp(linkDoWhatsAppDoVale(v, nomeDaLoja))}
                style={s.botao}
                accessibilityRole="button"
                accessibilityLabel={vendidos.length > 1 ? T.whatsapp + ", " + v.codigo : T.whatsapp}
                testID={"vale-whatsapp-" + v.codigo}
              >
                <Icon name="whatsapp" size={15} color={Colors.violet3} />
                <Text style={s.botaoTxt}>{T.whatsapp}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {usados.map((v) => <ValeUsadoBox key={v.codigo} vale={v} />)}
    </View>
  );
}

const s = StyleSheet.create({
  fora: { width: "100%", gap: 10, marginBottom: 14 },
  box: { width: "100%", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.violet, backgroundColor: Colors.violetD },
  vale: { gap: 8 },
  titulo: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  codigo: { color: Colors.ink, fontWeight: "700", letterSpacing: 0.5 },
  sub: { fontSize: 13, color: Colors.ink2, lineHeight: 18 },
  linha: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  k: { fontSize: 13, color: Colors.ink2 },
  v: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  botao: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, paddingHorizontal: 12 },
  botaoTxt: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
});

export default ValeNaTelaFinal;
