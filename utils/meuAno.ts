// ============================================================
// AURA. — "Meu ano" da loja MEI e o menu curto (30/12/2026)
//
// Mockup aprovado: F5-Sou-MEI (tela 5.5). Regras sem React.
//
// Nenhuma conta do limite mora aqui: ano, percentual, faixa, vendas e notas
// vêm do servidor (GET /companies/:id/obligations/mei?mes=atual). Este arquivo
// só escolhe as palavras e a altura das barras. O ano escrito na tela é o do
// servidor (dia de Brasília): em 31/12 às 23h59 ainda é o ano que acaba.
// ============================================================
import { NOMES_DOS_MESES, reais } from "@/components/calendario-financeiro/regras";
import type { NavItem, NavSection } from "@/hooks/useSidebarLayout";
import type { MeiResumo } from "@/utils/meiNumeros";
import { graficoDoMei, pctDoLimite, type GraficoMei } from "@/utils/painelMei";
import { MASCARA_MOEDA } from "@/utils/valoresOcultos";

export const MOD_MEU_ANO = "meu_ano";
export const ROTA_MEU_ANO = "/meu-ano";
export const ROTA_NOTAS = "/nfe";

// ── O selo do limite ─────────────────────────────────────────────
export type EstadoDoAno = "dentro" | "perto" | "chegou" | "passou" | "passou_20";

/**
 * O estado é o do servidor: a faixa (margem de 20%) e o nível (60, 80, 100%).
 * "Perto" a partir de 80%. De 60 a 79% segue dentro do limite, e a frase do
 * servidor aparece embaixo. Sem a faixa, o nível sozinho não diz se passou.
 */
export function estadoDoAno(m: Pick<MeiResumo, "faixa" | "alertLevel">): EstadoDoAno | null {
  if (m.faixa === "sai_do_mei") return "passou_20";
  if (m.faixa === "paga_diferenca_em_janeiro") return "passou";
  if (m.faixa !== "dentro_do_limite") return null;
  if (m.alertLevel === "critical") return "chegou";
  return m.alertLevel === "warning" ? "perto" : "dentro";
}

export const SELO_DO_ANO: Record<EstadoDoAno, string> = {
  dentro: "dentro do limite",
  perto: "perto do limite",
  chegou: "chegou ao limite",
  passou: "passou do limite",
  passou_20: "passou mais de 20%",
};

// ── As barras do ano ─────────────────────────────────────────────
export type BarraDoAno = { letra: string; vendeu: boolean; /** 0 a 100. */ altura: number };

/** O maior mês enche o quadro. Com um mês só, 62%: sozinho ele não é recorde. */
export function barrasDoAno(porMes: number[]): BarraDoAno[] {
  const maior = Math.max(0, ...porMes);
  const teto = porMes.filter((v) => v > 0).length > 1 ? 100 : 62;
  return porMes.map((v, i) => ({
    letra: NOMES_DOS_MESES[i].charAt(0).toUpperCase(),
    vendeu: v > 0,
    altura: v > 0 ? Math.max(12, Math.round((v / maior) * teto)) : 8,
  }));
}

/** O que o leitor de tela ouve no lugar do desenho: só os meses com venda. */
export function ariaDasBarras(ano: number, porMes: number[]): string {
  const meses = porMes.map((v, i) => (v > 0 ? NOMES_DOS_MESES[i] + ", " + reais(v) : null)).filter(Boolean);
  return "Vendas de " + ano + " por mês" + (meses.length ? ": " + meses.join("; ") : "");
}

// ── Os textos ────────────────────────────────────────────────────
const contar = (n: number, um: string, varios: string) => n.toLocaleString("pt-BR") + " " + (n === 1 ? um : varios);

export type TelaDoAno = {
  grafico: GraficoMei;
  meta: string;
  pct: string;
  estado: EstadoDoAno | null;
  mensagem: string | null;
  frase: string;
  notas: { titulo: string; pendentes: string | null };
};

/** null: o servidor não respondeu com os números da loja MEI. */
export function telaDoAno(m: MeiResumo, ocultos: boolean): TelaDoAno | null {
  const g = graficoDoMei(m);
  if (!g) return null;
  const mes = NOMES_DOS_MESES[g.mesAtual];
  const n = m.mesAtual;
  const valor = n ? n.faturamento : g.porMes[g.mesAtual];
  // Sem venda, o valor pode vir de troca ou devolução: aí ele aparece.
  const parado = valor === 0 && (!n || n.vendas === 0);
  const vendas = n && n.vendas > 0 ? " em " + contar(n.vendas, "venda", "vendas") : "";
  return {
    grafico: g,
    meta: g.ano + " · MEI",
    pct: ocultos ? "••%" : pctDoLimite(g.usadoPct),
    estado: ocultos ? null : estadoDoAno(m),
    mensagem: ocultos ? null : m.mensagem,
    frase: "Em " + mes + ": " + (parado ? "nenhuma venda" : (ocultos ? MASCARA_MOEDA : reais(valor)) + vendas) + ".",
    // Só com número medido; servidor de antes não conta as notas do mês.
    notas: n
      ? {
          titulo: (n.notas === 0 ? "Nenhuma nota fiscal" : contar(n.notas, "nota fiscal", "notas fiscais")) + " em " + mes,
          pendentes: n.pendentes > 0 ? contar(n.pendentes, "pendente", "pendentes") : null,
        }
      : { titulo: "Minhas notas", pendentes: null },
  };
}

// ── O menu curto ─────────────────────────────────────────────────
export type ItemCurto = NavItem & { traco: string };

/** Os três do mockup, na ordem, com o nome que eles têm no menu curto. */
const DO_MENU_CURTO: { r: string; mod: string; l: string; traco: string }[] = [
  { r: "/pdv", mod: "pdv", l: "Vender", traco: "M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6 M9 22a1 1 0 100-2 1 1 0 000 2z M20 22a1 1 0 100-2 1 1 0 000 2z" },
  { r: ROTA_NOTAS, mod: "nfe", l: "Minhas notas", traco: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" },
  { r: ROTA_MEU_ANO, mod: MOD_MEU_ANO, l: "Meu ano", traco: "M18 20V10 M12 20V4 M6 20v-6" },
];

/** "Meu ano" só no menu da loja MEI. Nas outras, o menu é o de sempre. */
export function soNaLojaMei(nav: NavSection[], lojaMei: boolean): NavSection[] {
  if (lojaMei) return nav;
  return nav.map((s) => (s.i.some((i) => i.r === ROTA_MEU_ANO) ? { ...s, i: s.i.filter((i) => i.r !== ROTA_MEU_ANO) } : s));
}

/**
 * O menu curto a partir do menu que a pessoa já tem (plano e permissão
 * aplicados): nunca acrescenta tela. Sem "Meu ano" devolve null e vale o menu
 * inteiro, porque é em "Meu ano" que mora o "Ver tudo".
 */
export function itensDoMenuCurto(nav: NavSection[]): ItemCurto[] | null {
  const tem = new Map<string, NavItem>();
  for (const s of nav) for (const i of s.i) tem.set(i.r, i);
  if (!tem.has(ROTA_MEU_ANO)) return null;
  return DO_MENU_CURTO.filter((d) => tem.has(d.r)).map((d) => ({ ...(tem.get(d.r) as NavItem), l: d.l, traco: d.traco }));
}

/** "Vender, Minhas notas e Meu ano": só o que a pessoa pode abrir. */
export function nomesDoMenuCurto(visiveis: Set<string>): string {
  const nomes = DO_MENU_CURTO.filter((d) => visiveis.has(d.mod)).map((d) => d.l);
  return nomes.length > 1 ? nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1] : nomes.join("");
}
