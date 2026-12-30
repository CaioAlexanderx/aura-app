// Os textos da sugestão do dia (mockup F4-Grade-no-fim).
import type { SugestaoDeArte } from "@/services/artesApi";

export const ROTA_AVISAR = "/estoque/avisar-clientes";

/** "2 peças nos últimos tamanhos" ou, quando só houve volta, "1 peça voltou". Fora da moda, "produto". */
export function tituloDasSugestoes(itens: SugestaoDeArte[], moda: boolean): string {
  const grade = itens.filter((i) => i.motivo === "grade").length;
  const n = grade || itens.length;
  const pecas = `${n} ${moda ? "peça" : "produto"}${n === 1 ? "" : "s"}`;
  if (grade) return `${pecas} nos últimos tamanhos`;
  return `${pecas} ${n === 1 ? "voltou" : "voltaram"}`;
}
