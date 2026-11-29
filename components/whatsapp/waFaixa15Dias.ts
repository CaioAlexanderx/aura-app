// ============================================================
// waFaixa15Dias — a faixa dos 15 dias do Essencial (contrato E1, 29/11/2026)
//
// O Essencial que assina ganha 15 dias do WhatsApp da loja na Aura, com tudo do Negócio, uma vez.
// Nada de avisos nem novidades: a faixa só diz até quando vai, o que fica depois e, sem número,
// que falta conectar. A data vem do servidor (company.whatsapp_loja.bonus_ate, fase "bonus").
// ============================================================

/** Dia de calendário em São Paulo (UTC-3, sem horário de verão) de um instante. */
function diaSP(ms: number): number {
  return Math.floor((ms - 3 * 3600000) / 86400000);
}

/** "12/12" de um ISO, no fuso de São Paulo. */
function diaMes(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3600000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface FaixaDos15Dias {
  /** "WhatsApp da loja na Aura até 08/12 · Faltam 9 dias" */
  titulo: string;
  texto: string;
  faltam: string;
  /** O que acontece no fim, na mesma faixa (um card só). */
  depois: string;
}

/**
 * `bonusAte`: fim dos 15 dias (ISO), do servidor. Sem ela, ou inválida, não afirma nada.
 * `conectado`: dado real do status do número; só `false` (status lido, sem número) pede para conectar.
 */
export function faixaDos15Dias(bonusAte: string | null | undefined, hoje: Date = new Date(), conectado?: boolean | null): FaixaDos15Dias | null {
  if (!bonusAte) return null;
  const fim = new Date(bonusAte);
  if (!Number.isFinite(fim.getTime())) return null;
  // Dias de calendário em São Paulo: o fim é 23:59:59 do 15º dia e o fuso do navegador não conta.
  const dias = Math.max(0, diaSP(fim.getTime()) - diaSP(hoje.getTime()));
  const dia = diaMes(bonusAte);
  const faltam = dias === 0 ? "Termina hoje" : dias === 1 ? "Falta 1 dia" : `Faltam ${dias} dias`;
  return {
    titulo: `WhatsApp da loja na Aura até ${dia} · ${faltam}`,
    texto: conectado === false
      ? "Conecte o número da loja para começar: são 15 dias com as conversas e a ficha de cada cliente."
      : "São 15 dias de WhatsApp da loja na Aura: as conversas com a ficha de cada cliente, e produto, orçamento e Pix em um toque.",
    faltam,
    depois: `Depois de ${dia}, as conversas saem da Aura. O WhatsApp do celular continua, e o botão de chamar a cliente pelo celular fica.`,
  };
}
