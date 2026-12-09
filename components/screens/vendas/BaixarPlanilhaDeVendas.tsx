// ============================================================
// Vendas — "Baixar planilha" (lucro por venda, 09/12/2026)
//
// O único botão sólido da tela (.btn1). Pede a mesma rota da lista com os
// filtros de agora, sem paginação: todas=1 (até 5.000), e para quem vê
// custo lucro=1&itens=1. Gera vendas-lucro-AAAA-MM.xlsx (ou com a data do
// filtro) com as abas "Vendas" e "Itens" (utils/planilhaDeVendas). Mesmo
// padrão do Financeiro › Relatórios (BaixarRelatorio): SheetJS por
// require("xlsx") na hora do clique, só no web, botão "Gerando…"
// desabilitado enquanto gera. Erro e aviso dos 5.000 em toast.
// ============================================================
import { useState } from "react";
import { Platform } from "react-native";
import { salesApi, type SalesFilters } from "@/services/salesApi";
import { meAggregatesApi } from "@/services/meAggregates";
import { toast } from "@/components/Toast";
import { LIMITE_DA_PLANILHA, avisoDoLimite, montarPlanilhaDeVendas, nomeDaPlanilha, type VendaDaPlanilha } from "@/utils/planilhaDeVendas";
import type { MonthAnchor, PeriodKey } from "@/utils/vendasPeriodo";
import { BotaoSolido } from "./vendasVidro";

export var MSG_ERRO_PLANILHA = "Não conseguimos gerar a planilha agora. Tente de novo em instantes.";

type Props = {
  companyId: string | null | undefined;
  consolidado: boolean;
  podeVerCusto: boolean;
  /** Filtros da lista (sem limit/offset). */
  filtros: Pick<SalesFilters, "date_from" | "date_to" | "status" | "q">;
  period: PeriodKey;
  mes: MonthAnchor;
  hoje: string;
  compacto?: boolean;
  /** Testes: troca a SheetJS. */
  xlsx?: () => any;
};

export function BaixarPlanilhaDeVendas(p: Props) {
  var [gerando, setGerando] = useState(false);

  async function baixar() {
    if (gerando) return;
    if (Platform.OS !== "web") { toast.error("A planilha baixa no navegador. Abra a Aura no computador ou no navegador do celular."); return; }
    if (!p.consolidado && !p.companyId) return;
    setGerando(true);
    try {
      var f: any = Object.assign({}, p.filtros, {
        limit: LIMITE_DA_PLANILHA, offset: 0, todas: true,
        lucro: p.podeVerCusto, itens: p.podeVerCusto,
      });
      var resposta: any = p.consolidado ? await meAggregatesApi.sales(f) : await salesApi.list(p.companyId as string, f);
      var vendas: VendaDaPlanilha[] = (resposta && resposta.sales) || [];
      // Custo só se o servidor confirmou (pode_ver_custo:true); senão a planilha sai sem custo.
      var comCusto = p.podeVerCusto && resposta && resposta.pode_ver_custo === true;
      var aviso = avisoDoLimite(Number(resposta && resposta.total) || vendas.length, vendas.length);
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      var XLSX: any = p.xlsx ? p.xlsx() : require("xlsx");
      var wb = montarPlanilhaDeVendas(XLSX, { vendas: vendas, consolidado: p.consolidado, podeVerCusto: comCusto, aviso: aviso });
      XLSX.writeFile(wb, nomeDaPlanilha({ period: p.period, mes: p.mes, faixa: { from: p.filtros.date_from, to: p.filtros.date_to }, hoje: p.hoje, podeVerCusto: comCusto }));
      if (aviso) toast.info(aviso);
    } catch (e) {
      console.warn("[vendas] planilha", e);
      toast.error(MSG_ERRO_PLANILHA);
    } finally {
      setGerando(false);
    }
  }

  return (
    <BotaoSolido testID="vendas-baixar-planilha" onPress={baixar} disabled={gerando} compacto={p.compacto}
      label={gerando ? "Gerando a planilha" : "Baixar planilha das vendas do filtro"}>
      {gerando ? "Gerando…" : p.compacto ? "Planilha" : "Baixar planilha"}
    </BotaoSolido>
  );
}
