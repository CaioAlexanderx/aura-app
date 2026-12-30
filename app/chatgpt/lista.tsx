// /chatgpt/lista: colar a lista que o ChatGPT devolveu (1.6b, 30/12/2026).
// Com ?origem=estoque, é a lista que a própria loja digitou: muda só o cabeçalho.
import { useLocalSearchParams } from "expo-router";
import { PortaDoChatgpt } from "@/components/entrada-chatgpt/PortaDoChatgpt";
import { TelaColarLista } from "@/components/entrada-chatgpt/TelaColarLista";
import { MOD_COLAR_LISTA } from "@/constants/entradaChatgpt";

export default function ColarListaScreen() {
  const doEstoque = useLocalSearchParams<{ origem?: string }>().origem === "estoque";
  return <PortaDoChatgpt mod={MOD_COLAR_LISTA} escolheLoja>{(companyId, situacao) => <TelaColarLista companyId={companyId} situacao={situacao} doEstoque={doEstoque} />}</PortaDoChatgpt>;
}
