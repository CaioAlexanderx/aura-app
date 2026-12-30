// Uma peça que chegou: a foto com o que entrou, quem esperava e a mensagem.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { C, WEB, animaRise, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { IconeNoTom, Traco } from "@/components/painel-vidro/pecas";
import { Feixe, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { ICONE, TOM, segundoNivel } from "@/components/painel-vidro/tons";
import type { PecaEsperada, QuemPediu } from "@/services/avisarChegadaApi";
import { TELA, comNome, entraram, mensagemPronta, noTamanho, primeiroNome, quantosEsperavam, semNome } from "./frases";
import { BALAO, FotoDaPeca, SINO, TituloH2 } from "./pecas";

const FALTA: Record<string, string> = { sem_telefone: TELA.semTelefone, sem_ddd: TELA.semDDD, telefone_incompleto: TELA.telefoneIncompleto };

export type AcoesDoBloco = {
  ocupado: string | null;
  avisado: (g: PecaEsperada, p: QuemPediu) => boolean;
  onAvisar: (g: PecaEsperada, p: QuemPediu, texto: string) => void;
  onTirar: (g: PecaEsperada, p: QuemPediu) => void;
  onCadastro?: (g: PecaEsperada, p: QuemPediu) => void;
};

function Selinho({ bom, children }: { bom: boolean; children: string }) {
  const c = TOM[bom ? "bom" : "neutro"];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 24, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1, borderColor: c.linha, backgroundColor: c.fundo, flexShrink: 0 }}>
      {bom ? <Traco d={ICONE.certo} tam={12} cor={c.texto} traco={2.6} /> : null}
      <Text style={tx(12, c.texto, "700", { lineHeight: 16 })}>{children}</Text>
    </View>
  );
}

function Pessoa({ g, p, texto, primeira, acoes }: { g: PecaEsperada; p: QuemPediu; texto: string; primeira: boolean; acoes: AcoesDoBloco }) {
  const nome = p.nome || TELA.excluido;
  const foi = acoes.avisado(g, p);
  const falta = p.contato !== "ok" && p.contato !== "excluido" ? FALTA[p.contato] : null;
  return (
    <View testID={"quem-esperava-" + p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, borderTopWidth: primeira ? 0 : 1, borderTopColor: C.line }}>
      <View aria-hidden style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: TOM.acao.fundo, borderWidth: 1, borderColor: TOM.acao.linha }}>
        <Text style={tx(15, TOM.acao.texto, "800")}>{p.nome ? primeiroNome(p.nome).charAt(0).toLocaleUpperCase("pt-BR") : "?"}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>{nome}</Text>
        <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{TELA.pediuEm(p.pediu_em)}</Text>
        {falta ? <Text style={tx(12.5, C.ink2, "400", { lineHeight: 17 })}>{falta}</Text> : null}
      </View>
      {p.contato === "excluido" ? (
        <Pilula onPress={() => acoes.onTirar(g, p)} disabled={acoes.ocupado === p.id} testID={"quem-esperava-tirar-" + p.id}>{TELA.tirar}</Pilula>
      ) : falta ? (
        acoes.onCadastro ? <Pilula onPress={() => acoes.onCadastro!(g, p)} testID={"quem-esperava-cadastro-" + p.id} label={TELA.verCadastro + ": " + nome}>{TELA.verCadastro}</Pilula> : null
      ) : (
        <Pilula onPress={() => acoes.onAvisar(g, p, comNome(texto, p.nome))} testID={"quem-esperava-avisar-" + p.id} label={(foi ? TELA.avisado : TELA.avisar) + ": " + nome}>
          <Traco d={foi ? ICONE.certo : BALAO} tam={16} cor={foi ? C.ok : C.ink} />
          <Text style={tx(14, foi ? C.ok : C.ink, "600")}>{foi ? TELA.avisado : TELA.avisar}</Text>
        </Pilula>
      )}
    </View>
  );
}

export function BlocoDaPeca({ g, comFoto, mostrarLoja, moda, atraso, acoes }: { g: PecaEsperada; comFoto: boolean; mostrarLoja: boolean; moda: boolean; atraso: number; acoes: AcoesDoBloco }) {
  const peca = { nome: g.produto.nome, tamanho: g.tamanho, cor: g.cor, rotulo: g.rotulo };
  const [modelo, setModelo] = useState(() => mensagemPronta(peca));
  const quantos = entraram(g.entraram);
  // A mensagem aparece com o nome de quem ainda falta chamar.
  const comTelefone = g.pessoas.filter((p) => p.contato === "ok");
  const daVez = comTelefone.find((p) => !acoes.avisado(g, p)) || comTelefone[0] || null;
  const variacao = noTamanho(peca).trim();
  return (
    <View testID={"peca-esperada-" + g.chave} style={{ gap: 14 }}>
      {comFoto ? (
        <View style={[segundoNivel(20), { padding: 12, flexDirection: "row", alignItems: "center", gap: 12 }, animaRise(atraso)]}>
          <FotoDaPeca uri={g.produto.foto} lado={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>{g.produto.nome}</Text>
            {quantos ? <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{quantos}</Text> : null}
            {mostrarLoja ? <Text style={tx(12.5, C.ink2, "600", { lineHeight: 17 })}>{TELA.daLoja(g.loja.nome)}</Text> : null}
            {g.peca_em ? <Text style={tx(12.5, C.ink2, "600", { lineHeight: 17 })}>{TELA.estaEm(g.peca_em, moda)}</Text> : null}
          </View>
          <Selinho bom={g.tem_peca}>{g.tem_peca ? TELA.noEstoque : TELA.acabou}</Selinho>
        </View>
      ) : null}
      <View {...marca("luz-forte")} style={[estiloDaLuz, { borderRadius: 20, padding: 16, gap: 6 }, animaRise(atraso + 0.06)]}>
        <Feixe raio={20} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <IconeNoTom d={SINO} tom="acao" lado={44} raio={15} tam={20} />
          <TituloH2>{quantosEsperavam(peca, g.pessoas.length)}</TituloH2>
        </View>
        {!comFoto && !g.tem_peca ? <View style={{ alignSelf: "flex-start" }}><Selinho bom={false}>{TELA.acabou}</Selinho></View> : null}
        {g.pessoas.map((p, i) => <Pessoa key={p.id} g={g} p={p} texto={modelo} primeira={i === 0} acoes={acoes} />)}
      </View>
      {daVez ? (
        <View style={[segundoNivel(20), { padding: 16, gap: 10 }, animaRise(atraso + 0.12)]}>
          <Text style={estiloMeta(11)}>{TELA.mensagem}</Text>
          <TextInput multiline value={comNome(modelo, daVez.nome)} onChangeText={(t) => setModelo(semNome(t, daVez.nome))} testID={"mensagem-" + g.chave}
            accessibilityLabel={TELA.mensagem + ": " + g.produto.nome + (variacao ? " " + variacao : "")} maxLength={600}
            style={[tx(16, C.ink, "400", { lineHeight: 22 }), {
              paddingVertical: 12, paddingHorizontal: 14, minHeight: 70, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld,
              borderTopLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 18, textAlignVertical: "top",
            }, WEB ? ({ fieldSizing: "content", resize: "none" } as any) : null]} />
        </View>
      ) : null}
    </View>
  );
}
