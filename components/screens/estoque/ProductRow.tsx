import { useState } from "react";
import { View, Text, StyleSheet, Pressable, Platform, Image } from "react-native";
import { Colors } from "@/constants/colors";
import { ProductImageUpload } from "@/components/ProductImageUpload";
import type { Product } from "./types";
import { fmt } from "./types";
import { minutosParaRotulo } from "./item-form/types";
import { useValoresOcultos } from "@/stores/valoresOcultos";
// 22/09/2026 (Matcon M0): a concatenação crua `{product.stock}` já mostrava
// decimal se houvesse um (JS não trunca), mas sem separador de milhar
// pt-BR nem limite de casas. fmtQty é neutro pra estoque inteiro (a
// imensa maioria hoje) e correto pra fracionado.
import { qtdComUnidade } from "@/utils/matconUnits";
// 22/09/2026 (Matcon M4): "148,48 m² em 2 lotes" no lugar do número solto,
// com a lista dos lotes abrindo no TOQUE (regra 7 do CLAUDE.md — nada de
// hover-reveal). Produto sem lots_summary não muda em nada.
import { resumoDeLotes } from "@/utils/matconLots";
// 23/09/2026 (QA producao, item 9): margem 100% em produto sem custo.
import { DICA_MARGEM_SEM_CUSTO } from "@/utils/productMargin";
import { margemDoItem } from "@/utils/valorEstoque";
import { VariantesConsulta } from "./VariantesConsulta";
import { nomeDaCor } from "@/utils/nomeDaCor";
import { nameToHex } from "@/utils/colorNames";
// 10/11/2026 (NFS-e do serviço): selo "Falta código da NFS-e".
import { faltaCodigoNfse } from "@/utils/nfseServico";
import { SELO_FALTA_NFSE } from "./nfseNaLista";
import { ReservaNaLinha } from "./ReservaNaLinha";
import { reservadoDoProduto } from "@/utils/reservaDoPedido";
import { comClientesDoProduto, paraResolverDoProduto } from "@/utils/comClientes";
import { SeloDaLoja } from "./FiltroDeLoja";
import { estaNoMinimo } from "./repor/reporRegras";
import { LinkDoHistorico, SeloQueNaoFecha, type HistoricoDaLista } from "@/components/historico-produto/Encaixes";
import { podeAvisarChegada } from "@/components/avisar-chegada/podeAvisar";
import { FOLHA } from "@/components/avisar-chegada/frases";

// 14/11/2026 (CP2b da revisão de cores): a tabela própria desta lista (24
// hex exatos; o resto saía como o hex cru, "#C3B091") saiu. A cor do
// produto usa a regra única (utils/nomeDaCor.ts): hex → o nome da paleta,
// o mesmo da etiqueta; texto gravado ("Off White", da planilha) → o texto.
function nomeDaCorDoProduto(cor: string): string {
  const t = String(cor || "").trim();
  if (!t) return "";
  return /^#[0-9a-fA-F]{6}$/.test(t) ? (nomeDaCor({ hex: t }) || t) : t;
}

function isServiceProduct(p: Product) {
  const unit = String(p.unit || "").toLowerCase();
  const cat = String(p.category || "").toLowerCase();
  return unit === "srv" || cat === "servicos" || cat === "serviços" || cat === "servico" || cat === "serviço";
}

export function ProductRow({
  product, onDelete, onEdit, onLink,
  isSelected, onSelect, consulta, semCusto, onEntrada, onConferir, emiteNfse, reservaLiberada = false, comClientesLiberado = false, nomeDaLoja = null, linhaDaPeca = null, noMinimo = null, historico, onAvisarChegada,
}: {
  product: Product;
  /** 28/12/2026: os produtos no mínimo segundo o servidor (Repor estoque). */
  noMinimo?: ReadonlySet<string> | null;
  onDelete?: (id: string) => void;
  onEdit?: (product: Product) => void;
  // M-STOCKLINK MSL-05: callback opcional pra abrir modal de vínculo
  // Multi-CNPJ. Só passar quando user tem 2+ empresas no switcher.
  onLink?: (product: Product) => void;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
  // 30/10/2026 — Estoque só consulta: sem preço, custo, margem e foto editável.
  consulta?: boolean;
  // 03/11/2026 — custo oculto (podeVerCusto): sem Custo e Margem; preço fica.
  semCusto?: boolean;
  // 03/11/2026 — entrada de mercadoria (botão ↓ ao lado do preço; toque).
  onEntrada?: (product: Product) => void;
  // 22/12/2026 (ap-36) — conferir sem internet (app para PC). Botão sempre visível.
  onConferir?: (product: Product) => void;
  // 10/11/2026 — a loja emite NFS-e: serviço sem código ganha o selo.
  emiteNfse?: boolean;
  // 17/11/2026 (Pedido, A4): trava do Pedido. Sem ela, a linha de sempre.
  reservaLiberada?: boolean;
  /** C13: trava da Venda condicional (selo "N com clientes"). */
  comClientesLiberado?: boolean;
  // 18/11/2026 (INC-2026-11-18-01): loja dona no grupo; null = sem selo.
  nomeDaLoja?: string | null;
  /** 18/12/2026 (Mecânica, fase 2): "Freiomax · cód. FM-1042 · serve em 6 veículos" no lugar de código / categoria. */
  linhaDaPeca?: string | null;
  /** 28/12/2026: "Histórico" na linha aberta e "Faltam N" ao lado do estoque. */
  historico?: HistoricoDaLista;
  /** Avisar quando chegar. Sem isto, sem o botão. */
  onAvisarChegada?: (p: Product) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [lotesAbertos, setLotesAbertos] = useState(false);
  const { m } = useValoresOcultos();
  const isWeb = Platform.OS === "web";
  const isService = isServiceProduct(product);
  // Servico nao tem estoque, entao nunca esta "baixo"
  // 28/12/2026: só quem tem mínimo (a mesma regra do número do topo).
  const isLow = !isService && estaNoMinimo(product, noMinimo);
  // 23/09/2026 (QA producao, item 9): sem custo cadastrado (null ou 0) a
  // margem nao existe — "—" em vez do 100% enganoso de antes.
  const marginValue = margemDoItem(product);
  const margin = marginValue === null ? "—" : marginValue.toFixed(0) + "%";
  const duracao = isService ? minutosParaRotulo(product.durationMinutes) : "";
  const colorName = product.color ? nomeDaCorDoProduto(product.color) : "";
  // 14/11/2026 (CP3): cor gravada como nome ("Off White") ganha a amostra da
  // paleta; nome desconhecido fica sem bolinha (antes, a bolinha recebia o
  // texto como cor e saía vazia).
  const colorHex = product.color ? nameToHex(product.color) : null;
  const hasVariant = !!(product.color || product.size);
  const hasImage = !!product.image_url;

  // M-STOCKLINK: vínculo Multi-CNPJ não faz sentido pra serviços
  // (não há "estoque do mesmo serviço em outra empresa" pra somar).
  const showLinkBtn = !!onLink && !isService;

  // Matcon M4: só existe quando o backend mandou lots_summary (gate ligado).
  const lotes = product.lotsSummary && product.lotsSummary.lots.length > 0 ? product.lotsSummary.lots : null;
  const resumoLotes = resumoDeLotes(product.lotsSummary, product.unit);

  return (
    <View>
      <Pressable
        onPress={() => onSelect ? onSelect(product.id) : setExpanded(!expanded)}
        onHoverIn={isWeb ? () => setHovered(true) : undefined}
        onHoverOut={isWeb ? () => setHovered(false) : undefined}
        style={[s.row, hovered && { backgroundColor: Colors.bg4 }, isSelected && { backgroundColor: Colors.violetD }, isWeb && { transition: "background-color 0.15s ease" } as any]}
      >
        {onSelect && (
          <View style={[s.checkbox, isSelected && s.checkboxSelected]}>
            {isSelected && <Text style={s.checkmark}>{"✓"}</Text>}
          </View>
        )}
        <View style={s.left}>
          {/* Thumbnail: servico ganha ícone ao invés de swatch/imagem */}
          {isService ? (
            <View style={s.serviceBadge}>
              <Text style={s.serviceBadgeIcon}>{"★"}</Text>
            </View>
          ) : hasImage ? (
            <Image source={{ uri: product.image_url }} style={s.thumb} resizeMode="cover" />
          ) : product.color ? (
            <View style={s.colorGroup}>
              {colorHex ? <View style={[s.colorSwatch, { backgroundColor: colorHex }]} /> : null}
              <Text style={s.colorName}>{colorName}</Text>
            </View>
          ) : null}
          <View style={s.info}>
            <View style={s.nameRow}>
              <Text style={s.name} numberOfLines={1}>{product.name}</Text>
              {!isService && product.size ? <View style={s.sizeBadge}><Text style={s.sizeBadgeText}>{product.size}</Text></View> : null}
              <SeloDaLoja nome={nomeDaLoja} testID={"estoque-loja-do-" + product.id} />
            </View>
            {linhaDaPeca ? (
              <Text style={s.meta} numberOfLines={1}>{linhaDaPeca}</Text>
            ) : (
              <Text style={s.meta}>{product.code} / {product.category}</Text>
            )}
            {faltaCodigoNfse(product, !!emiteNfse) ? (
              <View style={s.seloNfse} testID="selo-falta-nfse">
                <Text style={s.seloNfseTxt}>{SELO_FALTA_NFSE}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={s.right}>
          {isService ? (
            <View style={s.serviceTag}>
              <Text style={s.serviceTagText}>Serviço</Text>
            </View>
          ) : (
            <View style={{ alignItems: "flex-end" }}>
              <View style={s.stockRow}>
                <Text style={[s.stock, isLow && { color: Colors.red }]}>{qtdComUnidade(product.stock, product.unit)}</Text>
                {isLow && <View style={s.alertDot} />}
              </View>
              {lotes ? (
                <Pressable
                  onPress={() => setLotesAbertos(v => !v)}
                  style={s.lotesChip}
                  testID={"estoque-lotes-" + product.id}
                  accessibilityLabel={resumoLotes || undefined}
                >
                  <Text style={s.lotesChipTxt}>
                    {"em " + lotes.length + (lotes.length === 1 ? " lote" : " lotes")}
                  </Text>
                  <Text style={s.lotesChipSeta}>{lotesAbertos ? "▴" : "▾"}</Text>
                </Pressable>
              ) : null}
              <ReservaNaLinha estoque={product.stock} reservado={reservadoDoProduto(product, reservaLiberada)} comClientes={comClientesDoProduto(product, comClientesLiberado)} paraResolver={paraResolverDoProduto(product, comClientesLiberado)} testID={"estoque-reservado-" + product.id} />
              {historico && !onSelect ? <SeloQueNaoFecha alto diferenca={historico.diferencas[product.id]} href={historico.rota(product.id)} nome={product.name} testID={"estoque-nao-fecha-" + product.id} /> : null}
            </View>
          )}
          {!consulta && <Text style={s.price}>{m(fmt(product.price))}</Text>}
          {/* 28/12/2026: a seta diz que a linha abre (Editar, Histórico, Excluir). */}
          {historico && !isService && !onSelect ? <Text style={s.seta} aria-hidden testID={"estoque-abrir-linha-" + product.id}>{expanded ? "▴" : "▾"}</Text> : null}
        </View>
        {onEntrada && !isService && !onSelect ? (
          <Pressable onPress={() => onEntrada(product)} style={s.entradaBtn} hitSlop={6}
            accessibilityLabel={"Entrada de mercadoria: " + product.name} testID={"estoque-entrada-" + product.id}>
            <Text style={s.entradaTxt}>↓</Text>
          </Pressable>
        ) : null}
        {onConferir && !isService && !onSelect && !(product as any).kitModo ? (
          <Pressable onPress={() => onConferir(product)} style={s.entradaBtn} hitSlop={6}
            accessibilityLabel={"Conferir estoque: " + product.name} testID={"estoque-conferir-" + product.id}>
            <Text style={s.entradaTxt}>✓</Text>
          </Pressable>
        ) : null}
      </Pressable>
      {/* Matcon M4 (mockup #lotes): "148,48 m² em 2 lotes" abre a pilha —
          lote, saldo e nada de jargão. Toque, nunca hover. */}
      {lotes && lotesAbertos ? (
        <View style={s.lotesBox} testID={"estoque-lotes-lista-" + product.id}>
          <Text style={s.lotesResumo}>{resumoLotes}</Text>
          {lotes.map(l => (
            <View key={l.id} style={s.loteLinha}>
              <Text style={s.loteCod} numberOfLines={1}>lote {l.lot_code}</Text>
              <Text style={s.loteQty}>{qtdComUnidade(l.qty, product.unit)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {expanded && !onSelect && (
        <View style={s.detail}>
          {/* Photo upload in detail (produtos apenas) */}
          {consulta && !isService ? (
            <View style={s.detailGrid}>
              <View style={s.detailItem}><Text style={s.detailLabel}>Estoque mínimo</Text><Text style={s.detailValue}>{qtdComUnidade(product.minStock, product.unit)}</Text></View>
            </View>
          ) : !isService ? (
            <View style={s.detailPhotoRow}>
              <ProductImageUpload productId={product.id} imageUrl={product.image_url} compact />
              <View style={s.detailGrid}>
                {/* 03/11/2026 — custo oculto: sem Custo, Margem e Valor estoque. */}
                {((semCusto ? [] : [["Custo", m(fmt(product.cost))], ["Margem", margin], ["Valor estoque", m(fmt(product.valorDasVariacoes ? product.valorDasVariacoes.custo : product.stock * product.cost))]]) as Array<[string, string]>)
                  .concat([["Estoque mínimo", qtdComUnidade(product.minStock, product.unit)]]).map(([l, v]) =>
                  <View key={l} style={s.detailItem}><Text style={s.detailLabel}>{l}</Text><Text
                    style={[s.detailValue, l === "Margem" && { color: marginValue === null ? Colors.ink3 : Colors.green }]}
                    accessibilityLabel={l === "Margem" && marginValue === null ? DICA_MARGEM_SEM_CUSTO : undefined}
                  >{v}</Text></View>
                )}
              </View>
            </View>
          ) : (
            <View style={s.detailGrid}>
              {/* Duração: era texto colado no fim da descrição ("| Duração:
                  45 min") e aparecia aqui embaixo, em itálico, junto das
                  observações. Virou coluna na migration 323 — e passa a ter
                  um lugar próprio, ao lado do preço. */}
              {((consulta ? [] : semCusto ? [["Preço", m(fmt(product.price))]] : [["Preço", m(fmt(product.price))], ["Custo", m(fmt(product.cost))], ["Margem", margin]]) as Array<[string, string]>)
                .concat(duracao ? [["Duração", duracao]] : [])
                .map(([l, v]) =>
                  <View key={l} style={s.detailItem}><Text style={s.detailLabel}>{l}</Text><Text
                    style={[s.detailValue, l === "Margem" && { color: marginValue === null ? Colors.ink3 : Colors.green }]}
                    accessibilityLabel={l === "Margem" && marginValue === null ? DICA_MARGEM_SEM_CUSTO : undefined}
                  >{v}</Text></View>
                )}
            </View>
          )}
          {consulta && product.has_variants ? <VariantesConsulta productId={product.id} unit={product.unit} /> : null}
          {!isService && hasVariant && (
            <View style={s.variantRow}>
              {product.color ? (
                <View style={s.variantItem}>
                  <Text style={s.detailLabel}>Cor</Text>
                  <View style={s.variantColorDisplay}>
                    {colorHex ? <View style={[s.variantDot, { backgroundColor: colorHex }]} /> : null}
                    <Text style={s.variantText}>{colorName}</Text>
                  </View>
                </View>
              ) : null}
              {product.size ? (
                <View style={s.variantItem}>
                  <Text style={s.detailLabel}>Tamanho</Text>
                  <Text style={s.variantText}>{product.size}</Text>
                </View>
              ) : null}
            </View>
          )}
          {!isService && product.barcode ? <View style={s.barcodeRow}><Text style={s.barcodeLabel}>Código de barras:</Text><Text style={s.barcodeValue}>{product.barcode}</Text></View> : null}
          {product.notes ? <Text style={s.notesText}>{product.notes}</Text> : null}
          <View style={s.actionsRow}>
            {onEdit && <Pressable onPress={() => onEdit(product)} style={s.editBtn}><Text style={s.editBtnText}>{isService ? "Editar serviço" : "Editar produto"}</Text></Pressable>}
            {historico && !isService ? (
              <LinkDoHistorico href={historico.rota(product.id)} label={"Histórico de " + product.name} testID={"estoque-historico-" + product.id} estilo={s.historicoBtn}>
                <Text style={s.linkBtnText}>Histórico</Text>
              </LinkDoHistorico>
            ) : null}
            {onAvisarChegada && podeAvisarChegada(product) ? (
              <Pressable onPress={() => onAvisarChegada(product)} accessibilityRole="button" accessibilityLabel={FOLHA.titulo + ": " + product.name} testID={"estoque-avisar-chegada-" + product.id} style={s.historicoBtn}>
                <Text style={s.linkBtnText}>{FOLHA.titulo}</Text>
              </Pressable>
            ) : null}
            {showLinkBtn && (
              <Pressable onPress={() => onLink!(product)} style={s.linkBtn}>
                <Text style={s.linkBtnText}>{"🔗 Vincular CNPJ"}</Text>
              </Pressable>
            )}
            {onDelete && <Pressable onPress={() => onDelete(product.id)} style={s.deleteBtn}><Text style={s.deleteBtnText}>Excluir</Text></Pressable>}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: Colors.border, marginRight: 8, alignItems: "center", justifyContent: "center", backgroundColor: Colors.bg4 },
  checkboxSelected: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  checkmark: { fontSize: 13, color: "#fff", fontWeight: "700", lineHeight: 16 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, paddingHorizontal: 12, borderRadius: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  left: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  info: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { fontSize: 13, color: Colors.ink, fontWeight: "600", flexShrink: 1 },
  meta: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  thumb: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: Colors.border },
  colorGroup: { alignItems: "center", gap: 2 },
  colorSwatch: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: Colors.border },
  colorName: { fontSize: 8, color: Colors.ink3, maxWidth: 44, textAlign: "center" },
  sizeBadge: { backgroundColor: Colors.bg4, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 1, borderColor: Colors.border },
  sizeBadgeText: { fontSize: 9, fontWeight: "700", color: Colors.ink3, letterSpacing: 0.3 },
  // Service visuals
  serviceBadge: { width: 36, height: 36, borderRadius: 8, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  serviceBadgeIcon: { fontSize: 16, color: Colors.violet3 },
  seloNfse: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: Colors.amberD, borderWidth: 1, borderColor: "rgba(251,191,36,0.35)" },
  seloNfseTxt: { fontSize: 10, fontWeight: "700", color: Colors.amber },
  serviceTag: { backgroundColor: Colors.violetD, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: Colors.border2 },
  serviceTagText: { fontSize: 10, color: Colors.violet3, fontWeight: "700", letterSpacing: 0.3 },
  right: { alignItems: "flex-end", gap: 2 },
  stockRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  stock: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  alertDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.red },
  price: { fontSize: 11, color: Colors.ink3 },
  seta: { fontSize: 12, lineHeight: 12, color: Colors.ink3 },
  entradaBtn: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center", marginLeft: 8, alignSelf: "center" },
  entradaTxt: { color: Colors.violet3, fontSize: 15, fontWeight: "800" },
  // Matcon M4 — chip "em 2 lotes" e a pilha que ele abre.
  lotesChip: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2 },
  lotesChipTxt: { fontSize: 10, color: Colors.violet3, fontWeight: "700" },
  lotesChipSeta: { fontSize: 8, color: Colors.violet3 },
  lotesBox: { backgroundColor: Colors.bg4, borderRadius: 12, padding: 12, marginHorizontal: 8, marginBottom: 8, borderWidth: 1, borderColor: Colors.border, gap: 6 },
  lotesResumo: { fontSize: 12, color: Colors.ink2, fontWeight: "700" },
  loteLinha: { flexDirection: "row", alignItems: "center", gap: 8 },
  loteCod: { flex: 1, minWidth: 0, fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  loteQty: { fontSize: 12, color: Colors.ink2, fontWeight: "600" },
  detail: { backgroundColor: Colors.bg4, borderRadius: 12, padding: 14, marginHorizontal: 8, marginBottom: 8, borderWidth: 1, borderColor: Colors.border },
  detailPhotoRow: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  detailGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4, flex: 1 },
  detailItem: { width: "30%", minWidth: 100, paddingVertical: 8, gap: 4 },
  detailLabel: { fontSize: 10, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5 },
  detailValue: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  variantRow: { flexDirection: "row", gap: 20, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  variantItem: { gap: 4 },
  variantColorDisplay: { flexDirection: "row", alignItems: "center", gap: 6 },
  variantDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: Colors.border },
  variantText: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  barcodeRow: { flexDirection: "row", gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  barcodeLabel: { fontSize: 11, color: Colors.ink3 },
  barcodeValue: { fontSize: 11, color: Colors.violet3, fontWeight: "600" },
  notesText: { fontSize: 11, color: Colors.ink3, marginTop: 6, fontStyle: "italic" },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  editBtn: { flex: 1, minWidth: 100, paddingVertical: 10, borderRadius: 8, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, alignItems: "center" },
  editBtnText: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  linkBtn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: "#7c3aed15", borderWidth: 1, borderColor: "#7c3aed40", alignItems: "center" },
  historicoBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderStyle: "solid", borderColor: Colors.border2 },
  linkBtnText: { fontSize: 12, color: "#7c3aed", fontWeight: "700" },
  deleteBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: Colors.redD, borderWidth: 1, borderColor: Colors.red + "33", alignItems: "center" },
  deleteBtnText: { fontSize: 12, color: Colors.red, fontWeight: "600" },
});

export default ProductRow;
