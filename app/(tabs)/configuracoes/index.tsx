// ============================================================
// Configurações › início (29/11/2026, Configurações em grupos, PR A)
//
// /configuracoes é a forma pública do link: e-mails já enviados, o banner do
// sino e os guias apontam para /configuracoes?foco=<chave>. Com uma chave que
// mora num grupo (SECOES_COM_FOCO[chave].grupo), este início manda para
// /configuracoes/<grupo>?foco=<chave> e PRESERVA os outros parâmetros (por
// exemplo ?empresa=<id>). Sem chave, é o início: busca e mapa dos grupos.
// ============================================================
import { useEffect } from "react";
import { useLocalSearchParams, useRootNavigationState, useRouter } from "expo-router";
import { Inicio } from "@/components/screens/configuracoes/casca/Inicio";
import { destinoDoFocoAntigo } from "@/components/screens/configuracoes/casca/destinoDoFoco";

export default function InicioDeConfiguracoes() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const destino = destinoDoFocoAntigo(params as any);

  // Link aberto direto (e-mail, recarregar): a navegação raiz ainda não montou e
  // router.replace derrubaria o app. Espera a chave dela existir.
  const pronta = !!useRootNavigationState()?.key;

  useEffect(() => {
    if (destino && pronta) router.replace(destino as any);
  }, [destino, pronta]);

  if (destino) return null;
  return <Inicio />;
}
