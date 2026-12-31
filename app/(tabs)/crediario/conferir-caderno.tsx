// /crediario/conferir-caderno?lote=<id>  Conferir o que foi lido (30/12/2026)
// Abre pelo aviso, por "Anotar fiado" e pela tela de mandar a foto. Módulo
// próprio (crediario.conferir_caderno).
import { Redirect, useLocalSearchParams } from "expo-router";
import { PortaDoCaderno } from "@/components/screens/crediario/caderno/PortaDoCaderno";
import { TelaConferirCaderno } from "@/components/screens/crediario/caderno/TelaConferirCaderno";
import { MOD_CONFERIR_CADERNO, ROTA_CADERNO } from "@/components/screens/crediario/links";
import { valorDoLink } from "@/hooks/useLimparEndereco";

export default function ConferirCadernoScreen() {
  const lote = valorDoLink(useLocalSearchParams<{ lote?: string }>().lote) || null;
  if (!lote) return <Redirect href={ROTA_CADERNO as any} />;
  return (
    <PortaDoCaderno mod={MOD_CONFERIR_CADERNO} acao="conferir o caderno" descricao="Os fiados ficam na loja que mandou a foto.">
      {(id) => <TelaConferirCaderno key={id + lote} companyId={id} loteId={lote} />}
    </PortaDoCaderno>
  );
}
