// ============================================================
// Configurações: a casca (29/11/2026, Configurações em grupos, PR A)
//
// Uma casca para o início e os 7 grupos (loja, caixa, funcoes, impressao,
// equipe, avisos, conta): menu dos grupos à esquerda, o conteúdo da rota
// (<Slot />) e, no desktop largo, o índice "Nesta página" à direita. O refetch
// de /auth/me (armadilha 1 do CLAUDE.md), a capacidade de equipe, o foco numa
// seção (?foco=) e o estado único de pdv_settings (PdvSettingsProvider, só fora do
// consolidado) moram aqui, uma vez, e valem para todas as rotas.
//
// O mod continua "configuracoes" (mesma tela): nada em NAV, MODULE_PLAN_MAP
// ou PERM_TO_MODULES. PageTransition usa uma chave só para /configuracoes/*
// (utils/chaveDaTransicao), senão remontaria a casca a cada grupo.
//
// Breakpoints pela largura REAL da área (o app já tem uma barra lateral à
// esquerda no desktop): >= 1120 menu + conteúdo + índice; 768 a 1119 menu +
// conteúdo com chips; abaixo, celular (início = lista, grupo = página própria).
// ============================================================
import React, { useEffect, useRef, useState } from "react";
import { Dimensions, ScrollView, Text, View } from "react-native";
import { Slot, useGlobalSearchParams, usePathname } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { secaoDoFoco } from "@/utils/focoNaSecao";
import { FocoNaSecao } from "@/components/screens/configuracoes/FocoNaSecao";
import { useContextoDaCasca } from "@/components/screens/configuracoes/casca/useContextoDaCasca";
import { CascaProvider, modoPorLargura } from "@/components/screens/configuracoes/casca/cascaContext";
import { Menu } from "@/components/screens/configuracoes/casca/Menu";
import { PdvSettingsProvider } from "@/components/screens/configuracoes/casca/pdv";
import { mostraEscolhaDaLoja } from "@/components/screens/configuracoes/casca/contexto";
import { NestaPagina } from "@/components/screens/configuracoes/casca/NestaPagina";
import { grupoDoPathname, rotaDoGrupo, ROTA_BASE } from "@/components/screens/configuracoes/casca/grupos";
import { secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import { C, WEB, estiloSpot, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";

/** Palpite da largura da área antes da primeira medição: a janela menos a barra lateral do app no desktop. */
function larguraInicial(): number {
  const w = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : Dimensions.get("window").width;
  return w <= 768 ? w : w - 240;
}

export default function CascaDeConfiguracoes() {
  useCfgBase();
  const pathname = usePathname() || ROTA_BASE;
  const params = useGlobalSearchParams<{ foco?: string | string[] }>();
  const { company, isDemo, consolidatedView } = useAuthStore() as any;
  const { ctx, empresasDoDono } = useContextoDaCasca();

  const [largura, setLargura] = useState<number>(larguraInicial);
  const modo = modoPorLargura(largura);
  const grupoAtual = grupoDoPathname(pathname);
  const rotaAtual = grupoAtual ? rotaDoGrupo(grupoAtual) : ROTA_BASE;
  const nomeDaLoja = consolidatedView ? "Todas as lojas" : nomeDaLojaDe(company) || "Sua loja";

  // 14/10/2026 (tq-11) e 18/10/2026 (p-19): ?foco=<chave> rola até a seção e a destaca.
  const secaoEmFoco = secaoDoFoco(params ? params.foco : null);

  // Trocar de grupo volta ao topo.
  const rolagem = useRef<any>(null);
  useEffect(() => {
    try { rolagem.current?.scrollTo?.({ y: 0, animated: false }); } catch { /* sem rolagem */ }
  }, [grupoAtual]);

  const celular = modo === "celular";
  // Em "Escolha a loja" (consolidado) não há blocos para o índice apontar.
  const escolhendoALoja = !!grupoAtual && mostraEscolhaDaLoja(grupoAtual, ctx.consolidado, empresasDoDono.length);
  const secoes = grupoAtual && !escolhendoALoja ? secoesVisiveis(grupoAtual, ctx) : [];
  const valor = { ctx, empresasDoDono, largura, modo, nomeDaLoja, rotaAtual };

  // Um só estado de pdv_settings para todos os blocos (PR B). Só fora do consolidado: lá não há loja atual.
  const ProvedorDoPdv = consolidatedView ? React.Fragment : PdvSettingsProvider;
  return (
    <CascaProvider valor={valor}>
      <ProvedorDoPdv>
      <ScrollView
        ref={rolagem}
        testID="cfg-casca"
        style={{ flex: 1, backgroundColor: C.bg }}
        contentContainerStyle={{ flexGrow: 1 }}
        {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}
      >
        <View
          testID="cfg-area"
          onLayout={(e: any) => {
            const w = Math.round(e?.nativeEvent?.layout?.width || 0);
            if (w > 0 && w !== largura) setLargura(w);
          }}
          style={{
            flexGrow: 1, width: "100%", maxWidth: 1480, alignSelf: "center",
            paddingHorizontal: celular ? 16 : 32, paddingTop: celular ? 22 : 32, paddingBottom: celular ? 24 : 48,
          }}
        >
          {/* Os brilhos violeta de trás da tela, sem prender a rolagem (overflow só neles). */}
          {WEB ? (
            <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden" } as any}>
              <View style={estiloSpot({ left: "22%", top: 120, width: 900, height: 620 })} />
              <View style={estiloSpot({ left: "62%", top: 520, width: 640, height: 520, opacity: 0.55 })} />
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 28 }}>
            {!celular ? <Menu grupoAtual={grupoAtual} /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Slot />
            </View>
            {modo === "largo" && grupoAtual && secoes.length > 1 ? <NestaPagina secoes={secoes} variante="indice" /> : null}
          </View>

          {/* Procura o alvo do ?foco= depois do conteúdo, e espera por ele como antes. */}
          <FocoNaSecao secao={secaoEmFoco} />

          {isDemo && (
            <View style={{ alignSelf: "center", backgroundColor: "rgba(124,58,237,0.10)", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 20 }}>
              <Text style={tx(11, C.chipt, "500")}>Modo demonstrativo - alterações não são persistidas</Text>
            </View>
          )}
        </View>
      </ScrollView>
      </ProvedorDoPdv>
    </CascaProvider>
  );
}
