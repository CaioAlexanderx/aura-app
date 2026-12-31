// ============================================================
// AURA. -- VariantPickerModal
// Modal para selecionar variante de um produto (cor/tamanho/etc)
// Usado no PDV (Fase C) e na Venda retroativa (TransactionModal).
// FIX: herda cor/tamanho do produto pai quando variante nao tem atributos
// 08/05/2026: opcao "vender pai" mostra cor+tamanho do pai em vez de
// "Sem variante específica · genérico" — quando ha atributos no pai.
// 01/06/2026: prop opcional `blockOutOfStock` — quando true, variantes
// (e a opcao pai) com estoque <= 0 ficam DESABILITADAS e marcadas como
// "Esgotado", impedindo selecao. Usado na Troca (Step3) pra nao deixar
// o operador escolher um tamanho sem estoque (que falharia no submit com
// "Estoque insuficiente"). Default false preserva o comportamento atual
// do PDV/venda retroativa (que so sinaliza estoque baixo, sem bloquear).
// 11/10/2026: bipe confirma o tamanho. O Caixa lancava direto a variante do
// codigo bipado; agora abre este seletor com ela JA marcada ("Bipado") e os
// outros tamanhos a vista — Enter confirma, setas trocam. Um bipe novo com o
// seletor aberto confirma o tamanho marcado e segue para o proximo codigo.
// Tudo opcional (`keyboard`, `preselect*`, `onScanAgain`): Troca e venda
// retroativa continuam como estavam.
// 18/10/2026 (p-35): as variantes aparecem em ordem (cor, depois tamanho:
// PP, P, M, G, GG... e numeros em ordem) em vez da ordem de criacao, e a
// linha do produto pai ("Sem variante especifica") vai para o fim da lista.
// Setas, Enter e o tamanho bipado seguem a ordem exibida.
// 19/10/2026 (INC-2026-10-19-01): a linha do produto pai ("Sem variante
// especifica") saiu. Vender por ela baixava o estoque do pai e nenhum
// tamanho, enquanto Caixa, Estoque e Painel mostram a soma das variantes:
// a peca vendida continuava "disponivel". Regra (Produto, Nina): com pelo
// menos uma variante ativa, nao ha linha do pai; a lojista escolhe o
// tamanho. Variante ativa = a mesma lista que o seletor ja exibe
// (`activeVariants`, is_active !== false). Sem variante ativa o seletor
// segue como era: "Nenhuma variante ativa encontrada" e nada para escolher
// (a linha do pai so existia dentro da lista de variantes).
// 26/10/2026 (tq-55): a cor aparece com o nome que a lojista deu ("Passion",
// "Off", "Militar"), lido do sku_suffix, quando ele existe e difere do nome
// da paleta. Sem nome proprio, segue o hexToName. Ver utils/nomeDaCor.ts.
// 01/12/2026: codigo gravado em mais de um tamanho nao marca nenhum (marcava
// o primeiro e o Enter vendia o tamanho errado). E o bipe de codigo curto
// ("43") com o seletor aberto conta como bipe, nao so como Enter.
// 17/12/2026 (perfumaria, fase 0): variante com `nao_vende` (o tester) fica
// sempre desabilitada, com "Tester · não vende", em qualquer uso do seletor.
// O bipe do codigo de um tester nao marca nada: avisa (toast) e chama
// `onTesterBipado` (o Caixa fecha o seletor). Variante sem o campo: igual.
// 31/12/2026 (Caixa de uma mao): `confirmaBipado`. Etiqueta que e de um tamanho
// so entra sozinha, pelo mesmo onSelect do toque, com o preco que acabou de vir
// do servidor. Sem um tamanho certo, o seletor abre como sempre.
// ============================================================
import { useState, useEffect, useRef } from "react";
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { companiesApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { hexToName, nameToHex } from "@/utils/colorNames";
import { nomeDaCorDaVariante } from "@/utils/nomeDaCor";
import { criarDetector, OCIOSO_MS, CONFIRMA_OCIOSO_MS } from "@/utils/leituraRapida";
import { ordenarVariantes, type ChaveDeVariante } from "@/utils/ordemDeTamanhos";
import { precoDaVariante } from "@/utils/precoEfetivo";
import { variacoesEmCache, guardarVariacoes, mesmasVariacoes } from "@/utils/cacheDeVariacoes";
import { varianteNaoVende, MSG_TESTER_NAO_VENDE, ROTULO_TESTER_NO_SELETOR } from "@/utils/testerNoCaixa";
import { comAro, ehAro, rotuloComAro, segmentoDaLoja } from "@/utils/aroNaTela";
import { perguntaDoSeletor, trocaDoSeletor } from "@/components/screens/estoque/item-form/perfis";
import { toast } from "@/components/Toast";

/** Tempo em que o Enter e ignorado logo depois de o seletor marcar o tamanho
 *  bipado: leitor que manda Enter duas vezes (CR+LF) nao confirma sozinho. */
export var ENTER_LIBERADO_APOS_MS = 250;

export type VariantChoice = {
  id: string;
  label: string;
  price: number;
  stock: number;
  barcode?: string;
  /** De/Por (p-87): preço normal quando a variante está em promoção. */
  promoDe?: number | null;
};

var isWeb = Platform.OS === "web";

// 14/11/2026 (CP3): a tabela própria de nome → amostra saiu; vale a regra
// de sempre do app (nameToHex), que agora também lê a paleta única.
function toHex(val: string): string | null {
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  var m = val.match(/#[0-9a-fA-F]{6}/);
  if (m) return m[0];
  return nameToHex(val);
}

/** "Azul · M", como o seletor mostra (o Caixa usa o mesmo nome ao lançar a venda pelo histórico). */
export function rotuloDaVarianteDoSeletor(v: any, parentColor?: string, parentSize?: string): string { return getLabel(v, parentColor, parentSize); }
function getLabel(v: any, parentColor?: string, parentSize?: string): string {
  var attrs = v.attributes || [];
  var parts: string[] = [];
  for (var a of attrs) {
    if (!a.value) continue;
    if (/^#[0-9a-fA-F]{6}$/.test(a.value)) parts.push(nomeDaCorDaVariante(v, a.value));
    else parts.push(a.value);
  }
  // Fallback: if variant has no attributes, show parent info + suffix
  if (parts.length === 0) {
    var inherited: string[] = [];
    if (parentColor) inherited.push(hexToName(parentColor) || parentColor);
    if (parentSize) inherited.push(parentSize);
    var suffix = v.sku_suffix || "Variante";
    return inherited.length > 0 ? suffix + " · " + inherited.join(" · ") : suffix;
  }
  return parts.join(" · ");
}

// Cor e tamanho que decidem a ordem da lista. Cor pelo nome (o hex vira
// "Azul", "Preto"...); sem atributo nenhum, o sufixo do SKU faz as vezes de
// tamanho, como no rotulo.
function chaveDaVariante(v: any): ChaveDeVariante {
  var attrs = v.attributes || [];
  var cor: string | null = null;
  var tamanho: string | null = null;
  for (var a of attrs) {
    var val = a && a.value != null ? String(a.value).trim() : "";
    if (!val) continue;
    var nome = String((a && (a.attribute || a.name)) || "").trim().toLowerCase();
    var ehHex = /^#[0-9a-fA-F]{6}$/.test(val);
    if (cor === null && (nome === "cor" || ehHex)) cor = ehHex ? nomeDaCorDaVariante(v, val) : val;
    else if (tamanho === null && nome === "tamanho") tamanho = val;
  }
  if (attrs.length === 0 && v.sku_suffix) tamanho = String(v.sku_suffix);
  return { cor: cor, tamanho: tamanho };
}

function getColor(v: any, parentColor?: string): string | null {
  var attrs = v.attributes || [];
  for (var a of attrs) {
    var h = toHex(a.value || "");
    if (h) return h;
  }
  // Fallback to parent color
  if (parentColor) return toHex(parentColor);
  return null;
}

export function VariantPickerModal({
  visible, product, onSelect, onClose, blockOutOfStock = false,
  keyboard = false, preselectVariantId = null, preselectBarcode = null, onScanAgain, aceitaCurto, onTesterBipado, onAvisarChegada, confirmaBipado = false,
}: {
  visible: boolean;
  product: { id: string; name: string; price: number; color?: string; size?: string; stock?: number; emPromocao?: boolean; precoEfetivo?: number | null; lojaDonaId?: string | null } | null;
  onSelect: (variant: VariantChoice) => void;
  onClose: () => void;
  blockOutOfStock?: boolean;
  /** Enter confirma a variante marcada; setas trocam. So o Caixa liga. */
  keyboard?: boolean;
  /** Variante que o bipe identificou: abre ja marcada. */
  preselectVariantId?: string | null;
  /** Codigo bipado: marca a variante que tem esse codigo de barras. */
  preselectBarcode?: string | null;
  /** Bipe com o seletor aberto, depois de confirmar a variante marcada. */
  onScanAgain?: (code: string) => void;
  /** A loja tem este codigo curto? (ver useGlobalBarcodeScanner) */
  aceitaCurto?: (code: string) => boolean;
  /** O bipe caiu num tester (nao vende): o aviso ja saiu; quem usa decide o resto. */
  onTesterBipado?: () => void;
  /** 30/12/2026: avisar quando chegar. So aparece com algum tamanho sem peca; quem usa fecha o seletor e abre a folha. */
  onAvisarChegada?: (produto: { id: string }) => void;
  /** O tamanho da etiqueta bipada entra sem abrir o seletor. */
  confirmaBipado?: boolean;
}) {
  var { company, availableCompanies } = useAuthStore();
  var [variants, setVariants] = useState<any[]>([]);
  var [loading, setLoading] = useState(false);
  var [selId, setSelId] = useState<string | null>(null);
  var [bipadoId, setBipadoId] = useState<string | null>(null);
  var enterLiberadoEm = useRef(0);
  var scrollRef = useRef<any>(null);
  var posicoes = useRef<Record<string, number>>({});
  var vivo = useRef<any>({});

  // 17/11/2026 (p-150): "carga" muda quando chega a primeira lista deste
  // produto (do cache ou do servidor). A busca de trás, com o cache já na
  // tela, atualiza preço e estoque sem mexer no tamanho marcado.
  var [carga, setCarga] = useState(0);
  // Com `confirmaBipado`: o produto cuja lista ja veio do servidor (ou a guardada,
  // sem rede), e se a etiqueta nao decidiu e o seletor tem de aparecer.
  var [listaDe, setListaDe] = useState<string | null>(null);
  var [semDecidir, setSemDecidir] = useState(false);
  var decideSozinho = confirmaBipado && !!(preselectVariantId || preselectBarcode);
  useEffect(function() {
    setListaDe(null);
    if (!visible || !product || !company?.id) { setVariants([]); return; }
    var companyId = company.id;
    var productId = product.id;
    var ativo = true;
    var doCache = variacoesEmCache(companyId, productId);
    if (doCache) {
      setVariants(doCache);
      setLoading(false);
      setCarga(function(n) { return n + 1; });
    } else {
      setLoading(true);
      setVariants([]); // bipe em sequência troca o produto com o seletor aberto
    }
    companiesApi.variants(companyId, productId)
      .then(function(res) {
        var lista = res.variants || [];
        guardarVariacoes(companyId, productId, lista);
        if (!ativo) return;
        if (doCache) {
          if (!mesmasVariacoes(doCache, lista)) setVariants(lista);
        } else {
          setVariants(lista);
          setCarga(function(n) { return n + 1; });
        }
        setListaDe(productId);
      })
      .catch(function() {
        if (!ativo) return;
        setListaDe(productId);
        if (doCache) return; // sem rede: fica o que veio do cache
        setVariants([]);
        setCarga(function(n) { return n + 1; });
      })
      .finally(function() { if (ativo) setLoading(false); });
    return function() { ativo = false; };
  }, [visible, product?.id, company?.id]);

  var activeVariants = ordenarVariantes(
    variants.filter(function(v: any) { return v.is_active !== false; }),
    chaveDaVariante,
  );
  var parentColor = (product && product.color) || "";
  var parentSize = (product && product.size) || "";

  function escolhaDe(v: any): VariantChoice {
    // De/Por (p-87): preço da promoção quando vier (a da variante, ou a do
    // produto para variante sem preço próprio). Backend antigo = de sempre.
    var pv = precoDaVariante(v, product || { price: 0 });
    return { id: v.id, label: getLabel(v, parentColor, parentSize), price: pv.price, stock: parseInt(v.stock_qty) || 0, barcode: v.barcode, ...(pv.promoDe != null ? { promoDe: pv.promoDe } : {}) };
  }
  function bloqueada(v: any): boolean {
    if (varianteNaoVende(v)) return true;
    return blockOutOfStock && (parseInt(v.stock_qty) || 0) <= 0;
  }

  // Tamanho bipado ja marcado quando as variantes chegam.
  useEffect(function() {
    if (!visible) { setSelId(null); setBipadoId(null); return; }
    var comOCodigo = preselectBarcode ? activeVariants.filter(function(v: any) { return v.barcode && String(v.barcode) === preselectBarcode; }) : [];
    if (comOCodigo.length > 1) {
      // O mesmo codigo em varios tamanhos: o bipe nao decide por ninguem.
      setSelId(null);
      setBipadoId(null);
      enterLiberadoEm.current = Date.now() + ENTER_LIBERADO_APOS_MS;
      return;
    }
    var alvo = (preselectVariantId ? activeVariants.find(function(v: any) { return v.id === preselectVariantId; }) : null)
      || comOCodigo[0] || null;
    // Tester bipado: nao marca, avisa e nao entra no carrinho.
    if (alvo && varianteNaoVende(alvo)) {
      setSelId(null);
      setBipadoId(null);
      toast.error(MSG_TESTER_NAO_VENDE);
      if (onTesterBipado) onTesterBipado();
      return;
    }
    if (alvo && bloqueada(alvo)) alvo = null;
    setSelId(alvo ? alvo.id : null);
    setBipadoId(alvo ? alvo.id : null);
    enterLiberadoEm.current = Date.now() + ENTER_LIBERADO_APOS_MS;
    // 17/11/2026 (p-150): "carga" no lugar de "variants" — a atualização de
    // trás (cache já na tela) não desmarca o tamanho escolhido nas setas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, carga, preselectVariantId, preselectBarcode, product?.id]);

  // Caixa de uma mao: a etiqueta de um tamanho entra sozinha.
  useEffect(function() {
    if (!visible || !decideSozinho || !product || listaDe !== product.id) { setSemDecidir(false); return; }
    var daEtiqueta = activeVariants.filter(function(v: any) {
      return preselectVariantId ? v.id === preselectVariantId : !!v.barcode && String(v.barcode) === preselectBarcode;
    });
    // O tester ja avisou e fechou, no efeito de cima.
    if (daEtiqueta.length === 1 && varianteNaoVende(daEtiqueta[0])) return;
    if (daEtiqueta.length === 1 && !bloqueada(daEtiqueta[0])) onSelect(escolhaDe(daEtiqueta[0]));
    else setSemDecidir(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, decideSozinho, listaDe, product?.id, preselectVariantId, preselectBarcode]);

  // A variante marcada fica a vista (lista longa de tamanhos).
  useEffect(function() {
    if (!selId || !scrollRef.current || typeof scrollRef.current.scrollTo !== "function") return;
    var y = posicoes.current[selId];
    if (typeof y === "number") scrollRef.current.scrollTo({ y: Math.max(0, y - 120), animated: false });
  }, [selId, loading]);

  vivo.current = { activeVariants: activeVariants, selId: selId, onSelect: onSelect, onScanAgain: onScanAgain, aceitaCurto: aceitaCurto, escolhaDe: escolhaDe, bloqueada: bloqueada };

  // Teclado (web): Enter confirma, setas trocam, bipe novo confirma e segue.
  useEffect(function() {
    if (!isWeb || !keyboard || !visible || typeof window === "undefined") return;
    var det = criarDetector();
    var timer: any = null;

    function marcada(): VariantChoice | null {
      var L = vivo.current;
      var v = L.activeVariants.find(function(x: any) { return x.id === L.selId; });
      return v && !L.bloqueada(v) ? L.escolhaDe(v) : null;
    }
    function bipeNovo(curto?: string | null) {
      timer = null;
      var code = curto || det.leitura();
      if (!code) return;
      det.reset();
      var L = vivo.current;
      var atual = marcada();
      if (!atual || !L.onScanAgain) return; // nada marcado: o bipe nao decide por ninguem
      L.onSelect(atual);
      L.onScanAgain(code);
    }
    function mover(passo: number) {
      var L = vivo.current;
      var ids = L.activeVariants.filter(function(v: any) { return !L.bloqueada(v); }).map(function(v: any) { return v.id; });
      if (!ids.length) return;
      var i = ids.indexOf(L.selId);
      var prox = i < 0 ? (passo > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, i + passo));
      setSelId(ids[prox]);
    }
    function aoTecla(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Enter") {
        // preventDefault tambem impede o Enter de "clicar" o botao que ficou
        // com o foco atras do seletor.
        e.preventDefault();
        // E nao chega ao "x" do seletor, que recebe o foco quando ele abre:
        // o Enter do bipe seguinte fechava o seletor do item novo.
        e.stopPropagation();
        if (timer) { clearTimeout(timer); timer = null; }
        if (det.leitura()) { bipeNovo(); return; }
        var curto = det.curta();
        if (curto && vivo.current.aceitaCurto && vivo.current.aceitaCurto(curto)) { bipeNovo(curto); return; }
        det.reset();
        if (e.repeat || Date.now() < enterLiberadoEm.current) return;
        var atual = marcada();
        if (atual) vivo.current.onSelect(atual);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        mover(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (e.key && e.key.length === 1 && !e.repeat) {
        det.tecla(e.key, e.timeStamp || Date.now());
        if (timer) clearTimeout(timer);
        timer = setTimeout(function() { bipeNovo(); }, OCIOSO_MS + CONFIRMA_OCIOSO_MS);
      }
    }
    window.addEventListener("keydown", aoTecla, true);
    return function() {
      window.removeEventListener("keydown", aoTecla, true);
      if (timer) clearTimeout(timer);
    };
  }, [keyboard, visible]);

  if (!visible || !product) return null;
  if (decideSozinho && !semDecidir) return null;
  var parentHex = parentColor ? toHex(parentColor) : null;
  // 29/12/2026: "Aro 18" e "Qual aro?" em Joias; a pergunta segue a frente da
  // loja dona do produto. O rótulo que vai para a venda continua o gravado.
  var frente = segmentoDaLoja(company, availableCompanies, product.lojaDonaId);
  var soAros = activeVariants.length > 0 && activeVariants.every(function(v: any) { return ehAro(frente, chaveDaVariante(v).tamanho); });
  var pergunta = soAros ? "Qual aro?" : perguntaDoSeletor(frente);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.header}>
            <Text style={s.title}>{pergunta}</Text>
            <Pressable onPress={onClose} style={s.closeBtn}><Text style={s.closeText}>x</Text></Pressable>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, marginBottom: 8 }}>
            {parentColor ? <View style={[s.parentDot, { backgroundColor: parentHex || parentColor }]} /> : null}
            <Text style={s.productName} numberOfLines={1}>{product.name}</Text>
            {parentSize ? <Text style={s.sizeBadge}>{comAro(frente, parentSize)}</Text> : null}
          </View>

          {loading ? (
            <View style={{ paddingVertical: 30, alignItems: "center" }}>
              <ActivityIndicator color={Colors.violet3} />
            </View>
          ) : activeVariants.length === 0 ? (
            <View style={{ paddingVertical: 20, alignItems: "center" }}>
              <Text style={s.empty}>Nenhuma variante ativa encontrada</Text>
            </View>
          ) : (
            <ScrollView ref={scrollRef} style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8, padding: 16 }}>
              {activeVariants.map(function(v: any) {
                var label = getLabel(v, parentColor, parentSize);
                var pv = precoDaVariante(v, product);
                var effectivePrice = pv.price;
                var stock = parseInt(v.stock_qty) || 0;
                var hex = getColor(v, parentColor);
                var tester = varianteNaoVende(v);
                var disabled = tester || (blockOutOfStock && stock <= 0);
                var marcadaAqui = selId === v.id;
                return (
                  <Pressable
                    key={v.id}
                    testID={"variante-" + v.id}
                    aria-selected={marcadaAqui}
                    onLayout={function(e: any) { posicoes.current[v.id] = e.nativeEvent.layout.y; }}
                    disabled={disabled}
                    onPress={disabled ? undefined : function() { onSelect({ id: v.id, label: label, price: effectivePrice, stock: stock, barcode: v.barcode, ...(pv.promoDe != null ? { promoDe: pv.promoDe } : {}) }); }}
                    style={[
                      s.variantRow,
                      disabled && s.variantRowDisabled,
                      marcadaAqui && s.variantRowSel,
                      isWeb && !disabled && { cursor: "pointer", transition: "all 0.15s ease" } as any,
                    ]}>
                    {hex && <View style={[s.colorDot, { backgroundColor: hex }]} />}
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={s.variantLabel}>{rotuloComAro(frente, label)}</Text>
                        {bipadoId === v.id && <Text style={s.bipadoBadge}>Bipado</Text>}
                      </View>
                      <Text style={s.variantMeta}>
                        {pv.promoDe != null ? "de R$ " + pv.promoDe.toFixed(2).replace(".", ",") + " por " : ""}R$ {effectivePrice.toFixed(2).replace(".", ",")}
                        {disabled ? "" : " · " + stock + " un"}
                        {v.barcode ? " · ..." + String(v.barcode).slice(-4) : ""}
                      </Text>
                    </View>
                    {tester ? (
                      <View style={s.testerBadge} testID={"tester-" + v.id}><Text style={s.testerText}>{ROTULO_TESTER_NO_SELETOR}</Text></View>
                    ) : disabled ? (
                      <View style={s.esgotadoBadge}><Text style={s.esgotadoText}>Esgotado</Text></View>
                    ) : (
                      <View style={[s.stockBadge, stock < 3 && { backgroundColor: Colors.redD }]}>
                        <Text style={[s.stockText, stock < 3 && { color: Colors.red }]}>{stock}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
              {/* 19/10 (INC-2026-10-19-01): sem linha do produto pai. Ela so
                 aparecia aqui, com variante ativa na lista, e vendia sem
                 baixar tamanho nenhum. */}
            </ScrollView>
          )}
          {onAvisarChegada && product && !loading && activeVariants.some(function(v: any) { return (parseInt(v.stock_qty) || 0) <= 0; }) && (
            <Pressable onPress={function() { onAvisarChegada!({ id: product!.id }); }} accessibilityRole="button" testID="seletor-avisar-chegada" style={s.avisarChegada}>
              <Text style={s.avisarChegadaText}>Avisar quando chegar</Text>
            </Pressable>
          )}
          {isWeb && keyboard && !loading && activeVariants.length > 0 && (
            <View style={s.footer}>
              <Text style={s.footerText}>
                {selId ? "Enter confirma · ↑ ↓ troca " + (soAros ? "o aro" : trocaDoSeletor(frente)) + " · Esc cancela" : "↑ ↓ escolhe · Enter confirma · Esc cancela"}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

var s = StyleSheet.create({
  backdrop: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", zIndex: 200 },
  sheet: { backgroundColor: Colors.bg3, borderRadius: 20, maxWidth: 440, width: "90%", borderWidth: 1, borderColor: Colors.border2, overflow: "hidden" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4 },
  title: { fontSize: 17, fontWeight: "700", color: Colors.ink },
  closeBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center" },
  closeText: { fontSize: 16, color: Colors.ink3, fontWeight: "600" },
  avisarChegada: { minHeight: 44, marginHorizontal: 20, marginBottom: 14, borderRadius: 22, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  avisarChegadaText: { fontSize: 13.5, fontWeight: "600", color: Colors.ink },
  productName: { fontSize: 13, color: Colors.ink3, flex: 1 },
  parentDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  sizeBadge: { fontSize: 9, fontWeight: "700", color: Colors.violet3, backgroundColor: Colors.violetD, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, overflow: "hidden" },
  empty: { fontSize: 13, color: Colors.ink3 },
  variantRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: Colors.bg4, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border,
  },
  variantRowSel: {
    borderColor: Colors.violet3,
    borderWidth: 2,
    padding: 13,
    backgroundColor: "rgba(124,58,237,0.16)",
  },
  bipadoBadge: {
    fontSize: 9, fontWeight: "800", color: "#fff", backgroundColor: Colors.violet,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: "hidden",
    textTransform: "uppercase", letterSpacing: 0.5,
  },
  footer: { paddingHorizontal: 20, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  footerText: { fontSize: 11, color: Colors.ink3, textAlign: "center" },
  variantRowDisabled: {
    opacity: 0.5,
    backgroundColor: "rgba(255,255,255,0.02)",
  },
  colorDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.2)" },
  variantLabel: { fontSize: 14, color: Colors.ink, fontWeight: "600" },
  variantMeta: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  stockBadge: {
    backgroundColor: Colors.violetD, borderRadius: 8,
    minWidth: 32, height: 32, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: Colors.border2,
  },
  stockText: { fontSize: 12, color: Colors.violet3, fontWeight: "700" },
  esgotadoBadge: {
    backgroundColor: Colors.redD, borderRadius: 999,
    paddingHorizontal: 10, height: 26, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "rgba(248,113,113,0.3)",
  },
  esgotadoText: { fontSize: 10, color: Colors.red, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  testerBadge: {
    backgroundColor: Colors.bg3, borderRadius: 999,
    paddingHorizontal: 10, height: 26, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: Colors.border2,
  },
  testerText: { fontSize: 11, color: Colors.ink3, fontWeight: "700" },
});

export default VariantPickerModal;
