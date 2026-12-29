import { conexaoDoCaixa } from "@/lib/offline/conexaoDoCaixa";

/**
 * O aparelho sabe que está sem internet? No app para PC vale também o que o
 * motor viu na última tentativa. Falso não garante conexão: só o servidor diz.
 */
export function semInternet(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return conexaoDoCaixa.ler()?.tipo === "offline";
}
