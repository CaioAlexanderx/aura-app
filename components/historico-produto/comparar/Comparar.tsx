// ============================================================
// AURA. — Histórico do produto: Comparar (mockup da Nina aprovado, 29/12/2026)
//
// Última seção da tela: este produto e a média da categoria ou da loja, a fila
// de cada medida e o lado a lado com outro. Só mostra números, os mesmos do
// Relatório de produtos: a Aura não sugere preço, promoção nem compra.
// O âmbito, a medida e o outro produto são da visita; o período e a loja são os
// da tela e vêm do endereço.
// ============================================================
import { Component, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { Skeleton } from "@/components/Skeleton";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import type { AlvoDoHistorico } from "@/services/historicoProdutoApi";
import type { HistoricoDoProduto } from "../tipos";
import { rotaDeEditar, rotaDoHistorico } from "../links";
import type { Destino } from "../regras/linhas";
import { CartaoHist, LinkDoDestino, Titulo, sub } from "../pecas";
import type { Ambito, Comparacao, ProdutoCurto } from "./tipos";
import { filaPronta, fraseDoTopo, lugar, nomeDoAmbitoLoja, rotaDaFilaToda, soEleNaCategoria } from "./regras";
import type { EstadoDeComparar } from "./useComparar";
import { dono } from "../useHistoricoDoProduto";
import { Fila } from "./Fila";
import { LadoALado } from "./LadoALado";
import { Medidas } from "./Medidas";
import { Divisa, Faixa, NaoAbriu, apagado, web } from "./pecasDoComparar";

type Props = {
  estado: EstadoDeComparar; dados: HistoricoDoProduto; alvo: AlvoDoHistorico; celular: boolean;
  /** Quem vê a aba Relatórios do Financeiro. */
  relatorios: boolean; onOutraLoja: (d: Destino) => void;
};

/** Um erro aqui some com a seção, nunca com o histórico. */
class SoASecao extends Component<{ children: ReactNode }, { caiu: boolean }> {
  state = { caiu: false };
  static getDerivedStateFromError() { return { caiu: true }; }
  componentDidCatch(e: Error) { console.error("[Comparar]", e.message); }
  render() { return this.state.caiu ? null : this.props.children; }
}

export function Comparar(p: Props) {
  if (!p.estado.visivel) return null;
  return (
    <SoASecao>
      <View ref={p.estado.secao} {...web({ tabIndex: -1 })}>
        <CartaoHist rotulo="Comparar" celular={p.celular} gap={20} testID="historico-comparar"><Miolo key={dono(p.alvo)} {...p} /></CartaoHist>
      </View>
    </SoASecao>
  );
}

function Aviso({ titulo, children, testID }: { titulo: string; children: ReactNode; testID: string }) {
  return <View testID={testID} style={{ gap: 4 }}><Text style={tx(14, C.ink, "700", { lineHeight: 20 })}>{titulo}</Text>{children}</View>;
}

function Miolo({ estado, dados, alvo, celular, relatorios, onOutraLoja }: Props) {
  const { m } = useValoresOcultos();
  const { company, consolidatedView, availableCompanies } = useAuthStore();
  const [escolhido, setEscolhido] = useState<ProdutoCurto | null>(null);
  const c = estado.dados.data;

  /** O histórico do outro, no mesmo período e escopo, na loja certa. */
  function rotaDe(x: { id: string; loja: string | null }): string {
    const loja = x.loja || alvo.companyId;
    return rotaDoHistorico({ produto: x.id, periodo: alvo.periodo, todas: alvo.todas, loja: !consolidatedView && loja === company?.id ? null : loja });
  }
  function lojaDe(id: string | null): string | null {
    if (!id) return null;
    const daqui = dados.lojas.find((l) => l.id === id)?.nome;
    return daqui || nomeDaLojaDe((availableCompanies || []).find((l) => l.id === id) as any) || null;
  }

  const topo = (escopos: ReactNode) => (
    <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 14 }}>
      <View style={celular ? { gap: 4 } : { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 4 }}>
        <Titulo>Comparar</Titulo>
        <Text style={sub()}>{fraseDoTopo(c ? c.periodo : dados.periodo)}</Text>
      </View>
      {escopos}
    </View>
  );
  if (!c) {
    return (
      <>
        {topo(null)}
        {estado.dados.isError ? <NaoAbriu onTentar={() => estado.dados.refetch()} testID="comparar-erro" /> : (
          <View testID="comparar-carregando" style={{ gap: 14 }}><Skeleton width="100%" height={320} /><Skeleton width="100%" height={280} /></View>
        )}
      </>
    );
  }

  const ambito: Ambito = c.categoria ? estado.ambito : "loja";
  const medida = c.medidas.some((x) => x.chave === estado.medida) ? estado.medida : c.medida;
  const outro = escolhido || c.vizinhos[0] || null;
  const unidade = dados.produto.unidade;
  const pilula = (a: Ambito, texto: string) => (
    <Pilula on={ambito === a} onPress={() => estado.setAmbito(a)} testID={"comparar-ambito-" + a} extra={web({ "aria-pressed": ambito === a })}>{texto}</Pilula>
  );
  return (
    <>
      {topo(
        <Faixa rotulo="Comparar com" celular={celular}>
          {c.categoria ? pilula("categoria", "Na categoria " + c.categoria.nome) : null}
          {pilula("loja", nomeDoAmbitoLoja(c.todas))}
        </Faixa>,
      )}
      {!c.categoria ? (
        <Aviso titulo="Este produto está sem categoria." testID="comparar-sem-categoria">
          <LinkDoDestino destino={{ texto: "Escolher a categoria", rota: rotaDeEditar(dados.produto.id, "categoria"), rotaEmTodas: rotaDeEditar(dados.produto.id, "categoria"), loja: alvo.companyId, soNaLoja: true }}
            onOutraLoja={onOutraLoja} testID="comparar-escolher-categoria" estilo={{ alignSelf: "flex-start" }}>
            <Text style={tx(13.5, Colors.violet3, "600")}>Escolher a categoria</Text>
          </LinkDoDestino>
        </Aviso>
      ) : null}
      {soEleNaCategoria(c) ? (
        <View style={apagado(estado.dados.isPlaceholderData)}>
          <Aviso titulo={"Só este produto está " + lugar(c).na + "."} testID="comparar-so-ele"><Text style={sub()}>{"Compare com " + (c.todas ? "todas as lojas" : "a loja inteira") + " ou com outro produto."}</Text></Aviso>
        </View>
      ) : (
        <View style={[celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", rowGap: 24, columnGap: 32, alignItems: "flex-start" }, apagado(estado.dados.isPlaceholderData)]}>
          <View style={celular ? null : { flexGrow: 1.3, flexShrink: 1, flexBasis: 520, minWidth: 0 }}>
            <Medidas c={c} escolhida={medida} unidade={unidade} m={m} celular={celular} onEscolher={estado.setMedida} />
          </View>
          {celular ? <Divisa /> : null}
          <View style={celular ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 380, minWidth: 0 }}>
            <Fila c={c} linhas={filaPronta(c, { unidade, m, lojaDe })} rotaDe={rotaDe} comparando={outro ? outro.id : null} onComparar={setEscolhido} celular={celular}
              relatorio={relatorios ? destinoDoRelatorio(c, alvo) : null} onOutraLoja={onOutraLoja} />
          </View>
        </View>
      )}
      <Divisa />
      <LadoALado alvo={alvo} vizinhos={c.vizinhos} outro={outro} onEscolher={setEscolhido} rotaDe={rotaDe} m={m} celular={celular} />
    </>
  );
}

/** O Relatório soma as lojas só com o app em "Todas as lojas": quem está em uma troca antes de abrir. */
function destinoDoRelatorio(c: Comparacao, alvo: AlvoDoHistorico): Destino {
  const rota = rotaDaFilaToda(c);
  return { texto: lugar(c).verTudo, rota, rotaEmTodas: rota, loja: alvo.todas ? "all" : alvo.companyId, soNaLoja: !alvo.todas };
}
