// ============================================================
// AURA. — Formulário do veículo (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Contrato mecanica-fase1-contrato.md: modal de UMA tela, sem passos (se
// um dia virar passos, segue o TrocaModal). Montadora da lista do
// /veiculos/catalogo ou "Outra montadora"; modelo da lista do grupo ou
// "Novo modelo: “X”" (criado no POST, nunca no GET).
//
// 409 PLACA_JA_CADASTRADA: "Esta placa já está na garagem de {cliente}."
// com "Abrir a ficha" e "Passar para este cliente" (o histórico vai junto).
//
// RENAVAM e chassi só aqui e na ficha. A placa nunca vai para a URL.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, Modal, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { toast } from "@/components/Toast";
import { veiculosApi, type FichaDoVeiculo, type VeiculoCompleto } from "@/services/veiculosApi";
import {
  COMBUSTIVEIS, TIPOS_DE_VEICULO, FORMULARIO_VAZIO, corpoDoFormulario, errosDoFormulario,
  type ErrosDoFormulario, type FormularioDoVeiculo as Form,
} from "@/utils/veiculos";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export const TEXTO_TIRAR_DA_GARAGEM = "Tirar este veículo da garagem? O histórico continua guardado.";

function formDoVeiculo(v: VeiculoCompleto): Form {
  const s = (x: unknown) => (x == null ? "" : String(x));
  return {
    tipo: v.tipo || "carro", placa: s(v.placa), renavam: s(v.renavam), chassi: s(v.chassi),
    montadora_id: v.montadora_id, montadora_nome: s(v.montadora), modelo_id: v.modelo_id, modelo_nome: s(v.modelo),
    versao: s(v.versao), ano_fabricacao: s(v.ano_fabricacao), ano_modelo: s(v.ano_modelo), motor: s(v.motor),
    combustivel: s(v.combustivel), km_atual: s(v.km_atual), observacoes: s(v.observacoes),
  };
}

type Props = {
  visible: boolean;
  companyId: string;
  /** Novo veículo: o dono. Editar: ignorado. */
  customerId?: string | null;
  veiculo?: VeiculoCompleto | null;
  onClose: () => void;
  onSaved: (ficha: FichaDoVeiculo) => void;
  onArchived?: () => void;
};

export function FormularioDoVeiculo({ visible, companyId, customerId, veiculo, onClose, onSaved, onArchived }: Props) {
  const editando = !!veiculo;
  const [f, setF] = useState<Form>(veiculo ? formDoVeiculo(veiculo) : FORMULARIO_VAZIO);
  const [erros, setErros] = useState<ErrosDoFormulario>({});
  const [busy, setBusy] = useState(false);
  const [repetida, setRepetida] = useState<{ texto: string; id: string } | null>(null);
  const [buscaMontadora, setBuscaMontadora] = useState("");
  const [confirmarTirar, setConfirmarTirar] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setF(veiculo ? formDoVeiculo(veiculo) : FORMULARIO_VAZIO);
    setErros({}); setRepetida(null); setBuscaMontadora(""); setConfirmarTirar(false);
  }, [visible, veiculo]);

  const { data: catalogo } = useQuery({
    queryKey: ["veiculos-catalogo", companyId],
    queryFn: () => veiculosApi.catalogo(companyId),
    enabled: visible && !!companyId,
    staleTime: 5 * 60 * 1000,
  });
  const montadoras = catalogo?.montadoras || [];
  const modelos = catalogo?.modelos || [];

  const montadorasDaBusca = useMemo(() => {
    const q = semAcento(buscaMontadora);
    if (!q) return montadoras.slice(0, 12);
    return montadoras.filter((m) => semAcento(m.nome).includes(q) || (m.apelidos || []).some((a) => semAcento(a).includes(q))).slice(0, 12);
  }, [montadoras, buscaMontadora]);

  const modelosDaMontadora = useMemo(() => {
    if (!f.montadora_id) return [];
    const q = semAcento(f.modelo_nome);
    return modelos.filter((m) => m.montadora_id === f.montadora_id && (!q || semAcento(m.nome).includes(q))).slice(0, 10);
  }, [modelos, f.montadora_id, f.modelo_nome]);
  const modeloExato = modelos.some((m) => m.montadora_id === f.montadora_id && semAcento(m.nome) === semAcento(f.modelo_nome));
  const nomeDaMontadora = f.montadora_id ? (montadoras.find((m) => m.id === f.montadora_id)?.nome || f.montadora_nome) : "";

  function set<K extends keyof Form>(k: K, v: Form[K]) {
    setF((prev) => ({ ...prev, [k]: v }));
    if (erros[k as keyof ErrosDoFormulario] || erros.geral) setErros((e) => ({ ...e, [k]: undefined, geral: undefined }));
  }

  async function salvar() {
    if (busy) return;
    const e = errosDoFormulario(f);
    setErros(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    setRepetida(null);
    try {
      const corpo = corpoDoFormulario(f);
      const ficha = editando
        ? await veiculosApi.editar(companyId, veiculo!.id, corpo as any)
        : await veiculosApi.criar(companyId, { ...(corpo as any), customer_id: customerId || undefined });
      onSaved(ficha);
    } catch (err: any) {
      const d = err?.data || {};
      if (d.code === "PLACA_JA_CADASTRADA" && d.veiculo?.id) {
        setRepetida({ texto: d.error, id: String(d.veiculo.id) });
      } else if (d.campo && d.error) {
        setErros({ [d.campo]: d.error } as any);
      } else {
        setErros({ geral: d.error || "Não foi possível salvar agora. Tente de novo." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function passarParaEsteCliente() {
    if (!repetida || !customerId || busy) return;
    setBusy(true);
    try {
      const ficha = await veiculosApi.transferir(companyId, repetida.id, customerId);
      toast.success("Veículo na garagem deste cliente");
      onSaved(ficha);
    } catch (err: any) {
      setErros({ geral: err?.data?.error || "Não foi possível salvar agora. Tente de novo." });
    } finally {
      setBusy(false);
    }
  }

  async function tirarDaGaragem() {
    if (!veiculo || busy) return;
    setBusy(true);
    try {
      await veiculosApi.arquivar(companyId, veiculo.id);
      onArchived?.();
    } catch (err: any) {
      setErros({ geral: err?.data?.error || "Não foi possível salvar agora. Tente de novo." });
    } finally {
      setBusy(false);
    }
  }

  const campo = (k: keyof Form, rotulo: string, extra?: { placeholder?: string; numero?: boolean; max?: number; maiusculo?: boolean }) => (
    <View style={st.col}>
      <Text style={st.lbl}>{rotulo}</Text>
      <TextInput
        style={[st.input, erros[k as keyof ErrosDoFormulario] && st.inputErro]}
        value={String(f[k] ?? "")}
        onChangeText={(v) => set(k, (extra?.numero ? v.replace(/\D/g, "") : extra?.maiusculo ? v.toUpperCase() : v) as any)}
        placeholder={extra?.placeholder}
        placeholderTextColor={Colors.ink3}
        keyboardType={extra?.numero ? "numeric" : "default"}
        maxLength={extra?.max}
        autoCapitalize={extra?.maiusculo ? "characters" : "sentences"}
        testID={"veiculo-" + k}
      />
      {!!erros[k as keyof ErrosDoFormulario] && <Text style={st.erro}>{erros[k as keyof ErrosDoFormulario]}</Text>}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.overlay}>
        <View style={st.sheet} testID="formulario-veiculo">
          <Text style={st.titulo}>{editando ? "Editar veículo" : "Novo veículo"}</Text>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
            <View>
              <Text style={st.lbl}>Tipo</Text>
              <View style={st.chips}>
                {TIPOS_DE_VEICULO.map((t) => (
                  <Pressable key={t.key} onPress={() => set("tipo", t.key)} style={[st.chip, f.tipo === t.key && st.chipOn]} testID={"veiculo-tipo-" + t.key}>
                    <Text style={[st.chipT, f.tipo === t.key && st.chipTOn]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={st.row}>{campo("placa", "Placa", { placeholder: "ABC1D23", maiusculo: true, max: 8 })}</View>

            <View>
              <Text style={st.lbl}>Montadora</Text>
              {f.montadora_id || (f.montadora_nome && !buscaMontadora) ? (
                <View style={st.escolhido}>
                  <Text style={st.escolhidoT}>{nomeDaMontadora || f.montadora_nome}</Text>
                  <Pressable onPress={() => { setF((p) => ({ ...p, montadora_id: null, montadora_nome: "", modelo_id: null })); }} testID="veiculo-trocar-montadora">
                    <Text style={st.link}>trocar</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <TextInput
                    style={st.input}
                    value={buscaMontadora}
                    onChangeText={setBuscaMontadora}
                    placeholder="Chevrolet, Volkswagen, Honda…"
                    placeholderTextColor={Colors.ink3}
                    testID="veiculo-busca-montadora"
                  />
                  <View style={[st.chips, { marginTop: 8 }]}>
                    {montadorasDaBusca.map((m) => (
                      <Pressable key={m.id} onPress={() => { setF((p) => ({ ...p, montadora_id: m.id, montadora_nome: m.nome, modelo_id: null })); setBuscaMontadora(""); }} style={st.chip} testID={"veiculo-montadora-" + m.id}>
                        <Text style={st.chipT}>{m.nome}</Text>
                      </Pressable>
                    ))}
                    {!!buscaMontadora.trim() && (
                      <Pressable onPress={() => { setF((p) => ({ ...p, montadora_id: null, montadora_nome: buscaMontadora.trim(), modelo_id: null })); setBuscaMontadora(""); }} style={[st.chip, st.chipNovo]} testID="veiculo-outra-montadora">
                        <Text style={st.chipT}>Outra montadora: “{buscaMontadora.trim()}”</Text>
                      </Pressable>
                    )}
                  </View>
                </>
              )}
            </View>

            <View>
              <Text style={st.lbl}>Modelo</Text>
              <TextInput
                style={st.input}
                value={f.modelo_nome}
                onChangeText={(v) => setF((p) => ({ ...p, modelo_nome: v, modelo_id: null }))}
                placeholder="Onix, Gol, Biz…"
                placeholderTextColor={Colors.ink3}
                testID="veiculo-modelo"
              />
              {!f.modelo_id && (modelosDaMontadora.length > 0 || (!!f.modelo_nome.trim() && !modeloExato)) && (
                <View style={[st.chips, { marginTop: 8 }]}>
                  {modelosDaMontadora.map((m) => (
                    <Pressable key={m.id} onPress={() => setF((p) => ({ ...p, modelo_id: m.id, modelo_nome: m.nome }))} style={st.chip} testID={"veiculo-modelo-" + m.id}>
                      <Text style={st.chipT}>{m.nome}</Text>
                    </Pressable>
                  ))}
                  {!!f.modelo_nome.trim() && !modeloExato && (
                    <Text style={st.novo} testID="veiculo-novo-modelo">Novo modelo: “{f.modelo_nome.trim()}”</Text>
                  )}
                </View>
              )}
            </View>

            <View style={st.row}>
              {campo("versao", "Versão", { placeholder: "1.0 LT" })}
              {campo("motor", "Motor", { placeholder: "1.0" })}
            </View>
            <View style={st.row}>
              {campo("ano_fabricacao", "Ano de fabricação", { numero: true, max: 4, placeholder: "2019" })}
              {campo("ano_modelo", "Ano do modelo", { numero: true, max: 4, placeholder: "2020" })}
            </View>
            <View>
              <Text style={st.lbl}>Combustível</Text>
              <View style={st.chips}>
                {COMBUSTIVEIS.map((c) => (
                  <Pressable key={c.key} onPress={() => set("combustivel", f.combustivel === c.key ? "" : c.key)} style={[st.chip, f.combustivel === c.key && st.chipOn]} testID={"veiculo-combustivel-" + c.key}>
                    <Text style={[st.chipT, f.combustivel === c.key && st.chipTOn]}>{c.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={st.row}>{campo("km_atual", "Km atual", { numero: true, max: 7 })}</View>
            <View style={st.row}>
              {campo("renavam", "RENAVAM", { numero: true, max: 11 })}
              {campo("chassi", "Chassi", { maiusculo: true, max: 17 })}
            </View>
            <View>
              <Text style={st.lbl}>Observações</Text>
              <TextInput style={[st.input, { minHeight: 64, textAlignVertical: "top" }]} value={f.observacoes} onChangeText={(v) => set("observacoes", v)} multiline maxLength={500} testID="veiculo-observacoes" />
            </View>
          </ScrollView>

          {!!erros.geral && <Text style={st.erro} testID="veiculo-erro">{erros.geral}</Text>}
          {repetida && (
            <View style={st.repetida} testID="veiculo-placa-repetida">
              <Text style={st.repetidaT}>{repetida.texto}</Text>
              <View style={st.chips}>
                <Pressable onPress={() => { onClose(); router.push(("/veiculos/" + repetida.id) as any); }} style={st.ghost} testID="veiculo-abrir-ficha">
                  <Text style={st.ghostT}>Abrir a ficha</Text>
                </Pressable>
                {!!customerId && !editando && (
                  <Pressable onPress={passarParaEsteCliente} style={st.btn} disabled={busy} testID="veiculo-passar">
                    <Text style={st.btnT}>Passar para este cliente</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
          {confirmarTirar && (
            <View style={st.repetida} testID="veiculo-confirmar-tirar">
              <Text style={st.repetidaT}>{TEXTO_TIRAR_DA_GARAGEM}</Text>
              <View style={st.chips}>
                <Pressable onPress={() => setConfirmarTirar(false)} style={st.ghost}><Text style={st.ghostT}>Cancelar</Text></Pressable>
                <Pressable onPress={tirarDaGaragem} style={[st.btn, st.perigo]} disabled={busy} testID="veiculo-tirar-sim"><Text style={st.btnT}>Tirar da garagem</Text></Pressable>
              </View>
            </View>
          )}

          <View style={st.rodape}>
            {editando && !confirmarTirar && (
              <Pressable onPress={() => setConfirmarTirar(true)} style={st.tirar} testID="veiculo-tirar">
                <Text style={st.tirarT}>Tirar da garagem</Text>
              </Pressable>
            )}
            <View style={{ flex: 1 }} />
            <Pressable onPress={onClose} style={st.ghost} disabled={busy}><Text style={st.ghostT}>Cancelar</Text></Pressable>
            <Pressable onPress={salvar} style={[st.btn, busy && { opacity: 0.6 }]} disabled={busy} testID="veiculo-salvar">
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.btnT}>Salvar</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(6,8,22,0.72)", alignItems: "center", justifyContent: "center", padding: 16 },
  sheet: { width: "100%", maxWidth: 620, maxHeight: "92%", backgroundColor: Colors.bg3, borderRadius: 18, borderWidth: 1, borderColor: Colors.border2, padding: 20, gap: 12 },
  titulo: { fontSize: 20, fontWeight: "800", color: Colors.ink, letterSpacing: -0.4 },
  row: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  col: { flex: 1, minWidth: 150 },
  lbl: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginBottom: 6 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.ink },
  inputErro: { borderColor: Colors.red },
  erro: { fontSize: 12, color: Colors.red, marginTop: 4, lineHeight: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2 },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipNovo: { borderStyle: "dashed" },
  chipT: { fontSize: 12.5, color: Colors.ink2, fontWeight: "600" },
  chipTOn: { color: "#fff" },
  novo: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  escolhido: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: Colors.bg2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 12, paddingVertical: 10 },
  escolhidoT: { flex: 1, fontSize: 14, color: Colors.ink, fontWeight: "700" },
  link: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  repetida: { backgroundColor: Colors.amber + "18", borderColor: Colors.amber + "66", borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  repetidaT: { fontSize: 13, color: Colors.ink, fontWeight: "600", lineHeight: 18 },
  rodape: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  btn: { backgroundColor: Colors.violet, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 11, minHeight: 42, justifyContent: "center" },
  btnT: { fontSize: 14, color: "#fff", fontWeight: "700" },
  perigo: { backgroundColor: Colors.red },
  ghost: { borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, paddingHorizontal: 18, paddingVertical: 10, minHeight: 42, justifyContent: "center" },
  ghostT: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  tirar: { paddingVertical: 10 },
  tirarT: { fontSize: 13, color: Colors.red, fontWeight: "700" },
});
