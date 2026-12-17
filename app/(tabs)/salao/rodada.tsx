// ============================================================
// /salao/rodada — o garçom no celular (Adegas e Bares, fase 1, 16/12/2026)
//
// Subtela do Salão com módulo próprio `salao.rodada` (regra 3; sem item no
// menu: entra pela mesa). ?comanda=N lança numa comanda aberta;
// ?numero=N&mesa=…&pessoas=… abre a comanda com a primeira rodada.
// ============================================================
import { useLocalSearchParams } from "expo-router";
import { PortaDoSalao, MOD_SALAO_RODADA } from "@/components/screens/salao/PortaDoSalao";
import { NovaRodada, type ParamsDaRodada } from "@/components/screens/salao/NovaRodada";

export default function RodadaScreen() {
  const params = useLocalSearchParams<ParamsDaRodada>();
  return (
    <PortaDoSalao mod={MOD_SALAO_RODADA}>
      <NovaRodada params={params} />
    </PortaDoSalao>
  );
}
