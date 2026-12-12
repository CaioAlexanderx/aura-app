// ============================================================
// AlunoSenseiSection — "Sensei do dojô" na ficha do aluno (migration 497)
//
// Pedido da Sensei (08/12/2026): a Solicitação de Diplomas (Kyu) da
// JKA-SP pede Professor(es) e Supervisor Técnico. Quem é sensei já tem
// ficha no dojô; aqui ela é MARCADA como sensei e ganha o campo
// "Supervisor técnico", que vai direto para o Word do exame.
//
// Desmarcar só tira a marcação (a ficha da pessoa fica). Editável e
// deletável, como todo dado do Aura Dojô. Silenciosa se a 497 ainda não
// estiver no banco (schema_pending): a seção some, a ficha não quebra.
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { toast } from "@/components/Toast";
import { karateDojoBeltExamApi } from "@/services/karateDojoBeltExamApi";

interface Props {
  federationId: string;
  studentId: string;
}

export function AlunoSenseiSection({ federationId, studentId }: Props) {
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [isSensei, setIsSensei] = useState(false);
  const [saved, setSaved] = useState<string>("");
  const [supervisor, setSupervisor] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    karateDojoBeltExamApi
      .listSenseis(federationId)
      .then((r) => {
        setPending(r.schema_pending);
        const me = r.data.find((x) => x.student_id === studentId);
        setIsSensei(!!me);
        setSaved(me?.technical_supervisor || "");
        setSupervisor(me?.technical_supervisor || "");
      })
      .catch(() => setPending(true))
      .finally(() => setReady(true));
  }, [federationId, studentId]);

  useEffect(() => {
    setReady(false);
    load();
  }, [load]);

  if (!ready || pending) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (isSensei) {
        await karateDojoBeltExamApi.unsetSensei(federationId, studentId);
        setIsSensei(false);
        setSaved("");
        setSupervisor("");
        toast.success("Marcação de sensei removida.");
      } else {
        await karateDojoBeltExamApi.setSensei(federationId, studentId, supervisor.trim() || null);
        setIsSensei(true);
        setSaved(supervisor.trim());
        toast.success("Marcado como sensei do dojô.");
      }
    } catch {
      toast.error("Não consegui salvar. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  const saveSupervisor = async () => {
    setBusy(true);
    try {
      await karateDojoBeltExamApi.setSensei(federationId, studentId, supervisor.trim() || null);
      setSaved(supervisor.trim());
      toast.success("Supervisor técnico salvo.");
    } catch {
      toast.error("Não consegui salvar. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Sensei</Text>
      <Text style={styles.subtitle}>
        Quem estiver marcado aparece como Professor(es) na Solicitação de Diplomas (Kyu) da JKA-SP, exportada pela ficha do exame.
      </Text>
      <Pressable
        onPress={toggle}
        style={styles.checkRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isSensei, busy }}
      >
        <View style={[styles.checkbox, isSensei && styles.checkboxOn]}>
          {isSensei && <Icon name="check" size={11} color="#fff" />}
        </View>
        <Text style={styles.checkTxt}>Sensei do dojô (professor responsável)</Text>
      </Pressable>
      {isSensei && (
        <>
          <Text style={styles.fieldLbl}>Supervisor técnico</Text>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={supervisor}
              onChangeText={setSupervisor}
              placeholder="Nome do supervisor técnico"
              maxLength={120}
              placeholderTextColor={KarateColors.ink4}
            />
            {supervisor.trim() !== saved && (
              <KarateButton label="Salvar" variant="sumi" size="sm" loading={busy} onPress={saveSupervisor} />
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.md, padding: 12, backgroundColor: KarateColors.surface, marginTop: 4 } as ViewStyle,
  title: { fontSize: 12, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  subtitle: { fontSize: 11.5, color: KarateColors.ink3, lineHeight: 16 } as TextStyle,
  checkRow: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingVertical: 4 } as ViewStyle,
  checkbox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: KarateColors.border2, alignItems: "center", justifyContent: "center" } as ViewStyle,
  checkboxOn: { backgroundColor: KarateColors.primary, borderColor: KarateColors.primary } as ViewStyle,
  checkTxt: { fontSize: 12.5, color: KarateColors.ink, fontWeight: "600" } as TextStyle,
  fieldLbl: { fontSize: 11.5, fontWeight: "700", color: KarateColors.ink2 } as TextStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" } as ViewStyle,
  input: { flexGrow: 1, minWidth: 200, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: KarateColors.ink, backgroundColor: KarateColors.surface } as TextStyle,
});
