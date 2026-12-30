// Um cartão da 1.4: nome, quantidades e preço, todos editáveis (30/12/2026).
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Ponto } from "@/components/painel-vidro/movimento";
import { TOM } from "@/components/painel-vidro/tons";
import type { MudancaNaPeca, OrigemDoLote, PecaMandaFoto } from "@/services/mandaFotoApi";
import { TEXTOS_CONFERIR, lerPreco, lerQuantidade, precoParaTexto, quantidadeParaTexto, semPreco } from "@/utils/mandaFoto";
import { D, Foto, Marca, cartaoDeVidro, estiloDoCampo, letraDoCampo } from "./pecas";

function CampoQuantidade({ valor, onMudar, rotulo, celular, testID }: { valor: number | null; onMudar: (q: number | null) => void; rotulo: string; celular: boolean; testID: string }) {
  return (
    <TextInput value={quantidadeParaTexto(valor)} onChangeText={(t) => onMudar(lerQuantidade(t))} placeholder="–" placeholderTextColor={C.ink3}
      accessibilityLabel={rotulo} inputMode="numeric" keyboardType="number-pad" selectTextOnFocus testID={testID}
      style={[estiloDoCampo, { width: 58, paddingHorizontal: 6, textAlign: "center", fontSize: letraDoCampo(celular, 15) }]} />
  );
}

export function CartaoDaPeca({ peca, indice, origem, celular, erroNoNome, refDoPreco, refDoNome, onProximo, onMudar }: {
  peca: PecaMandaFoto; indice: number; origem: OrigemDoLote; celular: boolean; erroNoNome?: boolean;
  refDoPreco: (r: TextInput | null) => void; refDoNome: (r: TextInput | null) => void;
  onProximo: () => void;
  onMudar: (m: MudancaNaPeca) => void;
}) {
  const [preco, setPreco] = useState(() => precoParaTexto(peca.preco));
  // Só quando a equipe preencheu. Apagar não faz o campo sumir debaixo do dedo.
  const [temCor] = useState(() => !!peca.cor);
  const falta = semPreco(peca);
  const nome = peca.nome.trim() || "Peça " + (indice + 1);

  if (peca.descartada) {
    return (
      <View testID={"peca-fora-" + peca.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, paddingHorizontal: 14, paddingVertical: 4 }}>
        <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 0, lineHeight: 20 })}>{nome + " saiu da lista."}</Text>
        <Pressable onPress={() => onMudar({ descartada: false })} accessibilityRole="button" testID={"peca-desfazer-" + peca.id} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={tx(14, C.acc, "600")}>Desfazer</Text>
        </Pressable>
      </View>
    );
  }

  const tamanhos = peca.tamanhos || [];
  return (
    <View testID={"peca-" + peca.id} style={[cartaoDeVidro, { padding: 14, gap: 12 }, animaRise(Math.min(indice, 3) * 0.05)]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Foto url={peca.foto_url} indice={indice} largura={64} altura={80} raio={14} icone={22} rotulo={"Foto de " + nome} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <Text style={tx(12, C.ink2, "700")}>Nome</Text>
          <TextInput ref={refDoNome} value={peca.nome} onChangeText={(t) => onMudar({ nome: t })} maxLength={200} accessibilityLabel={"Nome da peça " + (indice + 1)} testID={"peca-nome-" + peca.id}
            style={[estiloDoCampo, { width: "100%", fontSize: letraDoCampo(celular, 14.5) }, erroNoNome && !peca.nome.trim() ? { borderColor: TOM.ruim.linha } : null]} />
          {erroNoNome && !peca.nome.trim() ? <Text accessibilityLiveRegion="polite" style={tx(12.5, TOM.ruim.texto, "600")}>Escreva o nome da peça.</Text> : null}
          {temCor ? (
            <>
              <Text style={tx(12, C.ink2, "700")}>Cor</Text>
              <TextInput value={peca.cor || ""} onChangeText={(t) => onMudar({ cor: t || null })} maxLength={60} accessibilityLabel={"Cor de " + nome} testID={"peca-cor-" + peca.id}
                style={[estiloDoCampo, { width: "100%", fontSize: letraDoCampo(celular, 14.5) }]} />
            </>
          ) : null}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <Text style={tx(13, C.ink2, "700")}>Quantas você tem</Text>
          {peca.quantidade_na_lista !== null && peca.quantidade_na_lista !== undefined ? <View style={{ marginLeft: "auto" }}><Marca tom="neutro" testID={"peca-na-lista-" + peca.id}>{TEXTOS_CONFERIR.naLista(peca.quantidade_na_lista)}</Marca></View> : null}
          {!tamanhos.length ? (
            <View style={peca.quantidade_na_lista === null || peca.quantidade_na_lista === undefined ? { marginLeft: "auto" } : null}>
              <CampoQuantidade valor={peca.quantidade} onMudar={(q) => onMudar({ quantidade: q })} rotulo={"Quantidade de " + nome} celular={celular} testID={"peca-qtd-" + peca.id} />
            </View>
          ) : null}
        </View>
        {tamanhos.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tamanhos.map((t, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" }}>
                <Marca tom="acao" noMeio>{t.tamanho}</Marca>
                <CampoQuantidade valor={t.quantidade} rotulo={"Quantidade no tamanho " + t.tamanho + ", " + nome} celular={celular} testID={"peca-qtd-" + peca.id + "-" + i}
                  onMudar={(q) => onMudar({ tamanhos: tamanhos.map((x, j) => (j === i ? { ...x, quantidade: q } : x)) })} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        {falta ? <Ponto cor={C.acc} tam={8} /> : null}
        <Text style={tx(13, C.ink2, "700")}>Preço</Text>
        <TextInput ref={refDoPreco} value={preco} placeholder="R$" placeholderTextColor={C.ink3} inputMode="numeric" keyboardType="number-pad"
          accessibilityLabel={"Preço de " + nome} testID={"peca-preco-" + peca.id} returnKeyType="next" blurOnSubmit={false} onSubmitEditing={onProximo}
          onChangeText={(t) => { const v = lerPreco(t, preco); setPreco(precoParaTexto(v)); onMudar({ preco: v }); }}
          style={[estiloDoCampo, { flexGrow: 1, flexShrink: 1, flexBasis: 110, fontSize: letraDoCampo(celular, 15) }]} />
        {falta ? <Marca tom="neutro" noMeio testID={"peca-sem-preco-" + peca.id}>{TEXTOS_CONFERIR.semPreco(origem)}</Marca>
          : peca.confira ? <Marca tom="atenc" d={D.etiqueta} noMeio testID={"peca-confira-" + peca.id}>confira</Marca> : null}
      </View>
      <Pressable onPress={() => onMudar({ descartada: true })} accessibilityRole="button" accessibilityLabel={"Tirar " + nome + " da lista"} testID={"peca-tirar-" + peca.id}
        style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginVertical: -8 }}>
        <Text style={tx(13, C.ink3, "600")}>Tirar da lista</Text>
      </Pressable>
    </View>
  );
}
