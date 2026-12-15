// ============================================================
// AURA. — Período da aba Comissões (Folha) — 14/12/2026
//
// Presets pedidos pelo Caio: Semana, Quinzena, Mês, Mês anterior e
// Personalizado. Tudo em DATAS de São Paulo ("YYYY-MM-DD", inclusivas) — o
// backend converte para o fuso (GET /employees/commission/summary?from=&to=).
// Mesmo cuidado de utils/vendasPeriodo.ts: nunca o fuso do navegador.
//
//   Semana     segunda a domingo (fechamento semanal de freelancer)
//   Quinzena   1 a 15 ou 16 ao fim do mês
//   Mês        mês-calendário, navegável com ‹ ›
//   Mês anterior  atalho fixo
//   Personalizado data inicial e final livres (ex.: bimestre)
//
// Semana, Quinzena e Mês andam com ‹ › a partir de uma data-âncora.
// ============================================================

export type ComissaoPreset = "semana" | "quinzena" | "mes" | "mes_anterior" | "personalizado";
export type Faixa = { from: string; to: string };

export const COMISSAO_PRESETS: Array<{ key: ComissaoPreset; label: string }> = [
  { key: "semana", label: "Semana" },
  { key: "quinzena", label: "Quinzena" },
  { key: "mes", label: "Mês" },
  { key: "mes_anterior", label: "Mês anterior" },
  { key: "personalizado", label: "Personalizado" },
];

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function pad(n: number) { return String(n).padStart(2, "0"); }

function toIso(d: Date): string {
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

function parse(iso: string): Date {
  const p = iso.split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
}

/** Hoje em São Paulo (UTC-3 fixo, sem horário de verão desde 2019). */
export function hojeSP(now?: number): string {
  return toIso(new Date((now != null ? now : Date.now()) - 3 * 3600000));
}

function fimDoMes(y: number, m0: number): Date {
  return new Date(Date.UTC(y, m0 + 1, 0));
}

/** Faixa do preset que contém `ancora` (YYYY-MM-DD). */
export function faixaDoPreset(
  preset: ComissaoPreset,
  ancora: string,
  custom?: { from?: string | null; to?: string | null },
  now?: number
): Faixa | null {
  const d = parse(ancora);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (preset === "semana") {
    const dow = (d.getUTCDay() + 6) % 7; // segunda = 0
    const ini = new Date(Date.UTC(y, m, d.getUTCDate() - dow));
    const fim = new Date(Date.UTC(y, m, d.getUTCDate() - dow + 6));
    return { from: toIso(ini), to: toIso(fim) };
  }
  if (preset === "quinzena") {
    if (d.getUTCDate() <= 15) return { from: toIso(new Date(Date.UTC(y, m, 1))), to: toIso(new Date(Date.UTC(y, m, 15))) };
    return { from: toIso(new Date(Date.UTC(y, m, 16))), to: toIso(fimDoMes(y, m)) };
  }
  if (preset === "mes") {
    return { from: toIso(new Date(Date.UTC(y, m, 1))), to: toIso(fimDoMes(y, m)) };
  }
  if (preset === "mes_anterior") {
    const h = parse(hojeSP(now));
    const py = h.getUTCFullYear();
    const pm = h.getUTCMonth() - 1;
    return { from: toIso(new Date(Date.UTC(py, pm, 1))), to: toIso(fimDoMes(py, pm)) };
  }
  // personalizado
  if (!custom || !custom.from || !custom.to) return null;
  if (custom.to < custom.from) return null;
  return { from: custom.from, to: custom.to };
}

/** Anda uma semana / quinzena / mês para trás (-1) ou para frente (+1). */
export function andarAncora(preset: ComissaoPreset, ancora: string, delta: number): string {
  const d = parse(ancora);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (preset === "semana") return toIso(new Date(Date.UTC(y, m, d.getUTCDate() + 7 * delta)));
  if (preset === "quinzena") {
    // Quinzenas em sequência: (mês, 1ª) -> (mês, 2ª) -> (mês+1, 1ª) ...
    const idx = (y * 12 + m) * 2 + (d.getUTCDate() <= 15 ? 0 : 1) + delta;
    const mesAbs = Math.floor(idx / 2);
    const metade = idx - mesAbs * 2;
    return toIso(new Date(Date.UTC(Math.floor(mesAbs / 12), mesAbs % 12, metade === 0 ? 1 : 16)));
  }
  if (preset === "mes") return toIso(new Date(Date.UTC(y, m + delta, 1)));
  return ancora;
}

/** Não deixa andar para um período que ainda não começou. */
export function podeAvancar(preset: ComissaoPreset, ancora: string, now?: number): boolean {
  if (preset !== "semana" && preset !== "quinzena" && preset !== "mes") return false;
  const prox = faixaDoPreset(preset, andarAncora(preset, ancora, 1));
  return !!prox && prox.from <= hojeSP(now);
}

export function navegavel(preset: ComissaoPreset): boolean {
  return preset === "semana" || preset === "quinzena" || preset === "mes";
}

function br(iso: string, comAno?: boolean): string {
  const p = iso.split("-");
  return p[2] + "/" + p[1] + (comAno ? "/" + p[0] : "");
}

/** Texto do período para a tela: "Dezembro de 2026", "1ª quinzena de dezembro de 2026"... */
export function rotuloDaFaixa(preset: ComissaoPreset, f: Faixa): string {
  const d = parse(f.from);
  const mes = MESES[d.getUTCMonth()];
  const ano = d.getUTCFullYear();
  if (preset === "mes" || preset === "mes_anterior") return mes.charAt(0).toUpperCase() + mes.slice(1) + " de " + ano;
  if (preset === "quinzena") return (d.getUTCDate() <= 15 ? "1ª" : "2ª") + " quinzena de " + mes + " de " + ano;
  if (preset === "semana") return "Semana de " + br(f.from) + " a " + br(f.to, true);
  return br(f.from, true) + " a " + br(f.to, true);
}

/**
 * Bimestre (jan–fev, mar–abr, ...) que contém `ancora` — atalho no
 * Personalizado para quem fecha comissão a cada dois meses.
 */
export function bimestreDe(ancora: string): Faixa {
  const d = parse(ancora);
  const y = d.getUTCFullYear();
  const m0 = d.getUTCMonth() - (d.getUTCMonth() % 2);
  return { from: toIso(new Date(Date.UTC(y, m0, 1))), to: toIso(fimDoMes(y, m0 + 1)) };
}
