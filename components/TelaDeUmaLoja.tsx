// ============================================================
// AURA. — Tela que só funciona numa loja, aberta em "Todas as lojas"
// (28/12/2026, pv-01)
//
// O menu do consolidado mostra o que ALGUMA loja da pessoa tem. A tela que lê
// uma loja por vez pede a loja antes, com o mesmo recado e a mesma janela do
// Caixa e da NF-e (RequireCompanyScope), e só oferece as lojas em que a pessoa
// tem aquilo: escolher uma loja sem o módulo cairia no "faça upgrade".
//
// Fora de "Todas as lojas" não faz nada: a tela abre direto.
// ============================================================
import { useEffect, type ReactNode } from "react";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useModulosPorLoja, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

type Props = {
  /** Chave do módulo da tela (MODULE_PLAN_MAP). */
  mod: string;
  /** Completa "Para ..., escolha em qual empresa" da janela. */
  acao: string;
  /** Uma linha: por que a tela pede a loja. */
  descricao: string;
  /** Onde a escolha fica lembrada nesta aba do navegador (padrão: `mod`). */
  contexto?: string;
  /** Rota que abre na loja escolhida (padrão: o endereço de agora). */
  destino?: string;
  /** Não abre a janela sozinha: a tela já mostra algo do grupo (`junto`). */
  semPerguntar?: boolean;
  /** O que a tela sabe mostrar de todas as lojas, ao lado do pedido da loja. */
  junto?: ReactNode;
  children: ReactNode;
};

export function TelaDeUmaLoja(p: Props) {
  const consolidado = useAuthStore((st) => st.consolidatedView);
  return consolidado === true ? <PedeALoja {...p} /> : <>{p.children}</>;
}

function PedeALoja({ mod, acao, descricao, contexto, destino, semPerguntar, junto, children }: Props) {
  const { availableCompanies, companiesLoading, loadCompanies } = useAuthStore();
  const prontos = useVisibleModulesProntos();
  const lojas = useModulosPorLoja().filter((l) => l.modulos.has(mod)).map((l) => l.id);

  // Sem a lista não há o que escolher (ex.: a primeira busca falhou).
  useEffect(() => {
    if ((availableCompanies || []).length || companiesLoading || typeof loadCompanies !== "function") return;
    Promise.resolve(loadCompanies()).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Nenhuma loja tem o módulo (o menu nem mostra o item; só pelo endereço):
  // trocar de loja não adianta, e a própria tela diz o que falta.
  if (prontos && (availableCompanies || []).length > 0 && lojas.length === 0) return <>{children}</>;

  return (
    <>
      <RequireCompanyScope
        context={contexto || mod}
        actionLabel={acao}
        titulo="Escolha uma loja"
        descricao={descricao}
        rotuloDoBotao="Escolher loja"
        lojas={lojas}
        semPerguntar={semPerguntar}
        destino={destino}
      >
        {children}
      </RequireCompanyScope>
      {junto}
    </>
  );
}

export default TelaDeUmaLoja;
