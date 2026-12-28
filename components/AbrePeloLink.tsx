// ============================================================
// AURA. — A porta de entrada das janelas que abrem por um link (28/12/2026)
//
// Os atalhos do Painel abrem a janela da ação, não a tela:
//   /estoque?chegou=mercadoria · /estoque?novo=varios · /clientes?novo=cliente
//   /financeiro?novo=despesa · /crediario?receber=1 · /crediario?parcelas=hoje
//   /vendas?venda=<id>
//
// A tela diz qual é o pedido e como abrir; aqui se espera a sessão, a loja e as
// permissões, confere se a pessoa pode, abre uma vez só e limpa o endereço.
// Quem não vê o botão na tela não abre pelo link: o pedido some, sem aviso e
// sem cadeado. Em "Todas as lojas" só abre o que é leitura (`noConsolidado`).
//
// O endereço é limpo um instante DEPOIS de abrir: na troca de rota a tela pode
// montar duas vezes (PageTransition), e a segunda montagem, a visível, precisa
// ainda ver o pedido.
// ============================================================
import { useEffect, useRef } from "react";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useLimparEndereco } from "@/hooks/useLimparEndereco";

export const ESPERA_PARA_LIMPAR_MS = 500;

type Props = {
  /** O parâmetro pedido, já conferido pela tela. Sem ele, nada acontece. */
  pedido: string | null | undefined;
  /** Parâmetros que saem do endereço quando o pedido é atendido. */
  limpar: string[];
  /** Módulo da ação (useVisibleModules: plano, liberação da loja e permissão). */
  mod: string;
  /** A condição do botão da tela para a mesma janela. */
  pode?: boolean;
  /** Os dados que a janela precisa já chegaram? */
  pronto?: boolean;
  /** Leitura: abre também em "Todas as lojas". */
  noConsolidado?: boolean;
  abrir: () => void;
};

export function AbrePeloLink(p: Props) {
  // A chave refaz a porta a cada pedido: reabrir o mesmo link funciona porque,
  // entre um e outro, o endereço ficou limpo e ela desmontou.
  return p.pedido ? <Porta key={p.pedido} {...p} /> : null;
}

function Porta({ limpar, mod, pode = true, pronto = true, noConsolidado = false, abrir }: Props) {
  const { company, consolidatedView } = useAuthStore();
  const modulos = useVisibleModules();
  const modulosProntos = useVisibleModulesProntos();
  const limparEndereco = useLimparEndereco(...limpar);
  const atendido = useRef(false);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const decidido = modulosProntos && (!!consolidatedView || !!company?.id);
  const abre = pode && modulos.has(mod) && (!consolidatedView || noConsolidado);

  useEffect(() => {
    if (atendido.current || !decidido || (abre && !pronto)) return;
    atendido.current = true;
    if (abre) abrir();
    espera.current = setTimeout(limparEndereco, ESPERA_PARA_LIMPAR_MS);
  }, [decidido, abre, pronto, abrir, limparEndereco]);
  useEffect(() => () => clearTimeout(espera.current), []);

  return null;
}
