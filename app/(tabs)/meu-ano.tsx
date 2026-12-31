// ============================================================
// /meu-ano — O ano da loja MEI contra o limite (30/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `meu_ano` (permissão Financeiro) ou fora de uma loja MEI, volta
// para o Painel. O limite é por CNPJ: em "Todas as lojas" pede a loja e só
// oferece as que são MEI.
// ============================================================
import { Redirect } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { TelaMeuAno } from "@/components/meu-ano/TelaMeuAno";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useMenuCurto } from "@/hooks/useMenuCurto";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { MOD_MEU_ANO } from "@/utils/meuAno";

export default function MeuAnoScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const consolidatedView = useAuthStore((s: any) => s.consolidatedView);
  const { lojaMei, lojasMei, carregando } = useMenuCurto();

  if (!meAtualizado || !prontos || carregando) return null;
  if (!visiveis.has(MOD_MEU_ANO)) return <Redirect href={"/" as any} />;
  if (consolidatedView ? !lojasMei?.length : !lojaMei) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_MEU_ANO} actionLabel="ver o ano da loja MEI" lojas={lojasMei || undefined}
      titulo="Escolha a loja" descricao="O limite do MEI é de cada CNPJ." rotuloDoBotao="Escolher loja">
      <TelaMeuAno />
    </RequireCompanyScope>
  );
}
