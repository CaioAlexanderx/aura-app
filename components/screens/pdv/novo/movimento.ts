// Caixa novo: o que se mexe em resposta a uma ação. Nada aqui guarda estado nem
// segura tecla, bipe ou clique: a tela já mudou quando a animação começa, e ela só
// acompanha, em peças soltas que somem sozinhas. Só transform e opacity.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LUZ } from "@/components/painel-vidro/tons";

const CURVA = "cubic-bezier(.2,.9,.2,1)";
export const TEMPO = { formas: 440, placa: 620, gota: 430, aceso: 1300, conta: 380, trava: 420, feixe: 620 };

/** Dá para animar? "Reduzir movimento" é lido na hora: ligado, nada se mexe. */
export function podeMover(): boolean {
  if (!WEB || typeof document === "undefined" || typeof document.body?.animate !== "function") return false;
  try { return !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches; } catch { return true; }
}

type Lugar = { x: number; y: number; l: number; a: number };
const lugarDe = (el: Element): Lugar | null => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, l: r.width, a: r.height } : null;
};

// ── Peças soltas (a gota, o feixe, o total que viaja) ──────────────
const soltas = new Map<HTMLElement, () => void>();
function solta(el: HTMLElement, onde: HTMLElement, quadros: Keyframe[], tempo: KeyframeAnimationOptions, aoFim?: () => void) {
  el.setAttribute("aria-hidden", "true");
  el.style.pointerEvents = "none";
  onde.appendChild(el);
  const fim = () => { if (!soltas.delete(el)) return; clearTimeout(trava); el.remove(); aoFim?.(); };
  // Aba em segundo plano não toca animação: a trava tira a peça do mesmo jeito.
  const trava = setTimeout(fim, Number(tempo.duration) + 150);
  soltas.set(el, fim);
  const a = el.animate(quadros, tempo);
  a.onfinish = fim;
  a.oncancel = fim;
}
/** A tela mudou de novo no meio: o que ainda voava some. */
export function pararSoltas() { Array.from(soltas.values()).forEach((fim) => fim()); }

// ── De um lugar para o outro ────────────────────────────────────────
/**
 * As peças marcadas saem de onde estavam quando `passo` muda. A medida de antes é
 * tirada no próprio desenho, com a tela velha ainda no lugar; a tela nova já está
 * pronta (e já aceita tecla) quando a viagem começa.
 */
export function useViagem(raiz: RefObject<any>, passo: string) {
  const ultimo = useRef(passo);
  const antes = useRef<Map<string, Lugar> | null>(null);
  if (ultimo.current !== passo && !antes.current && raiz.current?.querySelectorAll && podeMover()) {
    const m = new Map<string, Lugar>();
    raiz.current.querySelectorAll("[data-viaja]").forEach((el: Element) => { const l = lugarDe(el); if (l) m.set(el.getAttribute("data-viaja")!, l); });
    antes.current = m;
  }
  useLayoutEffect(() => {
    if (ultimo.current === passo) return;
    const chegada = passo === "registrada";
    ultimo.current = passo;
    const de = antes.current;
    antes.current = null;
    pararSoltas();
    if (!de || !raiz.current) return;
    // Mede tudo antes de mexer em qualquer coisa: o navegador faz a conta uma vez só.
    const pecas = (Array.from(raiz.current.querySelectorAll("[data-viaja]")) as HTMLElement[]).map((el) => ({ el, nome: el.getAttribute("data-viaja")! }))
      .filter((x) => de.has(x.nome)).map((x) => ({ ...x, a: de.get(x.nome)!, b: lugarDe(x.el) }));
    pecas.forEach(({ el, nome, a, b }) => {
      if (!b) return;
      const dx = a.x + a.l / 2 - (b.x + b.l / 2), dy = a.y + a.a / 2 - (b.y + b.a / 2);
      const escala = Math.min(1.4, Math.max(0.6, nome === "total" ? a.a / b.a : a.l / b.l));
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(escala - 1) < 0.02) return;
      const quadros: Keyframe[] = [{ transform: `translate(${dx}px,${dy}px) scale(${escala})` }, { transform: "none" }];
      if (!(chegada && nome === "total")) { el.animate(quadros, { duration: TEMPO.formas, easing: CURVA }); return; }
      // Até a placa quem viaja é uma cópia: o número de verdade mora dentro do que rola e seria cortado.
      const copia = el.cloneNode(true) as HTMLElement;
      copia.removeAttribute("data-testid");
      copia.removeAttribute("data-viaja");
      Object.assign(copia.style, { position: "fixed", left: b.x + "px", top: b.y + "px", width: b.l + "px", height: b.a + "px", margin: "0", zIndex: "90" });
      const some = el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: TEMPO.placa + 150 });
      solta(copia, document.body, quadros, { duration: TEMPO.placa, easing: CURVA }, () => some.cancel());
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo]);
}

// ── O produto que entra ─────────────────────────────────────────────
/** De onde o próximo item sai: o cartão clicado ou a busca. Vale por pouco: abrir o tamanho e escolher leva uns segundos. */
let origem: { x: number; y: number; quando: number } | null = null;
const VALE_MS = 8000;
export function saiuDe(x: number, y: number) { origem = { x, y, quando: Date.now() }; }
export function saiuDaBusca() {
  const el = typeof document === "undefined" ? null : document.querySelector('[data-cx="busca"]');
  const l = el && lugarDe(el);
  if (l) saiuDe(l.x + 40, l.y + l.a / 2);
}

let voando = 0;
function gota(de: { x: number; y: number }, alvo: Lugar) {
  if (voando >= 3) return;
  voando += 1;
  const el = document.createElement("i");
  Object.assign(el.style, {
    position: "fixed", left: "-4.5px", top: "-4.5px", width: "9px", height: "9px", borderRadius: "50%", background: "#fff", zIndex: "90",
    boxShadow: `0 0 0 1.5px ${C.acc2},0 0 16px 5px ${LUZ.acesa}`,
  });
  const ate = { x: alvo.x + 24, y: alvo.y + alvo.a / 2 };
  const topo = { x: (de.x + ate.x) / 2, y: Math.min(de.y, ate.y) - 54 };
  const quadros: Keyframe[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, u = 1 - t;
    const x = u * u * de.x + 2 * u * t * topo.x + t * t * ate.x, y = u * u * de.y + 2 * u * t * topo.y + t * t * ate.y;
    quadros.push({ transform: `translate(${x}px,${y}px)`, opacity: i === 10 ? 0 : 1 });
  }
  solta(el, document.body, quadros, { duration: TEMPO.gota, easing: "cubic-bezier(.4,.1,.5,1)" }, () => { voando -= 1; });
}

/** O item aceso por 1,3 s, sem mexer na linha: uma luz por cima, que não recebe clique. */
function acender(linha: HTMLElement) {
  const el = document.createElement("i");
  Object.assign(el.style, { position: "absolute", inset: "3px -10px", borderRadius: "14px", background: C.sel, boxShadow: `0 0 0 1px ${LUZ.acesa},0 0 22px ${LUZ.halo}`, opacity: "0" });
  solta(el, linha, [{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: TEMPO.aceso, easing: "ease-out" });
}

/** Acompanha a quantidade de cada linha (`data-item`) e mostra o que entrou. `chegou`: a venda veio pronta, e ninguém fez nada agora. */
export function useProdutoQueEntra(raiz: RefObject<any>, itens: { productId: string; qty: number }[], chegou: boolean, /** Os itens estão fora da vista: a gota vai para cá. */ fora?: () => Element | null) {
  const antes = useRef<Map<string, number> | null>(null);
  useLayoutEffect(() => {
    const de = antes.current;
    antes.current = new Map(itens.map((i) => [i.productId, i.qty]));
    if (!de || !raiz.current?.querySelectorAll) return;
    const subiram = itens.filter((i) => i.qty > (de.get(i.productId) || 0));
    if (!subiram.length) return;
    const daqui = origem && Date.now() - origem.quando < VALE_MS ? origem : null;
    origem = null;
    if (chegou || !podeMover()) return;
    // Primeiro o item aparece; a luz e a gota são montadas logo depois, sem atrasar ninguém.
    requestAnimationFrame(() => setTimeout(() => {
      if (fora) { const el = daqui && fora(), l = el && lugarDe(el); if (daqui && l) gota(daqui, l); return; }
      const linhas: HTMLElement[] = Array.from(raiz.current?.querySelectorAll?.("[data-item]") || []);
      const vistas = subiram.map((i) => linhas.find((l) => l.getAttribute("data-item") === i.productId)).filter(Boolean) as HTMLElement[];
      const lugares = daqui ? vistas.map(lugarDe) : [];
      vistas.forEach((linha, n) => {
        const qtd: any = linha.querySelector('[data-testid^="carrinho-qty-"]');
        qtd?.animate?.([{ transform: "none" }, { transform: "translateY(-3px)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
        if (!daqui) return; // o + da linha não lança nada: só o número responde
        acender(linha);
        const alvo = lugares[n];
        if (alvo) gota(daqui, alvo);
      });
    }, 0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itens]);
}

// ── O bipe ───────────────────────────────────────────────────────────
/** O feixe atravessa a busca, uma vez por leitura. */
export function passarFeixe() {
  if (!podeMover()) return;
  const busca: any = document.querySelector('[data-cx="busca"]');
  if (!busca) return;
  const janela = document.createElement("i");
  Object.assign(janela.style, { position: "absolute", inset: "0", borderRadius: "inherit", overflow: "hidden" });
  const luz = document.createElement("i");
  Object.assign(luz.style, { position: "absolute", top: "0", bottom: "0", left: "0", width: "22%", background: `linear-gradient(90deg,transparent,${LUZ.acesa},transparent)` });
  janela.appendChild(luz);
  luz.animate([{ transform: "translateX(-110%) skewX(-18deg)" }, { transform: "translateX(470%) skewX(-18deg)" }], { duration: TEMPO.feixe, easing: "ease-out", fill: "both" });
  solta(janela, busca, [{ opacity: 1 }, { opacity: 1 }], { duration: TEMPO.feixe });
}

// ── O total ──────────────────────────────────────────────────────────
/** O número anda do valor de antes ao de agora. O texto do React é sempre o final, e é ele que fica. */
export function useTotalQueConta(ref: RefObject<any>, valor: number, escrever: (n: number) => string, quieto = false) {
  const visto = useRef(valor);
  useLayoutEffect(() => {
    const de = visto.current;
    visto.current = valor;
    const no: Text | null = ref.current?.firstChild || null;
    if (de === valor || quieto || !no || no.nodeType !== 3 || !podeMover()) return;
    const final = escrever(valor);
    const inicio = performance.now();
    let quadro = 0, acabou = false;
    const fim = () => { if (acabou) return; acabou = true; cancelAnimationFrame(quadro); clearTimeout(trava); };
    const passo = () => {
      if (acabou) return;
      const t = Math.min(1, (performance.now() - inicio) / TEMPO.conta);
      const agora = de + (valor - de) * (1 - Math.pow(1 - t, 3));
      visto.current = t < 1 ? agora : valor;
      no.nodeValue = t < 1 ? escrever(Math.round(agora * 100) / 100) : final;
      if (t < 1) quadro = requestAnimationFrame(passo); else fim();
    };
    const trava = setTimeout(() => { if (acabou) return; no.nodeValue = final; visto.current = valor; fim(); }, TEMPO.trava);
    passo();
    return () => { if (!acabou) { fim(); no.nodeValue = final; } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
}
