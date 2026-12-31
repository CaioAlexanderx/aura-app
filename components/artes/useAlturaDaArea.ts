import { useLayoutEffect, useRef, useState } from "react";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";

/**
 * O AppShell põe a tela dentro de uma área que rola e cresce com o conteúdo:
 * sem uma altura, o fundo pararia onde o texto acaba. Aqui a tela mede a área.
 * `semOTopo`: no computador a barra do alto mora dentro da área; desconta-a, para
 * a página não rolar por baixo de uma tela que tem algo fixo.
 */
export function useAlturaDaArea(semOTopo = false) {
  const raiz = useRef<any>(null);
  const [altura, setAltura] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!WEB || typeof ResizeObserver === "undefined") return undefined;
    let area: HTMLElement | null = raiz.current?.parentElement || null;
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    if (!area || area === document.body) return undefined;
    const antes = () => {
      let soma = 0;
      for (let e: any = raiz.current; e && e !== area && area!.contains(e); e = e.offsetParent) soma += e.offsetTop;
      return soma;
    };
    const medir = () => setAltura((area!.clientHeight - (semOTopo ? antes() : 0)) || undefined);
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(area);
    return () => olho.disconnect();
  }, [semOTopo]);
  return { raiz, altura };
}
