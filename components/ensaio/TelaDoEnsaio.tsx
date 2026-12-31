// ============================================================
// AURA. — Venda de ensaio: a tela (31/12/2026)
//
// Uma venda de mentira, do começo ao fim, com a cara do Caixa. Tudo mora no
// estado desta tela: sair ou recarregar começa do zero. NÃO usar aqui
// usePdvState, useCart, a fila sem internet nem serviço de venda: um
// esquecimento viraria venda real (vendaDeEnsaio.test.tsx confere). Pelo mesmo
// motivo, só entram do Caixa as peças que recebem tudo por props.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useWaFontes } from "@/components/whatsapp/waVisual";
import { BotaoRedondo, D } from "@/components/artes/pecas";
import { useAlturaDaArea } from "@/components/artes/useAlturaDaArea";
import { CSS_DO_MOVIMENTO, Feixe, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { C, SEM_MOVIMENTO_CFG, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { CaixaBackdrop } from "@/components/screens/pdv/CaixaBackdrop";
import { ProductGrid, type GridProduct } from "@/components/screens/pdv/ProductGrid";
import { CaixaDesignStyle } from "@/components/screens/pdv/types";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { cartWidthFor, productMinCardFor, useViewport } from "@/hooks/useViewport";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { fotografarPrimeiraPeca } from "@/utils/fotografarPrimeiraPeca";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { CarrinhoDoEnsaio } from "./CarrinhoDoEnsaio";
import { FimDoEnsaio } from "./FimDoEnsaio";
import { PRECO_DO_EXEMPLO, textosDoEnsaio, type FormaDoEnsaio, type PassoDoEnsaio } from "./regras";

const ID = "ensaio";
const NIVEL_1: any = WEB ? { "aria-level": 1 } : null;

export function TelaDoEnsaio() {
  useWaFontes();
  const router = useRouter();
  const vp = useViewport();
  const visiveis = useVisibleModules();
  const estoque = useEstoqueConsulta();
  const T = textosDoEnsaio(useFrenteDeModa());
  const loja = nomeDaLojaDe(useAuthStore((s) => s.company));
  const { raiz, altura } = useAlturaDaArea(true);
  const rolagem = useRef<ScrollView>(null);
  const [naVenda, setNaVenda] = useState(false);
  const [forma, setForma] = useState<FormaDoEnsaio | null>(null);
  const [acabou, setAcabou] = useState(false);
  const passo: PassoDoEnsaio = acabou ? "fim" : !naVenda ? "peca" : !forma ? "pagamento" : "concluir";

  // No celular o carrinho fica embaixo da peça: a tela desce até ele.
  useEffect(() => {
    if (vp.wide || (passo !== "pagamento" && passo !== "concluir")) return;
    rolagem.current?.scrollToEnd({ animated: !SEM_MOVIMENTO_CFG });
  }, [passo, vp.wide]);

  const deNovo = () => { setNaVenda(false); setForma(null); setAcabou(false); };
  const sair = () => {
    if (router.canGoBack()) router.back();
    else router.replace((visiveis.has("painel") ? "/" : "/pdv") as any);
  };
  const podeCadastrar = visiveis.has("estoque") && !estoque.consulta && !estoque.carregando;

  const produto: GridProduct = { id: ID, name: T.item, price: PRECO_DO_EXEMPLO };
  const cabeca = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <BotaoRedondo d={D.volta} rotulo={T.sair} onPress={sair} testID="ensaio-sair" />
      {acabou ? (
        <Text testID="ensaio-titulo" accessibilityRole="header" {...NIVEL_1} style={tx(18, C.ink, "800", { lineHeight: 24, letterSpacing: -0.36 })}>{T.titulo}</Text>
      ) : (
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" {...NIVEL_1} style={tx(26, C.ink, "700", { lineHeight: 32, letterSpacing: -0.4 })}>{T.caixa}</Text>
          <Text numberOfLines={1} style={tx(12, C.ink3, "500", { letterSpacing: 0.6, textTransform: "uppercase" })}>{[loja, T.ensaio].filter(Boolean).join(" · ")}</Text>
        </View>
      )}
    </View>
  );
  const grade = (
    <ProductGrid products={[produto]} qtyById={naVenda ? { [ID]: 1 } : {}} onAdd={() => setNaVenda(true)}
      columns={2} minCard={vp.wide ? productMinCardFor(vp) : undefined} compact={vp.compact} dense={!vp.wide} />
  );
  const carrinho = <CarrinhoDoEnsaio T={T} idDaPeca={ID} naVenda={naVenda} forma={forma} onForma={setForma} onFinalizar={() => setAcabou(true)} cheio={vp.wide} />;
  const borda = vp.wide ? 28 : 16;
  // Celular de 360: a faixa cabe numa linha só.
  const estreito = vp.width < 380;

  return (
    <View ref={raiz} testID="venda-de-ensaio" style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]}>
      <CaixaDesignStyle />
      <CaixaBackdrop />
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}

      {/* Fora da rolagem: a faixa e o que fazer agora ficam sempre à vista. */}
      <View style={{ flexShrink: 0, zIndex: 2, paddingHorizontal: borda, paddingTop: vp.wide ? 16 : 12, paddingBottom: 8, gap: 8 }}>
        <View testID="ensaio-faixa" {...marca("luz")} style={[estiloDaLuz, { position: "relative", minHeight: 44, justifyContent: "center", paddingVertical: 10, paddingHorizontal: estreito ? 10 : 16 }]}>
          <Feixe raio={16} />
          <Text style={tx(vp.wide ? 15 : estreito ? 13.5 : 14, C.ink, "700", { lineHeight: 20, letterSpacing: estreito ? -0.2 : 0 })}>{T.faixa}</Text>
        </View>
        {passo !== "fim" ? <Text testID="ensaio-guia" accessibilityLiveRegion="polite" style={tx(vp.wide ? 16 : 15, C.acc, "700", { lineHeight: 22, paddingHorizontal: 4 })}>{T.guia[passo]}</Text> : null}
      </View>

      {acabou && forma ? (
        <ScrollView key="fim" style={{ flex: 1, minHeight: 0, zIndex: 1 }} contentContainerStyle={{ paddingHorizontal: borda, paddingTop: 8, paddingBottom: 32, width: "100%" }}>
          {cabeca}
          <FimDoEnsaio T={T} forma={forma} largo={vp.wide} onDeNovo={deNovo}
            onCadastrar={podeCadastrar ? () => fotografarPrimeiraPeca((rota) => router.push(rota as any)) : undefined} />
        </ScrollView>
      ) : vp.wide ? (
        <View style={[{ flex: 1, minHeight: 0, flexDirection: "row", zIndex: 1 }]}>
          <ScrollView key="caixa" style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ paddingHorizontal: borda, paddingTop: 12, paddingBottom: 48 }}>
            {cabeca}
            {grade}
          </ScrollView>
          <View style={{ width: cartWidthFor(vp) }}>{carrinho}</View>
        </View>
      ) : (
        <ScrollView key="caixa" ref={rolagem} style={{ flex: 1, minHeight: 0, zIndex: 1 }} contentContainerStyle={{ paddingHorizontal: borda, paddingTop: 4, paddingBottom: 20 }}>
          {cabeca}
          {grade}
          <View style={{ marginTop: 20 }}>{carrinho}</View>
        </ScrollView>
      )}
    </View>
  );
}
