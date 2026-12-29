// ============================================================
// AURA. — Salão (fase 1, 16/12/2026): abrir mesa / comanda no balcão
//
// A comanda só nasce com o primeiro lançamento (POST /comandas/:n/items com
// mesa_id e pessoas). Aqui a loja escolhe a mesa, quantas pessoas e o número
// da comanda (já vem o menor número livre) e segue para a rodada do garçom
// (/salao/rodada), que abre a comanda ao enviar. "Comanda no balcão" é o
// mesmo caminho sem mesa e sem pessoas.
// ============================================================
import { useEffect, useState } from "react";
import { Modal, View, Text, StyleSheet, Pressable, TextInput, Platform } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { numeroDaComanda, nomeDaComanda, MAX_NOME_DA_COMANDA } from "@/utils/comanda";
import { numeroDaMesa, reais, type MesaDoSalao, type NoiteAgora } from "@/utils/salao";

type Props = {
  visible: boolean;
  /** true = "Comanda no balcão" (sem mesa). */
  balcao: boolean;
  /** Mesa livre tocada na grade (já vem escolhida). */
  mesaInicial: string | null;
  livres: MesaDoSalao[];
  numeroSugerido: number;
  /** A noite de agora: o couvert dela já nasce na conta (o servidor põe). */
  noite?: NoiteAgora | null;
  onClose: () => void;
};

/** A rota da rodada para a comanda nova. */
export function rotaDaRodadaNova(p: { numero: number; mesa?: MesaDoSalao | null; pessoas?: number | null; nome?: string }): string {
  const q: string[] = ["numero=" + p.numero];
  if (p.mesa) { q.push("mesa=" + encodeURIComponent(p.mesa.id)); q.push("m=" + p.mesa.numero); }
  if (p.mesa && p.pessoas) q.push("pessoas=" + p.pessoas);
  if (p.nome) q.push("nome=" + encodeURIComponent(p.nome));
  return "/salao/rodada?" + q.join("&");
}

export function AbrirMesaModal(props: Props) {
  const { visible, balcao, mesaInicial, livres, numeroSugerido, onClose } = props;
  const [mesaId, setMesaId] = useState<string | null>(null);
  const [pessoas, setPessoas] = useState(2);
  const [numero, setNumero] = useState("");
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(function () {
    if (!visible) return;
    const inicial = balcao ? null : (mesaInicial || (livres[0] ? livres[0].id : null));
    setMesaId(inicial);
    const m = livres.find(function (x) { return x.id === inicial; });
    setPessoas(m && Number(m.lugares) > 0 ? Number(m.lugares) : 2);
    setNumero(String(numeroSugerido));
    setNome("");
    setErro(null);
  }, [visible]);

  const unit = Number(props.noite?.couvert) || 0;
  const pagantes = balcao ? 1 : pessoas;
  const mesa = balcao ? null : livres.find(function (x) { return x.id === mesaId; }) || null;

  function seguir() {
    const n = numeroDaComanda(numero);
    if (n == null) { setErro("Digite o número da comanda (1 a 9999)."); return; }
    if (!balcao && !mesa) { setErro("Escolha a mesa."); return; }
    onClose();
    router.push(rotaDaRodadaNova({ numero: n, mesa: mesa, pessoas: pessoas, nome: nomeDaComanda(nome) }) as any);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.modal} testID="modal-abrir-mesa">
          <View style={s.head}>
            <Text style={s.title}>{balcao ? "Comanda no balcão" : "Abrir mesa"}</Text>
            <Pressable onPress={onClose} hitSlop={10} style={s.x} accessibilityLabel="Fechar">
              <Icon name="x" size={16} color={Colors.ink3} />
            </Pressable>
          </View>

          {!balcao && (
            <>
              <Text style={s.label}>Mesa</Text>
              <View style={s.chips}>
                {livres.map(function (m) {
                  const on = m.id === mesaId;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={function () { setMesaId(m.id); if (Number(m.lugares) > 0) setPessoas(Number(m.lugares)); }}
                      style={[s.chip, on && s.chipOn]}
                      testID={"abrir-mesa-" + m.numero}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[s.chipTxt, on && { color: "#fff" }]}>{numeroDaMesa(m.numero)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={s.label}>Pessoas</Text>
              <View style={s.passo}>
                <Pressable onPress={function () { setPessoas(Math.max(1, pessoas - 1)); }} style={s.passoBtn} accessibilityLabel="Menos uma pessoa" testID="abrir-mesa-menos">
                  <Icon name="minus" size={16} color={Colors.ink} />
                </Pressable>
                <Text style={s.passoNum} testID="abrir-mesa-pessoas">{pessoas}</Text>
                <Pressable onPress={function () { setPessoas(Math.min(99, pessoas + 1)); }} style={s.passoBtn} accessibilityLabel="Mais uma pessoa" testID="abrir-mesa-mais">
                  <Icon name="plus" size={16} color={Colors.ink} />
                </Pressable>
              </View>
            </>
          )}

          <View style={s.linha}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Número da comanda</Text>
              <TextInput
                value={numero}
                onChangeText={function (t) { setNumero(t.replace(/\D/g, "").slice(0, 4)); setErro(null); }}
                keyboardType="number-pad"
                style={s.input}
                testID="abrir-mesa-numero"
              />
            </View>
            <View style={{ flex: 1.4 }}>
              <Text style={s.label}>Nome (opcional)</Text>
              <TextInput
                value={nome}
                onChangeText={function (t) { setNome(t.slice(0, MAX_NOME_DA_COMANDA)); }}
                placeholder="João"
                placeholderTextColor={Colors.ink3}
                style={s.input}
                testID="abrir-mesa-nome"
              />
            </View>
          </View>

          {unit > 0 && (
            <Text style={s.couvert} testID="abrir-mesa-couvert">
              Couvert da noite: <Text style={s.junto}>{pagantes} × {reais(unit)}</Text> = <Text style={s.junto}>{reais(unit * pagantes)}</Text>. Já entra na conta.
            </Text>
          )}

          {!!erro && <Text style={s.erro} testID="abrir-mesa-erro">{erro}</Text>}

          <Pressable onPress={seguir} style={s.go} testID="abrir-mesa-seguir" accessibilityRole="button">
            <Text style={s.goTxt}>Lançar a primeira rodada</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center", padding: 16 },
  modal: { width: 460, maxWidth: "100%" as any, borderRadius: 20, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, padding: 22 },
  head: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  title: { flex: 1, fontSize: 22, fontWeight: "800", letterSpacing: -0.6, color: Colors.ink },
  x: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: Colors.ink3, marginTop: 14, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minWidth: 52, height: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: Colors.violet, borderStyle: "solid", borderColor: Colors.violet },
  chipTxt: { fontSize: 17, fontWeight: "800", color: Colors.ink },
  passo: { flexDirection: "row", alignItems: "center", gap: 14 },
  passoBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  passoNum: { minWidth: 36, textAlign: "center", fontSize: 22, fontWeight: "800", color: Colors.ink },
  // Os rótulos têm tamanhos diferentes: o que vira duas linhas no celular
  // não pode empurrar o campo dele para baixo do outro.
  linha: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  input: {
    height: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg, paddingHorizontal: 14, fontSize: 16, color: Colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  junto: { whiteSpace: "nowrap" } as any,
  couvert: { marginTop: 14, fontSize: 14, lineHeight: 20, color: Colors.ink2 },
  erro: { marginTop: 12, fontSize: 13, color: Colors.red },
  go: { marginTop: 20, height: 50, borderRadius: 999, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  goTxt: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
