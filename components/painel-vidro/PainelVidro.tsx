// ============================================================
// AURA. — O corpo do Painel no Vidro (28/12/2026)
//
// Mockup aprovado: painel-vidro (Nina). Quem decide se a pessoa PODE ver o
// Painel é app/(tabs)/index.tsx; aqui cada parte ainda confere o módulo dela
// (useVisibleModules: plano, liberação da loja e permissão). Sem o módulo, a
// parte não existe.
//
// Ordem: Precisa de você e Resultado, calendário de contas, últimas vendas
// com aniversários e ranking, e a data do comércio.
// ============================================================
import { useState } from "react";
import { View } from "react-native";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SugestaoDeArte } from "@/components/artes/SugestaoDeArte";
import { CartaoCalendarioPainel } from "@/components/calendario-financeiro/CartaoCalendarioPainel";
import { ConsolidatedBreakdownCard } from "@/components/screens/dashboard/ConsolidatedBreakdownCard";
import { formatTransactionDescription } from "@/components/screens/dashboard/types";
import { Aniversarios } from "./Aniversarios";
import { AnoDoMei } from "./AnoDoMei";
import { DataDoComercio } from "./DataDoComercio";
import { PrecisaDeVoce } from "./PrecisaDeVoce";
import { QuemMaisVendeu } from "./QuemMaisVendeu";
import { Resultado } from "./Resultado";
import { UltimasVendas } from "./UltimasVendas";
import type { Pendencia } from "./regras/precisaDeVoce";
import { resultadoDoPeriodo, VENDIDO_NO_MES, type NumerosDoPainel, type PeriodoDoPainel } from "./regras/resultado";
import { barrasPorHora, linhaDeVenda, type LinhaDeVenda, type VendaDoPainel } from "./regras/vendas";
import { useAnalise, useVendasDoPainel } from "./useDadosDoPainel";
import type { GraficoMei } from "@/utils/painelMei";
import { TOM, segundoNivel } from "./tons";

// O "Resumo por empresa" também mora no Financeiro; aqui ele veste as cores do Painel.
const CORES_POR_LOJA = { bom: TOM.bom.texto, ruim: TOM.ruim.texto };
const CARTAO_POR_LOJA: any = { ...segundoNivel(20), ...(WEB ? { backdropFilter: "none", WebkitBackdropFilter: "none", boxShadow: "none" } : {}) };

type Props = {
  d: NumerosDoPainel & { recentSales?: any[]; breakdown?: any[] | null; avgTicket?: number };
  /** O servidor não respondeu: traço no lugar do número, nunca "R$ 0,00". */
  semNumeros?: boolean;
  visiveis: Set<string>;
  isDemo: boolean;
  consolidado: boolean;
  /** A loja aberta, ou "all". */
  escopo: string;
  nLojas: number;
  agora: Date;
  hoje: string;
  celular: boolean;
  /** null: não há de onde saber (sem o calendário e sem as notas). */
  pendencias: Pendencia[] | null;
  /** As últimas vendas, quando a pessoa vê a tela de Vendas. */
  vendas: VendaDoPainel[];
  mei: GraficoMei | null;
  onAbrirMei?: () => void;
  verCalendario: boolean;
  podePromocao: boolean;
  onAbrir: (rota: string) => void;
  onAbrirNaLoja: (lojaId: string) => void;
};

/** Sem a tela de Vendas (ou na demonstração): o que o Painel já mostrava, só leitura. */
function linhasDoResumo(recentes: any[] | undefined, consolidado: boolean): LinhaDeVenda[] {
  return (recentes || []).map((s, i) => ({
    id: String(s.id || i), hora: s.time || "", quem: formatTransactionDescription(s),
    meio: consolidado && s.company_name ? s.company_name : "", valor: Number(s.amount) || 0, rota: null, aria: "",
    jeito: s.type === "troca" ? "troca" : "paga",
  }));
}

export function PainelVidro(p: Props) {
  const { d, visiveis, isDemo, consolidado, hoje, celular, onAbrir } = p;
  const [periodo, setPeriodo] = useState<PeriodoDoPainel>("mes");
  const veVendas = !isDemo && visiveis.has("vendas");
  const analise = useAnalise(periodo, !isDemo);
  const deHoje = useVendasDoPainel(veVendas && periodo === "hoje", hoje);

  const r = resultadoDoPeriodo({
    periodo, d, hoje,
    analise: isDemo ? { summary: { total_sales: 0, total_revenue: 0, avg_ticket: d.avgTicket || 0 } } : analise.data,
    horas: deHoje.data ? barrasPorHora(deHoje.data.sales, deHoje.data.total, p.agora) : null,
    temCrediario: visiveis.has("crediario"),
    lojas: consolidado ? p.nLojas : undefined,
  });
  if (p.semNumeros && periodo !== "semana") {
    r.valor = null;
    r.sub = [];
    r.selo = null;
    r.entrouSaiu = null;
    if (periodo === "hoje") r.apoios[0].valor = null;
  }
  if (isDemo) {
    // A demonstração não tem vendas por dia: fica o que ela tem.
    r.barras = [];
    r.apoios = r.apoios.filter((a) => a.rotulo !== VENDIDO_NO_MES);
  }

  const linhas = veVendas ? p.vendas.map((v) => linhaDeVenda(v, hoje, consolidado)) : linhasDoResumo(d.recentSales, consolidado);
  const lado = { flexDirection: celular ? "column" as const : "row" as const, flexWrap: celular ? "nowrap" as const : "wrap" as const, gap: 16 };

  return (
    <View style={{ gap: 16 }} testID="painel-corpo">
      <View style={[lado, { alignItems: "stretch" }]}>
        {p.pendencias ? <PrecisaDeVoce lista={p.pendencias} celular={celular} entra={0.1} onAbrir={onAbrir} /> : null}
        <Resultado r={r} escopo={p.escopo} entra={0.15} periodo={periodo} celular={celular} onPeriodo={isDemo ? undefined : setPeriodo} onVer={veVendas ? onAbrir : undefined} />
      </View>
      {p.mei ? <AnoDoMei mei={p.mei} onAbrir={p.onAbrirMei} celular={celular} /> : null}
      {consolidado && d.breakdown && d.breakdown.length > 0 ? <View style={{ marginBottom: -24 }}><ConsolidatedBreakdownCard cores={CORES_POR_LOJA} estilo={CARTAO_POR_LOJA} breakdown={d.breakdown} /></View> : null}
      {p.verCalendario ? <CartaoCalendarioPainel /> : null}
      <View style={[lado, { alignItems: celular ? "stretch" : "flex-start" }]}>
        <UltimasVendas linhas={linhas} escopo={p.escopo} entra={0.25} celular={celular} onAbrir={onAbrir} onVerHoje={veVendas ? () => onAbrir("/vendas?periodo=hoje") : undefined} />
        {isDemo ? null : (
          <View style={[{ gap: 16, minWidth: 0 }, celular ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 300 }]} {...(WEB ? ({ dataSet: { painelLado: "1" } } as any) : null)}>
            <Aniversarios hoje={hoje} celular={celular} onAbrirNaLoja={p.onAbrirNaLoja} />
            {consolidado ? null : <QuemMaisVendeu hoje={hoje} celular={celular} entra={0.35} onVer={visiveis.has("vendas") ? () => onAbrir("/vendas?tab=ranking") : undefined} />}
          </View>
        )}
      </View>
      {!isDemo && visiveis.has("estoque.artes") ? <SugestaoDeArte celular={celular} onAbrir={onAbrir} /> : null}
      {!isDemo && !consolidado ? <DataDoComercio podePromocao={p.podePromocao} celular={celular} /> : null}
    </View>
  );
}
