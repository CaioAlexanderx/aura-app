// ============================================================
// AURA. — Troca: o aviso de produto vencido do Caixa nos itens novos
// (29/12/2026, qa-pf-01)
//
// O que a cliente leva na troca sai do estoque como numa venda. As mesmas
// regras e a mesma janela do Caixa (utils/vencidoNoCaixa, AvisoDeVencido):
// pergunta quando a quantidade alcança o lote vencido. Controle de lote e
// validade desligado: nenhuma chamada e nada na tela.
// ============================================================
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AvisoDeVencido } from "@/components/screens/pdv/AvisoDeVencido";
import { useLoteValidade } from "@/hooks/useLoteValidade";
import { validadesApi, type RespostaDoCaixa } from "@/services/validadesApi";
import { chaveDoVencido, limparConferidos, mapaDoVencido, noCarrinhoDe, precisaPerguntar, type AvisoDeVencidoDados } from "@/utils/vencidoNoCaixa";
import type { NewEntry } from "./types";

type Alvo = { product_id: string; variant_id?: string | null; name: string | null };

export function useVencidoNaTroca(companyId: string | null | undefined, entries: NewEntry[]): {
  /** Mais uma unidade alcança o lote vencido? Abre o aviso e devolve true. */
  perguntar: (alvo: Alvo, seguir: () => void) => boolean;
  aberto: boolean;
  janela: ReactNode;
} {
  const { ligado, modo } = useLoteValidade();
  const [resposta, setResposta] = useState<RespostaDoCaixa | null>(null);
  const [aviso, setAviso] = useState<(AvisoDeVencidoDados & { chave: string; seguir: () => void }) | null>(null);
  const conferidos = useRef<Set<string>>(new Set());
  const linhas = useMemo(() => entries.map((e) => ({ productId: chaveDoVencido(e.product_id || "", e.variant_id), qty: e.quantity })), [entries]);

  useEffect(() => {
    if (!ligado || !companyId) { setResposta(null); return; }
    let vivo = true;
    // Sem resposta, a troca segue sem o aviso (o servidor confere de novo).
    validadesApi.doCaixa(companyId).then((r) => { if (vivo) setResposta(r); }, () => {});
    return () => { vivo = false; };
  }, [ligado, companyId]);
  useEffect(() => { limparConferidos(conferidos.current, linhas); }, [linhas]);

  const mapa = useMemo(() => mapaDoVencido(ligado ? resposta : null), [ligado, resposta]);

  function perguntar(alvo: Alvo, seguir: () => void): boolean {
    const chave = chaveDoVencido(alvo.product_id, alvo.variant_id);
    const item = mapa.get(chave);
    if (!precisaPerguntar({ modo, conferidos: conferidos.current, chave, item, noCarrinho: noCarrinhoDe(linhas, chave) })) return false;
    setAviso({ nome: alvo.name || "", lote: item!.lote || null, validade: item!.validade || null, modo, chave, seguir });
    return true;
  }

  return {
    perguntar,
    aberto: !!aviso,
    janela: (
      <AvisoDeVencido
        aviso={aviso}
        onNaoVender={() => setAviso(null)}
        onVender={() => {
          setAviso(null);
          if (!aviso || aviso.modo === "trava") return;
          conferidos.current.add(aviso.chave);
          aviso.seguir();
        }}
      />
    ),
  };
}
