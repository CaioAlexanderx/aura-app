// ============================================================
// AURA. — Estoque · reserva do Pedido e peças com clientes na linha (A4, C13)
//
// Mockup "Pedido separado de venda", parte 1 ("No Estoque"): selo azul
// "N reservado" e "X livres para vender". Mockup da Venda condicional: selo
// tracejado azul-petróleo "N com clientes" ao lado. A quantidade da linha não
// muda: a peça reservada ainda está na prateleira e a que está com cliente
// ainda é do estoque. Livres = estoque − com clientes − reservado. Sem reserva
// e sem peça com cliente, nada aparece (devolve null e a linha fica a de antes).
// No celular, "X livres" (31/12/2026).
// ============================================================
import { View, Text, StyleSheet, useWindowDimensions } from "react-native";
import { IS_DARK_MODE, Colors } from "@/constants/colors";
import { livresParaVender, TEXTOS_DA_RESERVA as T } from "@/utils/reservaDoPedido";
import { livresDaPeca } from "@/utils/comClientes";
import { SeloComClientes } from "@/components/screens/pdv/SeloComClientes";
import { SeloParaResolver } from "@/components/screens/pdv/SeloParaResolver";

/** A mesma medida de celular do Painel. */
const LARGURA_CELULAR = 768;

export function ReservaNaLinha({ estoque, reservado, comClientes = 0, paraResolver = 0, testID }: { estoque: number; reservado: number; comClientes?: number; paraResolver?: number; testID?: string }) {
  const { width } = useWindowDimensions();
  // Largura 0: a janela ainda não foi medida.
  const celular = width > 0 && width <= LARGURA_CELULAR;
  const temReserva = reservado > 0;
  const temComClientes = comClientes > 0;
  const temParaResolver = paraResolver > 0;
  if (!temReserva && !temComClientes && !temParaResolver) return null;
  // C16: livres = estoque − com clientes − reservado − para resolver.
  const livres = temComClientes || temParaResolver ? livresDaPeca(estoque, comClientes, reservado, paraResolver) : livresParaVender(estoque, reservado);
  return (
    <View style={s.linha} testID={testID}>
      {temComClientes && <SeloComClientes quantidade={comClientes} testID={testID ? testID.replace("reservado", "com-clientes") : undefined} />}
      {temParaResolver && <SeloParaResolver quantidade={paraResolver} testID={testID ? testID.replace("reservado", "para-resolver") : undefined} />}
      {temReserva && <View style={s.selo}><Text style={s.seloTxt}>{T.selo(reservado)}</Text></View>}
      <Text style={s.livres}>{celular ? T.livresCurto(livres) : T.livres(livres)}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  // Estreita: no celular, selo e livres na mesma linha espremiam o nome da peça.
  linha: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", columnGap: 6, rowGap: 2, marginTop: 4, maxWidth: 128 },
  selo: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 99, backgroundColor: "rgba(37,99,235,0.16)" },
  seloTxt: { fontSize: 11, fontWeight: "700", color: IS_DARK_MODE ? "#93c5fd" : "#1e40af" },
  livres: { fontSize: 12, color: Colors.ink2 },
});

export default ReservaNaLinha;
