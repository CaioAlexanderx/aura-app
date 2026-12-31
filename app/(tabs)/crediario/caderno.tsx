// /crediario/caderno  Mandar a foto do caderno de fiado (30/12/2026)
// Sem item no menu: abre por "Anotar fiado". Módulo próprio (crediario.caderno).
import { PortaDoCaderno } from "@/components/screens/crediario/caderno/PortaDoCaderno";
import { TelaMandarCaderno } from "@/components/screens/crediario/caderno/TelaMandarCaderno";
import { MOD_CADERNO } from "@/components/screens/crediario/links";

export default function MandarCadernoScreen() {
  return (
    <PortaDoCaderno mod={MOD_CADERNO} acao="mandar a foto do caderno" descricao="Os fiados ficam na loja que mandou a foto.">
      {(id) => <TelaMandarCaderno key={id} companyId={id} />}
    </PortaDoCaderno>
  );
}
