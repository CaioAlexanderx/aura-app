// ============================================================
// Para conferir (ap-34, 16/12/2026)
//
// Quando as vendas guardadas no computador do caixa (modo offline) chegam ao
// servidor, o que precisa de atenção aparece aqui. A venda já está gravada: a
// tela só pede que alguém confira. Desenho: mockup v2 aprovado ("Para
// conferir", visual Vidro), com a resposta do Caio: além do dono, quem tem a
// permissão de Estoque marca como conferido.
//
// Cada cartão é uma venda que chegou do computador, com uma ou mais
// pendências (estoque negativo, crediário, pagamento, cliente apagado...).
// Ações: "Ver venda" (abre o detalhe da venda aqui mesmo), o atalho da tela
// que resolve (Estoque, Crediário, Caixa) e "Conferido". Abas por tipo, com
// o número de cada; "Conferidos" mostra quem marcou e quando. Filtro por
// aparelho e, no consolidado multi-CNPJ, por loja (cada cartão diz a loja).
//
// Todos os botões ficam sempre à vista (nada de mostrar só no hover, que não
// existe no toque). Funciona no navegador e no app para PC: é tela de gestão,
// precisa de internet.
// ============================================================
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";
import {
  ABAS, QUEM_CONFERE, contagemPorAba, itemNaAba, linhaDaVenda, mensagemDoErroAoConferir, pendenciasParaMostrar,
  quando, textoDaPendencia, type Aba, type Tom,
} from "@/utils/paraConferir";
import { useConferir, useListasParaConferir, LIMITE_DA_LISTA, type LojaParaConferir } from "@/hooks/useParaConferir";
import type { ItemParaConferir } from "@/services/paraConferirApi";
import { AVISO_CFG as AVISO, C, ESCURO, MONO, WEB, alvo, estiloSpot, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { PilulaEscolha } from "@/components/screens/configuracoes/casca/pecas";

// Cores dos quadradinhos (mockup: aviso pêssego, erro, acento violeta, azul de sync).
const TONS: Record<Tom, { fundo: string; tinta: string }> = ESCURO
  ? {
    aviso: { fundo: "rgba(240,191,154,.10)", tinta: "#f0bf9a" },
    erro: { fundo: "rgba(255,120,120,.12)", tinta: "#ff9b9b" },
    acento: { fundo: "rgba(154,108,247,.14)", tinta: "#c4b5fd" },
    sync: { fundo: "rgba(169,184,255,.12)", tinta: "#a9b8ff" },
  }
  : {
    aviso: { fundo: "rgba(138,74,26,.08)", tinta: "#8a4a1a" },
    erro: { fundo: "rgba(180,35,24,.08)", tinta: "#b42318" },
    acento: { fundo: "rgba(109,40,217,.10)", tinta: "#6d28d9" },
    sync: { fundo: "rgba(52,69,168,.08)", tinta: "#3445a8" },
  };

const BOTAO_GRADIENTE = "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)";

/** As lojas da tela: a atual, ou todas no consolidado (a lista que o app já tem). */
export function lojasDaTela(consolidado: boolean, company: any, disponiveis: any[]): LojaParaConferir[] {
  if (consolidado) {
    return (disponiveis || [])
      .filter((c: any) => c && c.id)
      .map((c: any) => ({ id: String(c.id), nome: nomeDaLojaDe(c) || "Loja" }));
  }
  if (!company || !company.id) return [];
  return [{ id: String(company.id), nome: nomeDaLojaDe(company) || "Sua loja" }];
}

function Botao({ children, onPress, primario, testID, label, desligado }: {
  children: string; onPress: () => void; primario?: boolean; testID?: string; label?: string; desligado?: boolean;
}) {
  return (
    <Pressable
      onPress={desligado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!desligado }}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(40), paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row",
        ...(primario
          ? { backgroundColor: "#7c3aed", ...(WEB ? { backgroundImage: BOTAO_GRADIENTE, boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), 0 8px 20px rgba(124,58,237,.3)" } : null) }
          : { borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2 }),
        ...(desligado ? { opacity: 0.6 } : null),
      })}
    >
      <Text style={tx(13.5, primario ? "#fff" : C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function Quadradinho({ texto, tom }: { texto: string; tom: Tom }) {
  const t = TONS[tom];
  return (
    <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: t.fundo, flexShrink: 0 }}>
      <Text numberOfLines={1} style={{ fontFamily: MONO, fontWeight: "500", fontSize: texto.length > 3 ? 11 : 13, color: t.tinta }}>{texto}</Text>
    </View>
  );
}

type ItemDaTela = { item: ItemParaConferir; loja: LojaParaConferir; podeConferir: boolean };

function CartaoParaConferir({ d, mostrarLoja, conferidos, compacto, aoVerVenda }: {
  d: ItemDaTela; mostrarLoja: boolean; conferidos: boolean; compacto: boolean; aoVerVenda: (d: ItemDaTela) => void;
}) {
  const router = useRouter();
  const conferir = useConferir();
  const [erro, setErro] = useState<string | null>(null);
  const { item, loja } = d;
  const lista = pendenciasParaMostrar(item);
  const textos = lista.map((p) => textoDaPendencia(p, item));
  const principal = textos[0];
  const acoes = textos.map((t) => t.acao).filter((a, i, arr): a is NonNullable<typeof a> => !!a && arr.findIndex((b) => b && b.rota === a.rota) === i);
  const instrucoes = textos.map((t) => t.instrucao).filter(Boolean) as string[];
  const id = item.op_id;

  async function marcar() {
    setErro(null);
    try { await conferir.mutateAsync({ companyId: loja.id, opId: id }); }
    catch (e) { setErro(mensagemDoErroAoConferir(e)); }
  }

  const botoes = (
    <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: compacto ? "flex-start" : "flex-end" }}>
      {item.venda ? <Botao onPress={() => aoVerVenda(d)} testID={"pc-ver-venda-" + id} label={"Ver a venda " + (item.venda.numero ?? "")}>Ver venda</Botao> : null}
      {!conferidos ? acoes.map((a) => (
        <Botao key={a.rota} onPress={() => router.push(a.rota as any)} testID={"pc-acao-" + a.rota.replace("/", "") + "-" + id}>{a.rotulo}</Botao>
      )) : null}
      {!conferidos && d.podeConferir ? (
        <Botao primario desligado={conferir.isPending} onPress={() => { void marcar(); }} testID={"pc-conferido-" + id} label="Marcar como conferido">
          {conferir.isPending ? "Marcando…" : "Conferido"}
        </Botao>
      ) : null}
    </View>
  );

  return (
    <View
      testID={"pc-item-" + id}
      style={{ flexDirection: compacto ? "column" : "row", gap: 12, alignItems: compacto ? "stretch" : "center", paddingVertical: 14, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: C.line }}
    >
      <View style={{ flexDirection: "row", gap: 12, flex: compacto ? undefined : 1, minWidth: 0, alignItems: "flex-start" }}>
        <Quadradinho texto={principal.icone} tom={principal.tom} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          {textos.map((t, i) => (
            <View key={i} style={{ gap: 2, ...(i > 0 ? { marginTop: 6 } : null) }}>
              <Text style={tx(15, C.ink, "700", { lineHeight: 20 })}>{t.titulo}</Text>
              {t.detalhe ? <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{t.detalhe}</Text> : null}
            </View>
          ))}
          {instrucoes.map((txt, i) => (
            <View key={"i" + i} testID={"pc-instrucao-" + id} style={{ marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: AVISO.borda, backgroundColor: AVISO.fundo, paddingVertical: 8, paddingHorizontal: 10 }}>
              <Text style={tx(13.5, AVISO.forte, "600", { lineHeight: 19 })}>{txt}</Text>
            </View>
          ))}
          <Text testID={"pc-linha-" + id} style={tx(13, C.ink3, "400", { lineHeight: 18, marginTop: 4 })}>
            {linhaDaVenda(item, mostrarLoja ? loja.nome : null)}
          </Text>
          {conferidos && item.conferido_em ? (
            <Text testID={"pc-conferido-por-" + id} style={tx(13, C.ok, "600", { lineHeight: 18 })}>
              {"Conferido" + (item.conferido_por_nome ? " por " + item.conferido_por_nome : "") + " · " + quando(item.conferido_em)}
            </Text>
          ) : null}
          {erro ? <Text role="alert" testID={"pc-erro-" + id} style={tx(13, C.erro, "600")}>{erro}</Text> : null}
        </View>
      </View>
      {botoes}
    </View>
  );
}

function Chip({ texto, aviso, testID }: { texto: string; aviso?: boolean; testID?: string }) {
  return (
    <View testID={testID} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: aviso ? AVISO.linha : C.line2, backgroundColor: aviso ? AVISO.fundo : "transparent" }}>
      <Text style={{ fontFamily: MONO, fontWeight: "500", fontSize: 11.5, letterSpacing: 1.1, textTransform: "uppercase", color: aviso ? AVISO.tinta : C.ink3 }}>{texto}</Text>
    </View>
  );
}

function Abas({ atual, contagem, total, aoEscolher }: { atual: Aba; contagem: Partial<Record<string, number>>; total: number; aoEscolher: (a: Aba) => void }) {
  const visiveis = ABAS.filter((a) => a.aba === "todos" || a.aba === "conferidos" || (contagem[a.aba] || 0) > 0 || a.aba === atual);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }} style={{ marginBottom: 8 }} {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : {})}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 6 }}>
        {visiveis.map((a) => {
          const on = a.aba === atual;
          const n = a.aba === "todos" ? total : a.aba === "conferidos" ? null : contagem[a.aba] || 0;
          return (
            <Pressable
              key={a.aba}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => aoEscolher(a.aba)}
              testID={"pc-aba-" + a.aba}
              style={({ hovered }: any) => ({
                minHeight: alvo(38), paddingHorizontal: 14, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 6,
                backgroundColor: on ? C.ink : hovered ? C.sel : "transparent", borderWidth: 1, borderColor: on ? C.ink : "transparent",
              })}
            >
              <Text style={tx(14, on ? C.bg : C.ink2, "600", { whiteSpace: "nowrap" })}>{a.rotulo}</Text>
              {n != null ? <Text style={{ fontFamily: MONO, fontSize: 12, color: on ? C.bg : C.ink3 }}>{String(n)}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function Vazio({ conferidos, filtrado }: { conferidos: boolean; filtrado: boolean }) {
  return (
    <View testID="pc-vazio" style={{ paddingVertical: 28, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: C.line, gap: 6 }}>
      <Text style={tx(15, C.ink, "700")}>
        {conferidos ? "Nada conferido ainda." : filtrado ? "Nada deste tipo para conferir." : "Tudo em dia. Nada para conferir."}
      </Text>
      <Text style={tx(14, C.ink2, "400", { lineHeight: 21, maxWidth: 620 })}>
        {conferidos
          ? "Quando alguém marcar uma pendência como conferida, ela aparece aqui com quem marcou e quando."
          : "Quando o computador do caixa vende sem internet e alguma venda chega com algo diferente (estoque negativo, limite do crediário, pagamento), ela aparece aqui."}
      </Text>
    </View>
  );
}

export function TelaParaConferir() {
  useCfgBase();
  // Compacto pela largura REAL da área (no desktop o menu lateral come 240 px).
  const { width } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const compacto = (largura ?? (width <= 768 ? width : width - 240)) < 700;
  const token = useAuthStore((s: any) => s.token);
  const company = useAuthStore((s: any) => s.company);
  const disponiveis = useAuthStore((s: any) => s.availableCompanies);
  const consolidado = !!useAuthStore((s: any) => s.consolidatedView);
  const lojas = useMemo(() => lojasDaTela(consolidado, company, disponiveis), [consolidado, company, disponiveis]);

  const [aba, setAba] = useState<Aba>("todos");
  const [lojaId, setLojaId] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [vendaAberta, setVendaAberta] = useState<ItemDaTela | null>(null);

  const situacao = aba === "conferidos" ? "conferida" : "aberta";
  const lojasDoFiltro = lojaId ? lojas.filter((l) => l.id === lojaId) : lojas;
  const abertas = useListasParaConferir(lojasDoFiltro, "aberta", deviceId, !!token);
  const conferidas = useListasParaConferir(lojasDoFiltro, "conferida", deviceId, !!token && situacao === "conferida");
  const listas = situacao === "conferida" ? conferidas : abertas;

  const carregando = listas.length > 0 && listas.every((l) => l.estado === "carregando");
  const comErro = listas.filter((l) => l.estado === "erro");
  const totalAbertas = abertas.reduce((n, l) => n + (Number(l.dados.abertas) || 0), 0);
  const contagem = useMemo(() => {
    const soma: Record<string, number> = {};
    for (const l of abertas) for (const [t, n] of Object.entries(l.dados.contagem || {})) soma[t] = (soma[t] || 0) + (Number(n) || 0);
    return contagemPorAba(soma);
  }, [abertas]);
  const aparelhos = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of abertas) for (const a of l.dados.aparelhos || []) m.set(a.device_id, (lojasDoFiltro.length > 1 ? l.loja.nome + " · " : "") + a.nome);
    return [...m.entries()].map(([id, nome]) => ({ id, nome }));
  }, [abertas, lojasDoFiltro.length]);
  const algumPodeConferir = abertas.some((l) => l.dados.pode_conferir);
  const cortada = listas.some((l) => l.dados.proximo);

  const itens: ItemDaTela[] = useMemo(() => {
    const todos: ItemDaTela[] = [];
    for (const l of listas) for (const item of l.dados.itens) todos.push({ item, loja: l.loja, podeConferir: !!l.dados.pode_conferir });
    todos.sort((a, b) => String(b.item.recebido_em || "").localeCompare(String(a.item.recebido_em || "")));
    return todos.filter((d) => itemNaAba(d.item, aba));
  }, [listas, aba]);

  const mostrarLoja = consolidado && lojas.length > 1;

  return (
    <ScrollView testID="para-conferir" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1 }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
      <View onLayout={(e: any) => { const w = Math.round(e?.nativeEvent?.layout?.width || 0); if (w > 0 && w !== largura) setLargura(w); }} style={{ flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: compacto ? 16 : 32, paddingTop: compacto ? 22 : 32, paddingBottom: 48 }}>
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot({ left: "-10%", top: -120, width: 900, height: 620 })} />
            <View style={estiloSpot({ left: "60%", top: 420, width: 640, height: 520, opacity: 0.55 })} />
          </View>
        ) : null}

        <Meta style={{ marginBottom: 10 }}>Vendas sem internet</Meta>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <TituloCfg tamanho={compacto ? 34 : 46} testID="pc-titulo">Para conferir</TituloCfg>
          {!carregando && situacao === "aberta" ? (
            <Chip aviso={totalAbertas > 0} texto={totalAbertas === 1 ? "1 aberto" : totalAbertas + " abertos"} testID="pc-chip-abertos" />
          ) : null}
        </View>
        <Text style={tx(15.5, C.ink2, "400", { lineHeight: 23, marginTop: 12, maxWidth: 720 })}>
          Nada é recusado, só conferido. As vendas feitas sem internet já estão gravadas; aqui fica o que chegou diferente do esperado e precisa de alguém olhar.
        </Text>

        <View style={[superficie("glass", 22), { marginTop: 22, padding: compacto ? 12 : 18 }]}>
          {(lojas.length > 1 || aparelhos.length > 1) ? (
            <View style={{ gap: 8, marginBottom: 12 }}>
              {lojas.length > 1 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Loja" style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }} testID="pc-filtro-loja">
                  <PilulaEscolha ligada={!lojaId} onPress={() => { setLojaId(null); setDeviceId(null); }}>Todas as lojas</PilulaEscolha>
                  {lojas.map((l) => <PilulaEscolha key={l.id} ligada={lojaId === l.id} onPress={() => { setLojaId(l.id); setDeviceId(null); }} testID={"pc-loja-" + l.id}>{l.nome}</PilulaEscolha>)}
                </View>
              ) : null}
              {aparelhos.length > 1 || deviceId ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Aparelho" style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }} testID="pc-filtro-aparelho">
                  <PilulaEscolha ligada={!deviceId} onPress={() => setDeviceId(null)}>Todos os aparelhos</PilulaEscolha>
                  {aparelhos.map((a) => <PilulaEscolha key={a.id} ligada={deviceId === a.id} onPress={() => setDeviceId(a.id)} testID={"pc-aparelho-" + a.id}>{a.nome}</PilulaEscolha>)}
                </View>
              ) : null}
            </View>
          ) : null}

          <Abas atual={aba} contagem={contagem} total={totalAbertas} aoEscolher={setAba} />

          {carregando ? (
            <View style={{ paddingVertical: 32, alignItems: "center", borderTopWidth: 1, borderTopColor: C.line }}><ActivityIndicator color={C.acc} /></View>
          ) : itens.length === 0 && comErro.length === 0 ? (
            <Vazio conferidos={situacao === "conferida"} filtrado={aba !== "todos"} />
          ) : (
            itens.map((d) => (
              <CartaoParaConferir key={d.loja.id + ":" + d.item.op_id} d={d} mostrarLoja={mostrarLoja} conferidos={situacao === "conferida"} compacto={compacto} aoVerVenda={setVendaAberta} />
            ))
          )}

          {comErro.map((l) => (
            <View key={"erro-" + l.loja.id} testID={"pc-falhou-" + l.loja.id} style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap", paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.line }}>
              <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 180 })}>
                {"Não deu para carregar " + (mostrarLoja ? "as pendências de " + l.loja.nome : "as pendências") + " agora."}
              </Text>
              <Botao onPress={l.tentarDeNovo} testID={"pc-tentar-" + l.loja.id}>Tentar de novo</Botao>
            </View>
          ))}

          {cortada ? (
            <Text style={tx(13, C.ink3, "400", { paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line })}>
              {"Mostrando as " + LIMITE_DA_LISTA + " mais recentes" + (mostrarLoja ? " de cada loja" : "") + ". Marque as conferidas para ver as próximas."}
            </Text>
          ) : null}
          {!carregando && situacao === "aberta" && itens.length > 0 && !algumPodeConferir ? (
            <Text testID="pc-quem-confere" style={tx(13, C.ink3, "400", { paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line })}>{QUEM_CONFERE}</Text>
          ) : null}
        </View>
      </View>

      <SaleDetailModal
        visible={!!vendaAberta}
        saleId={vendaAberta && vendaAberta.item.venda ? vendaAberta.item.venda.id : null}
        companyId={vendaAberta ? vendaAberta.loja.id : undefined}
        companyName={mostrarLoja && vendaAberta ? vendaAberta.loja.nome : undefined}
        onClose={() => setVendaAberta(null)}
      />
    </ScrollView>
  );
}
