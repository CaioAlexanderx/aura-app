// "Registrar saída": peça que saiu sem ser por venda. Baixa o estoque na hora.
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import type { LojaEProduto } from "@/services/historicoProdutoAcoesApi";
import type { HistoricoDoProduto } from "../tipos";
import { MOTIVOS_DE_SAIDA, chaveDepoisDoErro, deOndeTirar, limitar, textoDeBaixar } from "../regras/acoes";
import { contaPorPeca, num } from "../regras/textos";
import { mini, sub } from "../pecas";
import { mensagemDoErro, type AcoesDaTela } from "./useAcoesDoHistorico";
import { BotoesDoPainel, ErroDaAcao, Motivos, Observacao, Painel, Quantidade, Rotulo } from "./pecasDosPaineis";

const TEXTO = "Para peça que saiu sem ser por venda. Fica guardado quem registrou e quando.";

export function PainelSaida({ dados, loja, acoes }: { dados: HistoricoDoProduto; loja: LojaEProduto; acoes: AcoesDaTela }) {
  const unidade = dados.produto.unidade;
  const opcoes = deOndeTirar(dados);
  const [deQual, setDeQual] = useState<string | null>(opcoes[0]?.variante ?? null);
  const [quantas, setQuantas] = useState(1);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const chave = useRef(novaChaveDaVenda());
  const opcao = opcoes.find((o) => o.variante === deQual) || opcoes[0] || null;
  const max = opcao ? opcao.tem : 0;
  const min = Math.min(contaPorPeca(unidade) ? 1 : 0.001, max || 1);
  const qtd = limitar(quantas, min, max);
  async function guardar() {
    if (!opcao || !motivo) return;
    setErro(null);
    try {
      await acoes.registrarSaida(loja, { variant_id: opcao.variante, quantidade: qtd, motivo, observacao: obs.trim() || null }, chave.current);
    } catch (e: any) {
      chave.current = chaveDepoisDoErro(chave.current, e);
      setErro(mensagemDoErro(e));
      // Mudou enquanto o painel estava aberto: os números da tela se atualizam, o que ela preencheu fica.
      acoes.recarregar(loja);
    }
  }
  return (
    <Painel rotulo="Registrar saída" titulo="Registrar saída" texto={TEXTO} testID="painel-saida" travado={acoes.gravando} onFechar={acoes.fechar}>
      {!opcao ? <Text testID="saida-sem-estoque" style={sub()}>Não há peça no estoque para tirar.</Text> : (
        <>
          {dados.grade ? (
            <View style={{ gap: 8 }}>
              <Rotulo>Qual cor e tamanho</Rotulo>
              <View accessibilityLabel="Qual cor e tamanho" {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {opcoes.map((o) => (
                  <Pilula key={o.variante} on={o.variante === opcao.variante} disabled={acoes.gravando} testID={"saida-de-" + o.variante} label={o.rotulo + ", tem " + num(o.tem)}
                    extra={WEB ? { "aria-pressed": o.variante === opcao.variante } : undefined} onPress={() => { setDeQual(o.variante); setQuantas(1); }}>
                    <Text style={mini(undefined, "600", { fontSize: 14, lineHeight: 18 })}>{o.rotulo}</Text>
                    <Text style={mini()}>{"tem " + num(o.tem)}</Text>
                  </Pilula>
                ))}
              </View>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Rotulo>Quantas</Rotulo>
            <Quantidade valor={qtd} min={min} max={max} onMudar={setQuantas} aria="Quantas" menos="Uma a menos" mais="Uma a mais" unidade={unidade} travado={acoes.gravando} testID="saida-quantas" tamanho={22} />
          </View>
          <View style={{ gap: 8 }}>
            <Rotulo>O que houve</Rotulo>
            <Motivos lista={MOTIVOS_DE_SAIDA} escolhido={motivo} travado={acoes.gravando} onEscolher={(m) => { setMotivo(m); setErro(null); }} />
          </View>
          <Observacao valor={obs} onMudar={setObs} travado={acoes.gravando} />
        </>
      )}
      <ErroDaAcao>{erro}</ErroDaAcao>
      <BotoesDoPainel texto={textoDeBaixar(qtd, unidade)} pode={!!opcao && !!motivo} gravando={acoes.gravando} onGuardar={guardar} onCancelar={acoes.fechar} />
    </Painel>
  );
}
