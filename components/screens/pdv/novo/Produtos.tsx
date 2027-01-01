// Caixa novo: a lista de produtos com a foto. As contas (preço do cartão, promoção,
// reservado, com clientes, unidade) são as mesmas do cartão de hoje (ProductGrid);
// clicar em qualquer ponto do cartão coloca o produto na venda.
import { memo, useMemo, useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SECAO, TOM } from "@/components/painel-vidro/tons";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { EmptyState } from "@/components/EmptyState";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { comClientesDoProduto, paraResolverDoProduto } from "@/utils/comClientes";
import { fmtQty, qtdComUnidade } from "@/utils/matconUnits";
import { promoDoItem } from "@/utils/precoEfetivo";
import { TEXTOS_DA_RESERVA } from "@/utils/reservaDoPedido";
import { reservadoNoSelo } from "@/utils/reservaPeloLink";
import { produtoTemEstoque } from "@/utils/vendaSemEstoque";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { milheiroParaUnidades, usaPecasNoMilheiro } from "../matconQty";
import { UNIDADES_IMPLICITAS, stockLabel, type GridProduct } from "../ProductGrid";
import { SeloComClientes } from "../SeloComClientes";
import { SeloParaResolver } from "../SeloParaResolver";
import { TEXTOS_DOS_ATALHOS } from "../textosDosAtalhos";
import { fmtCurrency, productLetter } from "../types";
import { Foto } from "./Foto";
import { Selo } from "./pecas";
import { peca, semQuebra, v, vidro } from "./visual";

/** Abaixo disto o cartão avisa que está acabando. */
export const POUCO_ESTOQUE = 10;

/** "Sem estoque", "Restam 3" ou "12 un". `vendeSem`: a loja vende sem estoque, e zero é só um número. */
export function estoqueDoCartao(p: GridProduct, matcon: boolean, vendeSem: boolean): { tipo: "sem" | "pouco" | "normal"; texto: string } {
  if (p.stock == null) return { tipo: "normal", texto: String(p.unit || "").trim() };
  if (!vendeSem && !produtoTemEstoque(p)) return { tipo: "sem", texto: T.semEstoque };
  const unidade = String(p.unit || "").trim();
  if (usaPecasNoMilheiro(matcon, unidade)) return { tipo: "normal", texto: stockLabel(p.stock, unidade, matcon).replace(" em estoque", "") };
  const implicita = UNIDADES_IMPLICITAS.indexOf(unidade.toLowerCase()) >= 0;
  const texto = implicita ? fmtQty(p.stock) + " un" : matcon ? qtdComUnidade(p.stock, unidade) : fmtQty(p.stock) + " " + unidade;
  return p.stock > 0 && p.stock < POUCO_ESTOQUE ? { tipo: "pouco", texto: T.restam(p.stock, implicita ? fmtQty(p.stock) : texto) } : { tipo: "normal", texto };
}

type Clicar = (p: GridProduct, evt?: { x: number; y: number; accent: string; letter: string }) => void;

type Props = {
  /** Todos os da loja: dizem se ela usa fotos. */
  todos: { image_url?: string | null }[];
  temProdutos: boolean;
  paginated: GridProduct[];
  qtyById: Record<string, number>;
  onAdd: (p: any, evt?: any) => void;
  showOutOfStock: boolean; outOfStockCount: number; vendeSemEstoque: boolean;
  matconEnabled?: boolean;
  cardPriceFor?: (p: GridProduct) => number | null;
  destaqueId?: string | null;
  reservaLiberada?: boolean; comClientesLiberado?: boolean;
  page: number; totalPages: number; filteredTotal: number; porPagina: number; goTo: (p: number) => void;
  estreito: boolean;
};

export function Produtos(p: Props) {
  const teclado = useTemTeclado();
  const comFoto = useMemo(() => p.todos.some((x) => !!x.image_url), [p.todos]);
  // O cartão não redesenha quando só a venda muda: a função chega sempre por aqui.
  const ultimo = useRef(p.onAdd);
  ultimo.current = p.onAdd;
  const clicar = useRef<Clicar>((x, e) => ultimo.current(x, e)).current;
  if (!p.temProdutos) return <EmptyState icon="package" iconColor={C.acc} title="Nenhum produto cadastrado" subtitle="Cadastre produtos no Estoque para eles aparecerem aqui no Caixa." />;
  if (!p.paginated.length) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 40 }}>
        <Text style={tx(14, C.ink3)}>{!p.showOutOfStock && p.outOfStockCount > 0 ? "Nenhum produto encontrado com estoque. Tente \"Mostrar zerados\" acima." : "Nenhum produto encontrado"}</Text>
      </View>
    );
  }
  const folga = comFoto || p.estreito ? 10 : 12;
  const minimo = comFoto ? 130 : 158;
  return (
    <>
      <View testID="caixa-novo-produtos" style={WEB ? ({ display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(min(100%,${minimo}px),1fr))`, gap: folga } as any) : { flexDirection: "row", flexWrap: "wrap", gap: folga }}>
        {p.paginated.map((x) => (
          <Cartao key={x.id} p={x} qtd={p.qtyById[x.id] || 0} clicar={clicar} comFoto={comFoto} matcon={!!p.matconEnabled} vendeSem={p.vendeSemEstoque}
            cartao={p.cardPriceFor ? p.cardPriceFor(x) : null} destacado={teclado && !!p.destaqueId && p.destaqueId === x.id}
            reservado={reservadoNoSelo(x, !!p.reservaLiberada)} comClientes={comClientesDoProduto(x, !!p.comClientesLiberado)} paraResolver={paraResolverDoProduto(x, !!p.comClientesLiberado)} />
        ))}
      </View>
      <Paginas {...p} />
    </>
  );
}

const Cartao = memo(function Cartao({ p, qtd, clicar, comFoto, matcon, vendeSem, cartao, destacado, reservado, comClientes, paraResolver }: {
  p: GridProduct; qtd: number; clicar: Clicar; comFoto: boolean; matcon: boolean; vendeSem: boolean; cartao: number | null; destacado: boolean; reservado: number; comClientes: number; paraResolver: number;
}) {
  const raiz = useRef<any>(null);
  const e = estoqueDoCartao(p, matcon, vendeSem);
  const sem = e.tipo === "sem";
  const promo = promoDoItem(p);
  const marca = String(p.brand || "").trim();
  const tem = qtd > 0;
  const cor = sem ? C.ink3 : C.ink;
  const lados = comFoto ? 6 : 0;
  const colocar = () => {
    const b = WEB && raiz.current?.getBoundingClientRect ? raiz.current.getBoundingClientRect() : null;
    clicar(p, b ? { x: b.left + b.width / 2 - 22, y: b.top + b.height / 3, accent: "#8b5cf6", letter: productLetter(p.name) } : undefined);
  };
  const selo = e.tipo === "normal" ? null : <Selo tom={sem ? "ruim" : "atenc"} texto={e.texto} testID={"produto-estoque-" + p.id} />;
  return (
    <Pressable ref={raiz} onPress={colocar} testID={"produto-" + p.id} accessibilityRole="button" {...peca(tem ? "prod tem" : "prod")}
      style={{
        position: "relative", minWidth: 0, borderRadius: 20, borderWidth: 1, borderStyle: sem ? "dashed" : "solid", borderColor: tem ? C.selb : SECAO.leveLinha,
        ...(comFoto ? { paddingTop: 6, paddingHorizontal: 6, paddingBottom: 11 } : { minHeight: 112, justifyContent: "space-between", gap: 12, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 13 }),
        ...(sem ? { backgroundColor: "transparent" } : WEB ? { backgroundImage: tem ? `linear-gradient(${C.sel},${C.sel}),${SECAO.leve}` : SECAO.leve } : { backgroundColor: tem ? C.sel : SECAO.leveChapado }),
        ...(destacado ? (WEB ? { outlineWidth: 2, outlineStyle: "solid", outlineColor: C.acc2, outlineOffset: 2, zIndex: 3 } : { borderColor: C.acc2 }) : null),
        ...(WEB ? null : { flexGrow: 1, flexBasis: 150 }),
      } as any}>
      {comFoto ? (
        <View style={{ position: "relative" }}>
          <Foto uri={p.image_url} nome={p.name} raio={14} letra={38} apagada={sem} testID={"produto-foto-" + p.id} />
          {selo ? <View style={{ position: "absolute", left: 6, top: 6, borderRadius: 11, backgroundColor: SECAO.cartaoChapado }}>{selo}</View> : null}
        </View>
      ) : null}
      {tem ? (
        <View testID={"produto-na-venda-" + p.id} accessibilityLabel={"Na venda"} style={{
          position: "absolute", right: 12, top: 12, minWidth: 28, height: 24, paddingHorizontal: 7, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#7c3aed", zIndex: 2,
          ...(comFoto && WEB ? { boxShadow: "0 0 0 2px rgba(255,255,255,.85)" } : null),
        } as any}>
          <Text style={tx(12.5, "#fff", "700", semQuebra)}>{usaPecasNoMilheiro(matcon, p.unit) ? fmtQty(milheiroParaUnidades(qtd)) : fmtQty(qtd)}</Text>
        </View>
      ) : null}

      <View style={comFoto ? { marginTop: 9, marginHorizontal: lados, marginBottom: 5, minHeight: 35 } : { paddingRight: tem ? 30 : 0 }}>
        <Text numberOfLines={2} style={tx(comFoto ? 13 : 14, cor, "600", { lineHeight: comFoto ? 17.2 : 18.5 })}>{p.name}</Text>
        {marca ? <Text testID={"grid-marca-" + p.id} numberOfLines={1} style={tx(12, C.ink3, "500", { lineHeight: 16 })}>{marca}</Text> : null}
      </View>
      {reservado > 0 || comClientes > 0 || paraResolver > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginHorizontal: lados, marginBottom: comFoto ? 6 : 0 }}>
          {comClientes > 0 ? <SeloComClientes quantidade={comClientes} testID={"grid-com-clientes-" + p.id} /> : null}
          {paraResolver > 0 ? <SeloParaResolver quantidade={paraResolver} testID={"grid-para-resolver-" + p.id} /> : null}
          {reservado > 0 ? <Selo tom="acao" texto={TEXTOS_DA_RESERVA.selo(reservado)} testID={"grid-reservado-" + p.id} /> : null}
        </View>
      ) : null}
      <View style={{ marginTop: "auto", marginHorizontal: lados, flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 6, rowGap: 2 } as any}>
        <View style={{ minWidth: 0 }}>
          {promo ? <Text testID={"grid-de-" + p.id} numberOfLines={1} style={tx(11.5, C.ink3, "400", { textDecorationLine: "line-through", lineHeight: 15 })}>{fmtCurrency(promo.de)}</Text> : null}
          <Text testID={promo ? "grid-por-" + p.id : undefined} numberOfLines={1} style={tx(comFoto ? 15 : 17, promo && !sem ? TOM.bom.texto : cor, "800", { letterSpacing: -0.45, ...semQuebra })}>{fmtCurrency(promo ? promo.por : p.price)}</Text>
          {cartao != null ? <Text testID={"grid-cartao-" + p.id} numberOfLines={1} style={tx(11.5, C.ink3, "400", { lineHeight: 15 })}>cartão <Text style={{ color: C.ink2, fontWeight: "700" }}>{fmtCurrency(cartao)}</Text></Text> : null}
        </View>
        {e.tipo === "normal" ? (e.texto ? <Text testID={"produto-estoque-" + p.id} style={tx(comFoto ? 11.5 : 12.5, C.ink3, "400", { lineHeight: 16 })}>{e.texto}</Text> : null) : comFoto ? null : selo}
      </View>

      {destacado ? (
        <View testID="grade-enter-adiciona" style={{ position: "absolute", right: 12, bottom: -13, flexDirection: "row", alignItems: "center", gap: 6, height: 26, paddingLeft: 3, paddingRight: 9, borderRadius: 13, borderWidth: 1, borderColor: C.selb, backgroundColor: SECAO.cartaoChapado }}>
          <EtiquetaDeTecla campo="adicionarDestacado" style={[v.tecla, { height: 20, lineHeight: 18 }] as any} />
          <Text style={tx(12, C.ink, "600", semQuebra)}>{TEXTOS_DOS_ATALHOS.adiciona}</Text>
        </View>
      ) : null}
    </Pressable>
  );
});

/** Anterior, "1-12 de 300" e Próxima, em pílulas de vidro. */
function Paginas({ page, totalPages, filteredTotal, porPagina, goTo }: Props) {
  if (totalPages <= 1) return null;
  const ir = (n: number, texto: string, desligado: boolean, testID: string) => (
    <Pilula peq onPress={() => goTo(n)} disabled={desligado} testID={testID} extra={peca("aperta")} estilo={[{ minHeight: 40, paddingHorizontal: 16 }, vidro]}>{texto}</Pilula>
  );
  return (
    <View testID="caixa-novo-paginas" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 16 }}>
      {ir(page - 1, T.anterior, page === 1, "pagina-anterior")}
      <Text style={tx(13, C.ink3, "500")}>{`${(page - 1) * porPagina + 1}-${Math.min(page * porPagina, filteredTotal)} de ${filteredTotal}`}</Text>
      {ir(page + 1, T.proxima, page === totalPages, "pagina-proxima")}
    </View>
  );
}
