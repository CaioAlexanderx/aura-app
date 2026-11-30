import { useEffect, useRef, useState } from "react";
import type { PdvSettings } from "@/services/api";
import { parsePercent, formatPercent } from "@/utils/parsePercent";

// ============================================================
// AURA. — Gravação da taxa da maquininha (hook compartilhado)
//
// 29/11/2026 (Configurações em grupos, PR B): a lógica que morava dentro da
// CardFeeSection, extraída sem mudar uma linha de comportamento, para a
// CardFeeSection (o Studio usa) e o bloco novo "Cartão" de Caixa e vendas
// gravarem do mesmo jeito. O render de cada um é só aparência.
//
// Regras (10/11/2026, incidente das 14 lojas com a taxa ligada e tudo em 0%):
// grava ao digitar (com uma pausa de 700 ms), ao sair do campo (blur), no
// Enter e ao desmontar com algo digitado e ainda não gravado. O campo nunca
// trava durante o save. Vírgula e ponto valem como decimal, até 2 casas.
// ============================================================

export type PctKey = "card_fee_credit_pct" | "card_fee_debit_pct" | "card_fee_pix_pct";
export const PCT_KEYS: PctKey[] = ["card_fee_credit_pct", "card_fee_debit_pct", "card_fee_pix_pct"];

/** Espera depois da última tecla antes de gravar a alíquota digitada. */
export const CARD_FEE_DEBOUNCE_MS = 700;

export type CampoDaTaxa = {
  /** O que o campo mostra: o digitado (se houver) ou o salvo. */
  valor: string;
  digitar: (texto: string) => void;
  /** Saiu do campo (blur): grava e volta a mostrar o salvo. */
  sair: () => void;
  /** Enter: grava agora. */
  enviar: () => void;
};

export function useTaxaDaMaquininha(
  display: PdvSettings,
  onToggle: (key: keyof PdvSettings, value: boolean | number) => unknown,
) {
  // Cada campo guarda o texto em edição separadamente.
  // null = campo intocado (mostra o valor salvo); "" = a lojista apagou.
  const [creditFeeInput, setCreditFeeInput] = useState<string | null>(null);
  const [debitFeeInput, setDebitFeeInput] = useState<string | null>(null);
  const [pixFeeInput, setPixFeeInput] = useState<string | null>(null);

  // Refs: o timer e a desmontagem precisam do texto e do display MAIS
  // RECENTES, não dos que estavam no render em que o timer nasceu.
  const rascunho = useRef<Record<PctKey, string | null>>({ card_fee_credit_pct: null, card_fee_debit_pct: null, card_fee_pix_pct: null });
  const timers = useRef<Partial<Record<PctKey, ReturnType<typeof setTimeout>>>>({});
  const atual = useRef({ display, onToggle });
  atual.current = { display, onToggle };

  const setters: Record<PctKey, (v: string | null) => void> = {
    card_fee_credit_pct: setCreditFeeInput,
    card_fee_debit_pct: setDebitFeeInput,
    card_fee_pix_pct: setPixFeeInput,
  };
  const inputs: Record<PctKey, string | null> = {
    card_fee_credit_pct: creditFeeInput,
    card_fee_debit_pct: debitFeeInput,
    card_fee_pix_pct: pixFeeInput,
  };

  function commitPct(key: PctKey) {
    const t = timers.current[key];
    if (t) { clearTimeout(t); delete timers.current[key]; }
    const raw = rascunho.current[key];
    if (raw === null) return; // não mexeu no campo: nada a gravar
    // Vírgula e ponto valem como decimal ("11,52" = 11.52), até 2 casas.
    const n = parsePercent(raw, 100);
    const { display: d, onToggle: gravar } = atual.current;
    if (n !== Number(d[key] || 0)) gravar(key, n);
  }

  function digitar(key: PctKey, texto: string) {
    rascunho.current[key] = texto;
    setters[key](texto);
    const t = timers.current[key];
    if (t) clearTimeout(t);
    timers.current[key] = setTimeout(() => commitPct(key), CARD_FEE_DEBOUNCE_MS);
  }

  function sair(key: PctKey) {
    commitPct(key);
    rascunho.current[key] = null;
    setters[key](null);
  }

  // Saiu da tela com algo digitado e ainda não gravado (a pausa não
  // terminou e o blur não veio): grava agora.
  useEffect(() => () => { PCT_KEYS.forEach(commitPct); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Vale o que está na tela: o digitado (se houver) ou o salvo.
  const efetivo = (key: PctKey) => (inputs[key] !== null ? parsePercent(inputs[key] as string, 100) : Number(display[key] || 0));
  const tudoZerado = efetivo("card_fee_credit_pct") <= 0 && efetivo("card_fee_debit_pct") <= 0 && efetivo("card_fee_pix_pct") <= 0;

  function campo(key: PctKey): CampoDaTaxa {
    return {
      valor: inputs[key] ?? formatPercent(display[key]),
      digitar: (texto) => digitar(key, texto),
      sair: () => sair(key),
      enviar: () => commitPct(key),
    };
  }

  return { campo, tudoZerado };
}
