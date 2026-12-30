// ============================================================
// useAtalhosDoCaixa (17/11/2026, p-153 / A1; p-154 / A2)
//
// UM listener de teclado para a tela do Caixa inteira, no lugar dos seis que
// moravam dentro dos botões. Lê o mapa de utils/atalhosDoCaixa.
//
// - Fase normal (bolha), na window: a busca, o seletor de tamanho e o troco
//   ouvem em captura e chegam antes. Quem já tratou a tecla
//   (e.defaultPrevented) não é atropelado.
// - Montado pela tela do Caixa ANTES de ela escolher entre o Caixa e a tela
//   de venda concluída: as teclas do mapa valem nas duas (na final, o F5 não
//   recarrega mais a página).
// - O estado e as ações são lidos na hora da tecla (ref), sem religar o
//   listener a cada render.
// - 30/12/2026: o + / − do numérico (quantidade do carrinho) passa pela
//   guarda do leitor (criarEsperaDoLeitor): um ouvido em captura anota cada
//   caractere; + / − colado numa rajada não vale, e o + / − sozinho só é
//   executado se nenhuma tecla rápida vier atrás dele.
// - 30/12/2026 (tarde): o TextInput do react-native-web para TODA tecla na
//   raiz do React (stopPropagation no onKeyDown dele). Com o cursor na busca,
//   na quantidade ou no desconto, a tecla nunca chegava à window: o * virava
//   texto na busca, e o F9, o Alt+1 e o Alt+Q não faziam nada. Agora o ouvido
//   de captura põe o listener, para aquela tecla só, no próprio elemento que
//   tem o foco: ele roda depois dos ouvidos do campo (o leitor da busca, as
//   setas da busca), que continuam chegando antes e marcando defaultPrevented,
//   e antes da raiz do React. Campo dentro de janela (role="dialog") fica como
//   estava: a janela cuida das teclas dela. Cada tecla age uma vez só.
// ============================================================
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import {
  resolverAtalho, focoEmCampo, focoEmBotao, focoNaBuscaVazia, criarEsperaDoLeitor,
  type AcaoDoCaixa, type EstadoDosAtalhos,
} from "@/utils/atalhosDoCaixa";

const IS_WEB = Platform.OS === "web";

export type OpcoesDosAtalhos = {
  /** Estado do Caixa agora (tela final, janela aberta, carrinho). Uma função
   *  é lida na hora da tecla. */
  estado: EstadoDosAtalhos | (() => EstadoDosAtalhos);
  /** Executa a ação. Devolver true segura a tecla quando o mapa deixou a
   *  decisão para quem executa (o Esc só é segurado se fechou algo). */
  executar: (acao: AcaoDoCaixa) => boolean | void;
  /** false = não escuta (padrão true). */
  ativo?: boolean;
};

export function useAtalhosDoCaixa(opcoes: OpcoesDosAtalhos) {
  const vivo = useRef(opcoes);
  vivo.current = opcoes;
  const ativo = opcoes.ativo !== false;

  useEffect(() => {
    if (!IS_WEB || !ativo || typeof window === "undefined") return;
    const espera = criarEsperaDoLeitor();
    // A tecla que o ouvido de captura viu por último e se ela era rajada.
    let vista: { e: KeyboardEvent; rajada: boolean } | null = null;
    // Teclas já resolvidas (no elemento com o foco ou na window): uma vez só.
    const resolvidas = new WeakSet<KeyboardEvent>();
    // O elemento que recebeu o listener da tecla atual (sai no desmontar).
    let noAlvo: EventTarget | null = null;
    function anotar(e: KeyboardEvent) {
      ouvirNoAlvo(e);
      if (e.ctrlKey || e.altKey || e.metaKey || !e.key || e.key.length !== 1) return;
      vista = { e, rajada: espera.tecla(e.key, e.timeStamp || Date.now()) };
    }
    function ouvirNoAlvo(e: KeyboardEvent) {
      const alvo = e.target as any;
      if (!alvo || alvo === window || typeof alvo.addEventListener !== "function") return;
      if (dentroDeJanela(alvo)) return;
      if (noAlvo && noAlvo !== alvo) (noAlvo as any).removeEventListener("keydown", aoTecla);
      noAlvo = alvo;
      // Fase de bolha no próprio alvo: depois dos ouvidos dele, antes da raiz
      // do React. `once`: vale só para esta tecla.
      alvo.addEventListener("keydown", aoTecla, { once: true });
    }
    function aoTecla(e: KeyboardEvent) {
      if (resolvidas.has(e)) return;
      resolvidas.add(e);
      if (e.currentTarget === noAlvo) noAlvo = null;
      if (e.defaultPrevented) return;
      const v = vivo.current;
      const estado = typeof v.estado === "function" ? v.estado() : v.estado;
      const decisao = resolverAtalho({
        key: e.key, code: e.code,
        ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, shiftKey: e.shiftKey,
        repeat: e.repeat,
        emCampo: focoEmCampo(e.target),
        emBotao: focoEmBotao(e.target),
        naBuscaVazia: focoNaBuscaVazia(e.target),
      }, estado, Date.now());
      if (decisao.esperarOLeitor && decisao.acao) {
        // Colado numa rajada: é caractere do código, não do Caixa. A tecla
        // segue como veio (o leitor já a anotou).
        if (vista && vista.e === e && vista.rajada) return;
        e.preventDefault();
        const acao = decisao.acao;
        espera.esperar(() => { vivo.current.executar(acao); }, e.timeStamp || Date.now());
        return;
      }
      if (decisao.segurar) e.preventDefault();
      if (decisao.acao) {
        const feito = v.executar(decisao.acao);
        if (feito === true && !decisao.segurar) e.preventDefault();
      }
    }
    window.addEventListener("keydown", anotar, true);
    window.addEventListener("keydown", aoTecla);
    return () => {
      window.removeEventListener("keydown", anotar, true);
      window.removeEventListener("keydown", aoTecla);
      if (noAlvo) (noAlvo as any).removeEventListener("keydown", aoTecla);
      noAlvo = null;
      espera.cancelar();
    };
  }, [ativo]);
}

/** O elemento está dentro de uma janela (role="dialog")? */
function dentroDeJanela(el: any): boolean {
  return !!(el && typeof el.closest === "function" && el.closest('[role="dialog"]'));
}

/** Há uma janela de diálogo (Modal do react-native-web) aberta na página? */
export function dialogoAbertoNaTela(): boolean {
  if (typeof document === "undefined" || typeof document.querySelector !== "function") return false;
  return !!document.querySelector('[role="dialog"][aria-modal="true"]');
}

export default useAtalhosDoCaixa;
