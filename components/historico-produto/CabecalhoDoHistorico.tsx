// O alto da tela: onde a pessoa está, o produto, a loja e o período.
import { ScrollView, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { LinkDeRota, Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BotaoSolido, Pilula } from "@/components/screens/vendas/vendasVidro";
import { Traco } from "@/components/painel-vidro/pecas";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { HistoricoDoProduto } from "./tipos";
import type { PeriodoDoHistorico } from "./links";
import { etiqueta } from "./regras/resultado";
import { faixaCurta, pecas } from "./regras/textos";
import { SEM_QUEBRA, mini } from "./pecas";

const PERIODOS: Array<["30" | "90" | "tudo", string]> = [["30", "30 dias"], ["90", "90 dias"], ["tudo", "Desde o cadastro"]];

export function VoltarAoEstoque({ celular, categoria, nome }: { celular: boolean; categoria?: string | null; nome?: string }) {
  if (celular) {
    return (
      <LinkDeRota href="/estoque" testID="historico-voltar" estiloWeb={{ display: "inline-flex", alignSelf: "flex-start" }}
        style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingRight: 12, marginLeft: -4 }}>
        <Traco d="M15 6l-6 6 6 6" tam={18} cor={Colors.violet3} traco={2.2} />
        <Text style={tx(14, Colors.violet3, "700")}>Estoque</Text>
      </LinkDeRota>
    );
  }
  const seta = <Text style={mini(C.ink3, "600")}>›</Text>;
  return (
    <View accessibilityLabel="Onde você está" {...(WEB ? ({ role: "navigation" } as any) : null)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <LinkDeRota href="/estoque" testID="historico-voltar" estiloWeb={{ display: "inline-flex" }} style={{ minHeight: 32, justifyContent: "center" }}><Text style={mini(C.ink2, "600")}>Estoque</Text></LinkDeRota>
      {categoria ? <>{seta}<Text style={mini(C.ink3, "600")}>{categoria}</Text></> : null}
      {nome ? <>{seta}<Text numberOfLines={1} style={mini(C.ink, "600", { flexShrink: 1 })}>{nome}</Text></> : null}
    </View>
  );
}

function Grupo({ rotulo, celular, children }: { rotulo: string; celular: boolean; children: any }) {
  const papel = { accessibilityLabel: rotulo, ...(WEB ? ({ role: "group" } as any) : null) };
  if (!celular) return <View {...papel} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} {...papel} {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : null)}
      style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>{children}</ScrollView>
  );
}

export function CabecalhoDoHistorico({ dados, periodo, celular, onPeriodo, onLoja, onEditar, onSaida, onComparar }: {
  dados: HistoricoDoProduto; periodo: PeriodoDoHistorico; celular: boolean;
  onPeriodo: (p: "30" | "90" | "tudo") => void;
  /** null = todas as lojas. */
  onLoja: (id: string | null) => void;
  /** Sem ele, o botão não existe. */
  onEditar?: () => void;
  onSaida?: (botao: string) => void;
  /** Desce até a seção Comparar. */
  onComparar?: () => void;
}) {
  const { m } = useValoresOcultos();
  const p = dados.produto;
  const varias = dados.lojas.length > 1;
  const onde = !varias ? "" : dados.todas ? " · Todas as lojas" : dados.loja ? " · " + dados.loja.nome : "";
  const chips = [
    p.categoria, p.codigo ? "Cód. " + p.codigo : null, p.etiqueta ? m("Etiqueta " + etiqueta(p.etiqueta)) : null,
    dados.conta || dados.semConta === "antes_do_registro" ? pecas(p.estoque, p.unidade) + " no estoque" : null,
  ].filter(Boolean) as string[];
  const aria = (on: boolean) => (WEB ? { "aria-pressed": on } : undefined);
  const periodos = (
    <Grupo rotulo="Período" celular={celular}>
      {periodo.tipo === "faixa" ? <Pilula on testID="periodo-faixa" extra={aria(true)}>{faixaCurta(periodo.de, periodo.ate)}</Pilula> : null}
      {PERIODOS.map(([k, texto]) => (
        <Pilula key={k} on={periodo.tipo === k} onPress={() => onPeriodo(k)} testID={"periodo-" + k} extra={aria(periodo.tipo === k)}>{texto}</Pilula>
      ))}
    </Grupo>
  );
  const editar = onEditar ? <Pilula onPress={onEditar} testID="historico-editar">Editar produto</Pilula> : null;
  const saida = onSaida ? <BotaoSolido seta onPress={() => onSaida("historico-registrar-saida")} testID="historico-registrar-saida">Registrar saída</BotaoSolido> : null;
  const comparar = onComparar ? <Pilula onPress={onComparar} testID="historico-ir-comparar">Comparar</Pilula> : null;
  const botoes = editar || saida || comparar ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>{celular ? <>{saida}{editar}{comparar}</> : <>{comparar}{editar}{saida}</>}</View>
  ) : null;
  const lojas = varias ? (
    <Grupo rotulo="Loja" celular={celular}>
      {dados.lojas.map((l) => {
        const on = !dados.todas && l.id === dados.loja?.id;
        return <Pilula key={l.id} on={on} onPress={() => { if (!on) onLoja(l.id); }} testID={"historico-loja-" + l.id} extra={aria(on)}>{l.nome}</Pilula>;
      })}
      <Pilula on={dados.todas} onPress={() => { if (!dados.todas) onLoja(null); }} testID="historico-loja-todas" extra={aria(dados.todas)}>Todas as lojas</Pilula>
    </Grupo>
  ) : null;
  return (
    <View testID="historico-cabecalho" style={[celular ? { gap: 10 } : { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 20 }, animaRise(0)]}>
      <View style={celular ? { gap: 10 } : { flexGrow: 1, flexShrink: 1, flexBasis: 520, minWidth: 0, gap: 12 }}>
        <Meta tamanho={celular ? 11 : 12} testID="historico-meta">{"Histórico do produto" + onde}</Meta>
        <TituloCfg tamanho={celular ? 36 : 54} testID="historico-nome">{p.nome}</TituloCfg>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: celular ? 6 : 8 }}>
          {chips.map((c) => (
            <View key={c} style={{ paddingVertical: celular ? 4 : 5, paddingHorizontal: celular ? 10 : 12, borderRadius: 999, backgroundColor: C.chip }}>
              <Text style={tx(celular ? 12 : 12.5, C.chipt, "700", SEM_QUEBRA)}>{c}</Text>
            </View>
          ))}
        </View>
        {lojas}
      </View>
      {celular ? <>{periodos}{botoes}</> : <View style={{ alignItems: "flex-end", gap: 12 }}>{periodos}{botoes}</View>}
    </View>
  );
}
