// ============================================================
// AURA. — Estoque · Modal de Importação DANFE (XML NF-e)
//
// Fluxo: usuário seleciona XML da NF-e → parser extrai itens →
// tabela editável (nome, preço venda, custo, NCM, cor, categoria) →
// markup bulk opcional → botão Importar cria produtos via API.
//
// Fix #4 (08/05): coluna Custo agora é TextInput editável.
// applyBulkMarkup usa cost_edit como base de cálculo.
// handleImport salva o custo real ao criar o produto.
//
// NCM (08/05): coluna NCM adicionada com TextInput 8 dígitos,
// badge ✓/n/8/💡. O 💡 e um BOTAO: a sugestao so entra no clique.
// Inferência compartilhada com o ItemFormModal via utils/ncm.ts.
//
// Fix #5 (08/05): overlay usa position: fixed (web) para garantir
// que o modal abre sempre na viewport, mesmo com ScrollView rolada.
//
// Fix light mode (08/05): panel/overlay backdrop, markupInput, rowEven
// e cellInput tinham backgrounds dark-only (rgba(255,255,255,0.0X) e
// "#1a1528") que ficavam invisiveis ou ilegiveis no modo claro. Trocados
// por ternarios theme-aware via IS_DARK_MODE — mesmo padrao usado em
// outros panels da DNA TrocaModal. IS_DARK_MODE eh fixado em module-load
// (toggle de tema dispara reload via useThemeStore.toggle), entao o
// ternario dentro de StyleSheet.create resolve corretamente no boot.
// ============================================================
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";

import { companiesApi } from "@/services/api";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { maskCurrency, unmaskNumber } from "@/utils/masks";
import { suggestNcm } from "@/utils/ncm";
// 28/12/2026 ("compro por rolo, vendo por metro"): com matcon_enabled, a
// conferência é a tela por item (conversao/EntradaMatcon), com conversão,
// lote e registro da compra. A tabela daqui é a das lojas sem Matcon.
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { readMatconSettings } from "@/constants/matcon";
import { EntradaMatcon } from "./conversao/EntradaMatcon";
import { lerNota, type NotaLida } from "./chegou/lerNota";

const IS_WEB = Platform.OS === "web";

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface DanfeItem {
  description: string;
  ncm: string;
  quantity: number;
  unit_value: number;
  unit_cost: number;
  total_value: number;
}

interface EditableItem extends DanfeItem {
  name: string;
  price: string;      // maskCurrency — preço de venda
  cost_edit: string;  // maskCurrency — custo editável; base do markup
  ncm_edit: string;   // 8 dígitos — editável
  color: string;
  category: string;
  selected: boolean;
}

interface DanfeImportModalProps {
  visible: boolean;
  companyId: string;
  onClose: () => void;
  onSuccess: () => void;
  /** Nome da loja que recebe, para a conferência do Matcon. */
  lojaNome?: string | null;
}

// ─── NCM ─────────────────────────────────────────────────────────────
// A tabela era local e DIVERGIA da do cadastro de produto -- bota aqui era
// 64031990, la 64039190, e ninguem tinha reparado. Agora as duas telas leem
// utils/ncm.ts. Aqui NAO passamos categoria: a coluna nasce chumbada em
// "Calçados" pra toda linha do XML, e default nao e escolha da lojista --
// usar isso como veto vetaria toda loja que não vende calçado.
// 15/10/2026 (INC-2026-10-15-01): a categoria nasce VAZIA (sem categoria) e
// as opcoes sao as categorias DA LOJA (mesmas do cadastro de produto).

// ─── Utilitários ─────────────────────────────────────────────────────────────

function applyMarkup(costBrl: number, pct: number): string {
  const price = costBrl * (1 + pct / 100);
  return maskCurrency(String(Math.round(price * 100)));
}

const MARKUP_PRESETS = [30, 50, 80, 100, 150];

// 15/10/2026 (INC-2026-10-15-01): o backend (POST /companies/:id/products)
// le `cost_price` e `stock_qty`. O modal mandava `cost` e `stock`, que sumiam
// em silencio: 397 produtos da loja Geisiane entraram com custo e estoque 0.
// Corpo de criacao isolado aqui pra um teste segurar os nomes dos campos.
export function montarCorpoProdutoNovo(it: EditableItem) {
  const cost = parseInt(unmaskNumber(it.cost_edit) || "0", 10) / 100;
  const price = parseInt(unmaskNumber(it.price) || "0", 10) / 100;
  return {
    name: it.name,
    price,
    cost_price: cost,
    ncm: it.ncm_edit || null,
    color: it.color || null,
    category: it.category || null,
    stock_qty: it.quantity,
  };
}

// ─── Componente principal ────────────────────────────────────────────────────

export function DanfeImportModal({
  visible,
  companyId,
  onClose,
  onSuccess,
  lojaNome,
}: DanfeImportModalProps) {
  const [notaMatcon, setNotaMatcon] = useState<NotaLida | null>(null);
  const [step, setStep] = useState<"upload" | "review" | "importing" | "done">("upload");
  const [items, setItems] = useState<EditableItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [markupPct, setMarkupPct] = useState("");
  const [failedCount, setFailedCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { settings: pdvSettings } = usePdvSettings();
  const matcon = readMatconSettings(pdvSettings as any);
  const matconEnabled = matcon.matcon_enabled;
  // 15/10/2026: categorias DA LOJA (mesma fonte e mesma chave de cache do
  // cadastro de produto, useProductCategories). Sempre da empresa recebida
  // por prop: no consolidado multi-CNPJ a importacao e da loja escolhida.
  const { data: categoriasRaw } = useQuery({
    queryKey: ["product-categories", companyId, "product"],
    queryFn: () => companiesApi.productCategories(companyId, "product"),
    enabled: !!companyId && visible,
    staleTime: 60000,
  });
  const categoriasDaLoja: string[] = useMemo(() => {
    const arr = (categoriasRaw as any)?.categories;
    if (!Array.isArray(arr)) return [];
    return arr.map((c: any) => String(c?.name || "").trim()).filter(Boolean);
  }, [categoriasRaw]);
  const updateItem = useCallback(
    (idx: number, field: keyof EditableItem, value: string | boolean) => {
      setItems(prev =>
        prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it))
      );
    },
    []
  );

  const toggleAll = useCallback((checked: boolean) => {
    setItems(prev => prev.map(it => ({ ...it, selected: checked })));
  }, []);

  // ── Fix #4: markup agora usa cost_edit como base ──────────────────────────
  const applyBulkMarkup = useCallback((pct: number) => {
    setItems(prev =>
      prev.map(it => {
        if (!it.selected) return it;
        const baseCost = parseInt(unmaskNumber(it.cost_edit) || "0") / 100;
        return { ...it, price: applyMarkup(baseCost, pct) };
      })
    );
  }, []);

  // Aplica a categoria a todas as linhas SELECIONADAS (mesma regra da margem).
  const applyBulkCategory = useCallback((cat: string) => {
    setItems(prev => prev.map(it => (it.selected ? { ...it, category: cat } : it)));
  }, []);

  function handleFileChange(e: any) {
    const file = e.target?.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = evt => {
      try {
        const xmlText = evt.target?.result as string;
        if (matconEnabled) {
          const lidaMatcon = lerNota(xmlText, file.name);
          if (lidaMatcon.ok) setNotaMatcon(lidaMatcon.nota);
          else setError("Nenhum item encontrado no XML. Verifique se é um arquivo NF-e válido.");
          return;
        }
        const parsed = parseDanfeXml(xmlText);
        if (!parsed.length) {
          setError("Nenhum item encontrado no XML. Verifique se é um arquivo NF-e válido.");
          return;
        }
        setItems(
          parsed.map(it => ({
            ...it,
            name: it.description,
            price: maskCurrency(String(Math.round(it.unit_value * 100))),
            cost_edit: maskCurrency(String(Math.round(it.unit_cost * 100))),
            ncm_edit: it.ncm || "",
            color: "",
            category: "",
            selected: true,
          }))
        );
        setStep("review");
      } catch {
        setError("Erro ao ler o arquivo XML. Verifique se é uma NF-e válida.");
      }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    const selected = items.filter(it => it.selected);
    if (!selected.length) return;
    setImporting(true);
    setStep("importing");
    let count = 0;
    let falhas = 0;
    setFailedCount(0);
    for (const it of selected) {
      try {
        // Custo e NCM editados (montarCorpoProdutoNovo).
        await companiesApi.createProduct(companyId, montarCorpoProdutoNovo(it));
        count++;
        setImportedCount(count);
      } catch {
        // Um item com erro nao derruba os demais, mas agora e CONTADO: o
        // resumo diz "X importados, Y com erro" (antes sumia em silencio).
        falhas++;
      }
    }
    setImporting(false);
    setStep("done");
    setImportedCount(count);
    setFailedCount(falhas);
  }

  function handleClose() {
    setNotaMatcon(null);
    setStep("upload");
    setItems([]);
    setError(null);
    setMarkupPct("");
    setImportedCount(0);
    setFailedCount(0);
    onClose();
  }

  function handleSuccess() {
    handleClose();
    onSuccess();
  }

  if (!visible) return null;

  if (matconEnabled && notaMatcon) {
    return (
      <EntradaMatcon
        companyId={companyId} lojaNome={lojaNome} nota={notaMatcon} matcon={matcon} categorias={categoriasDaLoja}
        onClose={handleClose} onSuccess={handleSuccess}
      />
    );
  }

  const selectedCount = items.filter(i => i.selected).length;
  const allSelected = items.length > 0 && selectedCount === items.length;

  return (
    // Fix #5: position fixed garante overlay na viewport mesmo com scroll
    <View style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFillObject} onPress={handleClose} />

      {step === "upload" && (
        <View style={[s.panel, s.panelUpload]}>
          <View style={s.panelHeader}>
            <Text style={s.panelTitle}>Importar nota do fornecedor</Text>
            <Pressable onPress={handleClose} style={s.closeBtn}>
              <Text style={s.closeBtnTxt}>✕</Text>
            </Pressable>
          </View>

          <View style={s.uploadBody}>
            <View style={s.uploadIcon}>
              <Text style={s.uploadIconTxt}>📄</Text>
            </View>
            <Text style={s.uploadTitle}>Escolha o arquivo XML da nota</Text>
            <Text style={s.uploadSub}>
              É o arquivo que o fornecedor manda junto com a nota (termina em
              .xml). Cadastramos os produtos e damos entrada no estoque.
            </Text>

            {error && (
              <View style={s.errorBox}>
                <Text style={s.errorTxt}>{error}</Text>
              </View>
            )}

            {IS_WEB && (
              <>
                <input
                  ref={fileInputRef as any}
                  type="file"
                  accept=".xml,text/xml,application/xml"
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
                <Pressable
                  style={s.uploadBtn}
                  onPress={() => (fileInputRef.current as any)?.click()}
                >
                  <Text style={s.uploadBtnTxt}>Selecionar arquivo XML</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}

      {step === "review" && (
        <View style={[s.panel, s.panelWide]}>
          <View style={s.panelHeader}>
            <View>
              <Text style={s.panelTitle}>Revisar produtos da NF-e</Text>
              <Text style={s.panelSub}>
                {items.length} produto{items.length !== 1 ? "s" : ""} encontrado
                {items.length !== 1 ? "s" : ""} · {selectedCount} selecionado
                {selectedCount !== 1 ? "s" : ""}
              </Text>
            </View>
            <Pressable onPress={handleClose} style={s.closeBtn}>
              <Text style={s.closeBtnTxt}>✕</Text>
            </Pressable>
          </View>

          {/* Markup bulk */}
          <View style={s.markupRow}>
            <Text style={s.markupLabel}>Aplicar margem (%):</Text>
            <View style={s.markupPresets}>
              {MARKUP_PRESETS.map(p => (
                <Pressable
                  key={p}
                  style={s.markupPresetBtn}
                  onPress={() => {
                    setMarkupPct(String(p));
                    applyBulkMarkup(p);
                  }}
                >
                  <Text style={s.markupPresetTxt}>{p}%</Text>
                </Pressable>
              ))}
            </View>
            <View style={s.markupCustom}>
              <TextInput
                style={s.markupInput}
                value={markupPct}
                onChangeText={setMarkupPct}
                placeholder="custom %"
                keyboardType="numeric"
                placeholderTextColor={Colors.ink3}
              />
              <Pressable
                style={s.markupApplyBtn}
                onPress={() => {
                  const n = parseFloat(markupPct.replace(",", "."));
                  if (!isNaN(n)) applyBulkMarkup(n);
                }}
              >
                <Text style={s.markupApplyTxt}>Aplicar</Text>
              </Pressable>
            </View>
          </View>

          {/* Categoria em massa — categorias da loja, mesmo estilo da margem */}
          {categoriasDaLoja.length > 0 && (
            <View style={s.markupRow} testID="danfe-categoria-massa">
              <Text style={s.markupLabel}>Aplicar categoria às linhas selecionadas:</Text>
              <View style={s.markupPresets}>
                {categoriasDaLoja.map(c => (
                  <Pressable
                    key={c}
                    testID={"danfe-categoria-massa-" + c}
                    style={s.markupPresetBtn}
                    onPress={() => applyBulkCategory(c)}
                  >
                    <Text style={s.markupPresetTxt}>{c}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Tabela */}
          <ScrollView horizontal showsHorizontalScrollIndicator style={s.tableScroll}>
            <View style={s.table}>
              {/* Cabeçalho */}
              <View style={[s.tableRow, s.tableHead]}>
                <Pressable
                  style={[s.colCheck]}
                  onPress={() => toggleAll(!allSelected)}
                >
                  <View style={[s.checkbox, allSelected && s.checkboxChecked]}>
                    {allSelected && <Text style={s.checkmark}>✓</Text>}
                  </View>
                </Pressable>
                <Text style={[s.colHdr, s.colName]}>Produto</Text>
                <Text style={[s.colHdr, s.colQty]}>Qtd</Text>
                <Text style={[s.colHdr, s.colCost]}>Custo NF</Text>
                <Text style={[s.colHdr, s.colPrice]}>Preço venda</Text>
                <Text style={[s.colHdr, s.colNcm]}>NCM</Text>
                <Text style={[s.colHdr, s.colColor]}>Cor</Text>
                <Text style={[s.colHdr, s.colCat]}>Categoria</Text>
              </View>

              {/* Linhas */}
              {items.map((it, idx) => {
                const ncmLen = it.ncm_edit.length;
                const ncmSuggestion = suggestNcm(it.name);
                return (
                  <View
                    key={idx}
                    style={[
                      s.tableRow,
                      idx % 2 === 0 ? s.rowEven : s.rowOdd,
                      !it.selected && s.rowDeselected,
                    ]}
                  >
                    {/* Check */}
                    <Pressable
                      style={s.colCheck}
                      onPress={() => updateItem(idx, "selected", !it.selected)}
                    >
                      <View style={[s.checkbox, it.selected && s.checkboxChecked]}>
                        {it.selected && <Text style={s.checkmark}>✓</Text>}
                      </View>
                    </Pressable>

                    {/* Nome */}
                    <View style={s.colName}>
                      <TextInput
                        value={it.name}
                        onChangeText={v => updateItem(idx, "name", v)}
                        style={s.cellInput}
                        placeholderTextColor={Colors.ink3}
                      />
                    </View>

                    {/* Qtd */}
                    <View style={s.colQty}>
                      <Text style={s.cellText}>{it.quantity}</Text>
                    </View>

                    {/* Custo NF — Fix #4: editável */}
                    <TextInput
                      value={it.cost_edit}
                      keyboardType="numeric"
                      onChangeText={v =>
                        updateItem(idx, "cost_edit", maskCurrency(unmaskNumber(v)))
                      }
                      style={[s.cellInput, s.colCost] as any}
                      placeholderTextColor={Colors.ink3}
                    />

                    {/* Preço venda */}
                    <TextInput
                      value={it.price}
                      keyboardType="numeric"
                      onChangeText={v =>
                        updateItem(idx, "price", maskCurrency(unmaskNumber(v)))
                      }
                      style={[s.cellInput, s.colPrice] as any}
                      placeholderTextColor={Colors.ink3}
                    />

                    {/* NCM — badge + sugestão */}
                    <View style={[s.colNcm, { position: "relative", flexDirection: "row", alignItems: "center" }]}>
                      <TextInput
                        value={it.ncm_edit}
                        onChangeText={v =>
                          updateItem(idx, "ncm_edit", v.replace(/\D/g, "").slice(0, 8))
                        }
                        keyboardType="number-pad"
                        maxLength={8}
                        placeholder="00000000"
                        placeholderTextColor={Colors.ink3}
                        style={[s.cellInput, { flex: 1, paddingRight: 28 }]}
                      />
                      <Pressable
                        style={[
                          s.ncmBadgeCell,
                          ncmLen === 8
                            ? s.ncmBadgeValid
                            : ncmLen > 0
                              ? s.ncmBadgePartial
                              : s.ncmBadgeEmpty,
                        ]}
                        onPress={
                          ncmSuggestion && ncmLen < 8
                            ? () => updateItem(idx, "ncm_edit", ncmSuggestion.ncm)
                            : undefined
                        }
                      >
                        <Text style={s.ncmBadgeTxt}>
                          {ncmLen === 8
                            ? "✓"
                            : ncmLen > 0
                              ? ncmLen + "/8"
                              : ncmSuggestion
                                ? "💡"
                                : "—"}
                        </Text>
                      </Pressable>
                    </View>

                    {/* Cor */}
                    <TextInput
                      value={it.color}
                      onChangeText={v => updateItem(idx, "color", v)}
                      placeholder="ex: preto"
                      style={[s.cellInput, s.colColor]}
                      placeholderTextColor={Colors.ink3}
                    />

                    {/* Categoria */}
                    {IS_WEB ? (
                      <select
                        value={it.category}
                        onChange={e => updateItem(idx, "category", (e.target as any).value)}
                        style={{
                          width: 110,
                          height: 32,
                          background: "transparent",
                          border: "none",
                          color: Colors.ink,
                          fontSize: 12,
                          cursor: "pointer",
                        } as any}
                      >
                        <option value="">Sem categoria</option>
                        {/* categoria que nao esta mais na lista da loja continua
                            visivel ate a lojista trocar */}
                        {it.category && !categoriasDaLoja.includes(it.category) && (
                          <option value={it.category}>{it.category}</option>
                        )}
                        {categoriasDaLoja.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <Text style={[s.cellText, s.colCat]}>{it.category || "Sem categoria"}</Text>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>

          <View style={s.panelFooter}>
            <Pressable style={s.cancelBtn} onPress={handleClose}>
              <Text style={s.cancelBtnTxt}>Cancelar</Text>
            </Pressable>
            <Pressable
              testID="danfe-importar"
              style={[s.importBtn, selectedCount === 0 && s.importBtnDisabled]}
              onPress={selectedCount > 0 ? handleImport : undefined}
            >
              <Text style={s.importBtnTxt}>
                Importar {selectedCount} produto{selectedCount !== 1 ? "s" : ""}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === "importing" && (
        <View style={[s.panel, s.panelSmall]}>
          <View style={s.importingBody}>
            <ActivityIndicator size="large" color={Colors.violet} />
            <Text style={s.importingTxt}>
              Importando produtos... {importedCount} de{" "}
              {items.filter(i => i.selected).length}
            </Text>
          </View>
        </View>
      )}

      {step === "done" && (
        <View style={[s.panel, s.panelSmall]}>
          <View style={s.doneBody}>
            <Text style={s.doneIcon}>✅</Text>
            <Text style={s.doneTitle}>
              {importedCount} produto{importedCount !== 1 ? "s" : ""} importado
              {importedCount !== 1 ? "s" : ""}
              {failedCount > 0 ? ", " + failedCount + " com erro" : ""}
            </Text>
            <Text style={s.doneSub}>
              {failedCount > 0
                ? "Os que deram erro não foram cadastrados. Confira o estoque antes de importar de novo, para não duplicar."
                : "O estoque foi atualizado com sucesso."}
            </Text>
            <Pressable style={s.importBtn} onPress={handleSuccess}>
              <Text style={s.importBtnTxt}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

// ─── Parser XML ───────────────────────────────────────────────────────────────

function parseDanfeXml(xmlText: string): DanfeItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "text/xml");

  const items: DanfeItem[] = [];

  // Suporte a namespace e sem namespace
  const detNodes = doc.querySelectorAll("det");

  detNodes.forEach(det => {
    const prod = det.querySelector("prod");
    if (!prod) return;

    const description = prod.querySelector("xProd")?.textContent?.trim() || "";
    const ncm = prod.querySelector("NCM")?.textContent?.trim() || "";
    const quantity = parseFloat(prod.querySelector("qCom")?.textContent || "0");
    const unit_value = parseFloat(prod.querySelector("vUnCom")?.textContent || "0");
    const total_value = parseFloat(prod.querySelector("vProd")?.textContent || "0");

    // Custo: usa vUnCom como proxy do custo de aquisição
    const unit_cost = unit_value;

    if (description) {
      items.push({ description, ncm, quantity, unit_value, unit_cost, total_value });
    }
  });

  return items;
}

// Numero da nota (ide/nNF) e emitente: utils/matconPurchaseReceipt.ts
// (lerNotaDoFornecedor). O numero vira `source_invoice` do lote — o mesmo
// que a lojista ve no papel ("Nota 12.884").

// ─── Estilos ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  // Fix #5: position fixed para ficar sempre na viewport
  overlay: {
    position: (IS_WEB ? "fixed" : "absolute") as any,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: IS_DARK_MODE ? "rgba(10,8,20,0.72)" : "rgba(20,15,40,0.45)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
    padding: 16,
  } as any,

  panel: {
    backgroundColor: IS_DARK_MODE ? "#1a1528" : "#ffffff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: IS_DARK_MODE ? "rgba(124,58,237,0.22)" : "rgba(109,40,217,0.22)",
    overflow: "hidden",
    maxHeight: IS_WEB ? "92vh" : "92%",
  } as any,
  panelUpload: { width: 420, maxWidth: "100%" },
  panelWide: { width: "100%", maxWidth: 1140 },
  panelSmall: { width: 360, maxWidth: "100%" },

  panelHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(124,58,237,0.15)",
  },
  panelTitle: { fontSize: 17, fontWeight: "700", color: Colors.ink, letterSpacing: -0.3 },
  panelSub: { fontSize: 12, color: Colors.ink3, marginTop: 3 },
  closeBtn: { padding: 6 },
  closeBtnTxt: { fontSize: 16, color: Colors.ink3 },

  uploadBody: { padding: 32, alignItems: "center", gap: 12 },
  uploadIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "rgba(124,58,237,0.12)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  uploadIconTxt: { fontSize: 28 },
  uploadTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink, textAlign: "center" },
  uploadSub: { fontSize: 13, color: Colors.ink3, textAlign: "center", maxWidth: 320, lineHeight: 20 },
  uploadBtn: {
    marginTop: 8,
    backgroundColor: Colors.violet,
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  uploadBtnTxt: { color: "#fff", fontWeight: "700", fontSize: 14 },

  errorBox: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderRadius: 8,
    padding: 12,
    width: "100%",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
  },
  errorTxt: { color: "#f87171", fontSize: 13 },

  markupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(124,58,237,0.12)",
    flexWrap: "wrap",
  },
  markupLabel: { fontSize: 12, color: Colors.ink3, marginRight: 4 },
  markupPresets: { flexDirection: "row", gap: 6 },
  markupPresetBtn: {
    backgroundColor: "rgba(124,58,237,0.12)",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.25)",
  },
  markupPresetTxt: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  markupCustom: { flexDirection: "row", gap: 6, alignItems: "center" },
  markupInput: {
    backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.95)",
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    color: Colors.ink,
    fontSize: 12,
    width: 80,
    borderWidth: 1,
    borderColor: IS_DARK_MODE ? "rgba(124,58,237,0.2)" : "rgba(124,58,237,0.30)",
  },
  markupApplyBtn: {
    backgroundColor: "rgba(124,58,237,0.18)",
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.35)",
  },
  markupApplyTxt: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },

  tableScroll: { flex: 1 },
  table: { minWidth: "100%" },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 40,
    paddingVertical: 2,
  },
  tableHead: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(124,58,237,0.2)",
    paddingVertical: 6,
  },
  rowEven: { backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.02)" : "rgba(124,58,237,0.03)" },
  rowOdd: { backgroundColor: "transparent" },
  rowDeselected: { opacity: 0.45 },

  colCheck: { width: 36, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  colName: { width: 220, paddingHorizontal: 6, flexShrink: 0 },
  colQty: { width: 50, paddingHorizontal: 4, flexShrink: 0, textAlign: "center" },
  colCost: { width: 90, paddingHorizontal: 4, flexShrink: 0 },
  colPrice: { width: 90, paddingHorizontal: 4, flexShrink: 0 },
  colNcm: { width: 108, paddingHorizontal: 4, flexShrink: 0 },
  colColor: { width: 90, paddingHorizontal: 4, flexShrink: 0 },
  colCat: { width: 110, paddingHorizontal: 4, flexShrink: 0 },

  colHdr: { fontSize: 11, fontWeight: "700", color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5 },

  cellInput: {
    height: 32,
    backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.95)",
    borderRadius: 6,
    paddingHorizontal: 7,
    color: Colors.ink,
    fontSize: 12,
    borderWidth: 1,
    borderColor: IS_DARK_MODE ? "rgba(124,58,237,0.15)" : "rgba(124,58,237,0.25)",
  },
  cellText: { fontSize: 12, color: Colors.ink3 },

  // NCM badge
  ncmBadgeCell: {
    position: "absolute",
    right: 6,
    top: "50%" as any,
    transform: IS_WEB ? ([{ translateY: "-50%" }] as any) : [{ translateY: -10 }],
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    minWidth: 22,
    alignItems: "center",
  },
  ncmBadgeValid: { backgroundColor: "rgba(52,211,153,0.15)" },
  ncmBadgePartial: { backgroundColor: "rgba(251,191,36,0.15)" },
  ncmBadgeEmpty: { backgroundColor: "rgba(124,58,237,0.12)" },
  ncmBadgeTxt: { fontSize: 10, fontWeight: "700", color: Colors.ink3 },

  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "rgba(124,58,237,0.4)",
    backgroundColor: "rgba(124,58,237,0.06)",
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxChecked: {
    backgroundColor: Colors.violet,
    borderColor: Colors.violet,
  },
  checkmark: { fontSize: 11, color: "#fff", fontWeight: "700" },

  panelFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(124,58,237,0.15)",
  },
  cancelBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.3)",
  },
  cancelBtnTxt: { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  importBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.violet,
  },
  importBtnDisabled: { opacity: 0.45 },
  importBtnTxt: { fontSize: 14, color: "#fff", fontWeight: "700" },

  importingBody: { padding: 40, alignItems: "center", gap: 16 },
  importingTxt: { fontSize: 14, color: Colors.ink3 },

  doneBody: { padding: 40, alignItems: "center", gap: 12 },
  doneIcon: { fontSize: 40 },
  doneTitle: { fontSize: 18, fontWeight: "700", color: Colors.ink, textAlign: "center" },
  doneSub: { fontSize: 13, color: Colors.ink3, textAlign: "center" },
});
