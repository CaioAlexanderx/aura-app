// ============================================================
// Noites: o formulário de "Nova noite" e da edição (fase 3, 16/12/2026)
//
// Data, hora, atração, couvert por pessoa (vazio = sem couvert), cachê,
// observação e "Mostrar na loja on-line" (publicar_na_loja). Na edição,
// "Cancelar noite" pede confirmação ali mesmo e chama o DELETE (o servidor
// grava cancelada_em). Um passo só: não é wizard, então não segue o
// TrocaModal.
//
// Os textos do formulário não estão no mockup (ele só mostra o botão "Nova
// noite"): estão listados no PR.
// ============================================================
import React, { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { C, WEB, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { CampoData } from "@/components/calendario-financeiro/pecas";
import { Interruptor, RotuloDoCampo } from "@/components/screens/configuracoes/casca/pecas";
import { CONFIRMA_CANCELAR_NOITE, camposDaNoite, camposVazios, dataNoCampo, lerData, lerFormulario, type CamposDaNoite, type Noite, type NoiteParaGravar } from "@/utils/noites";

export const BOTAO_GRADIENTE = "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)";

export function BotaoDaNoite({ children, onPress, primario, testID, desligado, perigo }: {
  children: string; onPress: () => void; primario?: boolean; testID?: string; desligado?: boolean; perigo?: boolean;
}) {
  return (
    <Pressable
      onPress={desligado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desligado }}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(44), paddingHorizontal: 20, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row",
        ...(primario
          ? { backgroundColor: "#7c3aed", ...(WEB ? { backgroundImage: BOTAO_GRADIENTE, boxShadow: "inset 0 1px 0 rgba(255,255,255,.3)" } : null) }
          : { borderWidth: 1.5, borderColor: perigo ? C.erro : C.line2, backgroundColor: hovered ? C.sel : "transparent" }),
        ...(desligado ? { opacity: 0.6 } : null),
      })}
    >
      <Text style={tx(15, primario ? "#fff" : perigo ? C.erro : C.ink, "700", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function Campo({ rotulo, value, onChangeText, placeholder, testID, teclado, maximo, multilinha }: {
  rotulo: string; value: string; onChangeText: (t: string) => void; placeholder?: string; testID: string;
  teclado?: "default" | "decimal-pad" | "number-pad" | "numbers-and-punctuation"; maximo?: number; multilinha?: boolean;
}) {
  return (
    <View style={{ gap: 6, flex: 1, minWidth: 140 }}>
      <RotuloDoCampo>{rotulo}</RotuloDoCampo>
      <TextInput
        testID={testID}
        accessibilityLabel={rotulo}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.ink3}
        keyboardType={teclado || "default"}
        maxLength={maximo}
        multiline={multilinha}
        style={[{
          minHeight: alvo(multilinha ? 72 : 48), paddingHorizontal: 14, paddingVertical: multilinha ? 10 : 0, borderRadius: 14, borderWidth: 1,
          borderColor: C.fldb, backgroundColor: C.fld, color: C.ink, fontSize: 15, textAlignVertical: multilinha ? "top" : "center",
        } as any, WEB ? ({ fontFamily: tx(15).fontFamily, width: "100%", boxSizing: "border-box" } as any) : null]}
      />
    </View>
  );
}

export function FormularioDaNoite({ aberto, noite, salvando, cancelando, erroDoServidor, aoSalvar, aoCancelarNoite, aoFechar }: {
  aberto: boolean;
  /** null = Nova noite. */
  noite: Noite | null;
  salvando: boolean;
  cancelando: boolean;
  erroDoServidor: string | null;
  aoSalvar: (corpo: NoiteParaGravar) => void;
  aoCancelarNoite: (n: Noite) => void;
  aoFechar: () => void;
}) {
  const [campos, setCampos] = useState<CamposDaNoite>(camposVazios());
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setCampos(noite ? camposDaNoite(noite) : camposVazios());
    setErro(null);
    setConfirmando(false);
  }, [aberto, noite]);

  const mudar = (k: keyof CamposDaNoite) => (v: any) => setCampos((c) => ({ ...c, [k]: v }));

  function salvar() {
    const lido = lerFormulario(campos);
    if (!lido.ok) { setErro(lido.erro); return; }
    setErro(null);
    aoSalvar(lido.corpo);
  }

  const problema = erro || erroDoServidor;

  return (
    <Modal visible={aberto} transparent animationType="fade" onRequestClose={aoFechar}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable onPress={aoFechar} accessibilityLabel="Fechar" style={{ flex: 1, backgroundColor: "rgba(4,2,15,.62)", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <Pressable onPress={() => {}} style={[superficie("solid", 24), { width: "100%", maxWidth: 560, maxHeight: "92%" } as any]}>
            <ScrollView contentContainerStyle={{ padding: 22, gap: 14 }} keyboardShouldPersistTaps="handled">
              <Text accessibilityRole="header" style={tx(24, C.ink, "800", { letterSpacing: -0.8 })} testID="noite-form-titulo">
                {noite ? "Editar noite" : "Nova noite"}
              </Text>

              <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                {WEB ? (
                  <View style={{ gap: 6, flex: 1, minWidth: 140 }} testID="noite-campo-data">
                    <RotuloDoCampo>Data</RotuloDoCampo>
                    <CampoData rotulo="Data" compacto valor={lerData(campos.data) || ""} onMudar={(iso) => mudar("data")(dataNoCampo(iso))} />
                  </View>
                ) : (
                  <Campo rotulo="Data" value={campos.data} onChangeText={mudar("data")} placeholder="18/12" testID="noite-campo-data" teclado="numbers-and-punctuation" maximo={10} />
                )}
                <Campo rotulo="Hora" value={campos.hora} onChangeText={mudar("hora")} placeholder="21:00" testID="noite-campo-hora" teclado="numbers-and-punctuation" maximo={5} />
              </View>
              <Campo rotulo="Atração" value={campos.atracao} onChangeText={mudar("atracao")} placeholder="Trio, banda, DJ" testID="noite-campo-atracao" maximo={80} />
              <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                <Campo rotulo="Couvert por pessoa (R$)" value={campos.couvert} onChangeText={mudar("couvert")} placeholder="Sem couvert" testID="noite-campo-couvert" teclado="decimal-pad" />
                <Campo rotulo="Cachê (R$)" value={campos.cache} onChangeText={mudar("cache")} placeholder="0" testID="noite-campo-cache" teclado="decimal-pad" />
              </View>
              <Campo rotulo="Observação" value={campos.observacao} onChangeText={mudar("observacao")} testID="noite-campo-observacao" maximo={200} multilinha />

              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={tx(15, C.ink, "700")}>Mostrar na loja on-line</Text>
                  <Text style={tx(13, C.ink3, "400", { marginTop: 2 })}>Data, hora, atração e couvert. O cachê nunca aparece.</Text>
                </View>
                <Interruptor value={campos.publicar_na_loja} onValueChange={mudar("publicar_na_loja")} label="Mostrar na loja on-line" testID="noite-campo-publicar" />
              </View>

              {problema ? <Text testID="noite-form-erro" style={tx(14, C.erro, "600")}>{problema}</Text> : null}

              {confirmando && noite ? (
                <View testID="noite-confirma-cancelar" style={[superficie("dry", 16), { padding: 14, gap: 10 }]}>
                  <Text style={tx(15, C.ink, "600")}>{CONFIRMA_CANCELAR_NOITE}</Text>
                  <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
                    <BotaoDaNoite perigo onPress={() => aoCancelarNoite(noite)} desligado={cancelando} testID="noite-cancelar-sim">Sim, cancelar</BotaoDaNoite>
                    <BotaoDaNoite onPress={() => setConfirmando(false)} testID="noite-cancelar-nao">Não</BotaoDaNoite>
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
                {noite && !confirmando ? (
                  <BotaoDaNoite perigo onPress={() => setConfirmando(true)} testID="noite-cancelar">Cancelar noite</BotaoDaNoite>
                ) : null}
                <View style={{ flex: 1 }} />
                <BotaoDaNoite onPress={aoFechar} testID="noite-form-fechar">Voltar</BotaoDaNoite>
                <BotaoDaNoite primario onPress={salvar} desligado={salvando} testID="noite-salvar">Salvar</BotaoDaNoite>
                {salvando || cancelando ? <ActivityIndicator color={C.acc} /> : null}
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
