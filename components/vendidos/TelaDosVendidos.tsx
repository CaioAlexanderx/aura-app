// ============================================================
// AURA. — Guardar os vendidos (2.3, mockup F2-Guardar-vendidos, 30/12/2026)
//
// "Guardar" num toque com o nome e o preço da venda; tocar na linha abre a
// folha para mudar nome, preço e quantidade, ou deixar uma venda de fora.
// ============================================================
import { useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { toast } from "@/components/Toast";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { Selo } from "@/components/painel-vidro/pecas";
import { semCadastroApi, type GrupoVendido } from "@/services/semCadastroApi";
import { SEM_DESCRICAO, nomeEPreco } from "@/utils/vendaSemCadastro";
import { TEXTOS_VENDIDOS as T, dataDeHoje, quandoFoi } from "@/utils/vendidosSemCadastro";
import { FolhaGuardar } from "./FolhaGuardar";
import { LinkCentral, PilulaGuardar } from "./pecas";
import { chaveDosVendidos, useGuardarVendido, type Guardar } from "./useGuardarVendido";

export function TelaDosVendidos({ companyId, loja, item }: { companyId: string; loja: string; /** Abre já a folha desta venda. */ item?: string | null }) {
  useCfgBase();
  const router = useRouter();
  const celular = useWindowDimensions().width < 720;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: chaveDosVendidos(companyId), queryFn: () => semCadastroApi.listar(companyId), staleTime: 0, retry: false,
  });
  const guardarVendido = useGuardarVendido(companyId);
  const [aberto, setAberto] = useState<string | null>(null);
  const [pedido, setPedido] = useState<string | null>(item || null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  // Guardado sai na hora; a lista de verdade chega em seguida.
  const [sairam, setSairam] = useState<Record<string, true>>({});

  const grupos = (data?.grupos || [])
    .map((g) => ({ ...g, vendas: g.vendas.filter((v) => !sairam[v.item_id]) }))
    .filter((g) => g.vendas.length)
    .map((g) => ({ ...g, vezes: g.vendas.length }));
  const total = new Set(grupos.flatMap((g) => g.vendas.map((v) => v.sale_id))).size;
  const naFolha = grupos.find((g) => g.chave === aberto || (!!pedido && g.vendas.some((v) => v.item_id === pedido))) || null;

  const sair = () => { if (router.canGoBack?.()) router.back(); else router.replace("/estoque" as any); };
  const fechar = () => { setAberto(null); setPedido(null); };

  async function guardar(g: Guardar): Promise<string | null> {
    const r = await guardarVendido(g);
    if (!r.ok) return r.erro;
    setSairam((s) => ({ ...s, ...Object.fromEntries(g.itens.map((i) => [i, true as const])) }));
    fechar();
    return null;
  }
  async function num(g: GrupoVendido) {
    if (!g.nome) { setAberto(g.chave); return; }
    if (ocupado) return;
    setOcupado(g.chave);
    const erro = await guardar({ itens: g.vendas.map((v) => v.item_id), nome: g.nome });
    setOcupado(null);
    if (erro) toast.error(erro);
  }

  const linha = (g: GrupoVendido, texto: string) => {
    const titulo = nomeEPreco(g.nome, g.preco);
    const quando = quandoFoi(g.vendas.map((v) => v.em)) + (g.nome ? "" : " · " + SEM_DESCRICAO);
    return (
      <View key={g.chave} testID="vendido" style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60 }}>
        <Pressable onPress={() => setAberto(g.chave)} accessibilityRole="button" accessibilityLabel={titulo + ", " + quando} testID="vendido-abrir"
          style={{ flex: 1, minWidth: 0, minHeight: 60, justifyContent: "center", gap: 2 }}>
          <Text style={tx(14.5, C.ink, "700")}>{titulo}</Text>
          <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{quando}</Text>
        </Pressable>
        <PilulaGuardar onPress={() => { void num(g); }} disabled={!!ocupado} testID="vendido-guardar" rotulo={T.comoProduto(g.nome, g.preco)}>{texto}</PilulaGuardar>
      </View>
    );
  };
  const repetidos = grupos.filter((g) => g.vezes > 1);
  const outros = grupos.filter((g) => g.vezes < 2);
  const falhou = !!error && !data;

  return (
    <View style={[{ flex: 1, position: "relative" }, celular && WEB ? ({ minHeight: "calc(100dvh - 112px)" } as any) : null]} {...(WEB ? ({ dataSet: { cfgRoot: "" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="tela-vendidos" style={{ flex: 1, zIndex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", padding: celular ? 16 : 32, paddingBottom: celular ? 20 : 48, gap: 14 }}>
        <Meta tamanho={11}>{dataDeHoje() + (loja ? " · " + loja : "")}</Meta>
        {isLoading ? <ListSkeleton rows={4} /> : falhou ? (
          <>
            <Text testID="vendidos-falhou" style={tx(15, C.ink2, "400", { lineHeight: 22 })}>{T.naoCarregou}</Text>
            <LinkCentral onPress={() => { void refetch(); }} testID="vendidos-de-novo">{T.deNovo}</LinkCentral>
          </>
        ) : (
          <>
            <TituloCfg tamanho={celular ? 30 : 40} testID="vendidos-titulo">{total ? T.titulo(total) : T.vazioTitulo}</TituloCfg>
            <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{total ? T.explica : T.vazio}</Text>
            {repetidos.map((g, i) => (
              <View key={g.chave} {...marca("luz")} testID="vendido-repetido" style={[estiloDaLuz, { borderRadius: 24, padding: 14, gap: 6 }, animaRise(0.05 + i * 0.03)]}>
                <Selo tom="acao">{T.vendida(g.vezes)}</Selo>
                {linha(g, T.guardarNoEstoque)}
              </View>
            ))}
            {outros.length ? (
              <View style={[superficie("glass", 28), { padding: 16, gap: 2 }, animaRise(0.08)]}>
                {outros.map((g, i) => (
                  <View key={g.chave} style={{ gap: 2 }}>
                    {i ? <View style={{ height: 1, backgroundColor: C.line }} /> : null}
                    {linha(g, T.guardar)}
                  </View>
                ))}
              </View>
            ) : null}
            <LinkCentral onPress={sair} testID="vendidos-agora-nao">{total ? T.agoraNao : T.voltar}</LinkCentral>
          </>
        )}
      </ScrollView>
      {naFolha ? <FolhaGuardar key={naFolha.chave} grupo={naFolha} onGuardar={guardar} onFechar={fechar} /> : null}
    </View>
  );
}
