// ============================================================
// AURA. — Estoque de quem ainda não tem produto (1.2 e 1.3, 30/12/2026)
//
// Mockups aprovados: F1-Estoque-vazio e F1-Fotos-recebidas. No computador, o
// cartão que chama ganha o código do celular e os outros caminhos vão para o
// lado, como no Painel de estreia.
// ============================================================
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { LoteMandaFoto, SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { emMontagem, esperaALoja, lotesAbertos, prazoEmPalavras, textoDaEspera, textoFicamProntos, textoRecebemos } from "@/utils/mandaFoto";
import { CodigoDoCelular } from "./CodigoDoCelular";
import { BotaoCheio, CartaoLuz, D, Foto, Fundo, IconeQuadrado, LinhaCaminho, Marca, PilulaComIcone, Risco, cartaoDeVidro, ehToque, useTela } from "./pecas";

const texto15 = tx(15, C.ink, "400", { lineHeight: 22 });
const h2 = tx(18, C.ink, "800", { lineHeight: 23 });

function FotosRecebidas({ lote, onMandarMais }: { lote: LoteMandaFoto; onMandarMais: () => void }) {
  const mini = lote.miniaturas || [];
  const resto = lote.fotos - mini.length;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text accessibilityRole="header" style={h2}>{textoRecebemos(lote)}</Text>
          <Text testID="estoque-fotos-prazo" style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoFicamProntos(lote)}</Text>
        </View>
      </View>
      {mini.length ? (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {mini.map((u, i) => <Foto key={i} url={u} indice={i} largura={52} altura={52} raio={12} />)}
          {resto > 0 ? (
            <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: C.line, alignItems: "center", justifyContent: "center" }}>
              <Text style={tx(14, C.ink, "700")}>{"+" + resto}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <PilulaComIcone d={D.camera} onPress={onMandarMais} testID="estoque-mandar-mais">Mandar mais fotos</PilulaComIcone>
    </>
  );
}

export function EstoqueSemProdutos({ companyId, situacao, convite, onMandarFoto, onConferir, onNota, onPlanilha, planilhaOcupada, onLista, onMao, onCaixa, alvoDaMao }: {
  companyId: string;
  situacao: SituacaoMandaFoto;
  /** O convite da planilha de quem veio do check-in, se houver. */
  convite?: ReactNode;
  onMandarFoto: () => void;
  onConferir: (loteId: string) => void;
  onNota?: () => void;
  onPlanilha: () => void;
  planilhaOcupada?: boolean;
  /** A lista escrita no celular ou no computador, colada como texto (1.6b). */
  onLista?: () => void;
  onMao: () => void;
  /** Sem o Caixa, ou com a venda sem cadastro desligada no servidor, o cartão "Com cliente no balcão" não existe. */
  onCaixa?: () => void;
  alvoDaMao?: any;
}) {
  const { celular, largura } = useTela();
  const lotes = lotesAbertos(situacao);
  const montando = lotes.find(emMontagem) || null;
  const prontos = lotes.filter(esperaALoja);
  const comCodigo = largura > 900 && !ehToque();
  const prazo = prazoEmPalavras(situacao.prazo_se_mandar_agora);
  // Só divide a largura quando há coluna ao lado; empilhado, isso zerava a altura.
  const aoLado = comCodigo ? { flexGrow: 3, flexBasis: 0, minWidth: 0 } : null;

  const chamada = montando ? (
    <CartaoLuz testID="estoque-fotos-recebidas" style={aoLado}>
      <View style={{ flexDirection: comCodigo ? "row" : "column", gap: comCodigo ? 32 : 12, alignItems: comCodigo ? "center" : "stretch" }}>
        <View style={{ gap: 12, flexGrow: 1, flexShrink: 1, flexBasis: comCodigo ? 0 : "auto", minWidth: 0 }}><FotosRecebidas lote={montando} onMandarMais={onMandarFoto} /></View>
        {comCodigo ? <CodigoDoCelular companyId={companyId} /> : null}
      </View>
    </CartaoLuz>
  ) : prontos.length ? null : (
    <CartaoLuz forte testID="estoque-mandar-foto" dentro={comCodigo ? 28 : 18} style={aoLado}>
      <View style={{ flexDirection: comCodigo ? "row" : "column", gap: comCodigo ? 32 : 12, alignItems: comCodigo ? "center" : "stretch" }}>
        <View style={{ gap: comCodigo ? 16 : 12, flexGrow: 1, flexShrink: 1, flexBasis: comCodigo ? 0 : "auto", minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconeQuadrado d={D.camera} tom="acao" lado={44} raio={15} tam={21} />
            <Text accessibilityRole="header" style={[h2, { flex: 1, minWidth: 0 }]}>Mandar foto</Text>
          </View>
          <Text style={texto15}>Das peças ou do seu caderno. A gente cadastra os produtos e você confere.</Text>
          {prazo ? <Marca tom="neutro" d={D.relogio} testID="estoque-prazo">{"pronto até " + prazo}</Marca> : null}
          <BotaoCheio d={D.camera} estica={!comCodigo} onPress={onMandarFoto} testID="estoque-abrir-mandar-foto">Mandar foto</BotaoCheio>
        </View>
        {comCodigo ? <CodigoDoCelular companyId={companyId} /> : null}
      </View>
    </CartaoLuz>
  );

  const doSeuJeito = (
    <View testID="estoque-do-seu-jeito" style={[cartaoDeVidro, { padding: 16, gap: 4 }, animaRise(0.1)]}>
      <Meta tamanho={11} style={{ marginBottom: 4 }}>Ou do seu jeito</Meta>
      {onNota ? <><LinhaCaminho d={D.nota} onPress={onNota} testID="estoque-vazio-chegou">Tenho a nota do fornecedor</LinhaCaminho><Risco /></> : null}
      <LinhaCaminho d={D.planilha} onPress={onPlanilha} desligado={planilhaOcupada} testID="estoque-vazio-planilha">Tenho uma planilha</LinhaCaminho>
      {onLista ? <><Risco /><LinhaCaminho d={D.lista} onPress={onLista} testID="estoque-vazio-lista">Tenho uma lista digitada</LinhaCaminho></> : null}
      <Risco />
      <LinhaCaminho d={D.lapis} onPress={onMao} testID="estoque-vazio-produto" alvo={alvoDaMao}>Vou cadastrar à mão</LinhaCaminho>
    </View>
  );

  const caixa = montando && onCaixa ? (
    <View testID="estoque-abrir-caixa" style={[{ borderRadius: 20, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, padding: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }, animaRise(0.05)]}>
      <Text style={tx(14, C.ink2, "400", { lineHeight: 20, flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 })}>Com cliente no balcão, venda sem cadastrar.</Text>
      <PilulaComIcone d={D.carrinho} onPress={onCaixa} testID="estoque-ir-ao-caixa">Abrir o Caixa</PilulaComIcone>
    </View>
  ) : null;

  const paraConferir = prontos.map((l) => (
    <CartaoLuz key={l.id} forte testID="estoque-pecas-prontas">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
        <Text accessibilityRole="header" style={[h2, { flex: 1, minWidth: 0 }]}>{textoDaEspera(l)}</Text>
      </View>
      <BotaoCheio d={D.certo} estica={!comCodigo} onPress={() => onConferir(l.id)} testID="estoque-conferir">Conferir as peças</BotaoCheio>
    </CartaoLuz>
  ));

  return (
    <Fundo celular={celular}>
      <ScrollView testID="estoque-sem-produtos" style={{ flex: 1 }} contentContainerStyle={{
        width: "100%", maxWidth: 1160, alignSelf: "center", padding: celular ? 16 : 32, paddingBottom: celular ? 32 : 48, gap: celular ? 16 : 24,
      }}>
        <View style={[{ gap: 8, marginTop: 4 }, animaRise(0)]}>
          <Meta tamanho={celular ? 11 : 12}>Nenhum produto ainda</Meta>
          <TituloCfg tamanho={celular ? 38 : 52}>Estoque</TituloCfg>
        </View>
        {convite}
        {paraConferir}
        {comCodigo ? (
          <View style={{ flexDirection: "row", gap: 20, alignItems: "flex-start" }}>
            {chamada}
            <View style={{ flexGrow: 2, flexBasis: 0, minWidth: 0, gap: 16 }}>{caixa}{doSeuJeito}</View>
          </View>
        ) : <View style={{ gap: 16 }}>{chamada}{caixa}{doSeuJeito}</View>}
        {!montando && prontos.length ? <PilulaComIcone d={D.camera} onPress={onMandarFoto} testID="estoque-mandar-mais">Mandar mais fotos</PilulaComIcone> : null}
      </ScrollView>
    </Fundo>
  );
}
