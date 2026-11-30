// ============================================================
// Configurações › um grupo (29/11/2026, Configurações em grupos, PR A)
//
// /configuracoes/<grupo>: loja, caixa, funcoes, impressao, equipe, avisos ou
// conta. Grupo desconhecido, ou sem acesso para esta pessoa, volta para
// /configuracoes. Como os dados de acesso (equipe, aviso no celular, venda
// condicional) chegam aos poucos, o "sem acesso" espera um instante antes de
// mandar a pessoa embora.
// ============================================================
import { useEffect, useRef } from "react";
import { useLocalSearchParams, useRootNavigationState, useRouter } from "expo-router";
import { chaveDoParametro } from "@/components/screens/configuracoes/casca/grupos";
import { grupoVisivel } from "@/components/screens/configuracoes/casca/busca";
import { useCasca } from "@/components/screens/configuracoes/casca/cascaContext";
import { PaginaDoGrupo } from "@/components/screens/configuracoes/casca/PaginaDoGrupo";

const ESPERA_DO_SEM_ACESSO_MS = 1500;

export default function GrupoDeConfiguracoes() {
  const params = useLocalSearchParams<{ grupo?: string | string[] }>();
  const router = useRouter();
  const { ctx } = useCasca();
  const chave = chaveDoParametro(params?.grupo);
  const visivel = chave ? grupoVisivel(chave, ctx) : false;
  const visivelRef = useRef(visivel);
  visivelRef.current = visivel;

  // Link aberto direto: sem a navegação raiz montada, router.replace derrubaria o app.
  const pronta = !!useRootNavigationState()?.key;

  useEffect(() => {
    if (!pronta) return;
    if (!chave) { router.replace("/configuracoes" as any); return; }
    if (visivel) return;
    const t = setTimeout(() => { if (!visivelRef.current) router.replace("/configuracoes" as any); }, ESPERA_DO_SEM_ACESSO_MS);
    return () => clearTimeout(t);
  }, [chave, visivel, pronta]);

  if (!chave || !visivel) return null;
  return <PaginaDoGrupo chave={chave} />;
}
