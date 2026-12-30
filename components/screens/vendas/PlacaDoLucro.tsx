// ============================================================
// Vendas — placa "Lucro das vendas" (lucro por venda, 09/12/2026)
//
// Quadro aprovado: placa de vidro com Faturamento, Custo das mercadorias,
// Lucro bruto e Margem do filtro inteiro (stats.lucro, não a página), o
// interruptor "Mostrar lucro" (ligado por padrão, lembrado no aparelho) e o
// aviso âmbar dos itens sem custo com "Cadastrar custos" (o mesmo destino do
// Financeiro › Relatórios; sem acesso, sem link). Só aparece para quem vê
// custo: quem monta decide.
// Desligado, a placa encolhe para a linha do título com o interruptor (as
// colunas de custo e lucro da lista somem junto), para dar para religar.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { router } from "expo-router";
import type { LucroDoPeriodo } from "@/services/salesApi";
import { usePodeGuardar } from "@/components/vendidos/useGuardarVendido";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { ROTA_VENDIDOS, TEXTOS_VENDIDOS } from "@/utils/vendidosSemCadastro";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Interruptor } from "@/components/screens/configuracoes/casca/pecas";
import { avisoSemCusto, brl, destinoDosCustos, margemTexto } from "@/utils/lucroDaVenda";
import { AvisoAmbar, Kpi, LinkAmbar, corDoLucro } from "./vendasVidro";

type Props = {
  lucro: LucroDoPeriodo | null | undefined;
  mostrar: boolean;
  onMostrar: (v: boolean) => void;
  rotuloDoPeriodo: string;
  celular?: boolean;
};

function LinkDosCustos({ href, peq }: { href: string; peq?: boolean }) {
  return <LinkAmbar testID="vendas-cadastrar-custos" peq={peq} onPress={() => router.push(href as any)}>Cadastrar custos</LinkAmbar>;
}

/** 30/12/2026: item vendido sem cadastro não tem onde pôr o custo; antes ele
 *  vira produto. "Cadastrar custos" fica só se sobra item de produto. */
function CaminhosDoSemCadastro({ href, soSemCadastro, peq }: { href: string | null; soSemCadastro: boolean; peq?: boolean }) {
  const { consolidatedView } = useAuthStore();
  const guardar = usePodeGuardar() && !consolidatedView;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16 }}>
      {guardar ? <LinkAmbar testID="vendas-guardar-vendidos" peq={peq} onPress={() => router.push(ROTA_VENDIDOS as any)}>{TEXTOS_VENDIDOS.guardarNoEstoque}</LinkAmbar> : null}
      {href && !(guardar && soSemCadastro) ? <LinkDosCustos href={href} peq={peq} /> : null}
    </View>
  );
}

export function PlacaDoLucro({ lucro, mostrar, onMostrar, rotuloDoPeriodo, celular }: Props) {
  const visiveis = useVisibleModules();
  const hrefCustos = destinoDosCustos(visiveis);
  const semCadastro = Number(lucro?.itens_sem_cadastro) || 0;
  const aviso = avisoSemCusto(lucro, celular);
  const v = (n: number | null | undefined) => (lucro && n != null ? brl(n) : "—");
  const interruptor = (
    <View testID="vendas-mostrar-lucro">
      <Interruptor value={mostrar} onValueChange={onMostrar} label="Mostrar lucro" testID="vendas-mostrar-lucro-sw" />
    </View>
  );

  return (
    <View
      testID="vendas-placa-lucro"
      accessibilityLabel="Lucro das vendas do período"
      {...(WEB ? ({ role: "region" } as any) : {})}
      style={[superficie("glass", celular ? 24 : 26), { minWidth: 0 }, animaRise(0), celular ? { padding: 16, gap: 14 } : null]}
    >
      {celular ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={[tx(17, C.ink, "700"), { flex: 1 }]}>Lucro das vendas</Text>
          {interruptor}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", paddingTop: 20, paddingHorizontal: 24, paddingBottom: mostrar ? 10 : 20 }}>
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={tx(19, C.ink, "700", { letterSpacing: -0.285 })}>Lucro das vendas</Text>
            <Text style={tx(13.5, C.ink3, "400", { marginTop: 2, lineHeight: 19 })}>
              {mostrar ? rotuloDoPeriodo + " · todas as vendas do filtro, não só esta página" : "Desligado: custo e lucro ficam escondidos nesta tela."}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={tx(14, C.ink2, "600")}>Mostrar lucro</Text>
            {interruptor}
          </View>
        </View>
      )}

      {mostrar ? (
        <>
          <View
            testID="vendas-placa-kpis"
            style={[
              celular ? { gap: 14 } : { paddingTop: 12, paddingHorizontal: 24, paddingBottom: 18, gap: 24 },
              WEB
                ? ({ display: "grid", gridTemplateColumns: celular ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", columnGap: celular ? 12 : 24, rowGap: celular ? 14 : 24 } as any)
                : { flexDirection: "row", flexWrap: "wrap" },
            ]}
          >
            <Kpi testID="vendas-kpi-faturamento" rotulo="Faturamento" valor={v(lucro?.faturamento)} tamanho={celular ? 21 : 30}
              ajuda={celular || !lucro ? undefined : (lucro.n_vendas === 1 ? "1 venda" : lucro.n_vendas.toLocaleString("pt-BR") + " vendas") + ", sem trocas"} />
            <Kpi testID="vendas-kpi-custo" rotulo={celular ? "Custo" : "Custo das mercadorias"} valor={v(lucro?.custo)} tamanho={celular ? 21 : 30}
              ajuda={celular ? undefined : "Dos itens com custo"} />
            <Kpi testID="vendas-kpi-lucro" rotulo="Lucro bruto" valor={v(lucro?.lucro)} cor={lucro && lucro.lucro != null ? corDoLucro(lucro.lucro) : undefined} tamanho={celular ? 21 : 30}
              ajuda={celular ? undefined : "O mesmo de Financeiro › Receitas"} />
            <Kpi testID="vendas-kpi-margem" rotulo="Margem" valor={lucro && lucro.margem_pct != null ? margemTexto(lucro.margem_pct) : "—"}
              cor={lucro && lucro.margem_pct != null ? corDoLucro(lucro.margem_pct) : undefined} tamanho={celular ? 21 : 30}
              ajuda={celular ? undefined : "Lucro ÷ receita dos itens com custo"} />
          </View>
          {aviso ? (
            <View style={celular ? null : { paddingHorizontal: 24, paddingBottom: 22 }}>
              <AvisoAmbar
                testID="vendas-aviso-sem-custo"
                compacto={celular}
                direita={semCadastro > 0
                  ? <CaminhosDoSemCadastro href={hrefCustos} soSemCadastro={semCadastro >= Number(lucro?.itens_sem_custo)} peq={celular} />
                  : hrefCustos ? <LinkDosCustos href={hrefCustos} peq={celular} /> : undefined}
              >
                {aviso}
              </AvisoAmbar>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
