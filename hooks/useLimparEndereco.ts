// ============================================================
// AURA. — Pedidos que chegam pelo endereço (28/12/2026)
//
// Um link (Painel, avisos) abre a janela de uma tela por um parâmetro. Atendido
// o pedido, o parâmetro sai do endereço: recarregar ou voltar não abre de novo.
// Quem abre a janela: components/AbrePeloLink.
// ============================================================
import { useCallback, useEffect, useRef } from "react";
import { router } from "expo-router";

/**
 * Lê um parâmetro do endereço. Depois de setParams({ x: undefined }), o
 * expo-router devolve o TEXTO "undefined" (decodeURIComponent(undefined)):
 * isso é endereço limpo.
 */
export function valorDoLink(v: unknown): string | undefined {
  const um = Array.isArray(v) ? v[0] : v;
  return typeof um === "string" && um && um !== "undefined" ? um : undefined;
}

/**
 * Tira os parâmetros do endereço. Com a página abrindo pelo link, o expo-router
 * ainda recusa mexer nele ("Attempted to navigate before mounting"): tenta de
 * novo até dar.
 */
export function useLimparEndereco(...nomes: string[]): () => void {
  const tentativa = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chave = nomes.join(",");
  useEffect(() => () => clearTimeout(tentativa.current), []);
  return useCallback(() => {
    let faltam = 20;
    function limpar() {
      const vazios: Record<string, undefined> = {};
      chave.split(",").forEach((n) => { vazios[n] = undefined; });
      try { router.setParams(vazios as any); }
      catch { if (--faltam > 0) tentativa.current = setTimeout(limpar, 150); }
    }
    clearTimeout(tentativa.current);
    limpar();
  }, [chave]);
}
