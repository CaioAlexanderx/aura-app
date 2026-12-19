// ============================================================
// /veiculos/:id — A ficha do veículo (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Mesmo portão da lista (/auth/me no mount, módulo `veiculos`, frente
// mecanica). Abre pelo id: a placa nunca vai na URL. `?loja=` só na visão
// "Todas as lojas" (a loja do cadastro, para ler a ficha).
// ============================================================
import { Redirect, useLocalSearchParams } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useFrenteMecanica } from "@/hooks/useFrenteMecanica";
import { FichaDoVeiculo } from "@/components/screens/veiculos/FichaDoVeiculo";

export default function FichaDoVeiculoScreen() {
  const { id, loja } = useLocalSearchParams<{ id: string; loja?: string }>();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const naFrente = useFrenteMecanica();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has("veiculos") || !naFrente) return <Redirect href={"/" as any} />;
  return <FichaDoVeiculo veiculoId={String(id || "")} lojaId={typeof loja === "string" ? loja : null} />;
}
