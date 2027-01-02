// ============================================================
// useAreaVisivel (02/01/2027) — o teclado da tela no Caixa novo.
//
// Na maioria dos celulares o teclado virtual não encolhe a página: ele cobre o pé
// dela, e só a "janela visível" (visualViewport) fica menor. Em alguns a página
// encolhe junto. Por isso a conta é contra a maior altura já vista. Aqui sai o que o Caixa precisa
// saber: se o teclado está aberto e qual pedaço da tela sobrou. Fora disso o
// valor é sempre o mesmo, e a tela não redesenha por causa de rolagem ou zoom.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { focoEmCampo } from "@/utils/atalhosDoCaixa";

export type AreaVisivel = {
  /** O teclado da tela está aberto. */
  teclado: boolean;
  /** Onde a parte visível começa e quanto ela mede. Só valem com o teclado. */
  topo: number; altura: number;
};
export const SEM_TECLADO: AreaVisivel = { teclado: false, topo: 0, altura: 0 };
/** Menos que isto é a barra do navegador aparecendo. */
const TECLADO_MINIMO = 150;

export function lerAreaVisivel(cheia = 0): AreaVisivel {
  const vv: any = Platform.OS === "web" && typeof window !== "undefined" ? (window as any).visualViewport : null;
  // Com a página ampliada (pinça) a janela também encolhe, e não é teclado.
  if (!vv || vv.scale > 1.05 || !(Math.max(cheia, window.innerHeight) - vv.height > TECLADO_MINIMO) || !focoEmCampo(document.activeElement)) return SEM_TECLADO;
  return { teclado: true, topo: Math.max(0, Math.round(vv.offsetTop || 0)), altura: Math.round(vv.height) };
}

export function useAreaVisivel(ligado: boolean): AreaVisivel {
  const [area, setArea] = useState<AreaVisivel>(SEM_TECLADO);
  useEffect(() => {
    const vv: any = ligado && Platform.OS === "web" && typeof window !== "undefined" ? (window as any).visualViewport : null;
    if (!vv) return;
    let quadro = 0, largura = window.innerWidth, cheia = window.innerHeight;
    const ler = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        if (window.innerWidth !== largura) { largura = window.innerWidth; cheia = 0; }
        cheia = Math.max(cheia, window.innerHeight);
        const n = lerAreaVisivel(cheia);
        setArea((a) => (a.teclado === n.teclado && a.topo === n.topo && a.altura === n.altura ? a : n));
      });
    };
    vv.addEventListener("resize", ler);
    vv.addEventListener("scroll", ler);
    return () => { cancelAnimationFrame(quadro); vv.removeEventListener("resize", ler); vv.removeEventListener("scroll", ler); };
  }, [ligado]);
  return ligado ? area : SEM_TECLADO;
}

/** A altura da janela sem contar o teclado: com um campo em uso ela só cresce, e a tela não troca de arranjo no meio da digitação. */
export function useAlturaSemTeclado(ligado: boolean, largura: number, altura: number): number {
  const guardada = useRef({ largura, altura });
  const g = guardada.current;
  if (!ligado || g.largura !== largura || altura >= g.altura || typeof document === "undefined" || !focoEmCampo(document.activeElement)) guardada.current = { largura, altura };
  return guardada.current.altura;
}
