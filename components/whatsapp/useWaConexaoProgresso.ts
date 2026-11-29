// ============================================================
// useWaConexaoProgresso — o "Quase lá": cada item da conexão virando ✓
//
// Consulta simples, de poucos em poucos segundos, enquanto `ativo`. Para
// quando o servidor diz que acabou. Dois escapes para a tela nunca ficar
// presa: servidor que não responde 3 vezes seguidas (backend antigo ou
// rede) e teto de tempo. Nos dois casos `terminou` vira true e a tela segue
// para o Pronto (o sino avisa o resto).
// ============================================================
import { useEffect, useRef, useState } from "react";
import { waApi, WaConexaoItemEstado, WaConexaoProgresso } from "@/services/waApi";

// 29/11/2026: sem "modelos" (as mensagens prontas de aviso nao existem mais para a lojista): tres passos.
export const ORDEM_NA_TELA = ["numero", "perfil", "eventos"] as const;
const INTERVALO_MS = 2500;
const TETO_MS = 3 * 60 * 1000;
const FALHAS_SEGUIDAS = 3;

export interface UseWaConexaoProgresso {
  itens: WaConexaoItemEstado[];
  /** Todos os itens ok ou erro, ou um dos escapes. */
  terminou: boolean;
}

const VAZIO: WaConexaoItemEstado[] = ORDEM_NA_TELA.map((item) => ({ item, estado: "pendente" }));

export function useWaConexaoProgresso(companyId: string, ativo: boolean, intervaloMs = INTERVALO_MS): UseWaConexaoProgresso {
  const [prog, setProg] = useState<WaConexaoProgresso | null>(null);
  const [escapou, setEscapou] = useState(false);
  const falhas = useRef(0);

  useEffect(() => {
    if (!ativo || !companyId) return;
    let vivo = true;
    let timer: any = null;
    const inicio = Date.now();
    falhas.current = 0;
    setProg(null);
    setEscapou(false);

    const rodada = async () => {
      let acabou = false;
      try {
        const fn: any = (waApi as any).conexaoProgresso;
        if (typeof fn !== "function") throw new Error("sem endpoint");
        const r: WaConexaoProgresso = await fn(companyId);
        if (!vivo) return;
        falhas.current = 0;
        setProg(r);
        acabou = !!r?.concluido;
      } catch {
        falhas.current += 1;
        if (falhas.current >= FALHAS_SEGUIDAS && vivo) { setEscapou(true); acabou = true; }
      }
      if (!vivo) return;
      if (!acabou && Date.now() - inicio >= TETO_MS) { setEscapou(true); acabou = true; }
      if (!acabou) timer = setTimeout(rodada, intervaloMs);
    };
    rodada();
    return () => { vivo = false; if (timer) clearTimeout(timer); };
  }, [ativo, companyId, intervaloMs]);

  const lista = prog?.itens?.length
    ? ORDEM_NA_TELA.map((item) => prog.itens.find((i) => i.item === item) || ({ item, estado: "pendente" } as WaConexaoItemEstado))
    : VAZIO;
  return { itens: lista, terminou: escapou || !!prog?.concluido };
}
