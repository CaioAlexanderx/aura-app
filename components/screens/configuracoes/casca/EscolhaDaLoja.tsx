// ============================================================
// Configurações › "Escolha a loja." (PR C, 29/11/2026)
//
// O quadro "Consolidado": com as lojas vistas juntas, o início e qualquer grupo
// da loja abrem esta tela no lugar dos ajustes. Escolher a loja troca de loja e
// volta no grupo pedido (aura_post_switch_redirect, em trocarDeLoja). Plano e
// conta valem para todas e abrem daqui mesmo, sem escolher.
//
// Substitui o aviso "Configurações por empresa" (PerCompanyGate) e o cabeçalho
// "Visão consolidada" de antes. Sem comparar lojas ("O que está diferente"
// fica para depois).
// ============================================================
import React from "react";
import { View, Text, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { fmtCNPJ } from "@/components/screens/configuracoes/shared";
import { C, WEB, alvo as alvoDeToque, animaRise, superficie, tx } from "./cfgVisual";
import { IconeCfg, LinkDeRota, Meta, TituloCfg } from "./cfgUi";
import { ICONES_EXTRAS, rotaDoGrupo } from "./grupos";
import { LogoCfg } from "./LogoCfg";
import { useCasca } from "./cascaContext";
import { trocarDeLoja } from "./trocarDeLoja";

type Props = {
  /** Para onde volta depois de trocar de loja ("/configuracoes", "/configuracoes/caixa", "/configuracoes?foco=emails"). */
  destino: string;
  /** As lojas que a pessoa pode escolher (E-mails: só as de que ela é dona). Sem a prop, todas. */
  lojas?: any[];
  /** O cabeçalho próprio da tela. Falso quando outra coisa já o desenhou. */
  cabecalho?: boolean;
};

export function EscolhaDaLoja({ destino, lojas, cabecalho = true }: Props) {
  const { availableCompanies, switchCompany } = useAuthStore() as any;
  const { modo } = useCasca();
  const cel = modo === "celular";
  const todas: any[] = availableCompanies || [];
  const lista = lojas || todas;
  const total = todas.length || lista.length || 1;
  return (
    <View testID="cfg-escolha-da-loja" style={{ gap: cel ? 16 : 22, paddingTop: cel ? 0 : 8, minWidth: 0 }}>
      {cabecalho ? (
        <View style={{ gap: cel ? 8 : 12 }}>
          <Meta>Configurações · todas as lojas</Meta>
          <TituloCfg tamanho={cel ? 36 : 50} testID="cfg-titulo">Escolha a loja</TituloCfg>
          <Text testID="cfg-escolha-texto" style={tx(cel ? 15 : 16.5, C.ink2, "400", { lineHeight: cel ? 22 : 24, maxWidth: 620 })}>
            {"Você está vendo as " + total + " lojas juntas. Caixa, funções, etiqueta e e-mails são de cada loja: escolha qual ajustar. Plano e conta valem para todas."}
          </Text>
        </View>
      ) : null}

      {lista.length > 0 ? (
        <View style={[{ gap: 16 }, WEB ? ({ display: "grid", gridTemplateColumns: cel ? "1fr" : "repeat(2,minmax(0,1fr))" } as any) : null]}>
          {lista.map((l, i) => {
            const nome = nomeDaLojaDe(l) || "Empresa";
            const sub = [l.is_primary ? "Principal" : null, l.cnpj ? fmtCNPJ(String(l.cnpj)) : null].filter(Boolean).join(" · ");
            return (
              <Pressable
                key={l.id}
                testID={"cfg-escolher-" + l.id}
                accessibilityRole="button"
                accessibilityLabel={"Ajustar " + nome}
                onPress={() => { void trocarDeLoja(switchCompany, l.id, destino); }}
                style={({ hovered }: any) => [superficie("glass", 24), { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, minHeight: alvoDeToque(96), borderColor: hovered ? C.selb : C.gb }, animaRise(i * 0.05)]}
              >
                <LogoCfg nome={nome} url={l.logo_url || null} tamanho={56} cor={i} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={2} style={tx(18, C.ink, "700")}>{"Ajustar " + nome}</Text>
                  {sub ? <Text numberOfLines={1} style={tx(13.5, C.ink3)}>{sub}</Text> : null}
                </View>
                <IconeCfg prim={ICONES_EXTRAS.seta} size={18} cor={C.acc} espessura={2.2} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <LinkDeRota
        href={rotaDoGrupo("conta")}
        testID="cfg-escolha-conta"
        style={[superficie("dry", 24), { flexDirection: "row", alignItems: "center", gap: 16, padding: 20 }]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={tx(17, C.ink, "700")}>Plano e conta</Text>
          <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>Plano, lojas, seu acesso e este aparelho. Abre daqui mesmo, sem escolher loja.</Text>
        </View>
        <IconeCfg prim={ICONES_EXTRAS.seta} size={18} cor={C.acc} espessura={2.2} />
      </LinkDeRota>
    </View>
  );
}
