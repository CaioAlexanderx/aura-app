// ============================================================
// AURA. — Quem entra em /chatgpt e /chatgpt/lista (30/12/2026)
//
// As telas ficam fora das abas (sem menu), como o /trazer-produtos: nada
// navega antes da sessão restaurada e do navegador raiz montado. Depois do
// /auth/me (o plano da sessão pode estar velho), só passa quem cuida do
// Estoque, numa loja do Negócio, com o envio ligado no servidor. O resto vai
// para o Painel. Em Todas as lojas, colar pede a loja antes.
// ============================================================
import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { useRootNavigationState, useRouter } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { C } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Fundo, PilulaComIcone, D, TelaComVolta, useTela } from "@/components/manda-foto/pecas";
import { Recado } from "@/components/manda-foto/TelaMandarFoto";
import { useMandaFoto } from "@/components/manda-foto/useMandaFoto";
import { MOD_COLAR_LISTA, TEXTOS_LISTA } from "@/constants/entradaChatgpt";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";
import { frenteComEntrada } from "@/utils/entradaChatgpt";
import { vaiParaOStudio } from "@/utils/personalizados";

const PAINEL = "/(tabs)";

export function PortaDoChatgpt({ mod, escolheLoja, children }: {
  mod: string;
  /** Em Todas as lojas, pergunta qual. Sem isto, a tela não existe no conjunto. */
  escolheLoja?: boolean;
  children: (companyId: string, situacao: SituacaoMandaFoto) => ReactNode;
}) {
  const router = useRouter();
  const navState = useRootNavigationState();
  const token = useAuthStore((s) => s.token);
  const hidratada = useAuthStore((s) => s.isHydrated);
  const company = useAuthStore((s) => s.company);
  const consolidado = useAuthStore((s) => s.consolidatedView) === true;
  const isDemo = useAuthStore((s) => s.isDemo);
  const meAtualizado = useMeAtualizado();
  const modulosProntos = useVisibleModulesProntos();
  const modulos = useVisibleModules();
  const { consulta, carregando } = useEstoqueConsulta();

  const pronta = !!hidratada && navState?.key != null && meAtualizado && modulosProntos && !carregando;
  const permitida = modulos.has(mod) && modulos.has("estoque") && !consulta && !isDemo
    && (consolidado ? !!escolheLoja : !!company?.id && frenteComEntrada(company as any, vaiParaOStudio(company as any)));
  const companyId = pronta && permitida && !consolidado ? company!.id : null;
  const { data, isError, refetch } = useMandaFoto(companyId, !!companyId);
  // Quem acabou de criar a conta não para num erro: segue para o Painel.
  const semEnvio = !!companyId && (data ? !data.ligado : isError && mod !== MOD_COLAR_LISTA);
  const vaiEmbora = !!token && pronta && (!permitida || semEnvio);

  useEffect(() => { if (vaiEmbora) router.replace(PAINEL as any); }, [vaiEmbora, router]);

  if (pronta && permitida && consolidado) {
    return <RequireCompanyScope context={mod} actionLabel="colar a lista de produtos">{null}</RequireCompanyScope>;
  }
  if (companyId && data?.ligado) return <>{children(companyId, data)}</>;
  if (companyId && isError && !semEnvio) {
    return (
      <TelaComVolta titulo={TEXTOS_LISTA.barra} onVoltar={() => router.replace(PAINEL as any)}>
        <Recado titulo={TEXTOS_LISTA.naoAbriu} apoio={TEXTOS_LISTA.confira}>
          <PilulaComIcone d={D.denovo} onPress={() => { refetch(); }} testID="chatgpt-recarregar">{TEXTOS_LISTA.denovo}</PilulaComIcone>
        </Recado>
      </TelaComVolta>
    );
  }
  return <Esperando />;
}

function Esperando() {
  const { celular } = useTela();
  return (
    <Fundo celular={celular}>
      <View testID="chatgpt-carregando" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={C.acc} accessibilityLabel="Carregando" /></View>
    </Fundo>
  );
}
