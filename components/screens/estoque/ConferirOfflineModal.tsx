// ============================================================
// AURA. — Estoque: "Conferir" sem internet (card ap-36, 22/12/2026)
//
// Só no app para PC, com a lista vinda da cópia do computador. A conferência
// online é a tela própria (conferencia-estoque, módulo conferencia_estoque),
// que depende do servidor; sem internet, a pessoa confere UM produto aqui:
// diz quantas contou (de cada cor/tamanho, se tem grade) e a diferença vai
// para a fila como estoque.ajuste (contado + saldo_visto: o servidor aplica
// a diferença sobre o saldo de lá, contrato §3). Nada a ajustar: nada vai.
//
// Um passo só (não é wizard → não usa o padrão TrocaModal). Mesmo desenho do
// EntradaMercadoriaModal. Sem hover: tudo visível, toque e clique iguais.
// Multi-CNPJ: só a loja escolhida, e só produto desta loja (estoqueLocal.ts).
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, Modal, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { companiesApi } from "@/services/api";
import { fmtQty } from "@/utils/matconUnits";
import { conferenciaPelaFila } from "@/lib/offline/estoquePelaFila";
import { linhasDaConferencia, rotuloDaVariante } from "@/utils/conferirOffline";

export type ProdutoDaConferencia = { id: string; name: string; stock: number; unit: string; has_variants?: boolean };

type Props = {
  visible: boolean;
  produto: ProdutoDaConferencia | null;
  /** /auth/my-permissions (do servidor ou guardada no PC). */
  permissoes: any;
  onClose: () => void;
  aoGuardar?: () => void;
};

export function ConferirOfflineModal({ visible, produto, permissoes, onClose, aoGuardar }: Props) {
  const auth = useAuthStore() as any;
  const cid: string | undefined = auth.company?.id;
  const userId: string | null = auth.user?.id || null;
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const estreito = width < 640;
  const [contado, setContado] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setContado({}); setMotivo(""); setSalvando(false);
  }, [visible, produto?.id]);

  const { data: varData, isLoading: carregandoGrade } = useQuery({
    queryKey: ["estoque-consulta-variantes", cid, produto?.id],
    queryFn: () => companiesApi.variants(cid!, produto!.id),
    enabled: visible && !!cid && !!produto?.has_variants,
    staleTime: 30_000,
  });
  const variantes: any[] = Array.isArray((varData as any)?.variants) ? (varData as any).variants : [];

  // Cada linha: chave ('' = o produto), rótulo e o saldo que a tela mostra.
  const itens = useMemo(() => {
    if (!produto) return [];
    if (produto.has_variants) {
      return variantes.map((v) => ({ chave: String(v.id), rotulo: rotuloDaVariante(v), saldo: parseFloat(v.stock_qty) || 0 }));
    }
    return [{ chave: "", rotulo: produto.name, saldo: Number(produto.stock) || 0 }];
  }, [produto, variantes]);

  if (!visible || !produto) return null;
  const conta = linhasDaConferencia(produto.id, itens, contado);

  async function guardar() {
    if (!cid || !produto || salvando || "erro" in conta) return;
    if (!conta.linhas.length) { toast.success("A contagem bate com o estoque. Nada a ajustar."); onClose(); return; }
    setSalvando(true);
    let motivoRecusa = "";
    try {
      const r = await conferenciaPelaFila(
        { companyId: cid, userId, permissoes, linhas: conta.linhas, motivo },
        (_m, texto) => { motivoRecusa = texto; },
      );
      if (!r) { toast.error(motivoRecusa || "Não deu para guardar a conferência neste computador."); return; }
      toast.success("Conferência guardada neste computador. Sobe quando a internet voltar.");
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["estoque-consulta-variantes", cid, produto.id] });
      aoGuardar?.();
      onClose();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[s.scrim, estreito && s.scrimEstreito]} onPress={onClose}>
        <Pressable style={[s.card, estreito && s.cardEstreito]} onPress={() => {}} testID="conferir-offline-modal">
          <View style={s.head}>
            <View style={s.ico}><Text style={s.icoTxt}>✓</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.title}>Conferir estoque</Text>
              <Text style={s.sub} numberOfLines={1}>{produto.name}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityLabel="Fechar"><Icon name="x" size={16} color={Colors.ink3} /></Pressable>
          </View>
          <Text style={s.semInternet}>
            Sem internet: a conferência fica guardada neste computador e sobe quando a internet voltar.
          </Text>

          <ScrollView style={{ maxHeight: estreito ? 420 : 480 }} keyboardShouldPersistTaps="handled">
            {produto.has_variants && carregandoGrade ? <Text style={s.hint}>Carregando cores e tamanhos…</Text> : null}
            {produto.has_variants && !carregandoGrade && !itens.length ? (
              <Text style={s.hint}>As cores e os tamanhos deste produto não estão neste computador.</Text>
            ) : null}
            {itens.length ? (
              <View style={s.tabela}>
                <View style={[s.linha, s.cab]}>
                  <Text style={[s.col1, s.cabTxt]}>{produto.has_variants ? "Cor / tamanho" : "Produto"}</Text>
                  <Text style={[s.colN, s.cabTxt]}>No sistema</Text>
                  <Text style={[s.colIn, s.cabTxt]}>Contei</Text>
                  <Text style={[s.colN, s.cabTxt]}>Diferença</Text>
                </View>
                {itens.map((it) => {
                  const dif = "erro" in conta ? null : conta.diferencas[it.chave];
                  return (
                    <View key={it.chave || "produto"} style={s.linha}>
                      <Text style={s.col1} numberOfLines={1}>{it.rotulo}</Text>
                      <Text style={s.colN}>{fmtQty(it.saldo)}</Text>
                      <TextInput
                        value={contado[it.chave] ?? ""}
                        onChangeText={(t) => setContado({ ...contado, [it.chave]: t.replace(/[^\d,]/g, "") })}
                        placeholder="—" placeholderTextColor={Colors.ink3} keyboardType="number-pad"
                        style={[s.input, s.colIn] as any} testID={"conferir-contado-" + (it.chave || "produto")}
                      />
                      <Text style={[s.colN, dif ? (dif > 0 ? s.mais : s.menos) : null]}>
                        {dif === undefined || dif === null ? "" : dif === 0 ? "ok" : (dif > 0 ? "+" : "") + fmtQty(dif)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            <Text style={s.hint}>Deixe em branco o que você não contou.</Text>
            <Text style={s.label}>Motivo <Text style={s.opc}>(opcional)</Text></Text>
            <TextInput value={motivo} onChangeText={setMotivo} placeholder="Ex.: quebra, contagem do mês"
              placeholderTextColor={Colors.ink3} style={s.input as any} maxLength={200} testID="conferir-motivo" />
            {"erro" in conta ? <Text style={s.aviso}>{conta.erro}</Text> : null}
          </ScrollView>

          <View style={s.foot}>
            <Pressable onPress={onClose} style={s.btnSec}><Text style={s.btnSecTxt}>Cancelar</Text></Pressable>
            <Pressable onPress={guardar} disabled={salvando || "erro" in conta || !conta.contados}
              style={[s.btnPri, estreito && { flex: 1 }, (salvando || "erro" in conta || !conta.contados) && { opacity: 0.5 }]}
              testID="conferir-guardar">
              {salvando ? <ActivityIndicator size="small" color="#fff" /> : (
                <Text style={s.btnPriTxt}>Guardar conferência</Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(10,8,30,0.45)", alignItems: "center", justifyContent: "center", padding: 16 },
  scrimEstreito: { justifyContent: "flex-end", padding: 0 },
  card: { width: "100%", maxWidth: 520, backgroundColor: Colors.bg3, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: Colors.border },
  cardEstreito: { maxWidth: undefined, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 22 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 4 },
  ico: { width: 38, height: 38, borderRadius: 11, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  icoTxt: { color: Colors.violet3, fontSize: 18, fontWeight: "800" },
  title: { fontSize: 16, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 12.5, color: Colors.ink3, marginTop: 2 },
  semInternet: { marginTop: 8, marginBottom: 6, fontSize: 12.5, color: Colors.ink2, backgroundColor: Colors.amberD, borderRadius: 10, padding: 10 },
  tabela: { borderWidth: 1, borderColor: Colors.border2, borderRadius: 12, overflow: "hidden", marginTop: 6 },
  linha: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.border },
  cab: { borderTopWidth: 0, backgroundColor: Colors.bg4 },
  cabTxt: { fontSize: 11.5, color: Colors.ink3, fontWeight: "600" },
  col1: { flex: 1, minWidth: 0, color: Colors.ink, fontSize: 13 },
  colN: { width: 72, textAlign: "right", color: Colors.ink2, fontSize: 13 },
  colIn: { width: 80 },
  mais: { color: Colors.green, fontWeight: "700" },
  menos: { color: Colors.red, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginTop: 12, marginBottom: 5 },
  opc: { fontWeight: "400", color: Colors.ink3 },
  input: { borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: Colors.ink, backgroundColor: Colors.bg2, minHeight: 38 },
  aviso: { marginTop: 8, fontSize: 12.5, color: Colors.amber, backgroundColor: Colors.amberD, borderRadius: 10, padding: 10 },
  hint: { fontSize: 12, color: Colors.ink3, marginTop: 6 },
  foot: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  btnSec: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2 },
  btnSecTxt: { color: Colors.ink2, fontWeight: "600", fontSize: 13 },
  btnPri: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10, backgroundColor: Colors.violet, minWidth: 150, alignItems: "center" },
  btnPriTxt: { color: "#fff", fontWeight: "700", fontSize: 13 },
});
