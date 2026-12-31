// ============================================================
// /canal/nas-respostas  Aparecer nas respostas do ChatGPT e do Gemini (30/12/2026)
//
// Sem item no menu: abre pelo Canal Digital. Módulo próprio
// (canal.nas_respostas). Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e
// só decide depois. A escolha é de cada loja: em "Todas as lojas" pede a loja.
// ============================================================
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { TelaNasRespostas } from "@/components/nas-respostas/TelaNasRespostas";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { MOD_NAS_RESPOSTAS } from "@/utils/nasRespostas";

export default function NasRespostasScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_NAS_RESPOSTAS)) return <Redirect href={"/" as any} />;
  return (
    <TelaDeUmaLoja mod={MOD_NAS_RESPOSTAS} acao="cuidar da loja online" descricao="Cada loja escolhe se quer aparecer nas respostas.">
      <TelaNasRespostas />
    </TelaDeUmaLoja>
  );
}
