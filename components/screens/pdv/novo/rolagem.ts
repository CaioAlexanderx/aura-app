// Caixa novo: quando a lista da venda rola sozinha. Só se um item novo entra, se a
// pessoa anda pelos itens com o teclado ou se abre um campo na tela baixa. Uma venda
// que chega pronta (recuperada, comanda, orçamento) abre no topo, com o aviso à vista.
import { createContext, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";

/** Depois de um clique ou da roda do mouse na lista, a pessoa ainda está ali. */
const MEXENDO_MS = 2000;
/** O item que acabou de entrar fica à vista este tempo antes de a reserva aparecer por cima. */
const ENTROU_MS = 1500;

export type Calma = {
  /** Campo em uso ou item sendo mudado: nada sai do lugar agora. */
  ocupada: () => boolean;
  /** A lista está rolada e isto ficou para cima: rola até aparecer inteiro. */
  trazer: (el: any) => void;
};
/** Quem põe linha nova em cima dos itens (a reserva) pergunta antes. */
export const CalmaDaVenda = createContext<Calma | null>(null);

type Pedido = {
  itens: { productId: string; qty: number }[];
  escolhido: string | null;
  /** A quantidade do escolhido está sendo mudada pela busca (↑). */
  mudando: boolean;
  /** Uma tecla pediu para tirar este item e falta a segunda vez. */
  armada: string | null;
  recuperada: boolean;
};

const corpoDe = (raiz: RefObject<any>): HTMLElement | null => raiz.current?.querySelector?.('[data-testid="caixa-novo-corpo"]') || null;

/** `chegou`: neste desenho a venda apareceu pronta, sem ninguém colocar item por item. */
export function useRolagemDaVenda(raiz: RefObject<any>, p: Pedido): { calma: Calma; chegou: boolean } {
  const antes = useRef<Pedido | null>(null);
  const mexeu = useRef(0), entrou = useRef(0);
  const agora = useRef(p);
  agora.current = p;
  const de = antes.current;
  const chegou = !!p.itens.length && (!de || (!de.itens.length && (p.itens.length > 1 || p.recuperada)) || (p.recuperada && !de.recuperada));

  useLayoutEffect(() => {
    antes.current = { ...p };
    const corpo = corpoDe(raiz);
    if (!WEB || !corpo) return;
    if (chegou) { corpo.scrollTop = 0; return; }
    if (!de) return;
    const era = new Map(de.itens.map((i) => [i.productId, i.qty]));
    const novo = p.itens.filter((i) => !era.has(i.productId)).pop()?.productId || null;
    const subiu = p.itens.filter((i) => i.qty > (era.get(i.productId) ?? i.qty)).pop()?.productId || null;
    if (novo || subiu) entrou.current = Date.now();
    const saiu = p.itens.length < de.itens.length;
    const mexido = p.escolhido && era.has(p.escolhido) && p.itens.some((i) => i.productId === p.escolhido && i.qty !== era.get(i.productId)) ? p.escolhido : null;
    const andou = !saiu && p.escolhido !== de.escolhido ? p.escolhido : null;
    const alvo = novo || subiu || mexido || (p.armada !== de.armada && p.armada) || (p.mudando && !de.mudando && p.escolhido) || andou;
    if (!alvo) return;
    const linha: any = Array.from(corpo.querySelectorAll("[data-item]")).find((l) => l.getAttribute("data-item") === alvo);
    linha?.scrollIntoView?.({ block: "nearest" });
  }, [p.itens, p.escolhido, p.mudando, p.armada, p.recuperada]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const corpo = corpoDe(raiz);
    if (!WEB || !corpo) return;
    const anotar = () => { mexeu.current = Date.now(); };
    corpo.addEventListener("pointerdown", anotar, true);
    corpo.addEventListener("wheel", anotar, { passive: true });
    return () => { corpo.removeEventListener("pointerdown", anotar, true); corpo.removeEventListener("wheel", anotar); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const calma = useMemo<Calma>(() => ({
    ocupada: () => {
      const corpo = corpoDe(raiz);
      if (!WEB || !corpo) return false;
      const foco: any = document.activeElement;
      if (foco && corpo.contains(foco) && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName)) return true;
      if (agora.current.mudando || agora.current.armada) return true;
      const t = Date.now();
      return t - mexeu.current < MEXENDO_MS || (corpo.scrollTop > 0 && t - entrou.current < ENTROU_MS);
    },
    trazer: (el) => {
      const corpo = corpoDe(raiz);
      if (!corpo || !el?.getBoundingClientRect || !(corpo.scrollTop > 0)) return;
      const falta = el.getBoundingClientRect().top - corpo.getBoundingClientRect().top - 10;
      if (falta < 0) corpo.scrollTop = Math.max(0, corpo.scrollTop + falta);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { calma, chegou };
}
