// ============================================================
// AURA. — Financeiro › Relatórios › Produtos: a tabela (p-115a)
//
// Computador: coluna Produto fixa à esquerda e as colunas escolhidas rolando
// na horizontal. Clicar no cabeçalho ordena (e o chip vira Personalizado).
// Celular (compacto): cada produto vira um cartão com o nome e 3 colunas, a
// da ordem primeiro. Nada depende de hover.
// Rodapé: "Mostrando X de Y" e "Mostrar mais" (próxima página da API).
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import {
  COLUNAS, celula, codigoDaLinha, colunasDoCartao, textoDasVariantes,
  type ColunaId, type LinhaRelatorio, type OrdemApi, type Direcao, type Tom, type Agrupar,
} from "@/utils/relatorioProdutos";
import { LinkDoHistorico, NomeDoProduto } from "@/components/historico-produto/Encaixes";

var LARGURA_PRODUTO = 230;
var ALTURA_LINHA = 52;
var LARGURA_PRODUTO_MAX = 400;
var LARGURA_PONTO = 11;
var ALTURA_CABECALHO = 38;

function larguraDa(c: ColunaId): number {
  switch (c) {
    case "loja": case "categoria": case "faturamento": case "lucro": case "valor_parado": return 132;
    case "valor_estoque_venda": return 150;
    case "ultima_venda": case "dias_ate_acabar": case "dias_sem_vender": case "media_diaria": return 124;
    default: return 108;
  }
}

function corDoTom(t: Tom): string {
  return t === "vermelho" ? Colors.red : t === "ambar" ? Colors.amber : t === "apagado" ? Colors.ink3 : Colors.ink;
}

function detalheDoNome(l: LinhaRelatorio, mostrarCodigo: boolean, agrupar: Agrupar): string {
  var partes: string[] = [];
  var codigo = mostrarCodigo ? codigoDaLinha(l) : null;
  if (codigo) partes.push(codigo);
  var tamanhos = textoDasVariantes(l, agrupar);
  if (tamanhos) partes.push(tamanhos);
  if (!l.ativo) partes.push("inativo");
  return partes.join(" · ");
}

/**
 * Computador: o nome numa linha e a variação sempre inteira. Cabendo juntos,
 * "Vestido · Azul / M"; não cabendo, a variação desce para a linha de baixo
 * e quem encurta é o nome do produto. O ponto fica fora da área visível
 * quando a variação desce.
 */
function NomeComVariacao({ l, href }: { l: LinhaRelatorio; href: string | null }) {
  var testID = "relatorio-historico-" + l.chave;
  if (!l.variante) return <NomeDoProduto href={href} nome={l.nome_exibicao || l.nome} linhas={1} estilo={s.nome} testID={testID} />;
  var sub = href ? s.sublinhado : null;
  var partes = (
    <View style={s.nomeComVariacao}>
      <Text style={[s.nome, sub, s.soONome]} numberOfLines={1}>{l.nome}</Text>
      <View style={s.variacao}>
        <Text style={[s.nome, sub, s.ponto]}>{" · "}</Text>
        <Text style={[s.nome, sub, { flexShrink: 1 }]} testID={"relatorio-variacao-" + l.chave}>{l.variante}</Text>
      </View>
    </View>
  );
  if (!href) return partes;
  return (
    <LinkDoHistorico href={href} label={"Histórico de " + (l.nome_exibicao || l.nome)} testID={testID} css={{ alignSelf: "flex-start" }}>
      {partes}
    </LinkDoHistorico>
  );
}

/** A coluna do nome e as dos números são separadas: a altura sai da mesma conta. */
function alturaDaLinha(l: LinhaRelatorio, comDetalhe: boolean): number {
  var linhasDaVariacao = Math.ceil((l.variante || "").length / 27);
  return linhasDaVariacao > 1 ? ALTURA_LINHA + (linhasDaVariacao - (comDetalhe ? 1 : 2)) * 18 : ALTURA_LINHA;
}

type Props = {
  linhas: LinhaRelatorio[];
  colunas: ColunaId[];
  ordem: OrdemApi;
  direcao: Direcao;
  agrupar: Agrupar;
  hoje: string;
  total: number;
  compacto: boolean;
  onOrdenar: (o: OrdemApi) => void;
  temMais: boolean;
  carregandoMais: boolean;
  onMostrarMais: () => void;
  /** 28/12/2026: o histórico do produto da linha, no mesmo período; null = só o nome. */
  historicoDe?: (l: LinhaRelatorio) => string | null;
};

export function ResultadoDoRelatorio(p: Props) {
  var mostrarCodigo = p.colunas.indexOf("codigo") < 0;
  return (
    <View style={s.caixa} testID="relatorio-resultado">
      {p.compacto ? <Cartoes {...p} mostrarCodigo={mostrarCodigo} /> : <Tabela {...p} mostrarCodigo={mostrarCodigo} />}
      <View style={s.rodape}>
        <Text style={s.rodapeTexto} testID="relatorio-mostrando">
          Mostrando {p.linhas.length.toLocaleString("pt-BR")} de {p.total.toLocaleString("pt-BR")}
        </Text>
        {p.temMais && (
          <Pressable
            testID="relatorio-mostrar-mais"
            onPress={p.onMostrarMais}
            disabled={p.carregandoMais}
            accessibilityRole="button"
            style={[s.btnMais, p.carregandoMais && { opacity: 0.6 }]}
          >
            <Text style={s.btnMaisTexto}>{p.carregandoMais ? "Carregando…" : "Mostrar mais"}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Cabecalho({ rotulo, ordemDaColuna, p, largura, alinhar }: {
  rotulo: string; ordemDaColuna: OrdemApi | null; p: Props; largura?: number; alinhar: "left" | "right";
}) {
  var ativo = !!ordemDaColuna && p.ordem === ordemDaColuna;
  var seta = ativo ? (p.direcao === "asc" ? " ▲" : " ▼") : "";
  var estilo = [s.th, largura ? { flexGrow: 1, flexBasis: largura, minWidth: largura } : null];
  var texto = <Text style={[s.thTexto, { textAlign: alinhar }, ativo && { color: Colors.violet3 }]} numberOfLines={1}>{rotulo}{seta}</Text>;
  if (!ordemDaColuna) return <View style={estilo}>{texto}</View>;
  return (
    <Pressable
      testID={"relatorio-ordenar-" + ordemDaColuna}
      onPress={function() { p.onOrdenar(ordemDaColuna as OrdemApi); }}
      accessibilityRole="button"
      accessibilityLabel={"Ordenar por " + rotulo}
      style={estilo}
    >
      {texto}
    </Pressable>
  );
}

function Tabela(p: Props & { mostrarCodigo: boolean }) {
  // O espaço que as colunas não usam vai para o nome do produto, que assim
  // aparece inteiro; com muitas colunas ele volta à largura de sempre.
  var [total, setTotal] = useState(0);
  var sobra = total - p.colunas.reduce(function(soma, c) { return soma + larguraDa(c); }, 0);
  var larguraDoNome = Math.round(Math.min(LARGURA_PRODUTO_MAX, Math.max(LARGURA_PRODUTO, sobra)));
  return (
    <View style={{ flexDirection: "row" }} testID="relatorio-tabela" onLayout={function(e) { setTotal(e.nativeEvent.layout.width); }}>
      <View style={[s.colunaFixa, { width: larguraDoNome }]}>
        <Cabecalho rotulo="Produto" ordemDaColuna="nome" p={p} alinhar="left" />
        {p.linhas.map(function(l, i) {
          var det = detalheDoNome(l, p.mostrarCodigo, p.agrupar);
          return (
            <View key={l.chave} style={[s.td, s.tdNome, { height: alturaDaLinha(l, !!det) }, i === p.linhas.length - 1 && s.ultima]}>
              <NomeComVariacao l={l} href={p.historicoDe ? p.historicoDe(l) : null} />
              {!!det && <Text style={s.codigo} numberOfLines={1}>{det}</Text>}
            </View>
          );
        })}
      </View>
      <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsHorizontalScrollIndicator>
        <View style={{ flexGrow: 1 }}>
          <View style={{ flexDirection: "row" }}>
            {p.colunas.map(function(c) {
              return <Cabecalho key={c} rotulo={COLUNAS[c].rotulo} ordemDaColuna={COLUNAS[c].ordem} p={p} largura={larguraDa(c)} alinhar="right" />;
            })}
          </View>
          {p.linhas.map(function(l, i) {
            var altura = alturaDaLinha(l, !!detalheDoNome(l, p.mostrarCodigo, p.agrupar));
            return (
              <View key={l.chave} style={{ flexDirection: "row" }}>
                {p.colunas.map(function(c) {
                  var cel = celula(l, c, p.hoje);
                  var w = larguraDa(c);
                  return (
                    <View key={c} style={[s.td, { height: altura, flexGrow: 1, flexBasis: w, minWidth: w, alignItems: "flex-end" }, i === p.linhas.length - 1 && s.ultima]}>
                      <Text
                        style={[s.valor, { color: corDoTom(cel.tom) }, (cel.tom === "vermelho" || cel.tom === "ambar") && { fontWeight: "700" }]}
                        numberOfLines={1}
                      >
                        {cel.texto}
                      </Text>
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

function Cartoes(p: Props & { mostrarCodigo: boolean }) {
  var cols = colunasDoCartao(p.colunas, p.ordem);
  return (
    <View testID="relatorio-cartoes">
      {p.linhas.map(function(l, i) {
        var det = detalheDoNome(l, true, p.agrupar);
        return (
          <View key={l.chave} style={[s.cartao, i === p.linhas.length - 1 && s.ultima]} testID="relatorio-cartao">
            <NomeDoProduto href={p.historicoDe ? p.historicoDe(l) : null} nome={l.nome_exibicao || l.nome} linhas={l.variante ? 0 : 2} estilo={s.nome} alto testID={"relatorio-historico-" + l.chave} />
            {!!det && <Text style={s.codigo} numberOfLines={1}>{det}</Text>}
            <View style={s.grade}>
              {cols.map(function(c) {
                var cel = celula(l, c, p.hoje);
                return (
                  <View key={c} style={s.gradeItem} testID={"relatorio-cartao-" + c}>
                    <Text style={s.gradeRotulo} numberOfLines={1}>{COLUNAS[c].rotulo}</Text>
                    <Text style={[s.gradeValor, { color: corDoTom(cel.tom) }]} numberOfLines={1}>{cel.texto}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

var s = StyleSheet.create({
  caixa: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, overflow: "hidden" },
  colunaFixa: { borderRightWidth: 1, borderRightColor: Colors.border, backgroundColor: Colors.bg3 },
  th: { height: ALTURA_CABECALHO, justifyContent: "center", paddingHorizontal: 12, backgroundColor: Colors.bg2, borderBottomWidth: 1, borderBottomColor: Colors.border },
  thTexto: { fontSize: 10.5, fontWeight: "600", letterSpacing: 0.5, textTransform: "uppercase", color: Colors.ink3 },
  td: { height: ALTURA_LINHA, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  tdNome: { alignItems: "flex-start" },
  ultima: { borderBottomWidth: 0 },
  nome: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  nomeComVariacao: { flexDirection: "row", flexWrap: "wrap", maxWidth: "100%", overflow: "hidden" },
  soONome: { flexShrink: 1, marginRight: LARGURA_PONTO },
  variacao: { flexDirection: "row", flexShrink: 1, minWidth: 0, marginLeft: -LARGURA_PONTO },
  ponto: { width: LARGURA_PONTO, textAlign: "center" },
  sublinhado: { textDecorationLine: "underline" },
  codigo: { fontSize: 11.5, color: Colors.ink3, marginTop: 1 },
  valor: { fontSize: 13, color: Colors.ink },
  cartao: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border },
  grade: { flexDirection: "row", gap: 6, marginTop: 8 },
  gradeItem: { flex: 1, minWidth: 0 },
  gradeRotulo: { fontSize: 10, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.4 },
  gradeValor: { fontSize: 14, fontWeight: "600", color: Colors.ink, marginTop: 2 },
  rodape: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  rodapeTexto: { fontSize: 12.5, color: Colors.ink3, flex: 1 },
  btnMais: { borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, borderRadius: 10, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  btnMaisTexto: { fontSize: 13, fontWeight: "600", color: Colors.violet3 },
});
