// ============================================================
// /para-conferir — pendências das vendas feitas sem internet (ap-34)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `para_conferir` (plano, override ou permissão), volta para o
// Painel. Funciona numa loja e no consolidado multi-CNPJ (a tela junta as
// lojas e diz a loja de cada cartão), então não pede escolha de loja.
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { TelaParaConferir } from "@/components/screens/paraConferir/TelaParaConferir";

export const MOD_PARA_CONFERIR = "para_conferir";

export default function ParaConferirScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_PARA_CONFERIR)) return <Redirect href={"/" as any} />;
  return <TelaParaConferir />;
}
