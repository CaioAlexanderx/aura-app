// ============================================================
// Configurações › Plano e conta: os blocos (PR C, 29/11/2026)
//
// O quadro "Plano e conta": Plano, Indique e ganhe, Minhas lojas, Seu acesso e
// Este aparelho. É o que é da pessoa e não de uma loja: abre direto, também no
// consolidado. Sem preço do plano aqui (preço mora na tela de planos). As
// regras de hoje seguem: o atalho do Assento aparece enquanto ele mesmo se
// mostra; o tema recarrega a página; o aplicativo mantém todos os estados.
// ============================================================
import React from "react";
import { View, Text, Platform } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/constants/colors";
import { ReferralCard } from "@/components/ReferralCard";
import { AtalhoAssento } from "@/components/screens/blackfriday/AtalhoAssento";
import { AuraNoCelularCard } from "@/components/screens/configuracoes/AuraNoCelularCard";
import { AURA_WHATSAPP, PLANS, fmtCNPJ } from "@/components/screens/configuracoes/shared";
import { useIndicacao } from "@/hooks/useIndicacao";
import { ALVO_INDICACAO } from "@/utils/focoIndicacao";
import { ROTA_INDICACAO, TEXTOS_INDICACAO, diaPorExtenso, temOQueMostrar } from "@/utils/indicacao";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { tourTarget } from "@/utils/tourTarget";
import { C, WEB, tx } from "./cfgVisual";
import { BlocoSolido, CampoSoLeitura, LinhaAjuste, LinhaLivre, LinkSimples, Marcado, PilulaEscolha, PilulaLink, useCelular } from "./pecas";
import { EtiquetaDeAlcance, Etiqueta } from "./cfgUi";
import { LogoCfg } from "./LogoCfg";
import { useCasca, useCascaSeHouver } from "./cascaContext";
import { trocarDeLoja } from "./trocarDeLoja";

/** Duas colunas no web (como o quadro); no celular e fora do web, uma. */
export function DuasColunas({ children }: { children?: React.ReactNode }) {
  const c = useCascaSeHouver();
  // Largura do conteúdo, sem o menu e o índice: com menos de 640 as duas colunas ficariam apertadas.
  const util = c ? c.largura - 64 - 280 - (c.modo === "largo" ? 224 : 0) : 1000;
  const duas = !(c && c.modo === "celular") && util >= 640;
  return (
    <View style={[{ gap: 16, minWidth: 0 }, WEB && duas ? ({ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", alignItems: "start" } as any) : null]}>
      {children}
    </View>
  );
}

// ── Plano ────────────────────────────────────────────────────────────
export function BlocoPlano() {
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";
  const { company } = useAuthStore() as any;
  const { ctx } = useCasca();
  const plano = company?.plan || "essencial";
  const rotulo = (PLANS[plano] || PLANS.essencial).label;
  const consolidado = ctx.consolidado;
  return (
    <BlocoSolido id="plano" titulo="Plano" direita={<EtiquetaDeAlcance>Vale para você</EtiquetaDeAlcance>}>
      <Marcado ajuste="plano">
        <LinhaLivre testID="conta-plano">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 18, flexWrap: "wrap", minHeight: 68 }}>
            <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
              {/* Plano é do dono, não da empresa em Multi-CNPJ: no consolidado não há plano da loja atual para dizer. */}
              {!consolidado ? <Text testID="conta-plano-nome" style={tx(24, C.ink, "800", { letterSpacing: -0.48, lineHeight: 30 })}>{rotulo}</Text> : null}
              <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>O que cada plano tem está em Ver planos.</Text>
            </View>
            <PilulaLink onPress={() => router.push("/(tabs)/planos" as any)} testID="conta-ver-planos">Ver planos</PilulaLink>
          </View>
        </LinhaLivre>
      </Marcado>
      {/* Assento de temporada: a cobrança é da empresa que paga; some junto com a página Black Friday. */}
      {!consolidado && company?.id ? (
        <View style={{ paddingHorizontal: cel ? 16 : 24, paddingBottom: 16 }}><AtalhoAssento /></View>
      ) : null}
    </BlocoSolido>
  );
}

// ── Indique e ganhe ──────────────────────────────────────────────────
// 30/12/2026 (6.2): com a tela de Indicação ligada, o bloco vira a porta dela e
// o texto é o de lá, para as duas não prometerem coisas diferentes. Desligada,
// com servidor antigo ou enquanto carrega, o cartão de sempre.
export function BlocoIndique() {
  const { data } = useIndicacao();
  const cel = useCelular();
  if (!data || !temOQueMostrar(data)) return <ReferralCard novo />;
  if (!data.promocao.ativa) {
    return (
      <View style={{ gap: 4 }}>
        <ReferralCard novo />
        <View style={{ paddingHorizontal: cel ? 16 : 24, alignItems: "flex-start" }}>
          <LinkSimples onPress={() => router.push(ROTA_INDICACAO as any)} testID="conta-ver-indicacoes">{TEXTOS_INDICACAO.ver}</LinkSimples>
        </View>
      </View>
    );
  }
  return (
    <View {...tourTarget(ALVO_INDICACAO)} style={{ minWidth: 0 }}>
      <BlocoSolido id="indique" titulo="Indique e ganhe">
        <View testID="conta-indicacao" style={{ gap: 14, paddingHorizontal: cel ? 16 : 24, paddingTop: 16, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{TEXTOS_INDICACAO.oferta + " A promoção vai até " + diaPorExtenso(data.promocao.ate) + "."}</Text>
          <View style={{ alignItems: "flex-start" }}>
            <PilulaLink onPress={() => router.push(ROTA_INDICACAO as any)} testID="conta-abrir-indicacao">{TEXTOS_INDICACAO.abrirTela}</PilulaLink>
          </View>
        </View>
      </BlocoSolido>
    </View>
  );
}

// ── Minhas lojas ─────────────────────────────────────────────────────
export function BlocoLojas() {
  const { company, availableCompanies, consolidatedView, switchCompany, companyLogo } = useAuthStore() as any;
  const lojas: any[] = availableCompanies || [];
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";
  return (
    <BlocoSolido
      id="lojas"
      titulo="Minhas lojas"
      sub="Cada loja tem o próprio caixa, estoque e ajustes. Você troca de loja no topo do menu."
      direita={(
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <LinkSimples onPress={() => router.push("/empresas" as any)} testID="conta-gerenciar-lojas">Gerenciar</LinkSimples>
          <PilulaLink onPress={() => router.push("/empresas" as any)} testID="conta-adicionar-loja">Adicionar uma loja</PilulaLink>
        </View>
      )}
    >
      <Marcado ajuste="minhas-lojas">
        {lojas.map((l, i) => {
          const nome = nomeDaLojaDe(l) || "Empresa";
          const atual = !consolidatedView && l.id === company?.id;
          const sub = [l.is_primary ? "Principal" : null, l.cnpj ? fmtCNPJ(String(l.cnpj)) : null].filter(Boolean).join(" · ");
          return (
            <View
              key={l.id}
              testID={"conta-loja-" + l.id}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: cel ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line, minWidth: 0 }}
            >
              <LogoCfg nome={nome} url={l.logo_url || (atual ? companyLogo : null) || null} tamanho={40} cor={i} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={tx(15, C.ink, "700")}>{nome}</Text>
                {sub ? <Text numberOfLines={1} style={tx(13, C.ink3)}>{sub}</Text> : null}
              </View>
              {atual ? (
                <Etiqueta texto="Você está nela" />
              ) : (
                <LinkSimples onPress={() => { void trocarDeLoja(switchCompany, l.id, "/configuracoes/conta"); }} testID={"conta-entrar-" + l.id} label={"Entrar na loja " + nome}>Entrar nesta loja</LinkSimples>
              )}
            </View>
          );
        })}
      </Marcado>
    </BlocoSolido>
  );
}

// ── Seu acesso ───────────────────────────────────────────────────────
export function BlocoAcesso() {
  const { user } = useAuthStore() as any;
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";
  return (
    <BlocoSolido id="acesso" titulo="Seu acesso" direita={<EtiquetaDeAlcance>Vale para você</EtiquetaDeAlcance>}>
      <Marcado ajuste="nome-e-email-de-acesso">
        <View style={{ gap: 16, paddingHorizontal: cel ? 16 : 24, paddingTop: 16, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line }}>
          <CampoSoLeitura rotulo="Nome" valor={user?.name || ""} testID="acesso-nome" />
          <CampoSoLeitura rotulo="E-mail de acesso" valor={user?.email || ""} testID="acesso-email" />
        </View>
        <LinhaLivre>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 18, flexWrap: "wrap", minHeight: 28 }}>
            <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 180, lineHeight: 19 })}>Para mudar o nome ou o e-mail de acesso, fale com a gente.</Text>
            <LinkSimples href={AURA_WHATSAPP} externo testID="acesso-falar">Falar com a gente</LinkSimples>
          </View>
        </LinhaLivre>
      </Marcado>
    </BlocoSolido>
  );
}

// ── Este aparelho ────────────────────────────────────────────────────
function LinhaDoTema() {
  const isDark = useThemeStore((s) => s.isDark);
  const toggle = useThemeStore((s) => s.toggle);
  // O tema só vale no web (recarrega a página): fora dele a linha nem aparece, como o cartão de antes.
  if (Platform.OS !== "web") return null;
  return (
    <LinhaAjuste
      ajuste="tema"
      semBorda
      titulo="Tema"
      texto="Escolha como a Aura aparece aqui."
      direita={(
        <View style={{ flexDirection: "row", gap: 6 }} {...({ accessibilityRole: "radiogroup", accessibilityLabel: "Tema" } as any)}>
          <PilulaEscolha testID="tema-escuro" ligada={!!isDark} onPress={() => { if (!isDark) toggle(); }}>Escuro</PilulaEscolha>
          <PilulaEscolha testID="tema-claro" ligada={!isDark} onPress={() => { if (isDark) toggle(); }}>Claro</PilulaEscolha>
        </View>
      )}
    />
  );
}

export function BlocoAparelho() {
  return (
    <BlocoSolido id="aparelho" titulo="Este aparelho" direita={<EtiquetaDeAlcance>Vale para este aparelho</EtiquetaDeAlcance>}>
      <View style={{ borderTopWidth: 1, borderTopColor: C.line }}>
        <LinhaDoTema />
        <AuraNoCelularCard semAviso visual="novo" />
      </View>
    </BlocoSolido>
  );
}
