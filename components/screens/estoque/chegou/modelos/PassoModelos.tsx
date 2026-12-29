// ============================================================
// AURA. — "Chegou mercadoria" · Passo 3 por modelo (28/12/2026)
//
// A nota já separada em modelos, com as cores e os tamanhos de cada um, para
// conferir, mudar o que for preciso e dizer o preço dos novos. Mockup
// aprovado pelo Caio em 28/12 (telas Main e Celular-*).
//
// Só desenha: a conferência mora no useConferenciaPorModelo e toda mudança é
// uma ação de editar(). No celular a lista e o modelo são duas telas; ao
// voltar, a lista fica onde estava.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, View } from "react-native";
import { diaMes, type ProdutoDaLoja } from "../chegouRegras";
import { TM } from "./textosModelos";
import { C, MARCA, MONO, WEB, t } from "./visualModelos";
import { Botao, Elo, FaixaDoFornecedor, Moldura, Traco } from "./pecas";
import { CartaoDoCelular, CartaoDoModelo, LinhaUnica, TelaDoModelo } from "./CartaoDoModelo";
import type { TipoDePainel } from "./PaineisDoModelo";
import { lugarDaEscolha } from "./PerguntaQual";
import {
  brl, limparQuantidade, NOTA_GRANDE, passaNoFiltro, quantidadeDoTexto, recolhidos, type Filtro,
} from "./vistaModelos";
import { podeJuntar } from "./editar";
import type { AcaoDoModelo, ConferenciaPorModelo, ErroNoModelo, Modelo } from "./tipos";
import { ConviteDoMinimo } from "../../repor/ConviteDoMinimo";

type Props = {
  /** A loja da entrada, para o convite de avisos. */
  companyId?: string | null;
  conf: ConferenciaPorModelo | null;
  /** As cores e os tamanhos da loja não vieram. */
  falhou: boolean;
  aoTentar: () => void;
  estreito: boolean;
  semCusto: boolean;
  comLote: boolean;
  nota: { numero: string; emitidaEm: string | null };
  fornecedor: string;
  /** A nota tem CNPJ: a Aura guarda o jeito do fornecedor. */
  guardaOJeito: boolean;
  produtos: ProdutoDaLoja[];
  erros: ErroNoModelo[];
  aoMudar: (a: AcaoDoModelo) => void;
  /** Acima do resumo (a frase do que voltou com problema). */
  topo?: ReactNode;
  /** Depois da lista (lojas do grupo, custo médio). */
  fim?: ReactNode;
  oculto?: boolean;
};

const NENHUM: ErroNoModelo[] = [];
function mostrarNaTela(testID: string) {
  if (!WEB || typeof document === "undefined") return;
  const el = Array.from(document.querySelectorAll("[data-testid]")).find((x) => x.getAttribute("data-testid") === testID);
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
}
const unicoOuNao = (m: Modelo) => m.tipo === "unico";

export function PassoModelos(p: Props) {
  if (!p.conf) {
    return (
      <View style={{ flex: 1, minHeight: 220, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, display: p.oculto ? "none" : "flex" }} testID="modelos-esperando">
        {p.falhou ? (
          <>
            <Text accessibilityRole="alert" style={t(13.5, C.ink, "600", { textAlign: "center", lineHeight: 20 })}>{TM.gradeNaoVeio}</Text>
            <Botao texto={TM.tentarDeNovo} ao={p.aoTentar} altura={44} tipo="suave" testID="modelos-tentar" />
          </>
        ) : <ActivityIndicator size="small" color={C.violet3} accessibilityLabel={TM.lendo} />}
      </View>
    );
  }
  return <Conferindo {...p} conf={p.conf} />;
}

function Conferindo({
  companyId, conf, estreito, semCusto, comLote, nota, fornecedor, guardaOJeito, produtos, erros, aoMudar, topo, fim, oculto,
}: Props & { conf: ConferenciaPorModelo }) {
  const [filtro, setFiltro] = useState<Filtro>("tudo");
  const [guardados, setGuardados] = useState<Set<string>>(() => recolhidos(conf.modelos.filter((m) => !unicoOuNao(m))));
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() => {
    const primeiro = conf.modelos.find((m) => !unicoOuNao(m) && m.situacao === "pergunta") || conf.modelos.find((m) => !unicoOuNao(m));
    return primeiro ? { [primeiro.id]: true } : {};
  });
  const [foco, setFoco] = useState<string | null>(null);
  const [painel, setPainel] = useState<{ id: string; qual: TipoDePainel } | null>(null);
  const rolagem = useRef<any>(null);
  const altura = useRef(0);

  const { modelos, resumo: r, semAgrupar } = conf;
  const porId = useMemo(() => new Map(produtos.map((x) => [x.id, x])), [produtos]);
  const filhos = useMemo(() => new Set(modelos.map((m) => m.separado && m.separado.filhoId).filter(Boolean) as string[]), [modelos]);
  const errosDe = useMemo(() => {
    const out = new Map<string, ErroNoModelo[]>();
    for (const e of erros) out.set(e.modeloId, (out.get(e.modeloId) || []).concat(e));
    return out;
  }, [erros]);

  const abrir = useCallback((id: string) => setAbertos((a) => ({ ...a, [id]: !a[id] })), []);
  const focar = useCallback((id: string) => { setPainel(null); setFoco(id); }, []);
  // "Ver todas", "Outra cor ou tamanho" e "Chegou mais de um" abrem a grade do modelo.
  const escolher = useCallback((id: string) => {
    setPainel(null);
    setAbertos((a) => (a[id] ? a : { ...a, [id]: true }));
    if (estreito) setFoco(id);
    setTimeout(() => mostrarNaTela(lugarDaEscolha(id)), 60);
  }, [estreito]);
  const mostrarPainel = useCallback((id: string, qual: TipoDePainel | null) => setPainel(qual ? { id, qual } : null), []);

  // O servidor recusou: abre e mostra o primeiro com problema.
  useEffect(() => {
    if (!erros.length) return;
    const ids = erros.map((e) => e.modeloId);
    setFiltro("tudo");
    setFoco(null);
    setGuardados((g) => (ids.some((id) => g.has(id)) ? new Set(Array.from(g).filter((id) => !ids.includes(id))) : g));
    setAbertos((a) => ({ ...a, ...Object.fromEntries(ids.map((id) => [id, true])) }));
    const h = setTimeout(() => mostrarNaTela("modelo-" + ids[0]), 60);
    return () => clearTimeout(h);
    // Só quando chega uma recusa nova, não a cada erro resolvido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [erros.length > 0]);

  const emFoco = estreito && foco ? modelos.find((m) => m.id === foco) || null : null;
  const temFoco = !!emFoco;
  useEffect(() => {
    if (!temFoco && estreito && rolagem.current && rolagem.current.scrollTo) rolagem.current.scrollTo({ y: altura.current, animated: false });
  }, [temFoco, estreito]);

  const visiveis = modelos.filter((m) => passaNoFiltro(m, filtro));
  const deGrade = visiveis.filter((m) => !unicoOuNao(m));
  const escondidos = filtro === "tudo" ? deGrade.filter((m) => guardados.has(m.id) && m.situacao === "pronto") : [];
  const lista = escondidos.length ? deGrade.filter((m) => !escondidos.includes(m)) : deGrade;
  const unicos = visiveis.filter(unicoOuNao);
  const temAgrupavel = semAgrupar || modelos.some((m) => m.tipo === "novo");
  const temNovo = modelos.some((m) => m.tipo === "novo" || (m.tipo === "unico" && !m.produtoId));

  const doCorpo = (m: Modelo) => {
    const qual = painel && painel.id === m.id ? painel.qual : null;
    return {
      m, estreito, semCusto, comLote, semAgrupar, fornecedor, ehFilho: filhos.has(m.id), erros: errosDe.get(m.id) || NENHUM, painel: qual,
      outros: qual === "juntar" ? modelos.filter((x) => !x.foraDaEntrada && !x.naoAgrupado && !filhos.has(x.id) && podeJuntar(m, x)) : null,
      produtos: qual === "ligar" ? produtos : null,
      produto: (m.produtoId && porId.get(m.produtoId)) || null,
      aoMudar, aoPainel: mostrarPainel, aoEscolher: escolher,
    };
  };

  return (
    <View {...MARCA} style={{ flex: 1, minHeight: 0, display: oculto ? "none" : "flex" }} testID="modelos">
      {emFoco ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 18 }} keyboardShouldPersistTaps="handled">
          <TelaDoModelo {...doCorpo(emFoco)} voltarPara={TM.notaN(nota.numero)} aoVoltar={() => { setPainel(null); setFoco(null); }} />
        </ScrollView>
      ) : null}
      <ScrollView
        ref={rolagem}
        style={{ flex: 1, display: emFoco ? "none" : "flex" }}
        onScroll={(e: any) => { if (!emFoco) altura.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={(estreito ? { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 18, gap: 12 } : { paddingVertical: 20, paddingHorizontal: 24, gap: 14 }) as any}
      >
        {topo}
        <Resumo conf={conf} estreito={estreito} semCusto={semCusto} nota={nota} fornecedor={guardaOJeito ? fornecedor : null} nomeNaNota={fornecedor} />
        <Barra
          estreito={estreito} filtro={filtro} aoFiltrar={setFiltro} total={modelos.length} falta={r.faltaDecidir} prontos={r.prontos}
          comMargem={!semCusto && temNovo} comFiltro={!estreito || modelos.length > NOTA_GRANDE} aoMudar={aoMudar}
        />

        <ConviteDoMinimo companyId={companyId} visivel={modelos.some((m) => !m.foraDaEntrada && (Number(m.minimo) > 0 || m.celulas.some((c) => Number(c.minimo) > 0)))} />

        {lista.map((m) => estreito
          ? <CartaoDoCelular key={m.id} m={m} semAgrupar={semAgrupar} erros={errosDe.get(m.id) || NENHUM} aoMudar={aoMudar} aoEscolher={escolher} aoAbrir={focar} />
          : <CartaoDoModelo key={m.id} {...doCorpo(m)} aberto={!!abertos[m.id]} aoAbrir={abrir} />)}
        {escondidos.length ? (
          <Botao texto="" ao={() => setGuardados(new Set())} altura={44} testID="modelos-mostrar-outros" estilo={{ alignSelf: "center", borderWidth: 0, flexDirection: "row", gap: 6 }}>
            <Text style={t(13, C.violet3, "600")}>{TM.outrosModelos(escondidos.length)}</Text>
            <Traco nome="chevron_down" tam={14} cor={C.violet3} grosso={2.2} />
          </Botao>
        ) : null}

        {unicos.length ? (
          <View style={{ gap: estreito ? 12 : 8, marginTop: 4 }}>
            <View style={estreito ? { gap: 2 } : { flexDirection: "row", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={t(14, C.ink, "700")}>{TM.unicosTitulo}</Text>
              <Text style={t(12.5, C.ink3)}>{TM.unicosApoio}</Text>
            </View>
            {unicos.map((m) => {
              const qual = painel && painel.id === m.id ? painel.qual : null;
              return (
                <LinhaUnica
                  key={m.id} m={m} estreito={estreito} semCusto={semCusto} comLote={comLote} semAgrupar={semAgrupar} erros={errosDe.get(m.id) || NENHUM}
                  painel={qual} produtos={qual === "ligar" ? produtos : null} produto={(m.produtoId && porId.get(m.produtoId)) || null}
                  aoMudar={aoMudar} aoPainel={mostrarPainel} aoEscolher={escolher}
                />
              );
            })}
          </View>
        ) : null}
        {!lista.length && !unicos.length && !escondidos.length ? (
          <Text style={t(13, C.ink3, "400", { textAlign: "center", paddingVertical: 18 })} testID="modelos-filtro-vazio">{TM.filtroVazio}</Text>
        ) : null}

        {temAgrupavel ? (
          <View style={{ flexDirection: estreito ? "column" : "row", alignItems: "center", justifyContent: "center", gap: estreito ? 2 : 8, flexWrap: estreito ? "nowrap" : "wrap", paddingTop: 4 }}>
            <Text style={t(12.5, C.ink3, "400", { textAlign: "center" })}>{semAgrupar ? TM.geralSolto : TM.geral}</Text>
            <Elo texto={semAgrupar ? TM.agruparDeNovo : TM.naoAgruparNada} ao={() => aoMudar({ tipo: semAgrupar ? "agruparTudo" : "naoAgruparNada" })} altura={estreito ? 44 : 36} tam={estreito ? 13 : 12.5} testID="modelos-agrupar-tudo" />
          </View>
        ) : null}
        {fim}
      </ScrollView>
    </View>
  );
}

// ── Resumo ───────────────────────────────────────────────────
function Resumo({ conf, estreito, semCusto, nota, fornecedor, nomeNaNota }: {
  conf: ConferenciaPorModelo; estreito: boolean; semCusto: boolean; nota: Props["nota"]; fornecedor: string | null; nomeNaNota: string;
}) {
  const r = conf.resumo;
  const agrupou = r.modelos > 0;
  const titulo = conf.semAgrupar ? TM.resumoSemAgrupar(r.itens) : agrupou ? TM.resumoTitulo(r.itens, r.itensAgrupados, r.modelos) : TM.resumoSemModelos(r.itens);
  const tiles: Array<{ rot: string; val: string; alerta?: boolean }> = [
    { rot: TM.tileItens, val: String(r.itens) },
    { rot: TM.tileModelos, val: String(r.modelos) },
    { rot: TM.tileSemCor, val: String(r.semCorETamanho) },
    { rot: TM.tileFalta, val: String(r.faltaDecidir), alerta: r.faltaDecidir > 0 },
  ];
  if (r.itensFora) tiles.push({ rot: TM.tileFora, val: String(r.itensFora) });
  if (!semCusto) tiles.push({ rot: TM.tileTotal, val: "R$ " + brl(r.totalQueEntra) });
  const bate = semCusto || r.itensQueNaoEntram ? null : r.bate ? TM.totalBate(brl(r.totalDaNota)) : r.mudouQuantidadeOuCusto ? TM.totalMudou(brl(r.total), brl(r.totalDaNota)) : TM.totalNaoBate(brl(r.total), brl(r.totalDaNota));
  const quando = [TM.notaN(nota.numero), nota.emitidaEm ? diaMes(nota.emitidaEm) : null, nomeNaNota || null].filter(Boolean).join(" · ");
  return (
    <View
      testID="modelos-resumo"
      style={[
        { borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.card, padding: estreito ? 14 : 16, gap: estreito ? 10 : 12 },
        estreito && WEB ? ({ backgroundImage: C.brilho } as any) : null,
      ]}
    >
      <View style={estreito ? { gap: 10 } : { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <View style={estreito ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 380, minWidth: 0, gap: 3 }}>
          <Text style={t(estreito ? 15 : 16, C.ink, "700", estreito ? { lineHeight: 21 } : { letterSpacing: -0.2 })}>{titulo}</Text>
          {estreito ? null : <Text style={t(13, C.ink2, "400", { lineHeight: 19 })}>{agrupou ? TM.resumoApoio : TM.resumoApoioSemModelos}</Text>}
        </View>
        <Text style={[t(estreito ? 11.5 : 12, C.ink3), MONO]}>{quando}</Text>
      </View>
      <View style={{ display: "grid", gridTemplateColumns: estreito ? "repeat(3, minmax(0, 1fr))" : "repeat(auto-fit, minmax(min(130px, 100%), 1fr))", gap: estreito ? 6 : 8 } as any}>
        {tiles.map((x) => (
          <View key={x.rot} style={{ minWidth: 0, paddingVertical: estreito ? 8 : 10, paddingHorizontal: estreito ? 10 : 12, borderRadius: estreito ? 10 : 11, backgroundColor: x.alerta ? C.amberD : C.bg4, gap: estreito ? 1 : 2 }}>
            <Text style={t(11, C.ink3, "600")} numberOfLines={estreito ? 2 : 1}>{x.rot}</Text>
            <Text style={t(estreito ? 14.5 : 17, x.alerta ? C.amberT : C.ink, "800")} numberOfLines={1}>{x.val}</Text>
          </View>
        ))}
      </View>
      {bate && !(estreito && r.bate) ? <Text style={t(12.5, r.bate ? C.greenT : C.amberT, "600", { lineHeight: 18 })} testID="modelos-bate">{bate}</Text> : null}
      {r.itensEsperando ? <Text style={t(12.5, C.amberT, "600", { lineHeight: 18 })} testID="modelos-esperam">{TM.esperando(r.itensEsperando)}</Text> : null}
      {fornecedor ? (
        estreito ? <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{TM.aprende(fornecedor)}</Text> : <FaixaDoFornecedor texto={TM.aprende(fornecedor)} />
      ) : null}
    </View>
  );
}

// ── Filtro, margem e mínimo ──────────────────────────────────
function Barra({ estreito, filtro, aoFiltrar, total, falta, prontos, comMargem, comFiltro, aoMudar }: {
  estreito: boolean; filtro: Filtro; aoFiltrar: (f: Filtro) => void; total: number; falta: number; prontos: number;
  comMargem: boolean; comFiltro: boolean; aoMudar: (a: AcaoDoModelo) => void;
}) {
  const [margem, setMargem] = useState("");
  const [minimo, setMinimo] = useState("");
  const aplicarMargem = () => { const v = Number(margem); if (v > 0) aoMudar({ tipo: "aplicarMargem", margem: v }); };
  const aplicarMinimo = () => { if (minimo.trim()) aoMudar({ tipo: "minimoParaTodos", minimo: quantidadeDoTexto(minimo) || null }); };
  const h = estreito ? 44 : 40;
  const campo = (largura: number): any => [MONO, { width: largura, borderWidth: 0, backgroundColor: "transparent", color: C.ink, fontSize: estreito ? 15 : 14, textAlign: "right", paddingVertical: 0 }];
  const linha = (titulo: string, apoio: string, filho: ReactNode, direita: boolean) => (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, flexWrap: estreito && !direita ? "nowrap" : "wrap" }}>
      <View style={{ gap: 1, ...(estreito || direita ? { flexGrow: 1, flexShrink: 1, flexBasis: direita ? 150 : 0, minWidth: 0 } : {}) }}>
        <Text style={t(estreito && !direita ? 13 : 12.5, C.ink, "700", { textAlign: estreito && !direita ? "left" : "right" })}>{titulo}</Text>
        <Text style={t(estreito && !direita ? 12 : 11.5, C.ink3, "400", { textAlign: estreito && !direita ? "left" : "right" })}>{apoio}</Text>
      </View>
      {filho}
    </View>
  );
  const numeros: Record<Filtro, number> = { tudo: total, falta, prontos };
  return (
    <>
      {comFiltro || (comMargem && !estreito) ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          {comFiltro ? (
            <View {...({ role: "group" } as any)} accessibilityLabel={TM.mostrar} style={{ flexDirection: "row", gap: 4, padding: 3, borderRadius: 12, backgroundColor: C.bg4 }}>
              {(["tudo", "falta", "prontos"] as Filtro[]).map((f) => (
                <Botao
                  key={f} ao={() => aoFiltrar(f)} altura={estreito ? 44 : 34} testID={"modelos-filtro-" + f} ligado={filtro === f}
                  estilo={{ borderWidth: 0, borderRadius: 9, paddingHorizontal: 12, backgroundColor: filtro === f ? C.bg3 : "transparent", ...(filtro === f && WEB ? { boxShadow: "0 1px 3px rgba(40,20,90,.16)" } : {}) }}
                >
                  <Text style={t(12.5, filtro === f ? C.ink : C.ink3, "700")}>{TM.filtros[f] + " " + numeros[f]}</Text>
                </Botao>
              ))}
            </View>
          ) : <View />}
          {comMargem && !estreito ? linha(TM.margemTitulo, TM.margemApoio, caixaDaMargem(), false) : null}
        </View>
      ) : null}
      {comMargem && estreito ? linha(TM.margemTitulo, TM.margemApoio, caixaDaMargem(), false) : null}
      {linha(TM.minimoTitulo, TM.minimoApoio, (
        <>
          <Moldura estilo={{ height: h, gap: 4 }}>
            <TextInput
              value={minimo} onChangeText={(x) => setMinimo(limparQuantidade(x))} onSubmitEditing={aplicarMinimo} inputMode={"numeric" as any} placeholder="0" placeholderTextColor={C.ink3}
              accessibilityLabel={TM.minimoCampo} testID="modelos-minimo" style={campo(40)}
            />
            <Text style={t(13, C.ink3)}>{TM.pecas}</Text>
          </Moldura>
          <Botao texto={TM.aplicarATodos} ao={aplicarMinimo} altura={h} tipo="suave" testID="modelos-minimo-aplicar" />
        </>
      ), true)}
    </>
  );

  function caixaDaMargem() {
    return (
      <>
        <Moldura estilo={{ height: h, gap: 4, borderRadius: estreito ? 11 : 10 }}>
          <TextInput
            value={margem} onChangeText={(x) => setMargem(x.replace(/\D/g, "").slice(0, 3))} onSubmitEditing={aplicarMargem} inputMode={"numeric" as any} placeholder="0" placeholderTextColor={C.ink3}
            accessibilityLabel={TM.margemCampo} testID="modelos-margem" style={campo(estreito ? 40 : 44)}
          />
          <Text style={t(13, C.ink3)}>%</Text>
        </Moldura>
        <Botao texto={TM.aplicar} ao={aplicarMargem} altura={h} tipo="suave" estilo={{ borderRadius: estreito ? 11 : 10 }} testID="modelos-margem-aplicar" />
      </>
    );
  }
}
