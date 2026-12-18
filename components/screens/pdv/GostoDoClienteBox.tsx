// ============================================================
// AURA. — Caixa · "Do que o cliente gosta" (Perfumaria, fase 4, 18/12/2026)
//
// Mockup perfumaria.html, tela 5 (cabeçalho "Cliente: Marcos · já levou 3
// amadeirados"). Com cliente na venda, numa loja da frente perfumaria, a
// caixa mostra o que a loja já sabe do gosto dele:
//   · "já levou N {família}" (das compras, nas lojas do mesmo dono);
//   · famílias de que gosta (tocar filtra a grade por ela), notas, o que
//     não gosta, o tamanho preferido e a observação;
//   · "Editar" abre as mesmas preferências do cadastro do cliente, com Salvar.
// Mora no mesmo lugar do crédito da cliente e dos óculos (creditoSlot).
//
// Nada de recomendação aqui: "parecido com" e "combina com" são a fase 5.
// ============================================================
import { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { olfativoApi } from "@/services/olfativoApi";
import { PreferenciasOlfativasEditor } from "@/components/olfativo/PreferenciasOlfativas";
import {
  corpoDasPreferencias, preferenciasDoServidor, preferenciasVazias, rotuloDaFamilia, textoDoLevou,
  type Familia, type PreferenciasOlfativas,
} from "@/utils/olfativo";

type Props = {
  companyId: string;
  customerId: string;
  customerName: string | null;
  disabled?: boolean;
  /** Família tocada: a grade do Caixa passa a mostrar só ela. */
  onFiltrarFamilia?: (f: Familia) => void;
};

/** "Maria da Silva" -> "Maria". */
export function primeiroNome(nome: string | null | undefined): string {
  const n = String(nome || "").trim().split(/\s+/)[0] || "";
  return n || "este cliente";
}

export function GostoDoClienteBox({ companyId, customerId, customerName, disabled, onFiltrarFamilia }: Props) {
  const qc = useQueryClient();
  const chave = ["olfativo-cliente", companyId, customerId];
  const { data, isError } = useQuery({
    queryKey: chave,
    queryFn: () => olfativoApi.cliente(companyId, customerId),
    staleTime: 30_000,
    retry: 1,
  });
  const [editando, setEditando] = useState(false);
  const nome = primeiroNome(customerName);
  const pref = preferenciasDoServidor(data?.preferencias);
  const levou = textoDoLevou(data?.levou);
  const vazia = preferenciasVazias(pref);

  // `!data` e não `isLoading`: a leitura pausada (sem internet) não conta
  // como carregada. Sem os dados não diz "ainda não anotamos" nem deixa
  // editar (salvar sobrescreveria o que está gravado).
  const carregando = !data;
  if (isError && !data) return null; // a venda segue; a caixa é ajuda, não trava

  return (
    <View style={s.box} testID="gosto-do-cliente">
      <View style={s.head}>
        <Icon name="heart" size={14} color={Colors.violet3} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titulo} numberOfLines={1}>Do que {nome} gosta</Text>
          {levou ? <Text style={s.levou} testID="gosto-levou">{levou}</Text> : null}
        </View>
        <Pressable
          onPress={() => setEditando(true)}
          disabled={disabled || carregando}
          style={s.editar}
          accessibilityLabel={vazia ? "Anotar do que o cliente gosta" : "Editar do que o cliente gosta"}
          testID="gosto-editar"
        >
          <Text style={s.editarTxt}>{vazia ? "Anotar" : "Editar"}</Text>
        </Pressable>
      </View>

      {carregando ? <ActivityIndicator size="small" color={Colors.violet3} style={{ marginTop: 6 }} /> : vazia ? (
        <Text style={s.vazio}>Ainda não anotamos do que {nome} gosta. Pergunte e anote: na próxima visita aparece aqui.</Text>
      ) : (
        <View style={{ gap: 6, marginTop: 6 }}>
          {pref.gosta_familias.length > 0 ? (
            <View style={s.linha}>
              {pref.gosta_familias.map((f) => (
                <Pressable
                  key={f}
                  onPress={onFiltrarFamilia ? () => onFiltrarFamilia(f) : undefined}
                  style={s.chip}
                  accessibilityLabel={"Ver " + rotuloDaFamilia(f) + " na grade"}
                  testID={"gosto-familia-" + f}
                >
                  <Text style={s.chipTxt}>{rotuloDaFamilia(f)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {pref.gosta_notas.length > 0 ? <Text style={s.txt}>Notas: {pref.gosta_notas.join(", ")}</Text> : null}
          {pref.evita_familias.length + pref.evita_notas.length > 0 ? (
            <Text style={s.txt}>
              Não gosta: {[...pref.evita_familias.map(rotuloDaFamilia), ...pref.evita_notas].join(", ")}
            </Text>
          ) : null}
          {pref.tamanho_ml != null ? <Text style={s.txt}>Prefere {pref.tamanho_ml} ml</Text> : null}
          {pref.observacao ? <Text style={s.obs}>{pref.observacao}</Text> : null}
        </View>
      )}

      <EditarGosto
        visible={editando}
        nome={nome}
        inicial={pref}
        onClose={() => setEditando(false)}
        onSalvar={async (p) => {
          const r = await olfativoApi.gravarCliente(companyId, customerId, corpoDasPreferencias(p));
          qc.setQueryData(chave, (antes: any) => ({ levou: antes?.levou || [], preferencias: r.preferencias }));
          qc.invalidateQueries({ queryKey: ["olfativo-cliente", companyId, customerId] });
          setEditando(false);
          toast.success("Anotado");
        }}
      />
    </View>
  );
}

function EditarGosto({ visible, nome, inicial, onClose, onSalvar }: {
  visible: boolean;
  nome: string;
  inicial: PreferenciasOlfativas;
  onClose: () => void;
  onSalvar: (p: PreferenciasOlfativas) => Promise<void>;
}) {
  const [valor, setValor] = useState<PreferenciasOlfativas>(inicial);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (visible) { setValor(inicial); setSalvando(false); }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (salvando) return;
    setSalvando(true);
    try {
      await onSalvar(valor);
    } catch (err: any) {
      toast.error(err?.message || "Não deu para salvar agora. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose}>
        <Pressable style={s.card} onPress={() => {}} testID="gosto-modal">
          <View style={s.head}>
            <Icon name="heart" size={16} color={Colors.violet3} />
            <Text style={[s.titulo, { flex: 1, fontSize: 16 }]}>Do que {nome} gosta</Text>
            <Pressable onPress={onClose} accessibilityLabel="Fechar"><Icon name="x" size={16} color={Colors.ink3} /></Pressable>
          </View>
          <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
            <PreferenciasOlfativasEditor value={valor} onChange={setValor} testID="gosto-editor" />
          </ScrollView>
          <View style={s.foot}>
            <Pressable onPress={onClose} style={s.btnSec}><Text style={s.btnSecTxt}>Cancelar</Text></Pressable>
            <Pressable onPress={salvar} disabled={salvando} style={[s.btnPri, salvando && { opacity: 0.6 }]} testID="gosto-salvar">
              <Text style={s.btnPriTxt}>{salvando ? "Salvando…" : "Salvar"}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 12, marginBottom: 10, backgroundColor: Colors.bg3 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  levou: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  editar: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: Colors.border2 },
  editarTxt: { fontSize: 12, fontWeight: "700", color: Colors.violet3 },
  vazio: { fontSize: 12, color: Colors.ink3, marginTop: 6, lineHeight: 17 },
  linha: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2 },
  chipTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink },
  txt: { fontSize: 12, color: Colors.ink2 },
  obs: { fontSize: 12, color: Colors.ink3, fontStyle: "italic" },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 16 },
  card: { width: "100%", maxWidth: 520, backgroundColor: Colors.bg3, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: Colors.border2 },
  foot: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 },
  btnSec: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  btnSecTxt: { fontSize: 13, color: Colors.ink3, fontWeight: "600" },
  btnPri: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.violet },
  btnPriTxt: { fontSize: 13, color: "#fff", fontWeight: "700" },
});

export default GostoDoClienteBox;
