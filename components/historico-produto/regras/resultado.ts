// Resultado no período: os números, as barras e o ritmo de venda.
import type { HistoricoDoProduto, ResultadoDoProduto } from "../tipos";
import { brl, diaCurto, num, pecas, umaCasa } from "./textos";

export type Numero = { chave: string; rotulo: string; valor: string; sub: string };

export function numerosDoResultado(r: ResultadoDoProduto, p: Pick<HistoricoDoProduto["produto"], "etiqueta" | "unidade">): Numero[] {
  const out: Numero[] = [
    { chave: "vendeu", rotulo: "Vendeu", valor: pecas(r.pecas, p.unidade), sub: r.voltaram > 0 ? pecas(r.voltaram, p.unidade) + (r.voltaram === 1 ? " voltou" : " voltaram") + " em troca ou devolução" : "" },
    { chave: "faturou", rotulo: "Faturou", valor: brl(r.faturamento), sub: num(r.vendas) + (r.vendas === 1 ? " venda" : " vendas") },
  ];
  const c = r.custo;
  if (c && !c.tem && r.pecas > 0) out.push({ chave: "custo", rotulo: "Custo do que vendeu", valor: "—", sub: "sem custo no cadastro" });
  if (c && c.total != null) out.push({ chave: "custo", rotulo: "Custo do que vendeu", valor: brl(c.total), sub: c.medio != null ? "custo médio " + brl(c.medio) : "" });
  if (c && c.lucro != null) out.push({ chave: "lucro", rotulo: "Lucro", valor: brl(c.lucro), sub: c.margem != null ? "margem de " + umaCasa(c.margem) + "%" : "" });
  out.push({ chave: "preco", rotulo: "Preço médio", valor: r.precoMedio != null ? brl(r.precoMedio) : "—", sub: p.etiqueta ? "na etiqueta, " + etiqueta(p.etiqueta) : "" });
  const u = r.ultima;
  const dias = u ? u.diasSemVender : 0;
  out.push({
    chave: "ultima", rotulo: "Última venda",
    valor: !u ? "nenhuma" : dias <= 0 ? "hoje" : "há " + dias + (dias === 1 ? " dia" : " dias"),
    sub: u ? diaCurto(u.dia) + (u.vendedor ? " · vendeu " + u.vendedor : "") : "",
  });
  return out;
}

/** "R$ 189,90"; com preços diferentes na grade, "R$ 179,90 a R$ 189,90". */
export const etiqueta = (e: { menor: number; maior: number }): string => brl(e.menor) + (e.maior > e.menor ? " a " + brl(e.maior) : "");

/**
 * O estoque que a frase do ritmo pode dividir, ou null: kit e serviço não têm
 * estoque, e o de um produto dividido entre lojas não acaba no ritmo de uma só.
 */
export function estoqueDoRitmo(d: Pick<HistoricoDoProduto, "produto" | "todas" | "lojas" | "conta" | "semConta">): number | null {
  if (!d.conta && d.semConta !== "antes_do_registro") return null;
  return d.produto.compartilhado && !d.todas && d.lojas.length > 1 ? null : d.produto.estoque;
}

/**
 * "Sai 1 peça a cada 2 semanas. Nesse ritmo, o que tem hoje dura umas 9 semanas."
 * A duração sai do mesmo número que a frase mostra. O dura_dias do servidor conta
 * só dias de loja aberta e contradizia a primeira metade.
 */
export function fraseDoRitmo(r: ResultadoDoProduto["ritmo"], unidade?: string | null, tem?: number | null): string {
  if (!r || !(r.porSemana > 0)) return "Nenhuma venda neste período.";
  const p = { unidade };
  const ritmo = r.porSemana;
  const cada = Math.round(1 / ritmo);
  // Entre 0,67 e 0,95 a conta dá "a cada 1 semanas": o texto vira "por semana".
  const espacado = ritmo < 0.95 && cada > 1;
  const mostrado = espacado ? 1 / cada : ritmo < 1.05 ? 1 : Math.round(ritmo * 10) / 10;
  const sai = espacado
    ? "Sai " + pecas(1, p.unidade) + " a cada " + cada + " semanas."
    : "Sai " + (ritmo < 1.05 ? pecas(1, p.unidade) : pecasComCasa(ritmo, p.unidade)) + " por semana.";
  if (!tem || tem <= 0) return sai;
  const dura = Math.max(Math.round(tem / mostrado), 1);
  return sai + " Nesse ritmo, o que tem hoje dura " + (dura === 1 ? "cerca de 1 semana." : "umas " + dura + " semanas.");
}
function pecasComCasa(n: number, unidade?: string | null): string {
  const arred = Math.round(n * 10) / 10;
  return pecas(arred, unidade).replace(num(arred), Number.isInteger(arred) ? num(arred) : umaCasa(arred));
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const TITULO_DAS_BARRAS = { semana: "Peças vendidas por semana", mes: "Peças vendidas por mês" };
/** "ago"; com mais de um ano de barras, "ago/25". */
const mesCurto = (iso: string, ano: boolean): string => (MESES[Number(iso.slice(5, 7)) - 1] || "") + (ano ? "/" + iso.slice(2, 4) : "");

export type BarraPronta = { rotulo: string; numero: string; altura: number; vazia: boolean; aria: string };
/** Até 64 px, nunca menos de 3. Com muitas barras, só uma data a cada três. */
export function barrasProntas(barras: ResultadoDoProduto["barras"], por: "semana" | "mes", unidade?: string | null): BarraPronta[] {
  const maior = Math.max(1, ...barras.map((b) => b.pecas));
  const cada = barras.length > 8 ? Math.max(3, Math.ceil(barras.length / 6)) : 1;
  const nome = (b: { de: string }) => (por === "mes" ? mesCurto(b.de, barras.length > 12) : diaCurto(b.de));
  return barras.map((b, i) => ({
    rotulo: i % cada === 0 ? nome(b) : "",
    numero: b.pecas ? num(b.pecas) : "",
    altura: Math.max(Math.round((b.pecas / maior) * 64), 3),
    vazia: !b.pecas,
    aria: nome(b) + ": " + pecas(b.pecas, unidade),
  }));
}
