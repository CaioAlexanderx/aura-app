// ============================================================
// AURA. — Salão (fase 1, 16/12/2026): cadastro das mesas
//
// Número (1 a 999, único entre as ativas), nome e lugares opcionais. "Criar
// de N até M" monta o salão de uma vez (um POST por mesa, os números que já
// existem são pulados). Tirar desativa a mesa; com comanda aberta o servidor
// recusa (409 MESA_COM_COMANDA) e a tela diz o porquê. Ações sempre à
// vista (regra 7: nada de hover-reveal).
// ============================================================
import { useEffect, useState } from "react";
import { Modal, View, Text, StyleSheet, Pressable, TextInput, Platform, ScrollView, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { salaoApi } from "@/services/salaoApi";
import { numeroDaMesa, numeroDeMesaDigitado, quantidadeDePessoas, type MesaDoSalao } from "@/utils/salao";

type Props = {
  visible: boolean;
  companyId: string;
  mesas: MesaDoSalao[];
  onClose: () => void;
  onMudou: () => void;
};

/** Até quantas mesas o "Criar de N até M" cria de uma vez. */
export const MAX_MESAS_DE_UMA_VEZ = 60;

export function erroDaMesa(e: any, numero?: number | null): string {
  const code = e?.data?.code;
  if (code === "MESA_NUMERO_EM_USO") return "Já existe a mesa " + (numero ? numeroDaMesa(numero) : "com esse número") + ".";
  if (code === "MESA_COM_COMANDA") return "Esta mesa tem comanda aberta. Cobre ou mude a comanda de mesa antes de tirar.";
  return textoDoErro(e, "Não deu para salvar a mesa. Tente de novo.");
}

export function CadastroDeMesas(props: Props) {
  const { visible, companyId, mesas, onClose, onMudou } = props;
  const [editando, setEditando] = useState<string | null>(null);
  const [numero, setNumero] = useState("");
  const [nome, setNome] = useState("");
  const [lugares, setLugares] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O erro aparece embaixo do que o causou: a mesa sozinha, as várias ou a lista.
  const [ondeErrou, setOndeErrou] = useState<"uma" | "varias" | "lista">("uma");
  const [tirando, setTirando] = useState<string | null>(null);

  function limpar() {
    setEditando(null); setNumero(""); setNome(""); setLugares(""); setErro(null); setTirando(null);
  }
  useEffect(function () { if (visible) { limpar(); setDe(""); setAte(""); } }, [visible]);

  const ordenadas = mesas.slice().sort(function (a, b) { return a.numero - b.numero; });

  function editar(m: MesaDoSalao) {
    setEditando(m.id); setNumero(String(m.numero)); setNome(String(m.nome || "")); setLugares(m.lugares ? String(m.lugares) : "");
    setErro(null); setTirando(null);
  }

  function salvar() {
    setOndeErrou("uma");
    const n = numeroDeMesaDigitado(numero);
    if (n == null) { setErro("Digite o número da mesa (1 a 999)."); return; }
    const lug = lugares.trim() ? quantidadeDePessoas(lugares) : null;
    if (lugares.trim() && lug == null) { setErro("Lugares: de 1 a 99."); return; }
    const dados = { numero: n, nome: nome.trim() || null, lugares: lug };
    setOcupado(true); setErro(null);
    const req = editando ? salaoApi.editarMesa(companyId, editando, dados) : salaoApi.criarMesa(companyId, dados);
    req
      .then(function () {
        toast.success(editando ? "Mesa " + numeroDaMesa(n) + " salva" : "Mesa " + numeroDaMesa(n) + " cadastrada");
        limpar(); onMudou();
      })
      .catch(function (e: any) { setErro(erroDaMesa(e, n)); })
      .finally(function () { setOcupado(false); });
  }

  async function criarVarias() {
    setOndeErrou("varias");
    const n1 = numeroDeMesaDigitado(de), n2 = numeroDeMesaDigitado(ate);
    // "De 8 até 1" é o mesmo pedido que "de 1 até 8".
    const a = n1 != null && n2 != null ? Math.min(n1, n2) : null;
    const b = n1 != null && n2 != null ? Math.max(n1, n2) : null;
    if (a == null || b == null) { setErro("Diga de qual a qual número (1 a 999)."); return; }
    if (b - a + 1 > MAX_MESAS_DE_UMA_VEZ) { setErro("Até " + MAX_MESAS_DE_UMA_VEZ + " mesas de uma vez."); return; }
    const existentes = new Set(mesas.map(function (m) { return m.numero; }));
    setOcupado(true); setErro(null);
    let criadas = 0, falhas = 0;
    for (let n = a; n <= b; n++) {
      if (existentes.has(n)) continue;
      try { await salaoApi.criarMesa(companyId, { numero: n }); criadas++; } catch { falhas++; }
    }
    setOcupado(false);
    if (criadas > 0) toast.success(criadas === 1 ? "1 mesa cadastrada" : criadas + " mesas cadastradas");
    if (falhas > 0) setErro(falhas === 1 ? "1 mesa não foi cadastrada. Tente de novo." : falhas + " mesas não foram cadastradas. Tente de novo.");
    if (criadas === 0 && falhas === 0) setErro("Essas mesas já existem.");
    setDe(""); setAte("");
    onMudou();
  }

  function tirar(m: MesaDoSalao) {
    setOndeErrou("lista");
    if (tirando !== m.id) { setTirando(m.id); setErro(null); return; }
    setOcupado(true);
    salaoApi.tirarMesa(companyId, m.id)
      .then(function () { toast.success("Mesa " + numeroDaMesa(m.numero) + " tirada do salão"); limpar(); onMudou(); })
      .catch(function (e: any) { setErro(erroDaMesa(e, m.numero)); setTirando(null); })
      .finally(function () { setOcupado(false); });
  }

  const linhaDoErro = <Text style={s.erro} testID="mesas-erro">{erro}</Text>;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.modal} testID="modal-cadastro-mesas">
          <View style={s.head}>
            <Text style={s.title}>Mesas do salão</Text>
            <Pressable onPress={onClose} hitSlop={10} style={s.x} accessibilityLabel="Fechar">
              <Icon name="x" size={16} color={Colors.ink3} />
            </Pressable>
          </View>

          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
            <Text style={s.label}>{editando ? "Editar mesa" : "Nova mesa"}</Text>
            <View style={s.linha}>
              <TextInput value={numero} onChangeText={function (t) { setNumero(t.replace(/\D/g, "").slice(0, 3)); }} placeholder="Número" placeholderTextColor={Colors.ink3} keyboardType="number-pad" style={[s.input, { flex: 0.8 }]} testID="mesa-numero" />
              <TextInput value={nome} onChangeText={function (t) { setNome(t.slice(0, 30)); }} placeholder="Nome (opcional)" placeholderTextColor={Colors.ink3} style={[s.input, { flex: 1.6 }]} testID="mesa-nome" />
              <TextInput value={lugares} onChangeText={function (t) { setLugares(t.replace(/\D/g, "").slice(0, 2)); }} placeholder="Lugares" placeholderTextColor={Colors.ink3} keyboardType="number-pad" style={[s.input, { flex: 0.8 }]} testID="mesa-lugares" />
            </View>
            <View style={s.acoes}>
              {editando && (
                <Pressable onPress={limpar} style={s.bSec} accessibilityRole="button"><Text style={s.bSecTxt}>Cancelar</Text></Pressable>
              )}
              <Pressable onPress={salvar} disabled={ocupado} style={[s.bPri, ocupado && { opacity: 0.6 }]} testID="mesa-salvar" accessibilityRole="button">
                <Text style={s.bPriTxt}>{editando ? "Salvar" : "Adicionar mesa"}</Text>
              </Pressable>
            </View>

            {!!erro && ondeErrou === "uma" && linhaDoErro}

            {!editando && (
              <>
                <Text style={s.label}>Várias de uma vez</Text>
                <View style={s.linha}>
                  <Text style={s.txt}>De</Text>
                  <TextInput value={de} onChangeText={function (t) { setDe(t.replace(/\D/g, "").slice(0, 3)); }} keyboardType="number-pad" style={[s.input, { width: 72 }]} testID="mesas-de" />
                  <Text style={s.txt}>até</Text>
                  <TextInput value={ate} onChangeText={function (t) { setAte(t.replace(/\D/g, "").slice(0, 3)); }} keyboardType="number-pad" style={[s.input, { width: 72 }]} testID="mesas-ate" />
                  <Pressable onPress={criarVarias} disabled={ocupado} style={[s.bSec, ocupado && { opacity: 0.6 }]} testID="mesas-criar" accessibilityRole="button">
                    <Text style={s.bSecTxt}>Criar</Text>
                  </Pressable>
                </View>
              </>
            )}

            {!!erro && ondeErrou === "varias" && linhaDoErro}
            {ocupado && <ActivityIndicator color={Colors.violet3} style={{ marginTop: 10 }} />}

            <Text style={s.label}>{ordenadas.length === 0 ? "Nenhuma mesa ainda" : "Cadastradas"}</Text>
            {!!erro && ondeErrou === "lista" && linhaDoErro}
            {ordenadas.map(function (m) {
              const lug = Number(m.lugares) || 0;
              const nomeM = String(m.nome || "").trim();
              return (
                <View key={m.id} style={s.item} testID={"mesa-item-" + m.numero}>
                  <Text style={s.itemNum}>{numeroDaMesa(m.numero)}</Text>
                  <Text style={s.itemTxt} numberOfLines={1}>
                    {[nomeM, lug > 0 ? lug + (lug === 1 ? " lugar" : " lugares") : ""].filter(Boolean).join(" · ") || " "}
                  </Text>
                  <Pressable onPress={function () { editar(m); }} style={s.bMini} accessibilityRole="button" accessibilityLabel={"Editar a mesa " + numeroDaMesa(m.numero)}>
                    <Text style={s.bMiniTxt}>Editar</Text>
                  </Pressable>
                  <Pressable onPress={function () { tirar(m); }} style={[s.bMini, tirando === m.id && s.bMiniAlerta]} testID={"mesa-tirar-" + m.numero} accessibilityRole="button" accessibilityLabel={"Tirar a mesa " + numeroDaMesa(m.numero)}>
                    <Text style={[s.bMiniTxt, tirando === m.id && { color: "#fff" }]}>{tirando === m.id ? "Confirmar" : "Tirar"}</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center", padding: 16 },
  modal: { width: 560, maxWidth: "100%" as any, maxHeight: "92%" as any, borderRadius: 20, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, padding: 22 },
  head: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  title: { flex: 1, fontSize: 22, fontWeight: "800", letterSpacing: -0.6, color: Colors.ink },
  x: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: Colors.ink3, marginTop: 16, marginBottom: 8 },
  linha: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  txt: { fontSize: 14, color: Colors.ink2 },
  input: {
    height: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg, paddingHorizontal: 12, fontSize: 15, color: Colors.ink, minWidth: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  acoes: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 10 },
  bPri: { height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  bPriTxt: { color: "#fff", fontWeight: "700", fontSize: 14 },
  bSec: { height: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  bSecTxt: { color: Colors.ink, fontWeight: "700", fontSize: 14 },
  erro: { marginTop: 10, fontSize: 13, color: Colors.red },
  item: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  itemNum: { width: 40, fontSize: 18, fontWeight: "800", color: Colors.ink },
  itemTxt: { flex: 1, minWidth: 0, fontSize: 13, color: Colors.ink3 },
  bMini: { height: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  bMiniAlerta: { backgroundColor: Colors.red, borderColor: Colors.red },
  bMiniTxt: { fontSize: 13, fontWeight: "600", color: Colors.ink },
});
