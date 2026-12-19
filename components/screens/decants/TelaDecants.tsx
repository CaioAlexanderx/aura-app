// ============================================================
// Decants (Perfumaria, fase 3, 18/12/2026) — tela 2 do perfumaria.html
//
// A lista de decants (ml, preço da lojista, custo, margem, "Dá para fazer
// N"), os frascos abertos (encerrar), "Abrir frasco" e o registro permanente
// do fracionamento com a etiqueta (Fracionado em, razão social e CNPJ).
// Embaixo, fixo, o lembrete da regra com "Ver o que a regra pede".
//
// Mudança sobre o mockup (contrato): o decant é feito na hora da venda,
// no Caixa; não existe "Fracionar agora" com estoque de decant pronto.
// Sem aceite vigente, o aceite vem antes de tudo.
// ============================================================
import React, { useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useEstadoDecants, useGravarDecants, useListaDeDecants, useRegistroDeDecants } from "@/hooks/useDecants";
import {
  brl, dataBr, fraseDoMotivo, htmlDasEtiquetas, ml, pct, textoDaParaFazer,
  type DecantResumo, type Fracionamento, type FrascoAberto,
} from "@/utils/decants";
import { mensagemDoErro } from "@/utils/kits";
import { C, WEB, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { AMBAR, Botao, Rotulo } from "@/components/screens/kits/pecas";
import { AceiteDosDecants, TextoDaRegra } from "./AceiteDosDecants";
import { FormularioDoDecant } from "./FormularioDoDecant";
import { AbrirFrasco } from "./AbrirFrasco";

function imprimirEtiquetas(itens: Fracionamento[]) {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  const html = htmlDasEtiquetas(itens.filter((f) => f.etiqueta).map((f) => ({ etiqueta: f.etiqueta!, quantidade: f.quantidade })));
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function Secao({ titulo, children, acao, testID }: { titulo: string; children: React.ReactNode; acao?: React.ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ marginTop: 26, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text accessibilityRole="header" style={tx(20, C.ink, "700", { flex: 1 })}>{titulo}</Text>
        {acao || null}
      </View>
      {children}
    </View>
  );
}

function LinhaDoDecant({ d, semCusto }: { d: DecantResumo; semCusto: boolean }) {
  const corDaMargem = d.margem == null ? C.ink3 : d.margem < 0 ? C.erro : C.ok;
  return (
    <View testID={"decant-" + d.product_id} style={[superficie("solid", 16), { padding: 14, gap: 6 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={tx(16, C.ink, "700", { flex: 1 })} numberOfLines={2}>{d.nome}</Text>
        <Text style={tx(16, AMBAR, "800", { fontVariant: ["tabular-nums"] })}>{brl(d.preco)}</Text>
      </View>
      <View style={{ flexDirection: "row", columnGap: 16, rowGap: 4, flexWrap: "wrap" }}>
        <Text style={tx(13, C.ink2, "400")}>{ml(d.ml)}</Text>
        {semCusto ? null : <Text style={tx(13, C.ink2, "400")}>Custo {d.custo == null ? "—" : brl(d.custo)}</Text>}
        {semCusto ? null : <Text style={tx(13, C.ink2, "400")}>Margem <Text style={{ fontWeight: "700", color: corDaMargem }}>{pct(d.margem)}</Text></Text>}
        <Text testID={"decant-da-para-fazer-" + d.product_id} style={tx(13, d.da_para_fazer > 0 ? C.ok : C.ink3, "700")}>{textoDaParaFazer(d.da_para_fazer)}</Text>
      </View>
      {d.embalagem ? <Text style={tx(12.5, C.ink3, "400")}>Embalagem: {d.embalagem.nome}</Text> : null}
    </View>
  );
}

function LinhaDoFrasco({ f, semCusto, gravando, aoEncerrar }: { f: FrascoAberto; semCusto: boolean; gravando: boolean; aoEncerrar: (id: string) => void }) {
  return (
    <View testID={"frasco-" + f.id} style={[superficie("solid", 16), { padding: 14, gap: 6 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Text style={tx(15, C.ink, "700", { flex: 1 })} numberOfLines={2}>{f.origem}</Text>
        <Botao pequeno desligado={gravando} onPress={() => aoEncerrar(f.id)} testID={"frasco-encerrar-" + f.id}>Encerrar frasco</Botao>
      </View>
      <View style={{ flexDirection: "row", columnGap: 16, rowGap: 4, flexWrap: "wrap" }}>
        <Text style={tx(13, C.ink2, "400")}>Lote {f.lote}</Text>
        <Text style={tx(13, f.vencido ? C.erro : C.ink2, f.vencido ? "700" : "400")}>Validade {dataBr(f.validade)}{f.vencido ? " · vencido" : ""}</Text>
        <Text style={tx(13, C.ink2, "400")}>Restam {ml(f.ml_restante)} de {ml(f.ml_total)}</Text>
        {semCusto || f.custo_por_ml == null ? null : <Text style={tx(13, C.ink2, "400")}>{brl(f.custo_por_ml)} por ml</Text>}
      </View>
    </View>
  );
}

function LinhaDoRegistro({ r }: { r: Fracionamento }) {
  return (
    <View testID={"registro-" + r.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Text style={tx(14, C.ink, "700", { flex: 1 })} numberOfLines={2}>{r.quantidade} × {r.decant}</Text>
        {r.etiqueta ? <Botao pequeno onPress={() => imprimirEtiquetas([r])} testID={"registro-etiqueta-" + r.id}>Etiqueta</Botao> : null}
      </View>
      <Text style={tx(12.5, C.ink3, "400")}>
        {dataBr(String(r.feito_em).slice(0, 10))}
        {r.lote ? " · lote " + r.lote : ""}
        {r.validade ? " · validade " + dataBr(r.validade) : ""}
        {r.feito_por_nome ? " · " + r.feito_por_nome : ""}
        {r.situacao === "sem_frasco" ? " · vendido sem frasco aberto" : ""}
        {r.venda_cancelada ? " · venda cancelada" : ""}
      </Text>
    </View>
  );
}

export function TelaDecants() {
  useCfgBase();
  const { width } = useWindowDimensions();
  const compacto = width < 820;
  const company = useAuthStore((s: any) => s.company);
  const companyId: string | null = company && company.id ? String(company.id) : null;
  const estado = useEstadoDecants(companyId);
  const lista = useListaDeDecants(companyId);
  const [verRegistro, setVerRegistro] = useState(false);
  const registro = useRegistroDeDecants(companyId, verRegistro);
  const g = useGravarDecants(companyId);
  const { semCusto } = useEstoqueConsulta();
  const [painel, setPainel] = useState<"novo" | "frasco" | null>(null);
  const [verRegra, setVerRegra] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const e = estado.data;
  const decants = lista.data ? lista.data.decants : [];
  const frascos = lista.data ? lista.data.frascos : [];
  const gravando = g.criar.isPending || g.abrirFrasco.isPending || g.encerrarFrasco.isPending || g.abrirTester.isPending;
  const motivo = fraseDoMotivo(e);

  async function encerrar(id: string) {
    setErro(null);
    try { await g.encerrarFrasco.mutateAsync({ frascoId: id, motivo: "vazio" }); } catch (x) { setErro(mensagemDoErro(x, "Não deu para encerrar o frasco agora.")); }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView testID="decants" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
        <View style={{ flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: compacto ? 16 : 28, paddingTop: compacto ? 22 : 24, paddingBottom: 48 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <TituloCfg tamanho={32} testID="decants-titulo">Decants</TituloCfg>
            <View style={{ flex: 1 }} />
            <Botao primario desligado={!e || !e.pode_fracionar} onPress={() => setPainel("novo")} testID="decants-novo-botao">Novo decant</Botao>
            <Botao desligado={!e || !e.pode_fracionar} onPress={() => setPainel("frasco")} testID="decants-abrir-botao">Abrir frasco</Botao>
          </View>

          {estado.isLoading || lista.isLoading ? (
            <View style={{ paddingVertical: 48, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>
          ) : !e ? (
            <View testID="decants-falhou" style={[superficie("dry", 16), { marginTop: 18, padding: 18, gap: 12 }]}>
              <Text style={tx(15, C.ink2, "400")}>Não deu para carregar os decants agora.</Text>
              <View style={{ flexDirection: "row" }}><Botao onPress={() => { void estado.refetch(); void lista.refetch(); }} testID="decants-tentar">Tentar de novo</Botao></View>
            </View>
          ) : (
            <>
              {!e.aceite_vigente ? (
                <View style={{ marginTop: 18 }}>
                  <AceiteDosDecants
                    estado={e}
                    gravando={g.aceitar.isPending}
                    erro={g.aceitar.error ? mensagemDoErro(g.aceitar.error, "Não deu para gravar o aceite agora.") : null}
                    aoAceitar={(v) => { g.aceitar.mutate(v); }}
                  />
                </View>
              ) : null}
              {motivo && e.aceite_vigente ? (
                <View testID="decants-motivo" style={[superficie("dry", 16), { marginTop: 18, padding: 14 }]}>
                  <Text style={tx(14, C.ink2, "600")}>{motivo}</Text>
                </View>
              ) : null}

              {painel === "novo" && companyId ? (
                <FormularioDoDecant companyId={companyId} gravando={g.criar.isPending} aoGravar={(c) => g.criar.mutateAsync(c)} aoVoltar={() => setPainel(null)} />
              ) : null}
              {painel === "frasco" && companyId ? (
                <AbrirFrasco
                  companyId={companyId}
                  gravando={gravando}
                  aoAbrir={(c) => g.abrirFrasco.mutateAsync(c)}
                  aoAbrirTester={(c) => g.abrirTester.mutateAsync(c)}
                  aoVoltar={() => setPainel(null)}
                />
              ) : null}
              {erro ? <Text testID="decants-erro" style={tx(13, C.erro, "600", { marginTop: 12 })}>{erro}</Text> : null}

              <Secao titulo="Seus decants" testID="decants-lista">
                {decants.length === 0 ? (
                  <View style={[superficie("dry", 16), { padding: 18 }]}>
                    <Text style={tx(15, C.ink2, "400")}>Nenhum decant ainda. Toque em Novo decant para escolher o perfume, os ml e o preço.</Text>
                  </View>
                ) : decants.map((d) => <LinhaDoDecant key={d.product_id} d={d} semCusto={semCusto} />)}
              </Secao>

              <Secao titulo="Frascos abertos" testID="decants-frascos">
                {frascos.length === 0 ? (
                  <View style={[superficie("dry", 16), { padding: 18 }]}>
                    <Text style={tx(15, C.ink2, "400")}>Nenhum frasco aberto. O decant sai de um frasco aberto na hora da venda.</Text>
                  </View>
                ) : frascos.map((f) => <LinhaDoFrasco key={f.id} f={f} semCusto={semCusto} gravando={gravando} aoEncerrar={(id) => { void encerrar(id); }} />)}
              </Secao>

              <Secao
                titulo="Registro do fracionamento"
                testID="decants-registro"
                acao={<Botao pequeno onPress={() => setVerRegistro(!verRegistro)} testID="decants-registro-ver">{verRegistro ? "Esconder" : "Ver registro"}</Botao>}
              >
                {!verRegistro ? null : registro.isLoading ? <ActivityIndicator color={C.acc} /> : (
                  <View style={[superficie("dry", 16), { paddingHorizontal: 14, paddingVertical: 4 }]}>
                    {(registro.data ? registro.data.fracionamentos : []).length === 0
                      ? <Text style={tx(14, C.ink3, "400", { paddingVertical: 12 })}>Nenhum decant feito ainda.</Text>
                      : registro.data!.fracionamentos.map((r) => <LinhaDoRegistro key={r.id} r={r} />)}
                  </View>
                )}
              </Secao>

              {verRegra ? (
                <View style={[superficie("solid", 20), { marginTop: 18, padding: 18 }]}><TextoDaRegra estado={e} /></View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
      {e && e.rodape ? (
        <View testID="decants-rodape" style={{ borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Rotulo style={{ textTransform: "none", letterSpacing: 0, flex: 1 }}>{e.rodape.texto}</Rotulo>
          <Pressable accessibilityRole="link" onPress={() => setVerRegra(!verRegra)} testID="decants-rodape-link">
            <Text style={tx(13, C.acc, "700")}>{e.rodape.link}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
