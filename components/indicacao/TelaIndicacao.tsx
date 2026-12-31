// ============================================================
// AURA. — Indicação (6.2, mockup F6-Indicacao, 30/12/2026)
//
// O convite sai pelo WhatsApp de quem indica, com o texto que a pessoa quiser;
// a Aura não manda nada. Os passos de cada loja vêm do servidor.
// ============================================================
import { useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { BotaoCheioLink, DESENHO, LinkParaFora } from "@/components/entrada-chatgpt/pecas";
import { D, LinkVioleta, Marca, PilulaComIcone, Risco, TelaComVolta, cartaoDeVidro, estiloDoCampo, letraDoCampo, useTela } from "@/components/manda-foto/pecas";
import { Recado } from "@/components/manda-foto/TelaMandarFoto";
import { Traco } from "@/components/painel-vidro/pecas";
import { TOM } from "@/components/painel-vidro/tons";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { AURA_WHATSAPP } from "@/components/screens/configuracoes/shared";
import { useConvite, useIndicacao } from "@/hooks/useIndicacao";
import type { AndamentoDaIndicacao, IndicacaoFeita } from "@/services/indicacaoApi";
import { copyText } from "@/utils/clipboard";
import { TEXTOS_INDICACAO as T, conviteCompleto, diaPorExtenso, limiteDoConvite, linhasDaIndicacao, linkDoWhatsapp, promocaoAcabou } from "@/utils/indicacao";

const CALENDARIO = "M3 6a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z M16 2v4 M8 2v4 M3 10h18";
const texto = tx(15, C.ink2, "400", { lineHeight: 22 });

export function TelaIndicacao() {
  const router = useRouter();
  const { celular } = useTela();
  const { data, isError, refetch } = useIndicacao();
  const voltar = () => { if (router.canGoBack?.()) router.back(); else router.replace("/configuracoes/conta" as any); };
  const ativa = !!data?.promocao.ativa;
  return (
    <TelaComVolta titulo={T.barra} onVoltar={voltar} largura={560} testID="tela-indicacao">
      {data ? (
        <>
          <View style={[{ gap: 8, paddingTop: 4 }, animaRise(0)]}>
            <TituloCfg tamanho={celular ? 38 : 50}>{ativa ? T.titulo : T.suas}</TituloCfg>
            <Text style={texto}>{ativa ? T.oferta : promocaoAcabou(data.promocao.ate)}</Text>
            {ativa ? <Marca tom="neutro" d={CALENDARIO} testID="indicacao-ate">{"até " + diaPorExtenso(data.promocao.ate)}</Marca> : null}
          </View>
          {ativa ? <CartaoDoConvite andamento={data} celular={celular} /> : null}
          <CartaoDasIndicacoes andamento={data} />
          {ativa ? <Text style={tx(13, C.ink3, "400", { lineHeight: 19, textAlign: "center", textWrap: "balance" })}>{T.rodape}</Text> : null}
        </>
      ) : isError ? (
        <Recado titulo={T.naoAbriu} apoio={T.confira}>
          <PilulaComIcone d={D.denovo} onPress={() => { refetch(); }} testID="indicacao-recarregar">{T.denovo}</PilulaComIcone>
        </Recado>
      ) : <Esperando rotulo="Carregando" />}
    </TelaComVolta>
  );
}

const Esperando = ({ rotulo }: { rotulo: string }) => (
  <View testID="indicacao-carregando" style={{ minHeight: 120, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={C.acc} accessibilityLabel={rotulo} /></View>
);

function CartaoDoConvite({ andamento, celular }: { andamento: AndamentoDaIndicacao; celular: boolean }) {
  const { link, esgotado, faltaVerificar, falhou, tentar } = useConvite(andamento);
  const [mensagem, setMensagem] = useState<string>(T.mensagem);
  const [editando, setEditando] = useState(false);
  const pronto = !!link && !esgotado;
  const vazia = !mensagem.trim();
  const completo = link ? conviteCompleto(mensagem, link) : "";
  return (
    <View testID="indicacao-convite" style={[cartaoDeVidro, { padding: 16, gap: 12 }, animaRise(0.05)]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
        <Meta tamanho={11} style={{ flex: 1 }}>{T.convite}</Meta>
        {pronto ? <PilulaComIcone d={editando ? D.certo : D.lapis} desligado={editando && vazia} onPress={() => setEditando(!editando)} testID="indicacao-editar">{editando ? "Pronto" : "Editar"}</PilulaComIcone> : null}
      </View>
      {pronto ? (
        <>
          {editando ? (
            <TextInput value={mensagem} onChangeText={setMensagem} multiline autoFocus maxLength={600} accessibilityLabel={T.campo} testID="indicacao-mensagem"
              style={[estiloDoCampo, { minHeight: 132, paddingVertical: 12, textAlignVertical: "top", fontWeight: "400", lineHeight: 22, fontSize: letraDoCampo(celular, 15) }]} />
          ) : (
            <View style={{ borderRadius: 18, borderTopLeftRadius: 6, borderWidth: 1, borderColor: C.line, backgroundColor: C.sel, paddingVertical: 12, paddingHorizontal: 14 }}>
              <Text testID="indicacao-balao" style={tx(15, C.ink, "400", { lineHeight: 22 })}>{mensagem.trim()}</Text>
            </View>
          )}
          <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{T.linkVaiJunto} <Text testID="indicacao-link" selectable style={tx(13, C.ink2, "600", { lineHeight: 19, wordBreak: "break-word" })}>{link!.replace("https://", "")}</Text></Text>
          {vazia ? (
            <View>
              <Text testID="indicacao-sem-mensagem" style={texto}>{T.semMensagem}</Text>
              <LinkVioleta onPress={() => setMensagem(T.mensagem)} testID="indicacao-sugestao">{T.usarSugestao}</LinkVioleta>
            </View>
          ) : (
            <>
              <BotaoCheioLink d={DESENHO.conversa} href={linkDoWhatsapp(completo)} testID="indicacao-mandar">{T.mandar}</BotaoCheioLink>
              <PilulaComIcone d={DESENHO.copiar} estica onPress={() => copyText(completo, T.copiado)} testID="indicacao-copiar">Copiar</PilulaComIcone>
            </>
          )}
        </>
      ) : esgotado ? (
        <>
          <Text testID="indicacao-esgotado" style={texto}>{limiteDoConvite(esgotado)}</Text>
          <LinkParaFora d={DESENHO.conversa} href={AURA_WHATSAPP} testID="indicacao-equipe">{T.falarComEquipe}</LinkParaFora>
        </>
      ) : faltaVerificar ? (
        <Text testID="indicacao-verificar" style={texto}>{T.verifique}</Text>
      ) : falhou ? (
        <>
          <Text testID="indicacao-sem-convite" style={texto}>{T.semConvite}</Text>
          <PilulaComIcone d={D.denovo} onPress={() => { tentar(); }} testID="indicacao-tentar-convite">{T.denovo}</PilulaComIcone>
        </>
      ) : <Esperando rotulo={T.preparando} />}
    </View>
  );
}

function CartaoDasIndicacoes({ andamento }: { andamento: AndamentoDaIndicacao }) {
  const { indicacoes, convites_abertos: abertos, promocao } = andamento;
  return (
    <View testID="indicacao-lista" style={[cartaoDeVidro, { padding: 16, gap: 12 }, animaRise(0.1)]}>
      {promocao.ativa ? <Meta tamanho={11}>{T.suas}</Meta> : null}
      {typeof abertos === "number" ? <Text testID="indicacao-abertos" style={texto}>{abertos === 1 ? "1 convite aberto" : abertos + " convites abertos"}</Text> : null}
      {indicacoes.length
        ? indicacoes.map((i, n) => <UmaIndicacao key={n} indicacao={i} separa={n > 0} />)
        : <Text testID="indicacao-nenhuma" style={texto}>{promocao.ativa ? T.nenhuma : T.nenhumaNoFim}</Text>}
    </View>
  );
}

function UmaIndicacao({ indicacao, separa }: { indicacao: IndicacaoFeita; separa: boolean }) {
  return (
    <View testID="indicacao-loja" style={{ gap: 4 }}>
      {separa ? <View style={{ paddingBottom: 8 }}><Risco /></View> : null}
      <Text accessibilityRole="header" style={tx(15, C.ink, "800", { lineHeight: 21 })}>{indicacao.loja}</Text>
      <View role="list">
      {linhasDaIndicacao(indicacao).map((l) => {
        const c = TOM[l.feito ? "bom" : "neutro"];
        return (
          <View key={l.id} testID={"passo-" + l.id} role="listitem" accessibilityLabel={l.texto + (l.feito ? ", feito" : ", ainda não") + (l.premio ? ". " + l.premio.texto + (l.premio.feito ? ", recebido" : "") : "")}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: c.fundo, borderWidth: l.feito ? 1 : 0, borderColor: c.linha }}>
              <Traco d={l.feito ? D.certo : D.relogio} tam={15} cor={l.feito ? c.texto : C.ink2} />
            </View>
            <Text style={tx(14, l.feito ? C.ink : C.ink2, l.feito ? "600" : "400", { lineHeight: 20, flex: 1, minWidth: 0 })}>{l.texto}</Text>
            {l.premio ? <Marca noMeio tom={l.premio.feito ? "bom" : "acao"} d={l.premio.feito ? D.certo : undefined}>{l.premio.texto}</Marca> : null}
          </View>
        );
      })}
      </View>
    </View>
  );
}
