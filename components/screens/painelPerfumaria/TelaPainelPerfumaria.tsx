// ============================================================
// AURA. — Painel da perfumaria (Perfumaria fase 6, 18/12/2026)
//
// Mockup perfumaria.html, tela 6 ("Como vai a perfumaria"), na linguagem
// Vidro das telas recentes (Validades, Para conferir). Topo com o período e
// "Mudar período"; seis painéis em grade (3 colunas no computador, 2 no
// tablet, 1 no celular), com linhas "nome ··· valor" como no mockup:
//   1. Marcas que mais vendem (barra fina de proporção)
//   2. Marcas com maior margem (só para quem vê custo)
//   3. Mais vendidos + "Vai faltar, pelo ritmo de venda"
//   4. Parados há mais de 90 dias + "Ver a lista"
//   5. Validade e testers (reais a custo)
//   6. Kits vendidos
// Nenhuma ação de preço ou promoção: o painel só aponta fatos.
// Sem hover-reveal: "Mudar período" abre as pílulas com um toque (regra 7).
// Multi-CNPJ: a tela é de uma loja (a rota pede a loja no consolidado);
// quem tem mais de uma loja escolhe "[loja] / Todas as lojas" (escopo=grupo).
// ============================================================
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { lerKitsEnabled } from "@/utils/kits";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { painelPerfumariaApi, type PeriodoDoPainel, type RespostaPainelPerfumaria } from "@/services/painelPerfumariaApi";
import {
  PERIODOS, TEXTOS_PAINEL as T, aCusto, comSemCusto, emDias, etiquetaDoPeriodo, fragrancias, mostrandoDe, nomeDaMarca, pctDoServidor, reais,
  repetirPainel,
  semVender, unidades, vendidos,
} from "@/utils/painelPerfumaria";
import { C, ESCURO, MONO, WEB, alvo, estiloSpot, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { PilulaEscolha } from "@/components/screens/configuracoes/casca/pecas";

export const painelPerfumariaQueryKey = (escopo: string, periodo: string) => ["painel-perfumaria", escopo, periodo];

const ERRO = ESCURO ? "#ff9b9b" : "#b42318";

function Botao({ children, onPress, testID, ligado }: { children: string; onPress: () => void; testID?: string; ligado?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={ligado === undefined ? undefined : { expanded: ligado }}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(38), paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center",
        borderWidth: 1, borderColor: C.line2, backgroundColor: hovered || ligado ? C.sel : C.d2,
      })}
    >
      <Text style={tx(13.5, C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function Acao({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} hitSlop={6}
      style={({ hovered }: any) => ({ minHeight: alvo(32), justifyContent: "center", marginTop: 6, opacity: hovered ? 0.8 : 1 })}>
      <Text style={tx(13.5, C.acc, "700")}>{children}</Text>
    </Pressable>
  );
}

/** .hd do mockup: caixa alta, espaçada, apagada. */
function Cabeca({ children, topo }: { children: string; topo?: boolean }) {
  return (
    <Text style={tx(11.5, C.ink3, "700", { letterSpacing: 0.9, textTransform: "uppercase", marginTop: topo ? 14 : 0, marginBottom: 4 })}>
      {children}
    </Text>
  );
}

/** .row do mockup: nome à esquerda, valor à direita, linha embaixo; barra opcional de proporção.
 *  `quebra`: valor comprido ("R$ 4.960 a custo + 2 sem custo") desce de linha em vez de cortar o nome (qa-pf-06). */
function Linha({ nome, valor, sub, barra, ultima, testID, tom, quebra }: {
  nome: string; valor?: string | null; sub?: string | null; barra?: number; ultima?: boolean; testID?: string; tom?: "erro"; quebra?: boolean;
}) {
  return (
    <View testID={testID} style={{ paddingVertical: 8, borderBottomWidth: ultima ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", columnGap: 10, flexWrap: quebra ? "wrap" : "nowrap" }}>
        <Text style={tx(14, C.ink, "500", quebra ? { flexGrow: 1, flexShrink: 0, maxWidth: "100%" } : { flex: 1, minWidth: 0 })} numberOfLines={2}>{nome}</Text>
        {valor ? <Text style={tx(14, tom === "erro" ? ERRO : C.ink, "700", { fontFamily: MONO, ...(quebra ? { maxWidth: "100%" } : { whiteSpace: "nowrap" }) })}>{valor}</Text> : null}
      </View>
      {sub ? <Text style={tx(12, C.ink3, "400", { marginTop: 2 })}>{sub}</Text> : null}
      {barra !== undefined ? (
        <View style={{ height: 4, borderRadius: 999, backgroundColor: C.line, marginTop: 6, overflow: "hidden" }}>
          <View style={{ height: 4, borderRadius: 999, backgroundColor: C.acc2, width: `${Math.max(0, Math.min(100, barra))}%` as any }} />
        </View>
      ) : null}
    </View>
  );
}

function Vazio({ children, testID }: { children: string; testID?: string }) {
  return <Text testID={testID} style={tx(13.5, C.ink3, "400", { paddingVertical: 8, lineHeight: 19 })}>{children}</Text>;
}

function Painel({ children, base, testID }: { children: React.ReactNode; base: string; testID: string }) {
  return (
    <View testID={testID} style={[superficie("dry", 20), { flexBasis: base as any, flexGrow: 1, minWidth: 0, padding: 18 }]}>
      {children}
    </View>
  );
}

function ultimas<T>(lista: T[], i: number) { return i === lista.length - 1; }

function Paineis({ d, base, comKits, comValidades }: { d: RespostaPainelPerfumaria; base: string; comKits: boolean; comValidades: boolean }) {
  const [verParados, setVerParados] = useState(false);
  const custo = d.pode_ver_custo;
  const loja = (x: { loja?: string }) => (x.loja ? x.loja : null);
  return (
    <View testID="painel-perfumaria-grade" style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 20 }}>
      <Painel base={base} testID="painel-marcas-vendas">
        <Cabeca>{T.marcasVendas}</Cabeca>
        {d.marcas_vendas.length === 0 ? <Vazio>{T.semVendas}</Vazio> : d.marcas_vendas.map((m, i) => (
          <Linha key={(m.marca || "") + (m.outras ? ":outras" : "")} nome={nomeDaMarca(m)} valor={pctDoServidor(m.parte)} barra={m.parte} ultima={ultimas(d.marcas_vendas, i)} />
        ))}
      </Painel>

      {custo ? (
        <Painel base={base} testID="painel-marcas-margem">
          <Cabeca>{T.marcasMargem}</Cabeca>
          {d.marcas_margem.length === 0 ? <Vazio>{d.marcas_vendas.length ? T.semMargem : T.semVendas}</Vazio> : d.marcas_margem.map((m, i) => (
            <Linha key={m.marca} nome={m.marca} valor={pctDoServidor(m.margem)} ultima={ultimas(d.marcas_margem, i)} />
          ))}
        </Painel>
      ) : null}

      <Painel base={base} testID="painel-mais-vendidos">
        <Cabeca>{T.maisVendidos}</Cabeca>
        {d.mais_vendidos.length === 0 ? <Vazio>{T.semVendas}</Vazio> : d.mais_vendidos.map((x, i) => (
          <Linha key={x.nome + (x.loja || "") + i} nome={x.nome} sub={loja(x)} valor={vendidos(x.vendidos)} ultima={ultimas(d.mais_vendidos, i)} />
        ))}
        <Cabeca topo>{T.vaiFaltar}</Cabeca>
        {d.vai_faltar.length === 0 ? <Vazio testID="painel-nada-vai-faltar">{T.nadaVaiFaltar}</Vazio> : d.vai_faltar.map((x, i) => (
          <Linha key={x.nome + (x.loja || "") + i} nome={x.nome} sub={loja(x)} valor={emDias(x.dias)} ultima={ultimas(d.vai_faltar, i)} />
        ))}
      </Painel>

      <Painel base={base} testID="painel-parados">
        <Cabeca>{T.parados}</Cabeca>
        {d.parados.produtos === 0 ? <Vazio>{T.semParados}</Vazio> : (
          <>
            <Linha nome={fragrancias(d.parados.produtos)} valor={custo ? comSemCusto(d.parados.valor_custo, d.parados.sem_custo, d.parados.itens, aCusto) : null} quebra ultima />
            <Acao onPress={() => setVerParados((v) => !v)} testID="painel-ver-parados">{verParados ? T.esconderLista : T.verLista}</Acao>
            {verParados ? (
              <View testID="painel-lista-parados" style={{ marginTop: 4 }}>
                {d.parados.lista.map((x, i) => (
                  <Linha key={x.nome + (x.loja || "") + i}
                    nome={x.nome}
                    sub={[unidades(x.estoque), semVender(x.dias_sem_vender), loja(x)].filter(Boolean).join(" · ")}
                    valor={custo ? reais(x.valor_custo) : null}
                    ultima={ultimas(d.parados.lista, i)} />
                ))}
                {mostrandoDe(d.parados.lista.length, d.parados.itens) ? (
                  <Text testID="painel-parados-mostrando" style={tx(12, C.ink3, "400", { paddingTop: 6 })}>{mostrandoDe(d.parados.lista.length, d.parados.itens)}</Text>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </Painel>

      <Painel base={base} testID="painel-validade">
        <Cabeca>{T.validadeETesters}</Cabeca>
        {d.validade.controle ? (
          <>
            <Linha nome={T.vencidos} sub={unidades(d.validade.vencidos.unidades)} valor={custo ? comSemCusto(d.validade.vencidos.valor_custo, d.validade.vencidos.sem_custo, d.validade.vencidos.unidades, reais) : null} quebra
              tom={d.validade.vencidos.unidades > 0 ? "erro" : undefined} />
            <Linha nome={T.vencem60} sub={unidades(d.validade.ate_60.unidades)} valor={custo ? comSemCusto(d.validade.ate_60.valor_custo, d.validade.ate_60.sem_custo, d.validade.ate_60.unidades, reais) : null} quebra />
          </>
        ) : <Vazio testID="painel-sem-lote">{T.semLote}</Vazio>}
        <Linha nome={T.testersAbertos} sub={unidades(d.testers.unidades)} valor={custo ? comSemCusto(d.testers.valor_custo, d.testers.sem_custo, d.testers.unidades, reais) : null} quebra ultima />
        {comValidades && d.validade.controle ? <Acao onPress={() => router.push("/validades" as any)} testID="painel-abrir-validades">{T.abrirValidades}</Acao> : null}
      </Painel>

      <Painel base={base} testID="painel-kits">
        <Cabeca>{T.kits}</Cabeca>
        {d.kits.vendidos > 0 ? (
          <>
            <Linha nome={vendidos(d.kits.vendidos)} valor={reais(d.kits.faturamento)} />
            {custo && d.kits.margem !== null ? <Linha nome={T.margemDosKits} valor={pctDoServidor(d.kits.margem)} /> : null}
            {d.kits.top.map((k, i) => (
              <Linha key={k.nome + i} nome={k.nome} valor={vendidos(k.vendidos)} ultima={ultimas(d.kits.top, i)} />
            ))}
          </>
        ) : <Vazio>{T.semKits}</Vazio>}
        {comKits ? <Acao onPress={() => router.push("/kits" as any)} testID="painel-abrir-kits">{T.abrirKits}</Acao> : null}
      </Painel>
    </View>
  );
}

export function TelaPainelPerfumaria() {
  useCfgBase();
  const { width } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const w = largura ?? (width <= 768 ? width : width - 240);
  const compacto = w < 700;
  const colunas = w >= 1000 ? 3 : w >= 640 ? 2 : 1;
  // gap 14: a base desconta a parte do espaço entre os painéis.
  const base = colunas === 3 ? "31%" : colunas === 2 ? "47%" : "100%";

  const token = useAuthStore((s: any) => s.token);
  const company = useAuthStore((s: any) => s.company);
  const disponiveis = useAuthStore((s: any) => s.availableCompanies) || [];
  const modulos = useVisibleModules();
  const { settings } = usePdvSettings();

  const variasLojas = Array.isArray(disponiveis) && disponiveis.length > 1;
  const [todas, setTodas] = useState(false);
  const [periodo, setPeriodo] = useState<PeriodoDoPainel>("90");
  const [mudando, setMudando] = useState(false);
  const cid: string | undefined = company?.id ? String(company.id) : undefined;
  const grupo = variasLojas && todas;
  const escopo = grupo ? "grupo:" + (cid || "") : "loja:" + (cid || "");

  const q = useQuery({
    queryKey: painelPerfumariaQueryKey(escopo, periodo),
    queryFn: () => painelPerfumariaApi.doPainel(cid as string, periodo, grupo),
    enabled: !!token && !!cid,
    staleTime: 60000,
    retry: repetirPainel,
  });

  const comKits = modulos.has("kits") && lerKitsEnabled(settings as any, company ? company.segment : null);
  const comValidades = modulos.has("validades");

  return (
    <ScrollView testID="painel-perfumaria" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1 }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
      <View onLayout={(e: any) => { const lw = Math.round(e?.nativeEvent?.layout?.width || 0); if (lw > 0 && lw !== largura) setLargura(lw); }}
        style={{ flexGrow: 1, width: "100%", maxWidth: 1240, alignSelf: "center", paddingHorizontal: compacto ? 16 : 32, paddingTop: compacto ? 22 : 32, paddingBottom: 48 }}>
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot({ left: "-10%", top: -120, width: 900, height: 620 })} />
            <View style={estiloSpot({ left: "60%", top: 420, width: 640, height: 520, opacity: 0.55 })} />
          </View>
        ) : null}

        <Meta style={{ marginBottom: 10 }}>{T.meta}</Meta>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <View style={{ flexShrink: 1, minWidth: 200 }}><TituloCfg tamanho={compacto ? 32 : 44} testID="painel-perfumaria-titulo">{T.titulo}</TituloCfg></View>
          <View testID="painel-perfumaria-periodo" style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1.5, borderColor: C.line2 }}>
            <Text style={tx(11, C.ink2, "700", { letterSpacing: 0.8, textTransform: "uppercase", whiteSpace: "nowrap" })}>{etiquetaDoPeriodo(periodo)}</Text>
          </View>
          <View style={{ flexGrow: 1 }} />
          <Botao onPress={() => setMudando((v) => !v)} testID="painel-mudar-periodo" ligado={mudando}>{T.mudarPeriodo}</Botao>
        </View>

        {mudando ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={T.mudarPeriodo} testID="painel-periodos" style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 14 }}>
            {PERIODOS.map((p) => (
              <PilulaEscolha key={p.chave} ligada={periodo === p.chave} onPress={() => { setPeriodo(p.chave); setMudando(false); }} testID={"painel-periodo-" + p.chave}>
                {p.rotulo}
              </PilulaEscolha>
            ))}
          </View>
        ) : null}

        {variasLojas ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={T.todasAsLojas} style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 14 }} testID="painel-escopo">
            <PilulaEscolha ligada={!todas} onPress={() => setTodas(false)} testID="painel-esta-loja">{nomeDaLojaDe(company) || "Sua loja"}</PilulaEscolha>
            <PilulaEscolha ligada={todas} onPress={() => setTodas(true)} testID="painel-todas">{T.todasAsLojas}</PilulaEscolha>
          </View>
        ) : null}

        {q.isLoading ? (
          <View style={{ paddingVertical: 40, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>
        ) : q.isError || !q.data ? (
          <View testID="painel-perfumaria-erro" style={[superficie("glass", 22), { marginTop: 22, padding: 18, flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }]}>
            <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 200 })}>{(q.error as any)?.message && (q.error as any)?.status === 403 ? (q.error as any).message : T.erroAoCarregar}</Text>
            <Botao onPress={() => { void q.refetch(); }} testID="painel-perfumaria-tentar">{T.tentarDeNovo}</Botao>
          </View>
        ) : (
          <Paineis d={q.data} base={base} comKits={comKits} comValidades={comValidades} />
        )}

        <Text testID="painel-perfumaria-rodape" style={tx(12.5, C.ink3, "400", { marginTop: 16, lineHeight: 18, maxWidth: 760 })}>{T.rodape}</Text>
      </View>
    </ScrollView>
  );
}
