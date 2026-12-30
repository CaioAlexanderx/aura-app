// /estoque/mandar-foto?origem=painel|estoque|ajuda|chatgpt (30/12/2026)
// Sem item no menu: quem abre é utils/abrirMandaFoto.
import { useLocalSearchParams } from "expo-router";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { PortaDoMandaFoto } from "@/components/manda-foto/PortaDoMandaFoto";
import { TelaMandarFoto } from "@/components/manda-foto/TelaMandarFoto";
import type { OrigemMandaFoto } from "@/utils/abrirMandaFoto";

const ORIGENS = ["painel", "estoque", "ajuda", "chatgpt"];

export default function MandarFotoScreen() {
  const pedida = valorDoLink(useLocalSearchParams<{ origem?: string }>().origem);
  const origem = pedida && ORIGENS.includes(pedida) ? (pedida as OrigemMandaFoto) : null;
  return <PortaDoMandaFoto>{(id) => <TelaMandarFoto key={id} companyId={id} origem={origem} />}</PortaDoMandaFoto>;
}
