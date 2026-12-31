// ============================================================
// AURA. — Nota de material de construção: conferir e dar entrada (28/12/2026)
//
// Só com matcon_enabled, no lugar da tabela do DanfeImportModal. Passo 3
// (Conferir) e passo 4 (Pronto) do mockup aprovado: Matcon e Celular-Matcon.
// Multi-CNPJ: tudo aqui é da loja recebida em `companyId`.
// ============================================================
import { conflitosDeCodigo, TEXTOS_CODIGO } from "@/utils/codigoInterno";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { matconApi } from "@/services/matconApi";
import { suppliersApi } from "@/services/suppliersApi";
import { estoqueEntradasApi } from "@/services/estoqueEntradasApi";
import { usaLote } from "@/utils/matconLots";
import { frasesDosPedidos, montarEntradaDaNota, registrarEntradaDaNota } from "@/utils/matconPurchaseReceipt";
import type { NotaLida } from "../chegou/lerNota";
import { AvisoDoCustoReal } from "../chegou/AvisoDoCustoReal";
import { fornecedorPeloCnpj, type FornecedorDaLista } from "../chegou/chegouRegras";
import { TM } from "../chegou/modelos/textosModelos";
import { Botao, Recado, Traco } from "../chegou/modelos/pecas";
import { C, MARCA, MONO, SERIFA, WEB, t, useEstiloDosModelos } from "../chegou/modelos/visualModelos";
import { brl, limparQuantidade, quantidadeDoTexto } from "../chegou/modelos/vistaModelos";
import { fmtQty } from "@/utils/matconUnits";
import { CampoVivo } from "./CompraEVenda";
import { CartaoDaNota, EscolhaDeCategoria } from "./CartaoDaNota";
import {
  acharNaLoja, gravarNota, montarLinha, oQueEntrou, precoPelaMargem, produtosDoCatalogo, resumirNota, seraAchado,
  type EdicaoDaLinha, type LinhaMatcon, type ProdutoMatcon, type ResultadoDaNota,
} from "./notaMatcon";
import { TC } from "./textosConversao";

type Props = {
  companyId: string;
  lojaNome?: string | null;
  nota: NotaLida;
  matcon: { matcon_enabled?: boolean; matcon_lots_enabled?: boolean };
  categorias: string[];
  onClose: () => void;
  onSuccess: () => void;
};

const lista = (dados: any): any[] => {
  const arr = dados && (dados.products || dados.rows || dados);
  return Array.isArray(arr) ? arr : [];
};
const SEM_PRODUTOS: ProdutoMatcon[] = [];

// Mesma régua do ChegouMercadoriaModal: a largura da janela.
function useEstreito(): boolean {
  const ler = () => (WEB && typeof window !== "undefined" ? window.innerWidth < 640 : true);
  const [e, setE] = useState(ler);
  useEffect(() => {
    if (!WEB || typeof window === "undefined") return;
    const h = () => setE(ler());
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return e;
}

export function EntradaMatcon({ companyId, lojaNome, nota, matcon, categorias, onClose, onSuccess }: Props) {
  useEstiloDosModelos();
  const estreito = useEstreito();
  const [edicoes, setEdicoes] = useState<Record<number, EdicaoDaLinha>>({});
  const [margem, setMargem] = useState(0);
  const [recadoDaMargem, setRecadoDaMargem] = useState("");
  const [gravando, setGravando] = useState<number | null>(null);
  const [pronto, setPronto] = useState<ResultadoDaNota | null>(null);
  const [perguntaSair, setPerguntaSair] = useState(false);

  // ── Produtos da loja e códigos do fornecedor ──
  const catalogo = useQuery({
    queryKey: ["danfe-import-catalogo", companyId],
    queryFn: () => companiesApi.products(companyId),
    enabled: !!companyId,
    // O estoque desta lista é somado com o da nota: nunca de uma nota atrás.
    staleTime: 0,
  });
  const fornecedores = useQuery({
    queryKey: ["suppliers", companyId],
    queryFn: () => suppliersApi.list(companyId),
    enabled: !!companyId,
    staleTime: 60_000,
  });
  const daLista = (fornecedores.data as any)?.suppliers;
  const fornecedor = Array.isArray(daLista) ? fornecedorPeloCnpj(daLista as FornecedorDaLista[], nota.emitente.cnpj) : null;
  const fornecedorId = fornecedor ? fornecedor.id : null;
  const codigosLidos = useQuery({
    queryKey: ["supplier-codes", companyId, fornecedorId],
    queryFn: () => estoqueEntradasApi.codigosDoFornecedor(companyId, fornecedorId!),
    enabled: !!companyId && !!fornecedorId,
    staleTime: 60_000,
    retry: false,
  });
  const codigos = fornecedorId ? ((codigosLidos.data as any)?.map as Record<string, string>) || null : null;

  const temCatalogo = catalogo.data !== undefined;
  const produtos = useMemo(() => (temCatalogo ? produtosDoCatalogo(lista(catalogo.data)) : SEM_PRODUTOS), [temCatalogo, catalogo.data]);
  const achados = useMemo(() => acharNaLoja(nota.itens, produtos, codigos), [nota, produtos, codigos]);

  // Só refaz a linha que mudou: nota de 200 itens continua leve ao digitar.
  const guardadas = useRef(new Map<number, { e: EdicaoDaLinha | undefined; p: ProdutoMatcon | undefined; l: LinhaMatcon }>());
  const linhas = useMemo(() => nota.itens.map((item) => {
    const e = edicoes[item.n], p = achados[item.n];
    const antes = guardadas.current.get(item.n);
    if (antes && antes.e === e && antes.p === p && antes.l.item === item) return antes.l;
    const l = montarLinha(item, p || null, e);
    guardadas.current.set(item.n, { e, p, l });
    return l;
  }), [nota, achados, edicoes]);
  const mudar = useCallback((n: number, e: EdicaoDaLinha) => {
    setEdicoes((antes) => ({ ...antes, [n]: { ...antes[n], ...e } }));
  }, []);

  const r = resumirNota(linhas);
  // 30/12/2026: código interno do produto novo repetido (na nota ou na loja).
  const daLoja = useMemo(() => lista(catalogo.data).map((p: any) => ({ name: String(p.name || ""), code: p.sku || null })), [catalogo.data]);
  const codigosRepetidos = useMemo(() => conflitosDeCodigo(
    linhas.filter((l) => l.situacao !== "fora" && !l.produto).map((l) => ({ id: String(l.n), codigo: l.codigo, nome: l.nome.trim() || l.item.descricao })),
    daLoja,
  ), [linhas, daLoja]);
  const falta = r.respostas + r.precos;
  const novos = linhas.filter((l) => l.situacao !== "fora" && !l.produto);
  const convertidas = linhas.filter((l) => l.situacao !== "fora" && l.conv.modo === "convertida" && l.conv.fator);
  const promete = convertidas.every((l) => seraAchado(l, !!fornecedorId));
  // Mudou quantidade ou valor: a pessoa vê as duas somas.
  const totalMudou = linhas.some((l) => l.situacao !== "fora" && l.totalDaNota === null && l.item.total > 0) && r.entram === r.itens && Math.abs(r.total - r.totalDaNota) >= 0.01;
  // Com os códigos do fornecedor ainda chegando, um produto da loja parece novo.
  const procurando = !temCatalogo || fornecedores.isLoading === true || codigosLidos.isLoading === true;
  const pode = !procurando && gravando === null && !falta && r.entram > 0 && codigosRepetidos.size === 0;

  function aplicarMargem() {
    if (!(margem > 0)) return;
    let n = 0;
    const novas: Record<number, EdicaoDaLinha> = { ...edicoes };
    linhas.forEach((l) => {
      const preco = precoPelaMargem(l, margem);
      if (preco) { novas[l.n] = { ...novas[l.n], preco }; n++; }
    });
    if (n) setEdicoes(novas);
    setRecadoDaMargem(TM.markupNosSemPreco(n, fmtQty(margem)));
  }

  function aplicarCategoria(categoria: string) {
    setEdicoes((antes) => {
      const novas = { ...antes };
      novos.forEach((l) => { novas[l.n] = { ...novas[l.n], categoria }; });
      return novas;
    });
  }

  async function darEntrada() {
    if (!pode) return;
    setGravando(0);
    // O estoque de agora, e não o de quando a tela abriu.
    let certas = linhas;
    try {
      const frescos = produtosDoCatalogo(lista(await companiesApi.products(companyId)));
      const porId = new Map(frescos.map((p) => [p.id, p] as const));
      if (frescos.length) certas = linhas.map((l) => (l.produto && porId.has(l.produto.id) ? { ...l, produto: { ...l.produto, stock: porId.get(l.produto.id)!.stock } } : l));
    } catch { /* segue com o que a tela já tinha */ }
    const res = await gravarNota(certas, {
      criar: (corpo) => companiesApi.createProduct(companyId, corpo),
      mudar: (id, corpo) => companiesApi.updateProduct(companyId, id, corpo),
      lote: (id, corpo) => matconApi.createLot(companyId, id, corpo),
      registrar: (entradas) => registrarEntradaDaNota(companyId, montarEntradaDaNota({
        supplier_name: nota.emitente.nome || null, supplier_cnpj: nota.emitente.cnpj, supplier_phone: nota.emitente.telefone, invoice_number: nota.numero || null,
      }, entradas)),
      ligar: fornecedorId ? (itens) => suppliersApi.linkItems(companyId, fornecedorId, itens, false) : null,
    }, { comLote: (u) => usaLote(matcon, u), numero: nota.numero || null, aoAndar: setGravando });
    setGravando(null);
    setPronto(res);
  }

  const pedirFechar = useCallback(() => {
    if (gravando !== null) return;
    if (pronto) { onSuccess(); return; }
    if (Object.keys(edicoes).length) { setPerguntaSair(true); return; }
    onClose();
  }, [edicoes, gravando, onClose, onSuccess, pronto]);

  // ── Tela ──
  const lado = estreito ? 16 : 20;
  const painel: any = WEB ? {
    backgroundColor: estreito ? C.bg2 : C.vidro, backgroundImage: C.brilho, border: estreito ? "0" : "1px solid " + C.line2, boxShadow: C.sombra, backdropFilter: "blur(18px)",
  } : { backgroundColor: C.bg3 };
  const faixa = TC.faixa(pronto ? 4 : 3, nota.emitente.nome, nota.numero);

  return (
    <View
      {...MARCA} testID="matcon-entrada"
      style={{ position: (Platform.OS === "web" ? "fixed" : "absolute") as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, alignItems: "center", justifyContent: "center", padding: estreito ? 0 : 20, backgroundColor: C.overlay }}
    >
      <Pressable onPress={pedirFechar} accessibilityLabel={TC.fechar} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View
        {...({ role: "dialog", "aria-modal": true } as any)} accessibilityLabel={TC.titulo}
        style={[{ width: "100%", maxWidth: 920, maxHeight: estreito ? "100%" : "94%", borderRadius: estreito ? 0 : 22, overflow: "hidden" }, estreito ? { height: "100%" } : null, painel] as any}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: estreito ? 14 : 18, paddingBottom: estreito ? 10 : 12, paddingHorizontal: lado }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={[t(27, C.ink, "400", { lineHeight: 31, letterSpacing: -0.27 }), SERIFA]}>{TC.titulo}<Text style={{ color: C.violet3 }}>.</Text></Text>
            <Text style={t(12, C.ink3)} numberOfLines={1}>{lojaNome ? TC.subtitulo(lojaNome) : TC.subtituloSemLoja}</Text>
          </View>
          <Pressable
            onPress={pedirFechar} accessibilityRole="button" accessibilityLabel={TC.fechar} testID="matcon-fechar"
            style={{ width: 44, height: 44, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }}
          >
            <Traco nome="x" tam={16} cor={C.ink2} grosso={2.2} />
          </Pressable>
        </View>
        <View style={{ paddingVertical: 9, paddingHorizontal: lado, backgroundColor: C.faixa, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.cel }}>
          <Text style={t(12.5, C.violet3, "700")} testID="matcon-faixa">{faixa}</Text>
        </View>

        <ScrollView
          key={pronto ? "pronto" : "conferir"} keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 1, flexShrink: 1, pointerEvents: gravando !== null ? "none" : "auto" } as any}
          contentContainerStyle={{ paddingVertical: estreito ? 14 : 18, paddingHorizontal: lado, gap: estreito ? 12 : 14 }}
        >
          {pronto ? (
            <Pronto r={pronto} aoFechar={onSuccess} />
          ) : (
            <>
              {catalogo.isError && !temCatalogo ? (
                <View style={{ gap: 8 }}>
                  <Recado texto={TC.semProdutos} testID="matcon-sem-produtos" />
                  <Botao texto={TC.tentarDeNovo} ao={() => { catalogo.refetch(); }} altura={44} estilo={{ alignSelf: "flex-start" }} />
                </View>
              ) : null}

              <View style={[{ borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.card, padding: 14, gap: 10 }, WEB ? { backgroundImage: C.brilho } : null] as any} testID="matcon-resumo">
                <Text style={t(15, C.ink, "700", { lineHeight: 21 })}>{TC.resumo(r.itens, r.conv)}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {([
                    [TC.tiles.itens, String(r.itens), false], [TC.tiles.conv, String(r.conv), false],
                    [TC.tiles.falta, String(falta), falta > 0], [TC.tiles.total, "R$ " + brl(r.total), false],
                  ] as Array<[string, string, boolean]>).map(([rotulo, valor, alerta]) => (
                    <View key={rotulo} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, gap: 1, backgroundColor: alerta ? C.amberD : C.bg4 }}>
                      <Text style={t(11, C.ink3, "600")}>{rotulo}</Text>
                      <Text style={t(14.5, alerta ? C.amberT : C.ink, "800")}>{valor}</Text>
                    </View>
                  ))}
                </View>
                {totalMudou ? <Text testID="matcon-total-mudou" style={t(12.5, C.amberT, "600", { lineHeight: 18 })}>{TM.totalMudou(brl(r.total), brl(r.totalDaNota))}</Text> : null}
                <AvisoDoCustoReal itens={nota.itens} semCusto={false} />
                <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{promete ? TC.apoio : TC.apoioSemPromessa}</Text>
              </View>

              {novos.length ? (
                <View style={{ borderRadius: 16, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card, padding: 14, gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200 }}>
                      <Text style={t(13.5, C.ink, "700")}>{TM.margemTitulo}</Text>
                      <Text style={t(12, C.ink3)}>{TM.margemApoio}</Text>
                    </View>
                    <CampoVivo
                      valor={margem ? fmtQty(margem) : ""} ao={(x) => setMargem(quantidadeDoTexto(x))} limpar={limparQuantidade} numerico placeholder="0"
                      rotulo={TM.margemCampo} estilo={[MONO, { width: 72, textAlign: "right" }]} testID="matcon-margem"
                    />
                    <Text style={t(13, C.ink2)}>%</Text>
                    <Botao texto={TM.aplicar} ao={aplicarMargem} altura={44} tipo="suave" testID="matcon-aplicar-margem" />
                  </View>
                  {recadoDaMargem ? <Text {...({ role: "status" } as any)} style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{recadoDaMargem}</Text> : null}
                  {categorias.length ? (
                    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                      <Text style={t(13.5, C.ink, "700", { flexGrow: 1, flexShrink: 1, flexBasis: 200 })}>{TC.categoriaDosNovos}</Text>
                      <EscolhaDeCategoria
                        valor={novos.every((l) => l.categoria === novos[0].categoria) ? novos[0].categoria : ""} categorias={categorias} vazio={TC.escolher}
                        ao={aplicarCategoria} rotulo={TC.categoriaDosNovos} testID="matcon-categoria-novos"
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              {linhas.map((l) => <CartaoDaNota key={l.n} l={l} mudar={mudar} categorias={categorias} comLote={usaLote(matcon, l.unidade)} codigoRepetido={codigosRepetidos.get(String(l.n)) || null} />)}
            </>
          )}
        </ScrollView>

        {pronto ? null : perguntaSair ? (
          <View testID="matcon-sair" style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, paddingVertical: 12, paddingHorizontal: lado, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.pe }}>
            <Text style={t(13, C.ink, "700", { flexGrow: 1, flexShrink: 1, flexBasis: 200, lineHeight: 18 })}>{TC.sairPergunta}</Text>
            <Botao texto={TC.sair} ao={onClose} altura={44} testID="matcon-sair-sim" />
            <Botao texto={TC.continuar} ao={() => setPerguntaSair(false)} altura={44} tipo="destaque" testID="matcon-sair-nao" />
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: estreito ? "nowrap" : "wrap", gap: estreito ? 10 : 12, paddingTop: estreito ? 10 : 12, paddingBottom: estreito ? 14 : 12, paddingHorizontal: lado, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.pe }}>
            <Text {...({ role: "status" } as any)} testID="matcon-falta" style={t(13, falta || codigosRepetidos.size ? C.amberT : C.ink2, "700", { flexGrow: 1, flexShrink: 1, flexBasis: estreito ? 0 : 200, minWidth: 0, lineHeight: 17 })}>
              {gravando !== null ? TC.gravando(gravando, r.entram)
                : procurando ? (catalogo.isError ? "" : TC.carregando)
                  : !r.entram ? TC.nadaEntra : falta ? TC.falta(r.respostas, r.precos) : codigosRepetidos.size ? TEXTOS_CODIGO.trava(codigosRepetidos.size) : TC.conferido}
            </Text>
            <Pressable
              onPress={darEntrada} accessibilityRole="button" accessibilityState={pode ? undefined : { disabled: true }} testID="danfe-importar"
              style={{ height: 48, paddingHorizontal: 20, borderRadius: 12, flexShrink: 0, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#059669", opacity: pode || gravando !== null ? 1 : 0.45 }}
            >
              {gravando !== null ? <ActivityIndicator size="small" color="#fff" /> : null}
              <Text style={t(14.5, "#fff", "700")}>{TC.darEntrada(r.entram)}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

// ── Passo 4 ──────────────────────────────────────────────────
function Pronto({ r, aoFechar }: { r: ResultadoDaNota; aoFechar: () => void }) {
  const entrou = r.feitas.length > 0;
  const converteu = r.feitas.some((l) => l.conv.modo === "convertida");
  return (
    <>
      <View style={{ paddingTop: 16, alignItems: "center", gap: 10 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: entrou ? C.greenD : C.redD }}>
          <Traco nome={entrou ? "check" : "x"} tam={26} cor={entrou ? C.greenT : C.redT} grosso={2.4} />
        </View>
        <Text accessibilityRole="header" testID="matcon-pronto" style={[t(32, C.ink, "400", { lineHeight: 36, textAlign: "center" }), SERIFA]}>
          {entrou ? TC.entrou : TC.nadaEntrou}<Text style={{ color: C.violet3 }}>.</Text>
        </Text>
      </View>
      {r.falhas.length ? <Recado texto={TC.naoEntraram(r.falhas.map((l) => l.nome))} testID="matcon-falhas" /> : null}
      {r.semLote.length ? <Recado texto={TC.loteNaoGravou(r.semLote.map((l) => l.nome))} /> : null}
      {entrou ? (
        <View style={{ borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.card, paddingVertical: 4, paddingHorizontal: 14 }}>
          {r.feitas.map((l, i) => (
            <View key={l.n} testID={"matcon-entrou-" + l.n} style={{ flexDirection: "row", alignItems: "baseline", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: i ? C.cel : "transparent" }}>
              <Text style={[t(13.5, C.ink, "600", { minWidth: 92, flexShrink: 0 }), MONO]}>{oQueEntrou(l)}</Text>
              <Text style={t(13.5, C.ink, "400", { flex: 1, minWidth: 0, lineHeight: 19 })}>{l.nome}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {frasesDosPedidos(r.pedidos).map((frase, i) => (
        <Text key={i} testID={"danfe-pedido-" + i} style={t(13, C.greenT, "600", { textAlign: "center" })}>{frase}</Text>
      ))}
      {r.aviso ? (
        <View testID="danfe-aviso-entrada" style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.amberD, borderWidth: 1, borderColor: C.amber }}>
          <Text style={t(12.5, C.amberT, "600", { lineHeight: 18 })}>{r.aviso}</Text>
        </View>
      ) : null}
      {converteu ? (
        <View style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }}>
          <Text testID="matcon-proxima" style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{r.voltaPronta ? TC.proximaNota : TC.conversaoGuardada}</Text>
        </View>
      ) : null}
      <Pressable onPress={aoFechar} accessibilityRole="button" testID="matcon-pronto-fechar" style={{ alignSelf: "center", height: 48, paddingHorizontal: 28, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.violet }}>
        <Text style={t(14, "#fff", "700")}>{TC.fechar}</Text>
      </Pressable>
    </>
  );
}
