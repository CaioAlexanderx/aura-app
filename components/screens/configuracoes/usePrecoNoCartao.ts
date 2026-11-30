import { useState } from "react";
import type { PdvSettings } from "@/services/api";
import { fmtPct, fmtReais, precoNoCartaoAutomatico } from "@/utils/precoNoCartao";

// ============================================================
// AURA. — "Cobro mais no cartão": a lógica de gravação e os textos
//
// 29/11/2026 (Configurações em grupos, PR B): extraída da CardPriceSection,
// sem mudar o comportamento, para ela e o bloco novo "Cartão" de Caixa e
// vendas usarem a mesma regra: o % grava ao sair do campo ou no Enter (um PUT
// por número, não um por tecla), o aviso de "reimprima as etiquetas" aparece
// depois de gravar, e a contagem só aparece com um % de verdade gravado.
// ============================================================

export type ContagemDoCartao = { auto: number; manual: number } | null | undefined;

export function usePrecoNoCartao(
  display: PdvSettings,
  onToggle: (key: keyof PdvSettings, value: boolean | number) => unknown,
) {
  const [pctInput, setPctInput] = useState<string>("");
  // % que ESTA sessão mudou — o aviso de "reimprima as etiquetas" aparece
  // depois de gravar, com o número novo.
  const [pctMudou, setPctMudou] = useState(false);
  const ligado = display.card_price_enabled === true;
  const pctSalvo = display.card_price_pct == null ? null : Number(display.card_price_pct);
  const pct = pctSalvo != null && isFinite(pctSalvo) ? pctSalvo : 0;

  function commitPct(raw: string) {
    if (!raw.trim()) return;
    const n = Math.max(0, Math.min(100, Number(raw.replace(",", ".").replace(/[^\d.]/g, "")) || 0));
    if (n !== pctSalvo) {
      onToggle("card_price_pct", n);
      setPctMudou(true);
    }
  }

  // 23/09/2026 (QA em produção): recém-ligado, card_price_pct ainda é null
  // e `pct` cai pra 0 só pra fazer a conta do exemplo — mas mostrar "34
  // produtos seguem os 0%" não faz sentido nenhum. A contagem só aparece
  // com um % de verdade gravado.
  const temPct = pctSalvo != null && pctSalvo > 0;

  return {
    ligado, pct, pctSalvo, temPct, pctMudou,
    /** O % foi gravado por fora (campo que salva sozinho): mostra o aviso de reimprimir as etiquetas. */
    marcarMudou: () => setPctMudou(true),
    valorDoCampo: pctInput || (pctSalvo == null ? "" : fmtPct(pctSalvo)),
    digitar: (v: string) => setPctInput(v.replace(/[^\d,.]/g, "")),
    sair: () => { commitPct(pctInput); setPctInput(""); },
    enviar: () => { commitPct(pctInput); setPctInput(""); },
  };
}

export const TEXTOS_DO_PRECO_NO_CARTAO = {
  semPct: "Digite quanto a mais o cliente paga no cartão. Dá para ajustar produto a produto no cadastro.",
  exemplo: (pct: number) => "Um produto de R$ 100,00 sai a " + fmtReais(precoNoCartaoAutomatico(100, pct)) + " no cartão — no débito e no crédito.",
  seguem: (auto: number, pct: number) => auto + (auto === 1 ? " produto segue os " : " produtos seguem os ") + fmtPct(pct) + "%",
  ajustados: (manual: number) => manual + " com preço no cartão ajustado à mão",
  aviso: (contagem: ContagemDoCartao, pct: number) =>
    (contagem ? "Os " + contagem.auto + " produtos automáticos passam" : "Os produtos automáticos passam") +
    " a cobrar " + fmtPct(pct) + "% a mais no cartão." +
    (contagem && contagem.manual > 0 ? " Os " + contagem.manual + " ajustados à mão não mudam." : "") +
    " Reimprima as etiquetas (Estoque › Etiquetas) — as da prateleira mostram o preço antigo.",
  lei: "Taxa da maquininha é o que a maquininha fica de você; o preço no cartão é o que o cliente paga a mais. Pode cobrar diferente no cartão (Lei 13.455/2017), desde que o cliente veja os dois preços — a Aura mostra os dois no Caixa e imprime os dois na etiqueta e no orçamento.",
} as const;
