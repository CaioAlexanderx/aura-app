// ============================================================
// /canal/link-da-bio  Usar como link da bio (30/12/2026)
//
// Sem item no menu: abre pelo Canal Digital. Módulo próprio
// (canal.link_da_bio). Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e
// só decide depois. O endereço é de cada loja: em "Todas as lojas" pede a loja.
// ============================================================
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { TelaLinkDaBio } from "@/components/link-da-bio/TelaLinkDaBio";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { MOD_LINK_DA_BIO } from "@/utils/linkDaBio";

export default function LinkDaBioScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_LINK_DA_BIO)) return <Redirect href={"/" as any} />;
  return (
    <TelaDeUmaLoja mod={MOD_LINK_DA_BIO} acao="pegar o endereço da loja online" descricao="Cada loja tem o seu endereço.">
      <TelaLinkDaBio />
    </TelaDeUmaLoja>
  );
}
