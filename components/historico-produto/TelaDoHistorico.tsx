// ============================================================
// AURA. — Histórico do produto (entrega 2, mockup da Nina aprovado, 28/12/2026)
//
// Só leitura. Tudo o que a tela mostra vem do endereço (produto, loja, período,
// venda destacada), para o link, o voltar e a outra aba darem na mesma tela.
// Os lugares da entrega 3 ("Dizer o que houve", "Registrar saída", "Contar
// agora") ficam no cartão da conta e no cabeçalho; hoje nada deles aparece.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { useAbrirNaLoja } from "@/hooks/useAbrirNaLoja";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { C, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Skeleton, SkeletonStyle } from "@/components/Skeleton";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import type { AlvoDoHistorico } from "@/services/historicoProdutoApi";
import type { FiltroDasLinhas } from "./tipos";
import { rotaDeEditar, type PedidoDoHistorico } from "./links";
import { prepararLinha, type Destino, type Portas } from "./regras/linhas";
import { filtroDaLista, useLinhasDoHistorico, useResumoDoHistorico, type PessoaDaLista } from "./useHistoricoDoProduto";
import { BaixarLista } from "./BaixarLista";
import { CabecalhoDoHistorico, VoltarAoEstoque } from "./CabecalhoDoHistorico";
import { ContaDoEstoque } from "./ContaDoEstoque";
import { Movimentos } from "./Movimentos";
import { QuemComprou, QuemVendeu } from "./Pessoas";
import { PorCorETamanho } from "./PorCorETamanho";
import { Resultado } from "./Resultado";
import { sub } from "./pecas";

const LARGURA_DA_TABELA = 1280;
const POR_PAGINA = 50;
/** Quem chega de uma venda procura por ela em até cinco páginas de 200. */
const PAGINA_DA_BUSCA = 200;
const MAX_PAGINAS_DA_BUSCA = 5;

export function TelaDoHistorico({ pedido }: { pedido: PedidoDoHistorico }) {
  useCfgBase();
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const { company, consolidatedView } = useAuthStore();
  const visiveis = useVisibleModules();
  const { abrir: abrirNaLoja } = useAbrirNaLoja();
  const [filtro, setFiltro] = useState<FiltroDasLinhas>("tudo");
  const [pessoa, setPessoa] = useState<PessoaDaLista | null>(null);
  const [inteira, setInteira] = useState(false);

  const companyId = pedido.loja || company?.id || null;
  const periodo = pedido.periodo || { tipo: "30" as const };
  const alvo: AlvoDoHistorico | null = companyId ? { companyId, produto: pedido.produto, periodo, todas: !!pedido.todas } : null;
  const resumo = useResumoDoHistorico(alvo, true);
  const filtros = filtroDaLista(filtro, pessoa);
  const linhas = useLinhasDoHistorico(alvo, filtros, pedido.venda ? PAGINA_DA_BUSCA : POR_PAGINA, true);
  const dados = resumo.data;

  // A lista volta ao começo quando muda o que ela conta.
  const chave = [companyId, pedido.produto, pedido.todas, JSON.stringify(periodo)].join("|");
  useEffect(() => { setFiltro("tudo"); setPessoa(null); setInteira(false); }, [chave]);

  const portas: Portas = {
    vendas: !!dados?.permissoes.vendas && visiveis.has("vendas"),
    clientes: !!dados?.permissoes.clientes && visiveis.has("clientes"),
  };
  const lojaDe = (id: string | null): string | null => {
    if (!dados || !id || (!dados.todas && id === dados.loja?.id)) return null;
    return dados.lojas.find((l) => l.id === id)?.nome || null;
  };
  const paginas = linhas.data?.pages || [];
  const prontas = useMemo(
    () => paginas.flatMap((p) => p.linhas).map((l) => prepararLinha(l, { portas, lojaDe })),
    [linhas.data, dados, portas.vendas, portas.clientes],
  );
  const total = paginas[0]?.total || 0;

  // A venda de onde a pessoa veio: acha nas páginas e deixa à vista.
  const daVenda = pedido.venda ? prontas.findIndex((l) => l.vendas.includes(pedido.venda as string)) : -1;
  const destaque = daVenda >= 0 ? prontas[daVenda].id : null;
  const procurando = !!pedido.venda && daVenda < 0 && linhas.hasNextPage && paginas.length < MAX_PAGINAS_DA_BUSCA;
  useEffect(() => {
    if (procurando && !linhas.isFetchingNextPage && !linhas.isError) linhas.fetchNextPage();
  }, [procurando, linhas.isFetchingNextPage, linhas.isError, paginas.length]);

  const limite = celular ? 5 : 8;
  const abertas = inteira || daVenda >= limite;
  const aVista = abertas ? prontas : prontas.slice(0, limite);
  const verTudo = !abertas && total > limite ? total : abertas && linhas.hasNextPage ? total : null;

  function mudar(p: Record<string, string>) { router.setParams(p as any); }
  function onPeriodo(k: "30" | "90" | "tudo") {
    mudar({ periodo: k, ...(periodo.tipo === "faixa" ? { de: "", ate: "" } : {}) });
  }
  function onLoja(id: string | null) {
    if (!id) { mudar({ escopo: "todas" }); return; }
    const l = dados?.lojas.find((x) => x.id === id);
    if (l) mudar({ produto: l.produto, loja: l.id, ...(pedido.todas ? { escopo: "" } : {}) });
  }
  function onOutraLoja(d: Destino) { if (d.loja) abrirNaLoja(d.loja, d.rota, d.rota); }
  function onVendasDe(p: PessoaDaLista) { setPessoa(p); setFiltro("tudo"); setInteira(true); }

  // O cadastro abre na loja do produto. Em "Todas as lojas" não há uma loja só.
  const lojaDoProduto = dados?.loja?.id || null;
  const podeEditar = !consolidatedView && !!dados && !dados.todas && !!lojaDoProduto;
  function onEditar() {
    const rota = rotaDeEditar(dados!.produto.id);
    if (lojaDoProduto === company?.id) router.push(rota as any);
    else abrirNaLoja(lojaDoProduto as string, rota, rota);
  }

  const semProduto = (resumo.error as any)?.data?.code === "PRODUTO_NAO_ENCONTRADO";
  const corpo = !dados ? (
    <>
      <VoltarAoEstoque celular={celular} />
      {resumo.isError || !companyId ? (
        <View testID="historico-erro" style={{ gap: 12, paddingVertical: 24, alignItems: "flex-start" }}>
          <Text style={tx(celular ? 20 : 24, C.ink, "800", { letterSpacing: -0.5 })}>{semProduto ? "Não encontramos este produto." : "O histórico não abriu agora."}</Text>
          <Text style={sub()}>{semProduto ? "Ele pode ter sido excluído ou ser de outra loja." : "O seu estoque está como estava. Tente de novo daqui a pouco."}</Text>
          {semProduto ? null : <Pilula onPress={() => { resumo.refetch(); linhas.refetch(); }} testID="historico-tentar">Tentar de novo</Pilula>}
        </View>
      ) : (
        <View testID="historico-carregando" style={{ gap: 14 }}>
          <Skeleton width={celular ? 220 : 420} height={celular ? 36 : 54} />
          <Skeleton width="100%" height={260} />
          <Skeleton width="100%" height={260} />
        </View>
      )}
    </>
  ) : (
    <>
      <VoltarAoEstoque celular={celular} categoria={dados.produto.categoria} nome={dados.produto.nome} />
      <CabecalhoDoHistorico dados={dados} periodo={periodo} celular={celular} onPeriodo={onPeriodo} onLoja={onLoja} onEditar={podeEditar ? onEditar : undefined} />
      <View style={{ gap: celular ? 12 : 20, opacity: resumo.isPlaceholderData ? 0.55 : 1 }}>
        <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
          <ContaDoEstoque dados={dados} celular={celular} onSemMotivo={() => { setPessoa(null); setFiltro("mao"); setInteira(true); }} />
          <Resultado dados={dados} celular={celular} portas={portas} onOutraLoja={onOutraLoja} />
        </View>
        <Movimentos
          linhas={aVista} contagem={paginas[0]?.contagem || {}} filtro={filtro}
          onFiltro={(f) => { setPessoa(null); setFiltro(f); setInteira(false); }}
          verTudo={verTudo}
          onVerTudo={() => { if (abertas) linhas.fetchNextPage(); else setInteira(true); }}
          mais={abertas}
          carregando={linhas.isLoading || linhas.isPlaceholderData || linhas.isFetchingNextPage}
          erro={linhas.isError && !prontas.length} onTentar={() => linhas.refetch()}
          pessoa={pessoa ? pessoa.texto : null} onTirarPessoa={() => { setPessoa(null); setInteira(false); }}
          destaque={destaque} celular={celular} tabela={width >= LARGURA_DA_TABELA} onOutraLoja={onOutraLoja}
          rodape={total > 0 && alvo ? <BaixarLista alvo={alvo} filtro={filtros} dados={dados} lojaDe={(id) => dados.lojas.find((l) => l.id === id)?.nome || null} /> : null}
        />
        <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
          {dados.grade ? <PorCorETamanho grade={dados.grade} semVariacao={dados.semVariacao} celular={celular} /> : null}
          <QuemComprou dados={dados} portas={portas} celular={celular} onOutraLoja={onOutraLoja} onVendasDe={onVendasDe} />
          <QuemVendeu dados={dados} portas={portas} celular={celular} onOutraLoja={onOutraLoja} onVendasDe={onVendasDe} />
        </View>
      </View>
    </>
  );

  return (
    <View testID="historico-produto" style={{ flex: 1, position: "relative" }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel />
      <SkeletonStyle />
      <ScrollView style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={celular
          ? { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 12, width: "100%" }
          : { paddingTop: 10, paddingHorizontal: 32, paddingBottom: 48, gap: 20, maxWidth: 1280, alignSelf: "center", width: "100%" }}>
        {corpo}
      </ScrollView>
    </View>
  );
}
