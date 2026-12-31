// ============================================================
// /pdv/ensaio  Venda de ensaio (31/12/2026)
//
// Sem item no menu: abre pelo Painel de estreia. Módulo próprio
// (caixa.ensaio), que acompanha o Caixa. Em "Todas as lojas", pede uma loja,
// como o Caixa.
//
// De propósito, NÃO refaz o /auth/me ao abrir: ele é um POST e regrava um dado
// no aparelho, e daqui não sai nenhum dos dois. O módulo vale em todo plano, e o
// app já refaz o /auth/me quando abre.
// ============================================================
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { TelaDoEnsaio } from "@/components/ensaio/TelaDoEnsaio";
import { MOD_ENSAIO, TEXTOS_DA_PORTA as T } from "@/components/ensaio/regras";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";

export default function VendaDeEnsaioScreen() {
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!prontos) return null;
  if (!visiveis.has(MOD_ENSAIO)) return <Redirect href={"/" as any} />;
  return (
    <TelaDeUmaLoja mod={MOD_ENSAIO} acao={T.acao} descricao={T.descricao}>
      <TelaDoEnsaio />
    </TelaDeUmaLoja>
  );
}
