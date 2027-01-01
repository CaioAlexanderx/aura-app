// ============================================================
// AURA. -- PDV/Caixa · Product grid with Claude Design cards
// - Glass card w/ conic-gradient radial halo inside prod-img
// - Big monogram letter
// - Qty badge with pop animation when in cart
// - Hover lift + violet glow (web only)
//
// 16/06/2026 (Davi 13-15"): grid passou a ser FLUIDO. Na web usa
// `repeat(auto-fill, minmax(min(100%, <minCard>px), 1fr))` em vez de uma
// contagem fixa de colunas — o número de colunas segue a largura
// disponível (3–6) sem nunca estourar a área do catálogo. `compact`
// reduz imagem/glyph/paddings em telas menores pra caber mais cards
// legíveis sem zoom out. `columns` continua como fallback no nativo.
//
// 22/09/2026 (preço no cartão, docs/mockups/preco-no-cartao.html telas 3 e
// 5): com `cardPriceFor` (opção da loja ligada) o card mostra, embaixo do
// preço de sempre, "cartão R$ 42,20" em 11px — igual à etiqueta. Sem a
// prop, o card é o de antes.
//
// 23/09/2026 (QA em produção): duas "MANTA ALUMINIZADA 10CM" (Dryko e
// Denver) apareciam idênticas. Com `brand` o card mostra a marca numa linha
// pequena logo abaixo do nome. O nome e a marca dividem a mesma altura
// mínima de antes (2 linhas de nome): sem marca o card fica igual, e nome
// de uma linha + marca também não cresce.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform, Image } from "react-native";
import { Colors, Glass, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { IS_WEB, webOnly, accentForProduct, productLetter, fmtCurrency } from "./types";
import { usaPecasNoMilheiro, milheiroParaUnidades } from "./matconQty";
import { fmtQty, qtdComUnidade } from "@/utils/matconUnits";
import { promoDoItem } from "@/utils/precoEfetivo";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { TEXTOS_DOS_ATALHOS } from "./textosDosAtalhos";
import { TEXTOS_DA_RESERVA } from "@/utils/reservaDoPedido";
import { reservadoNoSelo } from "@/utils/reservaPeloLink";
import { comClientesDoProduto, paraResolverDoProduto } from "@/utils/comClientes";
import { SeloComClientes } from "@/components/screens/pdv/SeloComClientes";
import { SeloParaResolver } from "@/components/screens/pdv/SeloParaResolver";

// "EST. 11 UN" era abreviação de sistema: o `Est.` vinha do código e o
// uppercase do estilo. Vira frase — "11 em estoque" — e a unidade só aparece
// quando NÃO é "un" (que já está implícita na frase): "3 kg em estoque".
// 16/09/2026 (Fase 0 · I0.3).
export const UNIDADES_IMPLICITAS = ["", "un", "und", "uni", "unid", "unidade", "unidades", "pc", "pç"];

// 22/09/2026 (QA Matcon): tijolo em milheiro soma as peças ao lado, que é
// como o vendedor vai digitar no carrinho. Só com o toggle ligado
// (`matconEnabled`).
// 23/09/2026 (QA Matcon, zero sigla): "18,5 mlh em estoque · 18.500 un"
// virou "18,5 milheiros em estoque (18.500 peças)", e com o Matcon ligado
// as outras unidades também saem por extenso e no plural certo ("16 sacos
// em estoque") — utils/matconUnits.qtdComUnidade. Sem Matcon, nada muda.
export function stockLabel(stock?: number | null, unit?: string | null, matconEnabled?: boolean): string {
  const u = String(unit || "").trim();
  if (stock == null) return u;
  if (usaPecasNoMilheiro(!!matconEnabled, u)) {
    const pecas = milheiroParaUnidades(stock);
    return qtdComUnidade(stock, u) + " em estoque (" + qtdComUnidade(pecas, "pç") + ")";
  }
  const implicita = UNIDADES_IMPLICITAS.indexOf(u.toLowerCase()) >= 0;
  if (implicita) return (matconEnabled ? fmtQty(stock) : stock) + " em estoque";
  if (matconEnabled) return qtdComUnidade(stock, u) + " em estoque";
  return stock + " " + u + " em estoque";
}

export type GridProduct = {
  id: string;
  name: string;
  price: number;
  category?: string;
  stock?: number;
  unit?: string;
  image_url?: string;
  has_variants?: boolean;
  cardPrice?: number | null;
  /** Marca (GET /products). Vazia/ausente = card sem a linha. */
  brand?: string | null;
  /** De/Por (hooks/useProducts): `price` segue o normal; o servidor diz se está em promoção. */
  emPromocao?: boolean;
  precoEfetivo?: number | null;
  /** 17/11/2026 (Pedido, A4): peças separadas em pedido (GET /products, B2). */
  reservedQty?: number;
  /** 31/12/2026: reservas do link "Quero essa" (GET /products). */
  linkReservedQty?: number;
  /** C13 (Venda condicional): peças com clientes (GET /products, só com a trava ligada). */
  outQty?: number;
  outByVariant?: Record<string, number>;
  /** C16: peças para resolver (GET /products, só com a trava ligada). */
  resolverQty?: number;
  resolverByVariant?: Record<string, number>;
};

type Props = {
  products: GridProduct[];
  /** 17/11/2026 (p-156): produto destacado pela busca (Enter coloca na venda). */
  destaqueId?: string | null;
  qtyById: Record<string, number>;
  onAdd: (p: GridProduct, evt?: { x: number; y: number; accent: string; letter: string }) => void;
  /** Fallback de colunas fixas (nativo / quando minCard não é passado). */
  columns?: number;
  /** Largura mínima do card p/ grid fluido auto-fill (web). Quando setado,
   *  ignora `columns` e deixa o CSS escolher quantas colunas cabem. */
  minCard?: number;
  /** Densidade reduzida — imagem/glyph/paddings menores p/ telas pequenas. */
  compact?: boolean;
  /** Mobile portrait: densidade ainda menor, pra caber DOIS pares de produtos
   *  na primeira dobra de um 390×780 (Fase 0 · I0.3). */
  dense?: boolean;
  /** 22/09/2026 (Matcon): milheiro mostra peças no estoque e no selo. */
  matconEnabled?: boolean;
  /** 22/09/2026 (preço no cartão): preço no cartão do card. Ausente = card de sempre. */
  cardPriceFor?: (p: GridProduct) => number | null;
  /** 17/11/2026 (Pedido, A4): trava do Pedido (utils/pedidoLiberado.ts). Sem ela
   *  (padrão), o selo não conta reservedQty; as reservas do link contam sempre. */
  reservaLiberada?: boolean;
  /** C13: trava da Venda condicional. Desligada (padrão), sem o selo "N com clientes". */
  comClientesLiberado?: boolean;
};

// 17/11/2026 (p-148): a cascata de entrada (0,5 s por cartão, 40 ms de
// atraso por posição: o 12º só termina em ~1 s) roda só na primeira vez que
// a grade aparece na sessão. Antes ela se repetia a cada tecla da busca, a
// cada item lançado e a cada página — cartão que entra depois aparece direto.
let gradeJaEntrou = false;
/** Só para testes: a próxima grade montada volta a animar. */
export function __reiniciarEntradaDaGrade() { gradeJaEntrou = false; }

// O anel do destaque só aparece com mouse e teclado (no toque não há Enter).
// 17/11/2026 (p-155): a mesma leitura das etiquetas (hooks/useTemTeclado).

export function ProductGrid({ products, qtyById, onAdd, columns = 4, minCard, compact = false, dense = false, matconEnabled = false, cardPriceFor, destaqueId = null, reservaLiberada = false, comClientesLiberado = false }: Props) {
  const teclado = useTemTeclado();
  // true só no primeiro render da primeira grade; o cartão guarda o valor de
  // quando montou (ProdCard), então a cascata da entrada termina inteira.
  const naEntrada = useRef(!gradeJaEntrou);
  useEffect(() => { gradeJaEntrou = true; naEntrada.current = false; }, []);
  const animar = naEntrada.current;
  const gap = dense ? 12 : compact ? 10 : 14;
  const webGrid = IS_WEB
    ? (minCard
        ? ({
            display: "grid",
            gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCard}px), 1fr))`,
            gap,
          } as any)
        : ({ display: "grid", gridTemplateColumns: "repeat(" + columns + ", 1fr)", gap } as any))
    : null;
  return (
    <View style={[s.grid, { gap }, webGrid]}>
      {products.map((p, i) => (
        <ProdCard
          key={p.id}
          product={p}
          qty={qtyById[p.id] || 0}
          index={i}
          animar={animar}
          onAdd={onAdd}
          compact={compact}
          dense={dense}
          matconEnabled={matconEnabled}
          cardPrice={cardPriceFor ? cardPriceFor(p) : null}
          destacado={teclado && !!destaqueId && destaqueId === p.id}
          reservado={reservadoNoSelo(p, reservaLiberada)}
          comClientes={comClientesDoProduto(p, comClientesLiberado)}
          paraResolver={paraResolverDoProduto(p, comClientesLiberado)}
        />
      ))}
    </View>
  );
}

function ProdCard({ product, qty, index, animar = false, onAdd, compact = false, dense = false, matconEnabled = false, cardPrice = null, destacado = false, reservado = 0, comClientes = 0, paraResolver = 0 }: { product: GridProduct; qty: number; index: number; animar?: boolean; onAdd: Props["onAdd"]; compact?: boolean; dense?: boolean; matconEnabled?: boolean; cardPrice?: number | null; destacado?: boolean; reservado?: number; comClientes?: number; paraResolver?: number }) {
  // Decidido na montagem: o cartão da entrada anima até o fim mesmo que a
  // grade redesenhe no meio; o que monta depois não anima.
  const animarAoEntrar = useRef(animar).current;
  const accent = accentForProduct(product.id);
  const letter = productLetter(product.name);
  const inCart = qty > 0;
  const addRef = useRef<any>(null);
  const marca = String(product.brand || "").trim();
  // De/Por (QA 08/11/2026): em promoção o card mostra o preço que vale
  // ("por", o mesmo que entra no carrinho) com o normal riscado em cima,
  // como a linha do carrinho. Sem promoção, o card de sempre.
  const promo = promoDoItem(product);

  // ── Métricas responsivas ──────────────────────────
  const pad      = dense ? 10 : compact ? 10 : 14;
  const imgH     = dense ? 72 : compact ? 92 : 120;
  const glyphSz  = dense ? 24 : compact ? 28 : 34;
  const nameSz   = dense ? 12 : compact ? 12 : 13;
  const nameMinH = dense ? 30 : compact ? 32 : 36;
  const addSz    = dense ? 26 : compact ? 26 : 30;

  function handlePress() {
    let rect: { x: number; y: number } | null = null;
    if (IS_WEB && addRef.current && addRef.current.getBoundingClientRect) {
      const b = addRef.current.getBoundingClientRect();
      rect = { x: b.left, y: b.top };
    }
    onAdd(product, rect ? { x: rect.x, y: rect.y, accent: accent, letter: letter } : undefined);
  }

  const webCard = webOnly({
    background: Glass.card,
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
    border: "1px solid " + Glass.lineBorderCard,
    overflow: "hidden",
    ...(animarAoEntrar ? {
      animation: "caixaFadeUp 0.5s cubic-bezier(0.4,0,0.2,1) both",
      animationDelay: 0.05 + index * 0.04 + "s",
    } : {}),
    cursor: "pointer",
    transition: "all 0.3s cubic-bezier(0.4,0,0.2,1)",
    minWidth: 0,
    // 17/11/2026 (p-156): anel violeta no produto que o Enter coloca na venda.
    ...(destacado ? { boxShadow: "0 0 0 2px #7c3aed" } : {}),
  });

  const imgBg = webOnly({
    background:
      "radial-gradient(circle at 30% 30%, " +
      accent +
      "55, " +
      accent +
      "12 70%)",
    border: "1px solid " + accent + "3f",
    overflow: "hidden",
  });

  const addBtnBg = webOnly({
    background: inCart
      ? "linear-gradient(135deg, #34d399, #10b981)"
      : "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    boxShadow: inCart
      ? "0 4px 10px rgba(52,211,153,0.4)"
      : "0 4px 10px rgba(124,58,237,0.4)",
  });

  return (
    <Pressable
      onPress={handlePress}
      style={[
        s.card,
        { padding: pad },
        IS_WEB && ({ minWidth: 0 } as any),
        Platform.OS === "web" ? (webCard as any) : { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
      ]}
    >
      {IS_WEB && (
        <span
          aria-hidden
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            background: "linear-gradient(90deg, transparent, " + accent + ", transparent)",
            opacity: 0.6,
            pointerEvents: "none",
          } as any}
        />
      )}

      {/* 17/11/2026 (p-155): o produto que o Enter coloca na venda. */}
      {destacado && (
        <View style={s.enterAdiciona} testID="grade-enter-adiciona">
          <EtiquetaDeTecla campo="adicionarDestacado" />
          <Text style={s.enterAdicionaTxt}>{TEXTOS_DOS_ATALHOS.adiciona}</Text>
        </View>
      )}

      {qty > 0 && (
        <View style={[s.badge, IS_WEB && ({ animation: "caixaBadgePop 0.35s cubic-bezier(0.4,0,0.2,1)" } as any)]}>
          {/* Milheiro no carrinho aparece em peças: ×500, não ×0.5. */}
          <Text style={s.badgeTxt}>
            ×{usaPecasNoMilheiro(matconEnabled, product.unit) ? fmtQty(milheiroParaUnidades(qty)) : qty}
          </Text>
        </View>
      )}

      <View style={[s.imgBox, { height: imgH }, Platform.OS === "web" ? (imgBg as any) : { backgroundColor: accent + "22", borderWidth: 1, borderColor: accent + "44" }]}>
        {IS_WEB && (
          <span
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              background:
                "conic-gradient(from 0deg, transparent 0deg, " + accent + "66 60deg, transparent 140deg)",
              opacity: 0.25,
              animation: "caixaSpin 8s linear infinite",
              pointerEvents: "none",
            } as any}
          />
        )}
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={s.thumb} resizeMode="cover" />
        ) : (
          <Text style={[s.glyph, { fontSize: glyphSz }]}>{letter}</Text>
        )}
      </View>

      {marca ? (
        <View style={{ minHeight: nameMinH }}>
          <Text numberOfLines={2} style={[s.name, { fontSize: nameSz, minHeight: 0 }]}>{product.name}</Text>
          <Text testID={"grid-marca-" + product.id} numberOfLines={1} style={s.brand}>{marca}</Text>
        </View>
      ) : (
        <Text numberOfLines={2} style={[s.name, { fontSize: nameSz, minHeight: nameMinH }]}>{product.name}</Text>
      )}
      {(product.stock != null || product.unit) && ((reservado > 0 || comClientes > 0 || paraResolver > 0) ? (
        // 17/11/2026 (Pedido, A4): selo azul "N reservado" ao lado do estoque.
        // C13: selo tracejado azul-petróleo "N com clientes" antes dele.
        // A quantidade continua a da prateleira. Sem nenhum dos dois, a linha de sempre.
        <View style={s.stockComReserva}>
          <Text style={[s.stock, { marginTop: 0 }]}>{stockLabel(product.stock, product.unit, matconEnabled)}</Text>
          {comClientes > 0 && <SeloComClientes quantidade={comClientes} testID={"grid-com-clientes-" + product.id} />}
          {paraResolver > 0 && <SeloParaResolver quantidade={paraResolver} testID={"grid-para-resolver-" + product.id} />}
          {reservado > 0 && (
            <View style={s.reserva} testID={"grid-reservado-" + product.id}>
              <Text style={s.reservaTxt}>{TEXTOS_DA_RESERVA.selo(reservado)}</Text>
            </View>
          )}
        </View>
      ) : (
        <Text style={s.stock}>{stockLabel(product.stock, product.unit, matconEnabled)}</Text>
      ))}

      <View style={s.foot}>
        {promo ? (
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text testID={"grid-de-" + product.id} style={s.priceDe} numberOfLines={1}>de {fmtCurrency(promo.de)}</Text>
            <Text testID={"grid-por-" + product.id} style={[s.price, s.pricePor]} numberOfLines={1}>por {fmtCurrency(promo.por)}</Text>
            {cardPrice != null && (
              <Text testID={"grid-cartao-" + product.id} style={s.priceCard} numberOfLines={1}>
                cartão <Text style={s.priceCardV}>{fmtCurrency(cardPrice)}</Text>
              </Text>
            )}
          </View>
        ) : cardPrice != null ? (
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text style={s.price} numberOfLines={1}>{fmtCurrency(product.price)}</Text>
            <Text testID={"grid-cartao-" + product.id} style={s.priceCard} numberOfLines={1}>
              cartão <Text style={s.priceCardV}>{fmtCurrency(cardPrice)}</Text>
            </Text>
          </View>
        ) : (
          <Text style={s.price} numberOfLines={1}>{fmtCurrency(product.price)}</Text>
        )}
        <View ref={addRef as any} style={[s.addBtn, { width: addSz, height: addSz }, Platform.OS === "web" ? (addBtnBg as any) : { backgroundColor: inCart ? "#10b981" : Colors.violet }]}>
          <Icon name={inCart ? "check" : "plus"} size={14} color="#fff" />
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  card: {
    position: "relative",
    padding: 14,
    borderRadius: 16,
    flex: 1 as any,
    minWidth: 150,
  },
  enterAdiciona: {
    position: "absolute", top: 8, left: 8, zIndex: 3,
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingVertical: 3, paddingLeft: 4, paddingRight: 7,
    borderRadius: 8, borderWidth: 1, borderColor: "rgba(124,58,237,0.48)",
    backgroundColor: Platform.OS === "web" ? (Glass.pop as any) : Colors.bg3,
  },
  enterAdicionaTxt: { fontSize: 11, fontWeight: "700", color: Colors.ink },
  badge: {
    position: "absolute",
    top: 10,
    right: 10,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    backgroundColor: "#34d399",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  badgeTxt: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 12,
    fontWeight: "700",
    color: "#0b0f22",
  },
  imgBox: {
    position: "relative",
    height: 120,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumb: { position: "absolute", inset: 0 as any, width: "100%", height: "100%" },
  glyph: {
    position: "relative",
    zIndex: 2,
    fontSize: 34,
    color: "rgba(255,255,255,0.92)",
    fontWeight: "700",
    letterSpacing: -0.5,
    textShadowColor: "rgba(0,0,0,0.25)" as any,
    textShadowRadius: Platform.OS === "web" ? 6 : 0 as any,
  },
  name: {
    fontSize: 13,
    color: Colors.ink,
    fontWeight: "600",
    lineHeight: 17,
    minHeight: 36,
  },
  // Marca: uma linha pequena debaixo do nome (QA 23/09/2026).
  brand: {
    fontSize: 11,
    lineHeight: 14,
    color: Colors.ink3,
    fontWeight: "600",
  },
  // Frase, não etiqueta de sistema: sem monoespaçado, sem caixa alta, e no
  // ink2 pra ficar legível (o ink3 em 10px era quase invisível).
  stockComReserva: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 3 },
  reserva: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 99, backgroundColor: "rgba(37,99,235,0.16)" },
  reservaTxt: { fontSize: 11, fontWeight: "700", color: IS_DARK_MODE ? "#93c5fd" : "#1e40af" },
  stock: {
    fontSize: 11,
    color: Colors.ink2,
    marginTop: 3,
  },
  foot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  price: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 14,
    fontWeight: "700",
    color: Colors.violet3,
  },
  // De/Por: o "de" pequeno e riscado, o "por" em verde (mesma linguagem da
  // linha do carrinho, CartPanel itemMetaStrike / itemMetaDiscounted).
  priceDe: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 10,
    color: Colors.ink3,
    textDecorationLine: "line-through",
    opacity: 0.7,
  },
  pricePor: { color: Colors.green },
  // Preço no cartão: linha de 11px debaixo do preço (mockup .pc2).
  priceCard: { fontSize: 11, color: Colors.ink3, marginTop: 1 },
  priceCardV: { color: Colors.ink2, fontWeight: "700" },
  addBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default ProductGrid;
