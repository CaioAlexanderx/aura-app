// ============================================================
// useCursorNaBusca (31/12/2026) — no computador, o cursor mora na busca do Caixa.
//
// Depois do clique num produto ou de "Nova venda" o foco ficava solto, e o que
// a pessoa digitava não aparecia em lugar nenhum. Agora ele volta sozinho:
// ao abrir o Caixa, ao mudar o carrinho, ao fechar janela ou seletor e depois
// de Enter na quantidade, no preço e no desconto (`pedirCursorNaBusca`).
//
//   - Só com mouse e teclado (`ligado`). No toque nada disto roda: focar um
//     campo abriria o teclado da tela.
//   - Nunca tira o cursor de outro campo, nem age com janela, menu ou seletor
//     aberto.
//   - Letra, número ou * digitado com o foco solto vai para a busca, com o
//     primeiro caractere. O leitor da busca conta essa tecla: um bipe com o
//     foco solto continua chegando inteiro.
// ============================================================
import { useEffect, useRef, type RefObject } from "react";
import { Platform } from "react-native";
import { focoEmCampo } from "@/utils/atalhosDoCaixa";
import type { SearchBoxHandle } from "@/components/screens/pdv/SearchBox";

/** Os seletores da barra (cliente, vendedora, cupom…) não são role="dialog". */
export const TESTID_DO_SELETOR = "pdv-seletor-aberto";
const ABERTOS = '[role="dialog"], [data-testid="' + TESTID_DO_SELETOR + '"]';
/** Uma janela leva um instante para sair da tela e pode devolver o foco a quem
 *  a abriu: tenta agora e mais algumas vezes. */
const TENTATIVAS_MS = [0, 80, 250, 450];

/** Há janela, menu ou seletor aberto na tela do Caixa? */
export function algoAbertoNoCaixa(): boolean {
  return typeof document !== "undefined" && !!document.querySelector(ABERTOS);
}

const ouvintes = new Set<() => void>();
/** Devolve o cursor à busca do Caixa, se ela estiver na tela e livre. */
export function pedirCursorNaBusca() { ouvintes.forEach((f) => f()); }

export function useCursorNaBusca(p: {
  ligado: boolean;
  busca: RefObject<SearchBoxHandle | null>;
  /** Janela do Caixa aberta ou tela de venda concluída. */
  ocupado: () => boolean;
}) {
  const vivo = useRef(p);
  vivo.current = p;

  useEffect(() => {
    if (Platform.OS !== "web" || !p.ligado || typeof window === "undefined") return;
    let timers: any[] = [];
    const parar = () => { timers.forEach(clearTimeout); timers = []; };
    const livre = () => !vivo.current.ocupado() && !algoAbertoNoCaixa();
    function tentar() {
      const busca = vivo.current.busca.current;
      if (!busca || !livre()) return;
      const ativo = document.activeElement;
      if (busca.temFoco()) return;
      if (focoEmCampo(ativo)) return; // em uso (o Enter do desconto só sai dele no tique seguinte)
      busca.focar({ semRolar: true });
    }
    function voltar() {
      parar();
      timers = TENTATIVAS_MS.map((ms) => setTimeout(tentar, ms));
    }
    function aoTecla(e: KeyboardEvent) {
      if (e.key === "Tab") { parar(); return; } // a pessoa está andando pela tela
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (!/^[\p{L}\p{N}*]$/u.test(e.key || "")) return;
      if (focoEmCampo(e.target) || focoEmCampo(document.activeElement) || !livre()) return;
      vivo.current.busca.current?.receberTecla(e);
    }
    // Fechou a última janela ou o último seletor, venha de onde vier.
    let aberto = algoAbertoNoCaixa();
    const olho = typeof MutationObserver === "function" ? new MutationObserver(() => {
      const agora = algoAbertoNoCaixa();
      if (aberto && !agora) voltar();
      aberto = agora;
    }) : null;
    olho?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("keydown", aoTecla, true);
    window.addEventListener("pointerdown", parar, true);
    ouvintes.add(voltar);
    return () => {
      parar();
      olho?.disconnect();
      window.removeEventListener("keydown", aoTecla, true);
      window.removeEventListener("pointerdown", parar, true);
      ouvintes.delete(voltar);
    };
  }, [p.ligado]);
}

export default useCursorNaBusca;
