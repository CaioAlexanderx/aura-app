// As pendências do dia, de onde cada uma já mora: o calendário do Financeiro
// (a mesma consulta do cartão, um pedido só) e as notas. Sem o módulo, a linha
// não existe; sem nenhuma fonte, devolve null e o cartão não aparece (a tela
// nunca diz "Tudo em dia" sem ter olhado).
import { useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { MOD_CALENDARIO } from "@/components/calendario-financeiro/regras";
import { diasDaSemana } from "@/components/calendario-financeiro/semanaDoPainel";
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

  const lista = pendenciasDoDia({
    calendario: veCalendario ? cal.data : null,
    notas: veNotas ? notas.data : null,
    consolidado, hoje, m,
    // Em "Todas as lojas" não há plano de uma loja para olhar: vale a permissão de Vendas.
    podeCrediario: visiveis.has("crediario") || (consolidado && visiveis.has("vendas")),
  });
  if (lista.length) return lista;
  const olhouTudo = (!veCalendario || !!cal.data) && (!veNotas || notas.isSuccess);
  return (veCalendario || veNotas) && olhouTudo ? [] : null;
}
