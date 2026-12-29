// Em "Todas as lojas", saída e contagem são de uma loja: primeiro ela, depois o
// painel com o estoque daquela loja.
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import type { PeriodoDoHistorico } from "../links";
import type { AcoesDoHistorico, HistoricoDoProduto, LojaDoProduto } from "../tipos";
import { sub } from "../pecas";
import { useResumoDoHistorico } from "../useHistoricoDoProduto";
import type { AcoesDaTela } from "./useAcoesDoHistorico";
import { Painel, Rotulo } from "./pecasDosPaineis";

export function EscolherLoja({ titulo, lojas, periodo, pode, acoes, children }: {
  titulo: string; lojas: LojaDoProduto[]; periodo: PeriodoDoHistorico; pode: (a: AcoesDoHistorico) => boolean; acoes: AcoesDaTela;
  children: (dados: HistoricoDoProduto) => ReactNode;
}) {
  const [id, setId] = useState<string | null>(lojas.length === 1 ? lojas[0].id : null);
  const loja = lojas.find((l) => l.id === id) || null;
  const resumo = useResumoDoHistorico(loja ? { companyId: loja.id, produto: loja.produto, periodo, todas: false } : null, !!loja);
  const dados = loja && !resumo.isPlaceholderData ? resumo.data : undefined;
  if (dados && dados.acoes && pode(dados.acoes)) return <View key={loja!.id}>{children(dados)}</View>;
  return (
    <Painel rotulo={titulo} titulo={titulo} testID="painel-loja" travado={false} onFechar={acoes.fechar}>
      <View style={{ gap: 8 }}>
        <Rotulo>De qual loja?</Rotulo>
        <View accessibilityLabel="De qual loja?" {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {lojas.map((l) => <Pilula key={l.id} on={l.id === id} onPress={() => (l.id === id && resumo.isError ? resumo.refetch() : setId(l.id))} testID={"acao-loja-" + l.id} extra={WEB ? { "aria-pressed": l.id === id } : undefined}>{l.nome}</Pilula>)}
        </View>
      </View>
      {loja && !dados && !resumo.isError ? <ActivityIndicator color={C.acc} style={{ alignSelf: "flex-start" }} /> : null}
      {resumo.isError ? <Text accessibilityRole="alert" style={sub()}>Não deu para abrir o estoque desta loja agora. Toque nela de novo daqui a pouco.</Text> : null}
      {dados ? <Text testID="acao-loja-nao-pode" accessibilityRole="alert" style={sub()}>Nesta loja você não muda o estoque.</Text> : null}
      <Pilula onPress={acoes.fechar} testID="acao-cancelar" estilo={{ alignSelf: "flex-start" }}>Cancelar</Pilula>
    </Painel>
  );
}
