// ============================================================
// /clientes/cartao-fidelidade  Cartão fidelidade (31/12/2026)
//
// Sem item no menu: abre por dentro de Clientes. Módulo próprio
// (clientes.fidelidade). Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e
// só decide depois. O cartão é de cada loja: em "Todas as lojas", pede para
// escolher uma. Sem `settings.fidelidade`, volta para Clientes sem perguntar
// nada ao servidor.
// ============================================================
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { TelaCartaoFidelidade } from "@/components/fidelidade/TelaCartaoFidelidade";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useFidelidadeNaLoja } from "@/hooks/useFidelidade";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { MOD_FIDELIDADE, TEXTOS_DA_FIDELIDADE as T } from "@/utils/fidelidade";

export default function CartaoFidelidadeScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_FIDELIDADE)) return <Redirect href={"/" as any} />;
  return (
    <TelaDeUmaLoja mod={MOD_FIDELIDADE} acao="ver o cartão fidelidade" descricao={T.umaLoja}>
      <NaLoja />
    </TelaDeUmaLoja>
  );
}

function NaLoja() {
  const { loja, carregando } = useFidelidadeNaLoja();
  if (carregando) return null;
  if (!loja) return <Redirect href={"/clientes" as any} />;
  return <TelaCartaoFidelidade key={loja} loja={loja} />;
}
