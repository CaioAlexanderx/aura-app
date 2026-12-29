// "Contar agora": o número da Aura à vista e a diferença antes de guardar.
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import { estoqueQueMudou, type LojaEProduto } from "@/services/historicoProdutoAcoesApi";
import type { HistoricoDoProduto } from "../tipos";
import { chaveDepoisDoErro } from "../regras/acoes";
import { comEstoqueNovo, corpoDaContagem, diferencaDe, linhasDaContagem, mudarContado, resumoDaContagem, textoDaAura, textoDaDiferenca } from "../regras/contagem";
import { AVISO, mini } from "../pecas";
import { mensagemDoErro, type AcoesDaTela } from "./useAcoesDoHistorico";
import { BotoesDoPainel, ErroDaAcao, Painel, Quantidade } from "./pecasDosPaineis";

export function PainelContagem({ dados, loja, acoes, celular }: { dados: HistoricoDoProduto; loja: LojaEProduto; acoes: AcoesDaTela; celular: boolean }) {
  const unidade = dados.produto.unidade;
  // Uma vez, ao abrir: uma recarga da tela não troca o número que a pessoa está conferindo.
  const [linhas, setLinhas] = useState(() => linhasDaContagem(dados));
  const [erro, setErro] = useState<string | null>(null);
  const chave = useRef(novaChaveDaVenda());
  async function guardar() {
    if (!linhas.length) return;
    setErro(null);
    try {
      await acoes.contar(loja, corpoDaContagem(linhas), chave.current);
    } catch (e: any) {
      chave.current = chaveDepoisDoErro(chave.current, e);
      const mudou = estoqueQueMudou(e);
      if (mudou) { setLinhas((l) => comEstoqueNovo(l, mudou)); acoes.recarregar(loja); }
      setErro(mensagemDoErro(e));
    }
  }
  const texto = dados.grade
    ? "Diga quantas peças você tem de cada cor e tamanho. A Aura mostra a diferença antes de guardar."
    : "Diga quantas peças você tem. A Aura mostra a diferença antes de guardar.";
  return (
    <Painel rotulo="Contar agora" titulo="Contar agora" texto={texto} testID="painel-contar" travado={acoes.gravando} onFechar={acoes.fechar}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {linhas.map((l) => {
          const dif = textoDaDiferenca(diferencaDe(l));
          const nome = l.rotulo || "Este produto";
          return (
            <View key={l.chave} testID={"contar-" + l.chave} style={{ flexGrow: celular ? 1 : 0, flexShrink: 1, flexBasis: celular ? "100%" : 290, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingRight: 8, paddingLeft: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line2 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={tx(14, C.ink, "700")}>{nome}</Text>
                <Text style={mini()}>{textoDaAura(l)}{dif ? <Text style={{ color: AVISO.cor, fontWeight: "700" }}>{" · " + dif}</Text> : null}</Text>
              </View>
              <Quantidade valor={l.contado} min={0} onMudar={(n) => { setLinhas((x) => mudarContado(x, l.chave, n)); }} unidade={unidade} travado={acoes.gravando} testID={"contado-" + l.chave}
                aria={"Quantas você contou" + (l.rotulo ? " do " + l.rotulo : "")} menos={"Tirar uma" + (l.rotulo ? " do " + l.rotulo : "")} mais={"Pôr uma" + (l.rotulo ? " no " + l.rotulo : "")} />
            </View>
          );
        })}
      </View>
      <Text testID="contar-resumo" accessibilityLiveRegion="polite" style={tx(14, C.ink, "700", { lineHeight: 20 })}>{resumoDaContagem(linhas, unidade)}</Text>
      <ErroDaAcao>{erro}</ErroDaAcao>
      <BotoesDoPainel texto="Guardar contagem" pode={linhas.length > 0} gravando={acoes.gravando} onGuardar={guardar} onCancelar={acoes.fechar} />
    </Painel>
  );
}
