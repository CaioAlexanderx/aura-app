// ============================================================
// /validades — lotes vencidos e a vencer (perfumaria, fase 1, 18/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `validades` (plano, override ou permissão) ou com o controle
// de lote e validade desligado, volta para o Painel. Funciona numa loja e no
// consolidado multi-CNPJ ("Todas as lojas", com a loja de cada lote).
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useLoteValidade } from "@/hooks/useLoteValidade";
import { TelaValidades } from "@/components/screens/validades/TelaValidades";

export const MOD_VALIDADES = "validades";

export default function ValidadesScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { ligado, carregando } = useLoteValidade();
  if (!meAtualizado || !prontos || carregando) return null;
  if (!visiveis.has(MOD_VALIDADES) || !ligado) return <Redirect href={"/" as any} />;
  return <TelaValidades />;
}
