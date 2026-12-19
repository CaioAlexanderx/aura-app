// ============================================================
// AURA. — "Garagem: Onix · XYZ9K88, Biz · DEF5G67" na ficha do cliente
// (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Só monta na frente mecanica e com a linha do cliente aberta: uma leitura
// (GET /veiculos?customer_id=) por cliente aberto, nenhuma na lista.
// ============================================================
import { Text, StyleSheet } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { veiculosApi } from "@/services/veiculosApi";
import { chipDaGaragem } from "@/utils/veiculos";

export function textoDaGaragem(veiculos: { modelo?: string | null; placa?: string | null; versao?: string | null; montadora?: string | null }[]): string | null {
  if (!veiculos.length) return null;
  return "Garagem: " + veiculos.map((v) => chipDaGaragem(v)).join(", ");
}

export function GaragemDoCliente({ companyId, customerId }: { companyId: string; customerId: string }) {
  const { data } = useQuery({
    queryKey: ["veiculos", companyId, customerId, "garagem"],
    queryFn: () => veiculosApi.listar(companyId, { customer_id: customerId, limit: 20 }),
    enabled: !!companyId && !!customerId,
    staleTime: 60_000,
  });
  const texto = textoDaGaragem(data?.veiculos || []);
  if (!texto) return null;
  return <Text style={st.t} numberOfLines={2} testID={"garagem-do-cliente-" + customerId}>{texto}</Text>;
}

const st = StyleSheet.create({
  t: { fontSize: 12.5, color: Colors.ink2, marginTop: 8 },
});
