// ============================================================
// AURA. — Vendas: abrir aquela venda pelo link (28/12/2026)
//
//   /vendas?venda=<id>                  → uma loja só (a ativa)
//   /vendas?venda=<id>&loja=<empresa>   → em "Todas as lojas", a loja da venda
//
// Busca a venda pelo id, então abre mesmo fora do período ou da página que a
// lista carregou. A janela só abre com a venda na mão (a mesma consulta que ela
// usa). Venda que não existe ou é de outra loja: aviso, e a lista fica.
// Em "Todas as lojas" sem &loja=, vale a loja da linha, se estiver na lista.
// ============================================================
import { AbrePeloLink } from "@/components/AbrePeloLink";
import { toast } from "@/components/Toast";
import { useSaleDetail } from "@/hooks/useSales";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export type VendaAberta = { id: string; company_id?: string; company_name?: string };

type Props = {
  venda: string;
  /** &loja= do endereço. */
  loja?: string;
  /** Loja da linha com este id, se a lista já a trouxe. */
  lojaDaLinha?: string;
  listaPronta: boolean;
  onAbrir: (v: VendaAberta) => void;
};

export function VendaDoLink({ venda, loja, lojaDaLinha, listaPronta, onAbrir }: Props) {
  const { consolidatedView, availableCompanies } = useAuthStore();
  const prontos = useVisibleModulesProntos();
  const pode = useVisibleModules().has("vendas");
  const deQual = consolidatedView ? loja || lojaDaLinha : undefined;
  const semLoja = !!consolidatedView && !deQual;
  const { detail, error } = useSaleDetail(prontos && pode && !semLoja ? venda : null, deQual);

  function abrir() {
    if (!detail?.sale) { toast.error("Não deu para abrir a venda"); return; }
    const empresa = deQual ? (availableCompanies || []).find((c) => c.id === deQual) : null;
    onAbrir({ id: venda, company_id: deQual, company_name: empresa ? nomeDaLojaDe(empresa as any) || undefined : undefined });
  }

  return (
    <AbrePeloLink
      pedido={venda}
      limpar={["venda", "loja"]}
      mod="vendas"
      noConsolidado
      pronto={semLoja ? listaPronta : !!detail || !!error}
      abrir={abrir}
    />
  );
}
