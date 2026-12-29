// "Dizer o que houve" com a mudança sem motivo. Só guarda o motivo; o estoque
// não mexe. Venda que não foi lançada também pode virar venda, no Caixa.
import { useState } from "react";
import { Text, View } from "react-native";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import type { LojaEProduto } from "@/services/historicoProdutoAcoesApi";
import type { LinhaDoHistorico } from "../tipos";
import { VENDA_NAO_LANCADA, botaoDoMotivo, dicaDaVenda, motivosDaMudanca, textoDoMotivo, tituloDoMotivo } from "../regras/acoes";
import { mini } from "../pecas";
import { mensagemDoErro, type AcoesDaTela } from "./useAcoesDoHistorico";
import { BotoesDoPainel, ErroDaAcao, Motivos, Observacao, Painel } from "./pecasDosPaineis";

export function PainelMotivo({ linha, loja, tem, unidade, acoes, onLancarVenda }: {
  linha: LinhaDoHistorico; loja: LojaEProduto; tem: number; unidade: string | null; acoes: AcoesDaTela;
  /** Devolve por que não abriu, ou null. Sem ele, não há como lançar a venda daqui. */
  onLancarVenda?: () => string | null;
}) {
  const lista = motivosDaMudanca(linha.pecas);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const escolhido = lista.find((m) => m.chave === motivo) || null;
  async function guardar() {
    if (!escolhido) return;
    setErro(null);
    try { await acoes.guardarMotivo(loja, linha, escolhido, obs.trim() || null); } catch (e) { setErro(mensagemDoErro(e)); }
  }
  return (
    <Painel rotulo={botaoDoMotivo(linha.pecas)} titulo={tituloDoMotivo(linha.pecas, unidade)} texto={textoDoMotivo(tem)} testID="painel-motivo" travado={acoes.gravando} onFechar={acoes.fechar}>
      <Motivos lista={lista} escolhido={motivo} travado={acoes.gravando} onEscolher={(m) => { setMotivo(m); setErro(null); }} />
      {motivo === VENDA_NAO_LANCADA && onLancarVenda ? (
        <View testID="motivo-venda" style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 }, animaRise(0)]}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: 2 }}>
            <Text style={tx(14, C.ink, "700", { lineHeight: 19 })}>Essa venda ainda não está em Vendas nem no faturamento.</Text>
            <Text style={mini()}>{dicaDaVenda(linha.pecas, unidade)}</Text>
          </View>
          <Pilula disabled={acoes.gravando} onPress={() => setErro(onLancarVenda())} testID="motivo-lancar-venda"><Text style={tx(14, C.ink, "700")}>Lançar a venda</Text></Pilula>
        </View>
      ) : null}
      <Observacao valor={obs} onMudar={setObs} travado={acoes.gravando} />
      <ErroDaAcao>{erro}</ErroDaAcao>
      <BotoesDoPainel texto="Guardar motivo" pode={!!escolhido} gravando={acoes.gravando} onGuardar={guardar} onCancelar={acoes.fechar} />
    </Painel>
  );
}
