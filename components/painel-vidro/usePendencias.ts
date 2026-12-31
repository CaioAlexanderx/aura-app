// As pendências do dia, de onde cada uma já mora: o calendário do Financeiro
// (a mesma consulta do cartão, um pedido só) e as notas. Sem o módulo, a linha
// não existe; sem nenhuma fonte, devolve null e o cartão não aparece (a tela
// nunca diz "Tudo em dia" sem ter olhado).
import { useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { MOD_CALENDARIO } from "@/components/calendario-financeiro/regras";
import { diasDaSemana } from "@/components/calendario-financeiro/semanaDoPainel";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useNaoFecham } from "@/components/historico-produto/useHistoricoDoProduto";
import { pendenciaDeQuemNaoFecha } from "@/components/historico-produto/regras/naoFecham";
import { useVencem } from "@/components/screens/crediario/useVencem";
import { useRepor } from "@/hooks/useRepor";
import { useAuthStore } from "@/stores/auth";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { pendenciasDoDia, type Pendencia } from "./regras/precisaDeVoce";
import { useNotasSemNcm } from "./useDadosDoPainel";

export function usePendencias({ visiveis, isDemo, consolidado, hoje }: {
  visiveis: Set<string>; isDemo: boolean; consolidado: boolean; hoje: string;
}): Pendencia[] | null {
  const { m } = useValoresOcultos();
  const veCalendario = !isDemo && visiveis.has(MOD_CALENDARIO);
  const veNotas = !isDemo && !consolidado && visiveis.has("nfe");
  const semana = diasDaSemana(hoje, 0);
  const cal = useCalendarioFinanceiro({ start: semana[0], end: semana[6], enabled: veCalendario });
  const notas = useNotasSemNcm(veNotas);
  // Quem só consulta o Estoque recebe 403 e fica sem a linha (useRepor devolve null).
  const { company, availableCompanies } = useAuthStore();
  const veMinimo = !isDemo && visiveis.has("estoque");
  const minimo = useRepor(consolidado ? (availableCompanies || [])[0]?.id : company?.id, { grupo: consolidado, ligado: veMinimo });
  // Estoque que não fecha: a mesma permissão da lista do Estoque. Corre à parte. Demorou ou falhou, o cartão não espera
  // por ele (não entra em olhouTudo) e a linha simplesmente não aparece.
  const { consulta, carregando } = useEstoqueConsulta();
  const { dados: naoFecham } = useNaoFecham({ limite: 1, ligado: veMinimo && !consulta && !carregando });

  // Em "Todas as lojas" não há plano de uma loja para olhar: vale a permissão de Vendas.
  const podeCrediario = visiveis.has("crediario") || (consolidado && visiveis.has("vendas"));
  // Também corre à parte: loja com o Crediário desligado responde 403 e fica sem a linha.
  const amanha = useVencem({ dia: "amanha", hoje, ligado: !isDemo && podeCrediario });

  const lista = pendenciasDoDia({
    calendario: veCalendario ? cal.data : null,
    notas: veNotas ? notas.data : null,
    minimo: veMinimo ? minimo.lista : null,
    naoFecha: pendenciaDeQuemNaoFecha(naoFecham, consolidado ? null : company?.id || null),
    amanha: amanha.data,
    consolidado, hoje, m, podeCrediario,
  });
  if (lista.length) return lista;
  const olhouTudo = (!veCalendario || !!cal.data) && (!veNotas || notas.isSuccess) && !minimo.carregando;
  return (veCalendario || veNotas) && olhouTudo ? [] : null;
}
