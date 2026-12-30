// /estoque/conferir-pecas?lote=<id> — as peças que a equipe montou (30/12/2026)
// Sem item no menu: abre pelo Estoque, pelo Painel e pelo aviso.
import { Redirect, useLocalSearchParams } from "expo-router";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { PortaDoMandaFoto } from "@/components/manda-foto/PortaDoMandaFoto";
import { TelaConferirPecas } from "@/components/manda-foto/TelaConferirPecas";

export default function ConferirPecasScreen() {
  const lote = valorDoLink(useLocalSearchParams<{ lote?: string }>().lote);
  if (!lote) return <Redirect href={"/estoque" as any} />;
  return <PortaDoMandaFoto>{(id) => <TelaConferirPecas key={id + lote} companyId={id} loteId={lote} />}</PortaDoMandaFoto>;
}
