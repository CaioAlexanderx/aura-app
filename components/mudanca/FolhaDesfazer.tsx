// Desfazer a importação: pergunta antes, e diz o que segura quando não dá
// (30/12/2026). O servidor desfaz tudo ou nada.
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { BotaoCheio, D, LinkVioleta } from "@/components/manda-foto/pecas";
import { C, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { mudancaApi, type ItemEmUso, type Mudanca, type RespostaDeDesfazer } from "@/services/mudancaApi";
import { PALAVRA, TEXTOS_MUDANCA as T, jaEntrouAlgo, juntar, lerErro, milhar, naLoja, type ErroDaMudanca } from "@/utils/mudanca";
import { Aviso } from "./pecas";

export function FolhaDesfazer({ companyId, mudanca, onDesfeita, onFechar }: {
  companyId: string; mudanca: Mudanca; onDesfeita: (r: RespostaDeDesfazer) => void; onFechar: () => void;
}) {
  useCfgBase();
  const [erro, setErro] = useState<ErroDaMudanca | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);
  const saem = juntar([
    naLoja(mudanca.produtos) ? "produtos" : "", naLoja(mudanca.clientes) || mudanca.carnes?.conferidos ? "clientes" : "", mudanca.carnes?.conferidos ? "carnês" : "",
  ].filter(Boolean));
  const emUso: ItemEmUso[] = erro?.code === "MUDANCA_EM_USO" ? erro.data.em_uso || [] : [];
  const naoDa = !!erro && (erro.code === "MUDANCA_EM_USO" || erro.fim);

  async function desfazer() {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro(null);
    try { onDesfeita(await mudancaApi.desfazer(companyId, mudanca.id)); } catch (e) {
      const lido = lerErro(e);
      // Outro aparelho desfez antes: dá no mesmo.
      if (lido.code === "MUDANCA_DESFEITA") onDesfeita({ ja_desfeita: true, produtos: 0, clientes: 0, carnes: 0 });
      else setErro(lido);
    }
    trava.current = false;
    setOcupado(false);
  }

  return (
    <ResponsiveSheet visible onClose={onFechar} onBackdropPress={() => {}} maxWidth={480} dataSet={{ cfgRoot: "" }} sheetStyle={[superficie("solid", 24), { padding: 0 }] as any}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 20, gap: 14 }} testID="folha-desfazer">
        <Text accessibilityRole="header" style={tx(19, C.ink, "800", { letterSpacing: -0.38 })}>{naoDa ? "Não deu para desfazer" : "Desfazer a importação?"}</Text>
        {naoDa ? null : (
          <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>
            {jaEntrouAlgo(mudanca)
              ? "Saem da loja os " + saem + " que vieram do seu arquivo. O que já estava na loja fica como está."
              : "Nada do arquivo entrou na loja ainda. A lista sai desta tela."}
            {" Para trazer de novo, mande o arquivo outra vez."}
          </Text>
        )}
        {erro ? (
          <Aviso testID="desfazer-erro" texto={emUso.length ? "Parte dela já foi usada, e o que foi usado fica na loja. Nada mudou." : erro.texto}
            lista={[...emUso.slice(0, 8).map((x) => x.nome + ": " + x.motivo.charAt(0).toLowerCase() + x.motivo.slice(1)),
              ...((erro.data.total_em_uso || 0) > 8 ? ["E mais " + milhar(erro.data.total_em_uso - 8) + "."] : [])]} />
        ) : null}
        {naoDa
          ? <BotaoCheio estica d={D.certo} onPress={onFechar} testID="desfazer-entendi">Entendi</BotaoCheio>
          : <BotaoCheio estica d={D.volta} onPress={desfazer} ocupado={ocupado} testID="desfazer-confirmar">{ocupado ? "Desfazendo" : T.desfazer}</BotaoCheio>}
        {naoDa ? null : <View style={{ alignItems: "center" }}><LinkVioleta onPress={onFechar} testID="desfazer-voltar">Deixar como está</LinkVioleta></View>}
      </ScrollView>
    </ResponsiveSheet>
  );
}

/** "Saíram 412 produtos, 180 clientes e 3 carnês." */
export function textoDesfeita(r: RespostaDeDesfazer): string {
  const partes = ([["produto", r.produtos], ["cliente", r.clientes], ["carne", r.carnes]] as const)
    .filter(([, n]) => n > 0).map(([t, n]) => milhar(n) + " " + (n === 1 ? PALAVRA[t].um : PALAVRA[t].varios));
  if (!partes.length) return "A loja está como antes.";
  const um = r.produtos + r.clientes + r.carnes === 1;
  return (um ? "Saiu " : "Saíram ") + juntar(partes) + ". O que já estava na loja continua lá.";
}
