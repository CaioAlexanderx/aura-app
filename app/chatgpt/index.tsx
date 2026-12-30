// /chatgpt: a chegada de quem criou a conta vindo do ChatGPT (1.5 e 1.6, 30/12/2026).
import { PortaDoChatgpt } from "@/components/entrada-chatgpt/PortaDoChatgpt";
import { TelaEntradaChatgpt } from "@/components/entrada-chatgpt/TelaEntradaChatgpt";
import { MOD_ENTRADA_CHATGPT } from "@/constants/entradaChatgpt";

export default function EntradaChatgptScreen() {
  return <PortaDoChatgpt mod={MOD_ENTRADA_CHATGPT}>{() => <TelaEntradaChatgpt />}</PortaDoChatgpt>;
}
