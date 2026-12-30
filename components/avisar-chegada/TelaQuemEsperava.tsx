// ============================================================
// AURA. — "Chegou mercadoria": quem esperava (tela 5.7, 30/12/2026)
//
// Abre pelo aviso (?aviso=<id>&loja=<id>). Sem aviso no endereço, mostra todos
// os pedidos que chegaram e ainda não foram chamados; em "Todas as lojas", os de
// cada loja, com o nome dela. "Avisar" abre o WhatsApp da própria loja no mesmo
// toque (senão o navegador bloqueia a janela) e só depois grava.
// ============================================================
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/components/Toast";
import { Skeleton, SkeletonStyle } from "@/components/Skeleton";
import { C, WEB, estiloMeta, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoHistorico } from "@/components/historico-produto/FundoDoHistorico";
import { rotaDoCliente } from "@/components/historico-produto/links";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { CSS_DO_MOVIMENTO } from "@/components/painel-vidro/movimento";
import { Traco } from "@/components/painel-vidro/pecas";
import { SECAO } from "@/components/painel-vidro/tons";
import { useAbrirNaLoja } from "@/hooks/useAbrirNaLoja";
import { AVISAR_CHEGADA_KEY, useQuemEsperava } from "@/hooks/useAvisarChegada";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { avisarChegadaApi, type PecaEsperada, type QuemPediu } from "@/services/avisarChegadaApi";
import { openWhatsApp } from "@/utils/whatsapp";
import { BlocoDaPeca } from "./BlocoDaPeca";
import { TELA, entradaDe } from "./frases";
import { VOLTAR } from "./pecas";

export function TelaQuemEsperava({ pedido }: { pedido: { aviso: string | null; loja: string | null } }) {
  useCfgBase();
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const qc = useQueryClient();
  const { company, consolidatedView } = useAuthStore();
  const visiveis = useVisibleModules();
  const moda = useFrenteDeModa();
  const { abrir: abrirNaLoja } = useAbrirNaLoja();
  const grupo = !!consolidatedView && !pedido.loja;
  const lista = useQuemEsperava(pedido.loja || company?.id || null, { aviso: pedido.aviso, grupo });
  const dados = lista.data;
  // Quem foi chamado agora: a linha muda no toque, sem esperar o servidor.
  const [chamados, setChamados] = useState<Record<string, boolean>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [fora, setFora] = useState<Record<string, boolean>>({});

  const grupos = useMemo(
    () => (dados?.grupos || []).map((g) => ({ ...g, pessoas: g.pessoas.filter((p) => !fora[p.id]) })).filter((g) => g.pessoas.length > 0),
    [dados, fora],
  );

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace("/estoque" as any);
  }
  async function onAvisar(g: PecaEsperada, p: QuemPediu, texto: string) {
    if (!openWhatsApp(p.telefone, texto)) return;
    setChamados((m) => ({ ...m, [p.id]: true }));
    if (p.avisado_em) return;
    try {
      await avisarChegadaApi.avisado(g.loja.id, p.id);
      qc.invalidateQueries({ queryKey: [AVISAR_CHEGADA_KEY, "produto"] });
    } catch {
      setChamados((m) => ({ ...m, [p.id]: false }));
      toast.error(TELA.naoMarcou);
    }
  }
  async function onTirar(g: PecaEsperada, p: QuemPediu) {
    if (ocupado) return;
    setOcupado(p.id);
    try {
      await avisarChegadaApi.tirar(g.loja.id, p.id);
      setFora((m) => ({ ...m, [p.id]: true }));
    } catch (e: any) {
      toast.error(e?.data?.error || TELA.naoTirou);
    } finally { setOcupado(null); }
  }
  function onCadastro(g: PecaEsperada, p: QuemPediu) {
    const rota = rotaDoCliente(p.customer_id as string);
    if (consolidatedView || g.loja.id === company?.id) router.push(rota as any);
    else abrirNaLoja(g.loja.id, rota, rota);
  }
  const acoes = {
    ocupado, onAvisar, onTirar,
    avisado: (_g: PecaEsperada, p: QuemPediu) => chamados[p.id] ?? !!p.avisado_em,
    onCadastro: visiveis.has("clientes") ? onCadastro : undefined,
  };

  const status = (lista.error as any)?.status;
  // Loja sem o recurso (404) ou aviso que não é desta loja: ninguém esperando.
  const falhou = !dados && lista.isError;
  const vazio = status === 404 || (!!dados && !grupos.length);

  return (
    <View testID="quem-esperava" style={{ flex: 1, position: "relative", backgroundColor: SECAO.pagina }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
      <FundoDoHistorico />
      <SkeletonStyle />
      <ScrollView style={{ flex: 1, position: "relative", zIndex: 1 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", paddingHorizontal: 16, paddingTop: celular ? 8 : 16, paddingBottom: celular ? 32 : 48, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60 }}>
          <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" testID="quem-esperava-voltar"
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 }}>
            <Traco d={VOLTAR} tam={19} cor={C.ink} />
          </Pressable>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={tx(16, C.ink, "700")}>{pedido.aviso ? TELA.titulo : TELA.semAviso}</Text>
        </View>
        {vazio ? (
          <View testID="quem-esperava-vazio" style={{ gap: 6, paddingVertical: 24 }}>
            <Text style={tx(20, C.ink, "800", { lineHeight: 26, letterSpacing: -0.4 })}>{TELA.vazio}</Text>
            <Text style={tx(14, C.ink2, "400", { lineHeight: 21 })}>{TELA.vazioFrase(moda)}</Text>
          </View>
        ) : falhou ? (
          <View testID="quem-esperava-erro" style={{ gap: 12, paddingVertical: 24, alignItems: "flex-start" }}>
            <Text style={tx(16, C.ink, "700", { lineHeight: 23 })}>{status === 403 ? TELA.semAcesso : TELA.naoAbriu}</Text>
            {status === 403 ? null : <Pilula onPress={() => lista.refetch()}>{TELA.tentar}</Pilula>}
          </View>
        ) : !dados ? (
          <View testID="quem-esperava-carregando" style={{ gap: 14 }}><Skeleton width="100%" height={76} /><Skeleton width="100%" height={260} /></View>
        ) : (
          <>
            {dados.aviso ? <Text style={estiloMeta(11)}>{entradaDe(dados.aviso.entrada_em, dados.aviso.pecas, moda)}</Text> : null}
            {grupos.map((g, i) => {
              const antes = grupos[i - 1];
              const mesmo = !!antes && antes.loja.id === g.loja.id && antes.produto.nome === g.produto.nome && antes.produto.id === g.produto.id;
              return <BlocoDaPeca key={g.chave} g={g} comFoto={!mesmo} mostrarLoja={grupo} moda={moda} atraso={Math.min(i, 4) * 0.06} acoes={acoes} />;
            })}
            <Text style={tx(13, C.ink3, "400", { lineHeight: 19, textAlign: "center" })}>{TELA.rodape}</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}
