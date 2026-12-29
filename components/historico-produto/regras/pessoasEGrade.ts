// "Por cor e tamanho", "Quem comprou" e "Quem vendeu".
import type { CelulaDaGrade, SemCliente } from "../tipos";
import { num, pecas } from "./textos";

const ORDEM = ["pp", "p", "m", "g", "gg", "xg", "xgg", "eg", "egg", "g1", "g2", "g3", "g4", "u", "único", "unico"];
function comparaTamanho(a: string, b: string): number {
  const na = Number(a.replace(",", ".")); const nb = Number(b.replace(",", "."));
  if (isFinite(na) && isFinite(nb) && a.trim() && b.trim()) return na - nb;
  const ia = ORDEM.indexOf(a.toLowerCase()); const ib = ORDEM.indexOf(b.toLowerCase());
  if (ia >= 0 && ib >= 0) return ia - ib;
  return a.localeCompare(b, "pt-BR", { numeric: true });
}

export type CasaDaGrade = { vendidas: string; tem: string; forca: number; zerou: boolean; aria: string } | null;
export type GradePronta = {
  colunas: string[];
  linhas: Array<{ nome: string; hex: string | null; casas: CasaDaGrade[] }>;
};

/** Cores nas linhas, tamanhos nas colunas. Sem as duas coisas, uma linha por variação. */
export function gradePronta(celulas: CelulaDaGrade[]): GradePronta | null {
  if (!celulas.length) return null;
  const maior = Math.max(1, ...celulas.map((c) => c.vendidas));
  const casa = (nome: string, c: CelulaDaGrade): CasaDaGrade => ({
    vendidas: num(c.vendidas), tem: "tem " + num(c.tem), zerou: c.tem <= 0,
    forca: Math.round((0.06 + 0.3 * (Math.max(c.vendidas, 0) / maior)) * 100) / 100,
    aria: nome + ": vendeu " + num(c.vendidas) + ", tem " + num(c.tem),
  });
  const chaves = new Set(celulas.map((c) => (c.cor || "") + "|" + (c.tamanho || "")));
  const cruza = chaves.size === celulas.length && celulas.every((c) => c.tamanho);
  if (!cruza) {
    return { colunas: [], linhas: celulas.map((c) => ({ nome: c.rotulo, hex: c.corHex, casas: [casa(c.rotulo, c)] })) };
  }
  const colunas = Array.from(new Set(celulas.map((c) => c.tamanho as string))).sort(comparaTamanho);
  const cores = Array.from(new Set(celulas.map((c) => c.cor || "")));
  return {
    colunas,
    linhas: cores.map((cor) => ({
      nome: cor,
      hex: celulas.find((c) => (c.cor || "") === cor)?.corHex || null,
      casas: colunas.map((t) => {
        const c = celulas.find((x) => (x.cor || "") === cor && x.tamanho === t);
        return c ? casa([cor, t].filter(Boolean).join(" "), c) : null;
      }),
    })),
  };
}

/** "3 peças em 2 vendas sem cliente identificado:" */
export function fraseSemCliente(s: SemCliente, unidade?: string | null): string {
  return pecas(s.pecas, unidade) + " em " + num(s.total) + (s.total === 1 ? " venda" : " vendas") + " sem cliente identificado:";
}
/** Largura da barra de quem vendeu, em %. */
export function larguraDaBarra(vendeu: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(100, Math.round((vendeu / total) * 100))) : 0;
}
/** Clientes no cartão, como no mockup. */
export const MAX_CLIENTES = 5;
export const SEM_VENDEDOR = "Sem vendedor";
/** "Ver todas" de quem vendeu. A loja online vem na lista como quem vendeu, com a chave `online`. */
export function tituloDasVendasDe(v: { chave: string; nome: string | null }): string {
  if (v.chave === "online") return "Pedidos da loja online";
  return v.nome ? "Vendas de " + v.nome : "Vendas sem vendedor";
}
