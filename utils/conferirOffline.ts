// ============================================================
// AURA. — Contas do "Conferir" sem internet (card ap-36, 22/12/2026)
//
// Puro (sem React nem store): o jest carrega direto. Usado pelo
// ConferirOfflineModal do Estoque no app para PC.
// ============================================================
import type { LinhaDaConferencia } from "@/lib/offline/estoqueLocal";

/** "Azul P" — os atributos da variante (servidor) ou a cor e o sufixo (cópia do PC). */
export function rotuloDaVariante(v: any): string {
  const attrs = Array.isArray(v && v.attributes) ? v.attributes.map((a: any) => a && a.value).filter(Boolean) : [];
  const partes = attrs.length ? attrs : [v && v.color_name, v && v.sku_suffix].filter(Boolean);
  return partes.length ? partes.map(String).join(" ") : "Variação";
}

/** "12,5" → 12.5; vazio → null; texto torto → NaN. */
export function lerContagem(t: string | undefined | null): number | null {
  const s = String(t ?? "").trim();
  if (!s) return null;
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

const arred3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * As linhas que vão para a fila (só as contadas e com diferença) e a
 * diferença de cada uma para a tela. Chave '' = o produto sem grade.
 */
export function linhasDaConferencia(
  produtoId: string,
  itens: Array<{ chave: string; saldo: number }>,
  contado: Record<string, string>,
): { erro: string } | { linhas: LinhaDaConferencia[]; diferencas: Record<string, number>; contados: number } {
  const linhas: LinhaDaConferencia[] = [];
  const diferencas: Record<string, number> = {};
  let contados = 0;
  for (const it of itens) {
    const n = lerContagem(contado[it.chave]);
    if (n === null) continue;
    if (Number.isNaN(n) || n < 0) return { erro: "A contagem precisa ser um número, zero ou mais." };
    contados += 1;
    const dif = arred3(n - (Number(it.saldo) || 0));
    diferencas[it.chave] = dif;
    if (dif === 0) continue;
    linhas.push({ produtoId, varianteId: it.chave || null, contado: n, saldoVisto: Number(it.saldo) || 0 });
  }
  return { linhas, diferencas, contados };
}
