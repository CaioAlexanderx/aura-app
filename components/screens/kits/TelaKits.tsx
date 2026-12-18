// ============================================================
// Kits e presentes (Perfumaria, fase 2, 18/12/2026)
//
// A lista de kits da loja (nome, preço, margem e "Dá para montar N", ou o
// estoque do kit pronto) com "Novo kit"; tocar num kit abre o editor
// (EditorDoKit, tela 4 do mockup perfumaria.html). No celular a tabela vira
// cartões. Nada de ação escondida no hover: o toque não tem hover.
//
// A tela segue a loja ativa (o consolidado pede a loja antes, na rota).
// Sem a rota no backend (404), um aviso curto; a tela não quebra.
// ============================================================
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { useListaDeKits } from "@/hooks/useKits";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { brl, custoAusente, estoqueNaLista, margemNaLista, pct, type KitResumo } from "@/utils/kits";
import { C, WEB, estiloSpot, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { AMBAR, Botao, Rotulo } from "./pecas";
import { EditorDoKit } from "./EditorDoKit";

export const AVISO_SEM_ROTA_KITS = "Os kits ainda estão chegando nesta conta. Assim que estiverem no ar, eles aparecem aqui.";
const COLUNAS = "minmax(0,1fr) 130px 90px 170px";
// Sem custo (quem não vê custo): sem a coluna Margem.
const COLUNAS_SEM_CUSTO = "minmax(0,1fr) 130px 170px";

function LinhaDoKit({ k, compacto, semCusto, aoAbrir }: { k: KitResumo; compacto: boolean; semCusto: boolean; aoAbrir: (id: string) => void }) {
  const margem = margemNaLista(k);
  const corDaMargem = margem == null ? C.ink3 : margem < 0 ? C.erro : C.ok;
  return (
    <Pressable
      testID={"kit-" + k.id}
      accessibilityRole="button"
      accessibilityLabel={"Abrir o kit " + k.nome}
      onPress={() => aoAbrir(String(k.id))}
      style={({ hovered }: any) => [
        compacto
          ? [superficie("solid", 16), { padding: 14, gap: 6, marginBottom: 10, ...(hovered ? { borderColor: C.selb } : null) }]
          : [{ minHeight: 56, alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 6, backgroundColor: hovered ? C.sel : "transparent" } as any,
            WEB ? ({ display: "grid", gridTemplateColumns: semCusto ? COLUNAS_SEM_CUSTO : COLUNAS, columnGap: 12 } as any) : { flexDirection: "row" }],
      ]}
    >
      {compacto ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text style={tx(16, C.ink, "700", { flex: 1 })} numberOfLines={2}>{k.nome}</Text>
            <Text style={tx(16, AMBAR, "800", { fontVariant: ["tabular-nums"] })}>{brl(k.preco)}</Text>
          </View>
          <View style={{ flexDirection: "row", columnGap: 16, flexWrap: "wrap" }}>
            <Text style={tx(13, C.ink2, "400", { fontVariant: ["tabular-nums"] })}>{estoqueNaLista(k)}</Text>
            {semCusto ? null : <Text style={tx(13, C.ink2, "400", { fontVariant: ["tabular-nums"] })}>Margem <Text style={{ fontWeight: "700", color: corDaMargem }}>{pct(margem)}</Text></Text>}
          </View>
        </>
      ) : (
        <>
          <Text style={tx(15, C.ink, "700")} numberOfLines={1}>{k.nome}</Text>
          <Text style={tx(15, AMBAR, "700", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{brl(k.preco)}</Text>
          {semCusto ? null : <Text style={tx(15, corDaMargem, "700", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{pct(margem)}</Text>}
          <Text style={tx(15, C.ink2, "400", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{estoqueNaLista(k)}</Text>
        </>
      )}
    </Pressable>
  );
}

export function TelaKits() {
  useCfgBase();
  const { width } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const compacto = (largura ?? (width <= 768 ? width : width - 240)) < 820;
  const company = useAuthStore((s: any) => s.company);
  const companyId: string | null = company && company.id ? String(company.id) : null;
  const lista = useListaDeKits(companyId);
  const semRota = !!(lista.data && lista.data.semRota);
  // null = a lista; "" = Novo kit; id = o kit aberto.
  const [aberto, setAberto] = useState<string | null>(null);

  const kits = lista.data ? lista.data.kits : [];
  // B1 (revisão do #1582): quem não vê custo não vê margem. Vale a permissão
  // (o mesmo useEstoqueConsulta do cadastro) e também a resposta sem custo.
  const { semCusto: semCustoDaPermissao } = useEstoqueConsulta();
  const semCusto = semCustoDaPermissao || (kits.length > 0 && kits.every((k) => custoAusente(k.custo) && custoAusente(k.margem)));

  return (
    <ScrollView testID="kits" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
      <View
        onLayout={(e: any) => { const w = Math.round(e?.nativeEvent?.layout?.width || 0); if (w > 0 && w !== largura) setLargura(w); }}
        style={{ flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: compacto ? 16 : 28, paddingTop: compacto ? 22 : 24, paddingBottom: 48 }}
      >
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot({ left: "-15%", top: -160, width: 900, height: 620 })} />
          </View>
        ) : null}

        {aberto !== null && companyId ? (
          <EditorDoKit key={aberto || "novo"} companyId={companyId} kitId={aberto || null} compacto={compacto} semCustoDaPermissao={semCustoDaPermissao} aoVoltar={() => setAberto(null)} />
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <TituloCfg tamanho={32} testID="kits-titulo">Kits</TituloCfg>
              <View style={{ flex: 1 }} />
              <Botao primario onPress={() => setAberto("")} desligado={semRota || !companyId} testID="kits-novo">Novo kit</Botao>
            </View>

            {companyId && lista.isLoading ? (
              <View style={{ paddingVertical: 48, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>
            ) : semRota ? (
              <View testID="kits-sem-rota" style={[superficie("dry", 16), { marginTop: 18, padding: 18 }]}>
                <Text style={tx(15, C.ink2, "400")}>{AVISO_SEM_ROTA_KITS}</Text>
              </View>
            ) : lista.isError ? (
              <View testID="kits-falhou" style={[superficie("dry", 16), { marginTop: 18, padding: 18, gap: 12 }]}>
                <Text style={tx(15, C.ink2, "400")}>Não deu para carregar os kits agora.</Text>
                <View style={{ flexDirection: "row" }}>
                  <Botao onPress={() => { void lista.refetch(); }} testID="kits-tentar">Tentar de novo</Botao>
                </View>
              </View>
            ) : kits.length === 0 ? (
              <View testID="kits-vazio" style={[superficie("dry", 16), { marginTop: 18, padding: 18 }]}>
                <Text style={tx(15, C.ink2, "400")}>Nenhum kit ainda. Toque em Novo kit para juntar produtos num presente com preço próprio.</Text>
              </View>
            ) : compacto ? (
              <View style={{ marginTop: 18 }}>
                {kits.map((k) => <LinhaDoKit key={k.id} k={k} compacto semCusto={semCusto} aoAbrir={setAberto} />)}
              </View>
            ) : (
              <View style={[superficie("dry", 20), { marginTop: 18, paddingHorizontal: 18, paddingVertical: 6 }]}>
                <View style={[{ minHeight: 44, alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 6 } as any, WEB ? ({ display: "grid", gridTemplateColumns: semCusto ? COLUNAS_SEM_CUSTO : COLUNAS, columnGap: 12 } as any) : { flexDirection: "row" }]}>
                  <Rotulo>Kit</Rotulo>
                  <Rotulo style={{ textAlign: "right" }}>Preço</Rotulo>
                  {semCusto ? null : <Rotulo style={{ textAlign: "right" }}>Margem</Rotulo>}
                  <Rotulo style={{ textAlign: "right" }}>Estoque</Rotulo>
                </View>
                {kits.map((k) => <LinhaDoKit key={k.id} k={k} compacto={false} semCusto={semCusto} aoAbrir={setAberto} />)}
              </View>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}
