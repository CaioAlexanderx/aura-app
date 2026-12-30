// A porta de "Avisar quando chegar", no Estoque e no Caixa: `abrir` vai para o
// botão (undefined = sem a entrada: sem o recurso no ar ou sem permissão) e
// `folha` é desenhada uma vez na página. Uma leitura ao abrir a tela, guardada
// por 5 minutos; nada disto entra na venda.
import { useState, type ReactNode } from "react";
import { usePodeAvisarChegada } from "@/hooks/useAvisarChegada";
import { FolhaAvisarChegada } from "./FolhaAvisarChegada";

export function useFolhaAvisar(companyId: string | null | undefined, ligado = true, pessoa?: { id: string; name: string } | null):
  { abrir?: (p: { id: string | number }) => void; folha: ReactNode } {
  const { anotar } = usePodeAvisarChegada(companyId, ligado);
  const [produto, setProduto] = useState<string | null>(null);
  return {
    abrir: anotar ? (p) => setProduto(String(p.id)) : undefined,
    folha: anotar && companyId && produto
      ? <FolhaAvisarChegada key={produto} companyId={companyId} produtoId={produto} pessoa={pessoa} onFechar={() => setProduto(null)} /> : null,
  };
}
