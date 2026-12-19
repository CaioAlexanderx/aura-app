// ============================================================
// /veiculos — Veículos (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois:
// sem o módulo `veiculos` (permissão Clientes ou Caixa) ou fora da frente
// mecanica, volta para o Painel. Na visão "Todas as lojas" a lista vem do
// /me/veiculos, com a coluna Loja.
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useFrenteMecanica } from "@/hooks/useFrenteMecanica";
import { ListaDeVeiculos } from "@/components/screens/veiculos/ListaDeVeiculos";

const MOD_VEICULOS = "veiculos";

export default function VeiculosScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const naFrente = useFrenteMecanica();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_VEICULOS) || !naFrente) return <Redirect href={"/" as any} />;
  return <ListaDeVeiculos />;
}
