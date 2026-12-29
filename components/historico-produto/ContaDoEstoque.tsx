// "A conta do estoque": o que tinha, o que entrou e saiu, e o que falta.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import type { HistoricoDoProduto, LinhaDoHistorico } from "./tipos";
import { botaoDoMotivo, podeDizerMotivo } from "./regras/acoes";
import { MAX_SEM_MOTIVO, celulasDaConta, fraseCompartilhado, fraseDaConta, fraseLimitada, fraseSemConta, fraseSemMotivo, seloDaConta, type CelulaDaConta } from "./regras/conta";
import { diaCurto, faixaCurta, num } from "./regras/textos";
import { AVISO, CartaoHist, Titulo, TituloComPeriodo, VERDE, mini, sub } from "./pecas";

function Casa({ c }: { c: CelulaDaConta }) {
  return (
    <View testID={"conta-" + c.chave} style={{ width: "33.333%", padding: 4, flexDirection: "row", alignItems: "stretch", gap: 8 }}>
      <Text style={tx(18, C.ink3, "700", { width: 14, textAlign: "center", alignSelf: "center" })}>{c.sinal}</Text>
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: c.destaque ? C.selb : C.line2, backgroundColor: c.destaque ? C.sel : "transparent", justifyContent: "space-between", gap: 8 }}>
        <Text style={mini(C.ink3, "600", { lineHeight: 15 })}>{c.rotulo}</Text>
        <Text style={[numero(26, 26), c.destaque ? null : { fontWeight: "700" }]}>{c.valor}</Text>
      </View>
    </View>
  );
}
function LinhaDaConta({ c }: { c: CelulaDaConta }) {
  return (
    <View testID={"conta-" + c.chave} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: c.destaque ? C.sel : "transparent" }}>
      <Text style={tx(16, C.ink3, "700", { width: 14 })}>{c.sinal}</Text>
      <Text style={tx(14, C.ink, "600", { flex: 1, minWidth: 0 })}>{c.rotulo}</Text>
      <Text style={[numero(20, 24), c.destaque ? null : { fontWeight: "700" }]}>{c.valor}</Text>
    </View>
  );
}

export function ContaDoEstoque({ dados, celular, onSemMotivo, onDizer, onContar, painel }: {
  dados: HistoricoDoProduto; celular: boolean; onSemMotivo: () => void;
  onDizer: (l: LinhaDoHistorico, botao: string) => void;
  /** Sem ele, "Contar agora" não existe. */
  onContar?: (botao: string) => void;
  /** O painel aberto: fica dentro do cartão, embaixo da conta. */
  painel?: ReactNode;
}) {
  const c = dados.conta;
  if (!c) {
    return (
      <CartaoHist rotulo="A conta do estoque" celular={celular} atraso={0.05} base={620} cresce={1.5} gap={16} testID="historico-conta">
        <Titulo>A conta do estoque</Titulo>
        <Text style={sub()}>{fraseSemConta(dados.semConta)}</Text>
        {painel}
      </CartaoHist>
    );
  }
  const { ate, hoje } = dados.periodo;
  const temHoje = ate >= hoje ? "Tem hoje" : "Tinha em " + diaCurto(ate);
  const mostra = c.diferenca === 0 ? [] : dados.semMotivo.itens.slice(0, MAX_SEM_MOTIVO);
  const selo = seloDaConta(c.diferenca);
  const tom = selo.fecha ? VERDE : AVISO;
  const frase = fraseDaConta(c.diferenca, dados.produto.unidade);
  const celulas = celulasDaConta(c);
  const contar = onContar && !painel ? <Pilula onPress={() => onContar("conta-contar")} testID="conta-contar" estilo={celular ? { alignSelf: "flex-start" } : undefined}>Contar agora</Pilula> : null;
  const aoVivo = { accessibilityLiveRegion: "polite" as const };
  return (
    <CartaoHist rotulo="A conta do estoque" celular={celular} atraso={0.05} base={620} cresce={1.5} gap={16} testID="historico-conta">
      <TituloComPeriodo titulo="A conta do estoque" periodo={faixaCurta(c.desde || dados.periodo.de, ate)} frase={frase} celular={celular} />
      {celular
        ? <View>{celulas.map((x) => <LinhaDaConta key={x.chave} c={x} />)}</View>
        : <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -4 }}>{celulas.map((x) => <Casa key={x.chave} c={x} />)}</View>}
      {dados.produto.compartilhado && !dados.todas && dados.lojas.length > 1 ? <Text testID="conta-compartilhada" style={mini()}>{fraseCompartilhado(dados.loja?.nome)}</Text> : null}
      {c.limitada ? <Text testID="conta-limitada" style={mini()}>{fraseLimitada(c.desde)}</Text> : null}
      <View testID="conta-selo" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: celular ? 16 : 18, borderWidth: 1, borderColor: tom.borda, backgroundColor: tom.fundo }}>
        {celular ? (
          <>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={mini(tom.cor, "700")}>{temHoje}</Text>
              <Text {...aoVivo} style={tx(20, tom.cor, "800", { letterSpacing: -0.4 })}>{selo.texto}</Text>
            </View>
            <Text style={[numero(36, 36), { color: tom.cor }]}>{num(c.tem)}</Text>
          </>
        ) : (
          <>
            <Text style={mini(tom.cor, "700")}>{temHoje}</Text>
            <Text style={[numero(34, 34), { color: tom.cor }]}>{num(c.tem)}</Text>
            <Text {...aoVivo} style={tx(20, tom.cor, "800", { flex: 1, minWidth: 0, letterSpacing: -0.4 })}>{selo.texto}</Text>
            {contar}
          </>
        )}
      </View>
      {celular ? <Text style={sub()}>{frase}</Text> : null}
      {mostra.length ? (
        <View style={{ gap: 8 }}>
          {mostra.map((l) => (
            <View key={l.id} testID={"sem-motivo-" + l.id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, paddingVertical: 12, paddingLeft: 16, paddingRight: 12, borderRadius: 16, borderWidth: 1, borderColor: AVISO.borda, backgroundColor: AVISO.fundo }}>
              <Text style={tx(14, AVISO.cor, "600", { lineHeight: 20, flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 })}>{fraseSemMotivo(l)}</Text>
              {podeDizerMotivo(l, dados) ? (
                <Pilula onPress={() => onDizer(l, "dizer-" + l.id)} testID={"dizer-" + l.id} label={botaoDoMotivo(l.pecas) + ": " + fraseSemMotivo(l)}>{botaoDoMotivo(l.pecas)}</Pilula>
              ) : null}
            </View>
          ))}
          {dados.semMotivo.total > mostra.length ? (
            <Pilula onPress={onSemMotivo} testID="sem-motivo-todas" estilo={{ alignSelf: "flex-start" }}>{"Ver todas (" + num(dados.semMotivo.total) + ")"}</Pilula>
          ) : null}
        </View>
      ) : null}
      {celular ? contar : null}
      {painel}
    </CartaoHist>
  );
}
