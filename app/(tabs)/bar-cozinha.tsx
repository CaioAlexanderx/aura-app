// ============================================================
// /bar-cozinha — Bar e cozinha, numa TV ou tablet (Adegas e Bares, fase 2,
// 17/12/2026)
//
// Módulo próprio `bar_cozinha` (Negócio, permissão do Caixa; regra 3). A
// porta do Salão refaz o /auth/me antes do gate de plano, pede a loja no
// consolidado e confere as comandas ligadas.
// ============================================================
import { PortaDoSalao, MOD_BAR_COZINHA } from "@/components/screens/salao/PortaDoSalao";
import { TelaBarECozinha } from "@/components/screens/bar-cozinha/TelaBarECozinha";

export default function BarECozinhaScreen() {
  return (
    <PortaDoSalao
      mod={MOD_BAR_COZINHA}
      escopo={MOD_BAR_COZINHA}
      acao="abrir o bar e a cozinha"
      avisoSemComanda="A tela do bar e da cozinha usa as comandas do Caixa. Ligue as comandas nas configurações do Caixa."
    >
      <TelaBarECozinha />
    </PortaDoSalao>
  );
}
