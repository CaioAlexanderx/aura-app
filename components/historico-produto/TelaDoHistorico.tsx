// ============================================================
// AURA. — Histórico do produto (mockup da Nina aprovado, 28/12/2026)
//
// Tudo o que a tela mostra vem do endereço (produto, loja, período, venda
// destacada), para o link, o voltar e a outra aba darem na mesma tela.
// Dizer o que houve, registrar saída, contar e lançar a venda (acoes/) só
// existem quando o servidor manda `acoes`; sem isso a tela é só de leitura.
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
import type { FiltroDasLinhas, LinhaDoHistorico } from "./tipos";
import { estoqueDaLoja, lojaDaLinha } from "./regras/acoes";
import { AvisoComDesfazer } from "./acoes/AvisoComDesfazer";
import { EscolherLoja } from "./acoes/EscolherLoja";
import { PainelContagem } from "./acoes/PainelContagem";
import { PainelMotivo } from "./acoes/PainelMotivo";
import { PainelSaida } from "./acoes/PainelSaida";
import { useAcoesDoHistorico } from "./acoes/useAcoesDoHistorico";
import { TEXTOS_DA_MUDANCA, rotaDaVendaNoLugar } from "@/utils/vendaNoLugar";
import { semInternet } from "@/utils/semInternet";
import { MOD_RELATORIOS } from "@/utils/relatorioProdutos";
import { rotaDeEditar, type PedidoDoHistorico } from "./links";
import { prepararLinha, type Destino, type LinhaPronta, type Portas } from "./regras/linhas";
import { filtroDaLista, useLinhasDoHistorico, useResumoDoHistorico, type PessoaDaLista } from "./useHistoricoDoProduto";
import { BaixarLista } from "./BaixarLista";
import { CabecalhoDoHistorico, VoltarAoEstoque } from "./CabecalhoDoHistorico";
import { ContaDoEstoque } from "./ContaDoEstoque";
import { Movimentos } from "./Movimentos";
import { QuemComprou, QuemVendeu } from "./Pessoas";
import { PorCorETamanho } from "./PorCorETamanho";
import { Resultado } from "./Resultado";
import { Comparar } from "./comparar/Comparar";
import { useComparar } from "./comparar/useComparar";
import { sub } from "./pecas";
import { guardarLinhaAberta, linhaDaVolta } from "./voltaDaLinha";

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
  // A venda ou o pedido de onde a pessoa veio: pelo voltar do navegador ou escrito no endereço.
  const [volta] = useState(() => linhaDaVolta(pedido.produto));
  const deOnde = volta || pedido.venda || null;
  const linhas = useLinhasDoHistorico(alvo, filtros, deOnde ? PAGINA_DA_BUSCA : POR_PAGINA, true);
  const dados = resumo.data;
  // A última seção espera o resto da tela assentar.
  const comparar = useComparar(alvo, !!dados && !resumo.isPlaceholderData && !linhas.isLoading);

  // A loja fica no endereço: um link daqui pode trocar a loja aberta (ou abrir
  // "Todas as empresas"), e o voltar precisa trazer este produto desta loja.
  const semLoja = !!dados && !pedido.loja;
  useEffect(() => { if (semLoja && companyId) mudar({ loja: companyId }); }, [semLoja, companyId]);

  // A lista volta ao começo quando muda o que ela conta.
  const chave = [companyId, pedido.produto, pedido.todas, JSON.stringify(periodo)].join("|");
  useEffect(() => { setFiltro("tudo"); setPessoa(null); setInteira(false); }, [chave]);

  const acoes = useAcoesDoHistorico([companyId, pedido.produto, pedido.todas].join("|"));

  const portas: Portas = {
    vendas: !!dados?.permissoes.vendas && visiveis.has("vendas"),
    clientes: !!dados?.permissoes.clientes && visiveis.has("clientes"),
    pedidos: visiveis.has("canal"),
  };
  const lojaDe = (id: string | null): string | null => {
    if (!dados || !id || (!dados.todas && id === dados.loja?.id)) return null;
    return dados.lojas.find((l) => l.id === id)?.nome || null;
  };
  const paginas = linhas.data?.pages || [];
  const prontas = useMemo(
    () => paginas.flatMap((p) => p.linhas).map((l) => prepararLinha(l, { portas, lojaDe, acoes: dados?.acoes, unidade: dados?.produto.unidade })),
    [linhas.data, dados, portas.vendas, portas.clientes, portas.pedidos],
  );
  const total = paginas[0]?.total || 0;

  // Acha a linha nas páginas e deixa à vista.
  const daVenda = deOnde ? prontas.findIndex((l) => l.vendas.includes(deOnde)) : -1;
  const destaque = daVenda >= 0 ? prontas[daVenda].id : null;
  const procurando = !!deOnde && daVenda < 0 && linhas.hasNextPage && paginas.length < MAX_PAGINAS_DA_BUSCA;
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
  function onAbrir(l: LinhaPronta) { if (l.vendas[0]) guardarLinhaAberta(pedido.produto, l.vendas[0]); }
  function onVendasDe(p: PessoaDaLista) { setPessoa(p); setFiltro("tudo"); setInteira(true); }

  // O cadastro abre na loja do produto. Em "Todas as lojas" não há uma loja só.
  const lojaDoProduto = dados?.loja?.id || null;
  const podeEditar = !consolidatedView && !!dados && !dados.todas && !!lojaDoProduto;
  function onEditar() {
    const rota = rotaDeEditar(dados!.produto.id);
    if (lojaDoProduto === company?.id) router.push(rota as any);
    else abrirNaLoja(lojaDoProduto as string, rota, rota);
  }

  function onDizer(linha: LinhaDoHistorico, botao: string) { acoes.abrir({ tipo: "motivo", linha }, botao); }
  /** Abre o Caixa na loja da linha, com a peça já posta. Devolve por que não abriu. */
  function lancarVenda(linha: LinhaDoHistorico): string | null {
    const alvoDaLinha = lojaDaLinha(linha, dados!);
    if (!alvoDaLinha || !linha.historicoId) return null;
    if (semInternet()) return TEXTOS_DA_MUDANCA.semInternet;
    const rota = rotaDaVendaNoLugar({
      mudanca: linha.historicoId, produto: alvoDaLinha.produto, variacao: linha.variacoes[0]?.id || null, pecas: Math.abs(linha.pecas), loja: alvoDaLinha.companyId,
    });
    if (!consolidatedView && alvoDaLinha.companyId === company?.id) router.push(rota as any);
    else abrirNaLoja(alvoDaLinha.companyId, rota, rota);
    return null;
  }
  const pode = dados?.acoes || null;
  function oPainel() {
    const p = acoes.painel;
    if (!dados || !p) return null;
    if (p.tipo === "motivo") {
      const l = p.linha;
      const loja = lojaDaLinha(l, dados);
      const vende = !!dados.acoes?.lancarVenda && l.podeLancarVenda && visiveis.has("pdv");
      return loja ? <PainelMotivo key={l.id} linha={l} loja={loja} tem={estoqueDaLoja(loja.companyId, dados)} unidade={dados.produto.unidade} acoes={acoes} onLancarVenda={vende ? () => lancarVenda(l) : undefined} /> : null;
    }
    const painelDe = (d: typeof dados) => {
      const loja = { companyId: d.loja?.id || (companyId as string), produto: d.produto.id };
      return p.tipo === "saida" ? <PainelSaida dados={d} loja={loja} acoes={acoes} /> : <PainelContagem dados={d} loja={loja} acoes={acoes} celular={celular} />;
    };
    if (!dados.todas) return painelDe(dados);
    return (
      <EscolherLoja key={p.tipo} titulo={p.tipo === "saida" ? "Registrar saída" : "Contar agora"} lojas={dados.lojas} periodo={periodo} acoes={acoes}
        pode={(a) => (p.tipo === "saida" ? a.registrarSaida : a.contar)}>{painelDe}</EscolherLoja>
    );
  }
  const painel = oPainel();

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
      <CabecalhoDoHistorico dados={dados} periodo={periodo} celular={celular} onPeriodo={onPeriodo} onLoja={onLoja} onEditar={podeEditar && !painel ? onEditar : undefined}
        onSaida={pode?.registrarSaida && !painel ? (b) => acoes.abrir({ tipo: "saida" }, b) : undefined}
        onComparar={comparar.visivel && !painel ? comparar.ir : undefined} />
      <View style={{ gap: celular ? 12 : 20, opacity: resumo.isPlaceholderData ? 0.55 : 1 }}>
        <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
          <ContaDoEstoque dados={dados} celular={celular} onSemMotivo={() => { setPessoa(null); setFiltro("mao"); setInteira(true); }}
            onDizer={onDizer} onContar={pode?.contar ? (b) => acoes.abrir({ tipo: "contar" }, b) : undefined} painel={painel} />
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
          destaque={destaque} celular={celular} tabela={width >= LARGURA_DA_TABELA} onOutraLoja={onOutraLoja} onAbrir={onAbrir}
          onDizer={(l, b) => { if (l.dizer) onDizer(l.dizer.linha, b); }}
          rodape={total > 0 && alvo ? <BaixarLista alvo={alvo} filtro={filtros} dados={dados} lojaDe={(id) => dados.lojas.find((l) => l.id === id)?.nome || null} /> : null}
        />
        <View ref={comparar.antes} style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
          {dados.grade ? <PorCorETamanho grade={dados.grade} semVariacao={dados.semVariacao} celular={celular} /> : null}
          <QuemComprou dados={dados} portas={portas} celular={celular} onOutraLoja={onOutraLoja} onVendasDe={onVendasDe} />
          <QuemVendeu dados={dados} portas={portas} celular={celular} onOutraLoja={onOutraLoja} onVendasDe={onVendasDe} />
        </View>
        {alvo ? <Comparar estado={comparar} dados={dados} alvo={alvo} celular={celular} relatorios={visiveis.has(MOD_RELATORIOS)} onOutraLoja={onOutraLoja} /> : null}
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
      <AvisoComDesfazer aviso={acoes.aviso} celular={celular} onFechar={acoes.fecharAviso} onFalhou={acoes.avisoFalhou} />
    </View>
  );
}
