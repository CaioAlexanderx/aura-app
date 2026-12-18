// ============================================================
// AURA. — Painel da perfumaria (Perfumaria fase 6, 18/12/2026)
//
// Textos e contas de exibição da tela "Como vai a perfumaria" (mockup
// perfumaria.html, tela 6). Os textos que não estão no mockup estão
// marcados "fora do mockup" e vão listados no PR.
// A Aura não sugere preço nem desconto: o painel só aponta fatos.
// ============================================================
import { num, qtd } from "@/utils/kits";
import { brlCurto } from "@/utils/noites";
import type { MarcaVendas, PeriodoDoPainel } from "@/services/painelPerfumariaApi";

export const MOD_PAINEL_PERFUMARIA = "painel_perfumaria";

export const PERIODOS: { chave: PeriodoDoPainel; rotulo: string; etiqueta: string }[] = [
  // fora do mockup (o mockup só tem "Últimos 90 dias" e "Mudar período")
  { chave: "mes", rotulo: "Este mês", etiqueta: "Este mês" },
  { chave: "30", rotulo: "30 dias", etiqueta: "Últimos 30 dias" },
  { chave: "90", rotulo: "90 dias", etiqueta: "Últimos 90 dias" },
  { chave: "365", rotulo: "12 meses", etiqueta: "Últimos 12 meses" },
];

export const TEXTOS_PAINEL = {
  titulo: "Como vai a perfumaria",
  mudarPeriodo: "Mudar período",
  // fora do mockup
  menu: "Painel da perfumaria",
  meta: "Inteligência comercial",
  todasAsLojas: "Todas as lojas",
  marcasVendas: "Marcas que mais vendem",
  marcasMargem: "Marcas com maior margem",
  maisVendidos: "Mais vendidos",
  vaiFaltar: "Vai faltar, pelo ritmo de venda",
  parados: "Parados há mais de 90 dias",
  verLista: "Ver a lista",
  esconderLista: "Esconder a lista",
  validadeETesters: "Validade e testers",
  vencidos: "Vencidos na prateleira",
  vencem60: "Vencem em 60 dias",
  testersAbertos: "Testers abertos no período",
  abrirValidades: "Abrir Validades",
  kits: "Kits vendidos",
  margemDosKits: "Margem dos kits",
  abrirKits: "Abrir Kits",
  semMarca: "Sem marca",
  outrasMarcas: "Outras marcas",
  semVendas: "Nenhuma venda no período.",
  semMargem: "Cadastre o custo dos produtos para ver a margem.",
  nadaVaiFaltar: "Nada acaba nos próximos 15 dias.",
  semParados: "Nenhum produto parado há mais de 90 dias.",
  semKits: "Nenhum kit vendido no período.",
  semLote: "Ligue \"Controlar lote e validade\" em Configurações para ver aqui.",
  erroAoCarregar: "Não conseguimos montar o painel agora.",
  tentarDeNovo: "Tentar de novo",
  semCustoCadastrado: "sem custo cadastrado",
  rodape: "Os números vêm das vendas, do estoque e das baixas da loja. Preço e promoção são sempre decisão da loja.",
};

/** O painel vale na frente perfumaria, ou com o módulo ligado pela equipe da Aura (override true). */
export function painelNaFrente(company: { segment?: string | null; module_overrides?: Record<string, unknown> | null } | null | undefined): boolean {
  if (!company) return false;
  const o = company.module_overrides && typeof company.module_overrides === "object" ? company.module_overrides : {};
  if ((o as any)[MOD_PAINEL_PERFUMARIA] === false) return false;
  return company.segment === "perfumaria" || (o as any)[MOD_PAINEL_PERFUMARIA] === true;
}

export function etiquetaDoPeriodo(chave: PeriodoDoPainel | string | undefined): string {
  const p = PERIODOS.find((x) => x.chave === chave);
  return p ? p.etiqueta : PERIODOS[2].etiqueta;
}

/** 34 → "34%"; 50.6 → "50,6%"; null → "—". O servidor manda em % (0–100). */
export function pctDoServidor(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const a = Math.round(Math.abs(Number(v)) * 10) / 10;
  const s = (a % 1 === 0 ? a.toFixed(0) : a.toFixed(1)).replace(".", ",") + "%";
  return Number(v) < 0 && a > 0 ? "−" + s : s;
}

/** Reais como no mockup ("R$ 4.960"); null (sem custo) → null. */
export function reais(v: number | null | undefined): string | null {
  if (v == null) return null;
  return brlCurto(v);
}

export function nomeDaMarca(m: Pick<MarcaVendas, "marca" | "outras">): string {
  if (m.outras) return TEXTOS_PAINEL.outrasMarcas;
  return m.marca || TEXTOS_PAINEL.semMarca;
}

/** "em 6 dias", "em 1 dia", "hoje" (0). */
export function emDias(d: number): string {
  const n = Math.max(0, Math.round(num(d)));
  if (n === 0) return "hoje";
  return "em " + n + (n === 1 ? " dia" : " dias");
}

/** "17 fragrâncias" (o mockup), "1 fragrância". */
export function fragrancias(n: number): string {
  const v = Math.round(num(n));
  return v + (v === 1 ? " fragrância" : " fragrâncias");
}

/** "3 un.", "2,5 un." */
export function unidades(n: number): string {
  return qtd(num(n)) + " un.";
}

/** "12 vendidos", "1 vendido" */
export function vendidos(n: number): string {
  const v = num(n);
  return qtd(v) + (v === 1 ? " vendido" : " vendidos");
}

/** "há 120 dias sem vender" ou, sem venda em 12 meses, "sem venda em 12 meses". */
export function semVender(d: number | null | undefined): string {
  if (d == null) return "sem venda em 12 meses";
  return "há " + Math.round(num(d)) + " dias sem vender";
}

/** "R$ 4.960 a custo" (o mockup); sem custo → null. */
export function aCusto(v: number | null | undefined): string | null {
  const r = reais(v);
  return r == null ? null : r + " a custo";
}

/**
 * Valor a custo com o que está sem custo (revisão do app#1583): tudo sem
 * custo → "sem custo cadastrado" (nunca "R$ 0"); parte sem custo →
 * "R$ 4.960 a custo + 2 sem custo". `total`: a partir de quantos sem custo
 * é "tudo" (parados: itens; validade e testers: unidades).
 */
export function comSemCusto(
  valor: number | null | undefined,
  semCusto: number | null | undefined,
  total: number,
  formatar: (v: number | null | undefined) => string | null,
): string | null {
  const sc = num(semCusto);
  if (semCusto == null || !(sc > 0)) return formatar(valor);
  if (valor == null || sc >= num(total)) return TEXTOS_PAINEL.semCustoCadastrado;
  const base = formatar(valor);
  return base == null ? null : base + " + " + qtd(sc) + " sem custo";
}

/** "Mostrando 30 de 45" quando a lista de parados vem cortada; senão null. */
export function mostrandoDe(mostrados: number, total: number): string | null {
  return num(total) > mostrados ? "Mostrando " + mostrados + " de " + qtd(num(total)) : null;
}

/** Sem repetir erro 4xx (403 de plano/permissão volta na hora); 1 tentativa a mais no resto. */
export function repetirPainel(falhas: number, erro: unknown): boolean {
  const st = erro && typeof erro === "object" ? (erro as { status?: unknown }).status : undefined;
  if (typeof st === "number" && st >= 400 && st < 500) return false;
  return falhas < 1;
}
