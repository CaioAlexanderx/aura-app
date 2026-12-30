// Quem pode guardar e a gravação (30/12/2026). Sem a permissão de Estoque, só
// consulta ou demonstração: nenhum "Guardar" aparece.
import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { companiesApi } from "@/services/companiesApi";
import { semCadastroApi } from "@/services/semCadastroApi";
import { useAuthStore } from "@/stores/auth";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { MOD_VENDIDOS, TEXTOS_VENDIDOS as T } from "@/utils/vendidosSemCadastro";

export function usePodeGuardar(): boolean {
  const { isDemo } = useAuthStore();
  const { consulta, carregando } = useEstoqueConsulta();
  return useVisibleModules().has(MOD_VENDIDOS) && !consulta && !carregando && !isDemo;
}

export const chaveDosVendidos = (companyId: string | null | undefined) => ["vendas-sem-cadastro", companyId];

export type Guardar = { itens: string[]; nome: string; preco?: number; quantidade?: number };

/** `true` quando o produto foi criado. O erro do servidor já vem escrito para a loja. */
export function useGuardarVendido(companyId: string | null | undefined): (g: Guardar) => Promise<{ ok: true } | { ok: false; erro: string }> {
  const qc = useQueryClient();
  return useCallback(async (g: Guardar) => {
    if (!companyId) return { ok: false as const, erro: T.naoDeu };
    let produto = "";
    try {
      const r = await semCadastroApi.guardar(companyId, { item_ids: g.itens, nome: g.nome, ...(g.preco !== undefined ? { preco: g.preco } : {}) });
      produto = r.product_id;
    } catch (e: any) {
      return { ok: false as const, erro: (e?.data?.code && e.data.error) || T.naoDeu };
    }
    // O produto já existe: se a quantidade falhar, a pessoa sabe e acerta no Estoque.
    let semQuantidade = false;
    if (g.quantidade && g.quantidade > 0) {
      try { await companiesApi.updateProduct(companyId, produto, { stock_qty: g.quantidade }); } catch { semQuantidade = true; }
    }
    for (const k of [chaveDosVendidos(companyId), ["products", companyId], ["tem-produto", companyId], ["sale-detail"], ["product-categories", companyId]]) {
      qc.invalidateQueries({ queryKey: k });
    }
    if (semQuantidade) toast.info(T.semQuantidade(g.nome)); else toast.success(T.guardado(g.nome));
    return { ok: true as const };
  }, [companyId, qc]);
}
