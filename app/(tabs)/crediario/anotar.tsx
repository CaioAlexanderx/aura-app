// ============================================================
// /crediario/anotar  Anotar um fiado (30/12/2026)
//
// Sem item no menu: abre pelo Crediário. Módulo próprio (crediario.anotar).
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois. O
// fiado é de uma loja: em "Todas as lojas", pergunta qual.
// ============================================================
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { AnotarFiado } from "@/components/screens/crediario/AnotarFiado";
import { MOD_ANOTAR } from "@/components/screens/crediario/links";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

export default function AnotarFiadoScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { isDemo, company } = useAuthStore();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_ANOTAR) || isDemo) return <Redirect href={"/" as any} />;
  return (
    <TelaDeUmaLoja mod={MOD_ANOTAR} acao="anotar o fiado" descricao="O fiado fica na loja que anotou.">
      <AnotarFiado key={company?.id} />
    </TelaDeUmaLoja>
  );
}
