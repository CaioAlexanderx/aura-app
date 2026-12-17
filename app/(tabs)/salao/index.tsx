// ============================================================
// /salao — o salão com as mesas (Adegas e Bares, fase 1, 16/12/2026)
//
// Módulo próprio `salao` (Negócio, permissão do Caixa). A porta refaz o
// /auth/me antes do gate de plano e pede a loja no consolidado.
// ============================================================
import { PortaDoSalao, MOD_SALAO } from "@/components/screens/salao/PortaDoSalao";
import { TelaDoSalao } from "@/components/screens/salao/TelaDoSalao";

export default function SalaoScreen() {
  return (
    <PortaDoSalao mod={MOD_SALAO}>
      <TelaDoSalao />
    </PortaDoSalao>
  );
}
