// ============================================================
// /mes-da-loja  O mês da loja (30/12/2026)
//
// Sem item no menu: abre pelo aviso do Painel, nos sete primeiros dias do mês.
// Módulo próprio (painel.mes_da_loja). Refaz o /auth/me ao abrir (armadilha 1
// do CLAUDE.md) e só decide depois. O mês é de uma loja: em "Todas as lojas",
// pede para escolher uma.
// ============================================================
import { Redirect } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { TelaMesDaLoja } from "@/components/mes-da-loja/TelaMesDaLoja";
import { MOD_MES_DA_LOJA, TEXTOS_DO_MES as T } from "@/components/mes-da-loja/regras";

export default function MesDaLojaScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_MES_DA_LOJA)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context="mes-da-loja" actionLabel="ver o mês da loja" titulo={T.umaLoja} descricao={T.umaLojaPorQue} rotuloDoBotao={T.umaLoja}>
      <TelaMesDaLoja />
    </RequireCompanyScope>
  );
}
