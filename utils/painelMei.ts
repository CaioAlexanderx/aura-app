// ============================================================
// AURA. — Painel do MEI (reforma 2027, F1-3, aprovado pelo Caio em 21/12/2026)
//
// Mockup aprovado (é o visual): reforma-2027/f1-3-painel-mei/index.html.
//
// Na loja MEI, o gráfico do cartão principal do Painel troca a linha dos
// últimos 7 dias pelo faturamento do ano subindo até o limite. Só números,
// nenhuma frase: "MEI 2026 · R$ 52.900 de R$ 81.000 · 65%". A cor avisa no
// lugar da frase. Regra pura, sem React, para ser testável no Jest.
//
// Tudo vem do servidor (GET /companies/:id/obligations/mei): os 12 totais do
// mês, o limite (já proporcional no ano da abertura), o percentual e o nível.
// O app não recalcula percentual nem limite. Em 01/01 o servidor já devolve
// o ano novo, o limite novo e os meses zerados.
// ============================================================
import type { MeiAlerta, MeiResumo } from "@/utils/meiNumeros";

/** O que o cartão desenha. */
export type GraficoMei = {
  ano: number;
  /** 12 totais do mês (jan..dez), do servidor. */
  porMes: number[];
  faturamento: number;
  limite: number;
  /** used_pct do servidor (1 casa, truncado). */
  usadoPct: number;
  alertLevel: MeiAlerta | null;
  /** 0 = janeiro. Mês de hoje no servidor (horário de Brasília). */
  mesAtual: number;
  /** 0 = janeiro. Loja aberta no ano: o mês da abertura. */
  mesInicio: number;
};

// Branco até 59%, creme de 60% a 79%, âmbar de 80% a 99%, laranja de 100% em
// diante. Sem vermelho. Cores do mockup, sobre o violeta do cartão.
export const COR_DO_ALERTA = {
  normal: "#ffffff",
  info: "#fde68a",
  warning: "#fbbf24",
  critical: "#fb923c",
} as const;

export function corDoAlerta(nivel: MeiAlerta | null | undefined): string {
  if (nivel === "info" || nivel === "warning" || nivel === "critical") return COR_DO_ALERTA[nivel];
  return COR_DO_ALERTA.normal;
}

/**
 * Só a loja MEI com os números do servidor. Sem os 12 meses (backend antigo,
 * erro, loja fora do MEI): null, e o cartão fica com a linha de hoje.
 */
export function graficoDoMei(m: MeiResumo | null | undefined): GraficoMei | null {
  if (!m || !m.doServidor || m.eMei !== true) return null;
  if (!m.porMes || m.porMes.length !== 12 || !m.ano || !m.hoje) return null;
  if (m.faturamentoDoAno === null || m.usadoPct === null || !(m.limite > 0)) return null;
  const mesAtual = parseInt(m.hoje.slice(5, 7), 10) - 1;
  if (!(mesAtual >= 0 && mesAtual <= 11)) return null;
  const mesInicio = Math.min(mesAtual, Math.max(0, 12 - (m.mesesDeAtividade || 12)));
  return {
    ano: m.ano,
    porMes: m.porMes,
    faturamento: m.faturamentoDoAno,
    limite: m.limite,
    usadoPct: m.usadoPct,
    alertLevel: m.alertLevel,
    mesAtual,
    mesInicio,
  };
}

/**
 * Acumulado do ano, do mês de início até o mês atual: [mês, total até ali].
 * O último ponto é o faturamento do ano (os 12 do servidor somam ele).
 */
export function acumuladoDoAno(g: Pick<GraficoMei, "porMes" | "mesAtual" | "mesInicio">): [number, number][] {
  const out: [number, number][] = [];
  let somaC = 0;
  for (let i = 0; i <= g.mesAtual; i++) {
    somaC += Math.round((g.porMes[i] || 0) * 100);
    if (i >= g.mesInicio) out.push([i, somaC / 100]);
  }
  return out;
}

/** "R$ 52.900": reais inteiros, sem centavos (o mockup). Para baixo, como o %. */
export function reaisInteiros(v: number): string {
  const n = Math.floor((Number(v) || 0) + 1e-9);
  return "R$ " + n.toLocaleString("pt-BR");
}

/** Percentual sempre para baixo, sem casa decimal: "65%". */
export function pctDoLimite(usadoPct: number): string {
  return Math.floor((Number(usadoPct) || 0) + 1e-9) + "%";
}

/** Rótulo do gráfico: título, valor, limite e percentual (texto aprovado). */
export function rotuloDoMei(g: Pick<GraficoMei, "ano" | "faturamento" | "limite" | "usadoPct">) {
  return {
    titulo: "MEI " + g.ano,
    valor: reaisInteiros(g.faturamento),
    limite: "de " + reaisInteiros(Math.round(g.limite)),
    pct: pctDoLimite(g.usadoPct),
  };
}

// ── Toque no gráfico ─────────────────────────────────────────────
// Abre o Financeiro, em Retirada, e desce até o quadro do MEI. Sem acesso ao
// Financeiro (módulo do plano ou permissão da pessoa): null, não clicável.
export const ROTA_DO_QUADRO_MEI = "/financeiro/retirada?quadro=mei";

export function rotaDoGraficoMei(modulosVisiveis: { has: (m: string) => boolean }): string | null {
  return modulosVisiveis.has("financeiro") ? ROTA_DO_QUADRO_MEI : null;
}

// ── Desenho (mesmas medidas do mockup: 380 × 130) ────────────────
export const LARGURA = 380;
export const ALTURA = 130;
const BASE = 108;
const SUBIDA = 92;

export const MESES_DO_EIXO: [number, string][] = [[0, "jan"], [3, "abr"], [6, "jul"], [9, "out"], [11, "dez"]];

export function xDoMes(m: number): number {
  return 4 + (m * (LARGURA - 8)) / 11;
}

export type DesenhoMei = {
  yLimite: number;
  base: number;
  /** "M x y L x y ..." da curva; null com um ponto só (janeiro). */
  linha: string | null;
  /** Área sob a curva; null com um ponto só. */
  area: string | null;
  ponto: { x: number; y: number };
};

/**
 * Coordenadas do gráfico. Teto pontilhado no limite; acima do limite a escala
 * acompanha o valor (2% de folga).
 */
export function desenhoDoMei(g: GraficoMei): DesenhoMei {
  const ac = acumuladoDoAno(g);
  const maior = ac.reduce((m, p) => Math.max(m, p[1]), 0);
  const topo = Math.max(g.limite, maior * 1.02) || 1;
  const y = (v: number) => BASE - (Math.max(0, v) / topo) * SUBIDA;
  const pts = ac.map((p) => xDoMes(p[0]).toFixed(1) + " " + y(p[1]).toFixed(1));
  const ultimo = ac[ac.length - 1] || [g.mesAtual, 0];
  const linha = ac.length > 1 ? "M" + pts.join(" L") : null;
  const area = ac.length > 1
    ? "M" + pts.join(" L") + " L" + xDoMes(ultimo[0]).toFixed(1) + " " + BASE + " L" + xDoMes(ac[0][0]).toFixed(1) + " " + BASE + "Z"
    : null;
  return {
    yLimite: Number(y(g.limite).toFixed(1)),
    base: BASE,
    linha,
    area,
    ponto: { x: Number(xDoMes(ultimo[0]).toFixed(1)), y: Number(y(ultimo[1]).toFixed(1)) },
  };
}

// ── Faixa da nota fiscal (D3) ────────────────────────────────────
// Aparece a partir de 28/12/2026, 00h em Brasília (03h UTC).
export const FAIXA_DA_NOTA_DESDE = Date.UTC(2026, 11, 28, 3, 0, 0);

export function faixaDaNotaLigada(agora: Date = new Date()): boolean {
  return agora.getTime() >= FAIXA_DA_NOTA_DESDE;
}

// Título da faixa: antes da regra valer, "A partir de"; da virada em
// diante, "Desde". A regra vale em 01/01/2027, 00h em Brasília (03h UTC).
export const REGRA_DA_NOTA_DESDE = Date.UTC(2027, 0, 1, 3, 0, 0);

export function tituloDaRegraDaNota(agora: Date = new Date()): string {
  return agora.getTime() >= REGRA_DA_NOTA_DESDE
    ? "Desde 1º de janeiro de 2027, toda venda do MEI precisa de nota fiscal"
    : "A partir de 1º de janeiro de 2027, toda venda do MEI precisa de nota fiscal";
}

// "Agora não": some por 7 dias, guardado por empresa no aparelho.
export const DIAS_DO_AGORA_NAO = 7;
const CHAVE_AGORA_NAO = "aura_faixa_nota_mei_ate:";

export function chaveDoAgoraNao(companyId: string): string {
  return CHAVE_AGORA_NAO + companyId;
}

export function faixaAdiada(companyId: string | null | undefined, agora: Date = new Date()): boolean {
  if (!companyId) return false;
  try {
    if (typeof localStorage === "undefined") return false;
    const ate = Number(localStorage.getItem(chaveDoAgoraNao(companyId)));
    return Number.isFinite(ate) && ate > agora.getTime();
  } catch {
    return false;
  }
}

export function adiarFaixa(companyId: string, agora: Date = new Date()): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(chaveDoAgoraNao(companyId), String(agora.getTime() + DIAS_DO_AGORA_NAO * 86400000));
  } catch {
    // sem storage, vale só nesta tela
  }
}

/**
 * Estado da faixa pelo ponto em que a loja está (mockup, estados a, b, c, d):
 *   a  sem nota ligada            b  sem inscrição estadual
 *   c  com a equipe Aura (pedido) d  nota ligada, automática desligada
 *   null  nota e emissão automática ligadas: sem faixa.
 * Sem a prontidão do servidor (erro, rota antiga): a.
 */
export type EstadoDaFaixa = "a" | "b" | "c" | "d";

type ProntidaoMinima = {
  situacao: string;
  emissao_automatica?: boolean;
  itens?: { chave: string; pronto: boolean; motivo: string | null }[];
};

export function estadoDaFaixa(p: ProntidaoMinima | null | undefined): EstadoDaFaixa | null {
  if (!p) return "a";
  if (p.situacao === "ativa") return p.emissao_automatica ? null : "d";
  if (p.situacao === "com_a_equipe") return "c";
  const ie = (p.itens || []).find((i) => i.chave === "ie");
  if (ie && !ie.pronto && (ie.motivo === "falta_ie" || ie.motivo === "ie_invalida")) return "b";
  return "a";
}
