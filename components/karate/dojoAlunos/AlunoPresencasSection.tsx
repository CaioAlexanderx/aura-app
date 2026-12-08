// ============================================================
// AlunoPresencasSection — presenças do aluno na ficha (F4)
//
// Seção pequena na ficha do aluno (AlunoFichaModal): GET
// /students/:sid/attendance-summary — total, 30d/90d, por turma,
// recentes (badges compactos). Silencioso em SCHEMA_PENDING/erro (some
// da ficha, mesmo racional do AlunoQrSection).
//
// #1491 — cada presença recente é tocável (sem hover — funciona em touch):
// abre um editor INLINE (nunca modal aninhado) para trocar presente ↔
// ausente, a data ou a turma, ou excluir o registro (com confirmação que
// diz o que vai sumir). Vale também para presenças de check-in por QR.
// Após salvar/excluir, o resumo é recarregado. Backend antigo (sem `id`
// no recent) → badges ficam só leitura, como antes.
//
// #1496 — no topo, o card de Assiduidade (%) com janelas 30 dias / 3 / 6 /
// 12 meses, % por turma e evolução mês a mês (AlunoAssiduidadeCard).
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { toast } from "@/components/Toast";
import {
  karateDojoClassesApi, DojoAttendanceSummary, DojoAttendanceRecent, DojoClass,
} from "@/services/karateDojoClassesApi";
import { fmtDateBR } from "@/components/karate/dojoMensalidades/helpers";
import { brToISO, isoToBR, maskDateBR } from "./helpers";
import { mapClassesError } from "@/components/karate/dojoTurmas/helpers";
import { AlunoAssiduidadeCard } from "@/components/karate/dojoAssiduidade/AlunoAssiduidadeCard";

interface Props {
  federationId: string;
  studentId: string;
}

export function AlunoPresencasSection({ federationId, studentId }: Props) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DojoAttendanceSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    setEditingId(null);
    try {
      const res = await karateDojoClassesApi.getStudentAttendanceSummary(federationId, studentId);
      setSummary(res);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [federationId, studentId]);

  useEffect(() => { load(); }, [load]);

  const editing = summary?.recent.find((r) => r.id && r.id === editingId) ?? null;

  if (loading && !summary) {
    return (
      <View style={styles.box}>
        <ActivityIndicator size="small" color={KarateColors.primary} />
      </View>
    );
  }
  if (failed || !summary) return null;

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name="check_circle" size={14} color={KarateColors.primary} />
        <Text style={styles.title}>Presenças</Text>
      </View>

      {/* #1496 — % de assiduidade (backend antigo não manda → some) */}
      {summary.assiduidade && <AlunoAssiduidadeCard data={summary.assiduidade} />}

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{summary.total_present}</Text>
          <Text style={styles.statLbl}>Total</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{summary.present_30d}</Text>
          <Text style={styles.statLbl}>Últimos 30d</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{summary.present_90d}</Text>
          <Text style={styles.statLbl}>Últimos 90d</Text>
        </View>
      </View>

      {summary.by_class.length > 0 && (
        <View style={{ gap: 5, marginTop: 4 }}>
          {summary.by_class.map((c) => (
            <View key={c.class_id} style={styles.classRow}>
              <Text style={styles.className} numberOfLines={1}>{c.class_name}</Text>
              <Text style={styles.classMeta}>
                {c.present_count} presença{c.present_count === 1 ? "" : "s"}
                {c.last_present_date ? ` · última ${fmtDateBR(c.last_present_date)}` : ""}
              </Text>
            </View>
          ))}
        </View>
      )}

      {summary.recent.length > 0 && (
        <View style={styles.recentWrap}>
          {summary.recent.map((r, i) => {
            const isQr = r.method === "qr" || r.method === "qr_dojo";
            const txt = (
              <Text style={[styles.recentTxt, { color: r.present ? KarateColors.ok : KarateColors.danger }]}>
                {r.present ? "" : "Falta · "}{fmtDateBR(r.date)} · {r.class_name}{isQr ? " · QR" : ""}
              </Text>
            );
            const badgeStyle = [
              styles.recentBadge,
              r.present ? styles.recentOk : styles.recentOff,
              editingId && r.id === editingId ? styles.recentSel : null,
            ];
            if (!r.id) {
              return <View key={`${r.date}-${i}`} style={badgeStyle}>{txt}</View>;
            }
            return (
              <TouchableOpacity
                key={r.id}
                style={badgeStyle}
                onPress={() => setEditingId((cur) => (cur === r.id ? null : (r.id as string)))}
                accessibilityRole="button"
                accessibilityLabel={`Editar ${r.present ? "presença" : "falta"} de ${fmtDateBR(r.date)} em ${r.class_name}`}
              >
                {txt}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {summary.recent.some((r) => !!r.id) && !editing && (
        <Text style={styles.hint}>Toque numa presença para editar ou excluir.</Text>
      )}

      {editing && (
        <PresencaEditor
          key={editing.id as string}
          federationId={federationId}
          rec={editing}
          onCancel={() => setEditingId(null)}
          onDone={load}
        />
      )}

      {summary.total_present === 0 && summary.recent.length === 0 && (
        <Text style={styles.empty}>Nenhuma presença registrada ainda.</Text>
      )}
    </View>
  );
}

function PresencaEditor({
  federationId, rec, onCancel, onDone,
}: {
  federationId: string;
  rec: DojoAttendanceRecent;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [present, setPresent] = useState<boolean>(rec.present);
  const [dateBR, setDateBR] = useState(isoToBR(rec.date));
  const [classId, setClassId] = useState<string | null>(rec.class_id ?? null);
  const [classes, setClasses] = useState<DojoClass[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    karateDojoClassesApi.listClasses(federationId)
      .then((res) => { if (alive) setClasses(res.data ?? []); })
      .catch(() => { if (alive) setClasses([]); });
    return () => { alive = false; };
  }, [federationId]);

  const save = async () => {
    const iso = brToISO(dateBR);
    if (!iso) { setErr("Data inválida — use DD/MM/AAAA."); return; }
    const payload: { present?: boolean; date?: string; class_id?: string } = {};
    if (present !== rec.present) payload.present = present;
    if (iso !== rec.date) payload.date = iso;
    if (classId && classId !== rec.class_id) payload.class_id = classId;
    if (Object.keys(payload).length === 0) { onCancel(); return; }
    setSaving(true);
    setErr(null);
    try {
      await karateDojoClassesApi.updateAttendance(federationId, rec.id as string, payload);
      toast.success("Presença atualizada.");
      onDone();
    } catch (e: any) {
      setErr(mapClassesError(e).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    setErr(null);
    try {
      await karateDojoClassesApi.deleteAttendance(federationId, rec.id as string);
      toast.success("Presença excluída.");
      onDone();
    } catch (e: any) {
      setErr(mapClassesError(e).message);
      setDeleting(false);
    }
  };

  // Turma atual pode estar inativa (some da lista ativa) — garante que ela
  // continua aparecendo como opção selecionada.
  const classOptions = (classes ?? []).filter((c) => c.active || c.id === rec.class_id);

  return (
    <View style={styles.editor}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.editorTitle}>Editar registro</Text>
        <TouchableOpacity onPress={onCancel} accessibilityRole="button" accessibilityLabel="Fechar" style={styles.closeHit}>
          <Icon name="x" size={14} color={KarateColors.ink3} />
        </TouchableOpacity>
      </View>

      <View style={styles.segRow}>
        {([[true, "Presente"], [false, "Ausente"]] as [boolean, string][]).map(([v, label]) => (
          <TouchableOpacity
            key={label}
            style={[styles.seg, present === v && (v ? styles.segOk : styles.segOff)]}
            onPress={() => setPresent(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: present === v }}
          >
            <Text style={[styles.segTxt, present === v && { color: v ? KarateColors.ok : KarateColors.danger }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.fieldLbl}>Data</Text>
      <TextInput
        style={styles.input}
        value={dateBR}
        onChangeText={(t) => setDateBR(maskDateBR(t))}
        placeholder="DD/MM/AAAA"
        placeholderTextColor={KarateColors.ink4}
        keyboardType="number-pad"
        maxLength={10}
      />

      <Text style={styles.fieldLbl}>Turma</Text>
      {classes === null ? (
        <ActivityIndicator size="small" color={KarateColors.primary} />
      ) : (
        <View style={styles.chipsRow}>
          {classOptions.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, classId === c.id && styles.chipOn]}
              onPress={() => setClassId(c.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: classId === c.id }}
            >
              <Text style={[styles.chipTxt, classId === c.id && styles.chipTxtOn]} numberOfLines={1}>{c.name}</Text>
            </TouchableOpacity>
          ))}
          {classOptions.length === 0 && <Text style={styles.hint}>{rec.class_name}</Text>}
        </View>
      )}

      {!!err && <Text style={styles.err}>{err}</Text>}

      {confirmDel ? (
        <View style={styles.dangerPanel}>
          <Text style={styles.dangerTxt}>
            {`Excluir ${rec.present ? "a presença" : "a falta"} de ${fmtDateBR(rec.date)} em ${rec.class_name}`}
            {rec.method === "qr" || rec.method === "qr_dojo" ? " (check-in por QR)" : ""}
            {"? O aluno volta para \"não marcado\" nesse dia e o resumo é atualizado."}
          </Text>
          <View style={styles.btnRow}>
            <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={() => setConfirmDel(false)} />
            <KarateButton label="Excluir" variant="primary" size="sm" loading={deleting} onPress={remove} />
          </View>
        </View>
      ) : (
        <View style={styles.btnRow}>
          <TouchableOpacity style={styles.delBtn} onPress={() => setConfirmDel(true)} accessibilityRole="button">
            <Icon name="trash" size={14} color={KarateColors.danger} />
            <Text style={styles.delTxt}>Excluir</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={onCancel} />
          <KarateButton label="Salvar" variant="sumi" size="sm" loading={saving} onPress={save} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.md, padding: 12, backgroundColor: KarateColors.surface, marginTop: 4 } as ViewStyle,
  head: { flexDirection: "row", alignItems: "center", gap: 6 } as ViewStyle,
  title: { fontSize: 12, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  statsRow: { flexDirection: "row", gap: 16 } as ViewStyle,
  stat: { alignItems: "center" } as ViewStyle,
  statNum: { fontSize: 18, fontWeight: "800", color: KarateColors.ink, fontFamily: "monospace" } as TextStyle,
  statLbl: { fontSize: 10.5, color: KarateColors.ink3, marginTop: 1 } as TextStyle,
  classRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 } as ViewStyle,
  className: { flex: 1, fontSize: 12, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  classMeta: { fontSize: 11, color: KarateColors.ink3 } as TextStyle,
  recentWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 } as ViewStyle,
  recentBadge: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 } as ViewStyle,
  recentOk: { backgroundColor: KarateColors.okSoft } as ViewStyle,
  recentOff: { backgroundColor: KarateColors.dangerSoft } as ViewStyle,
  recentTxt: { fontSize: 10.5, fontWeight: "700" } as TextStyle,
  empty: { fontSize: 12, color: KarateColors.ink3 } as TextStyle,
  recentSel: { borderWidth: 1.5, borderColor: KarateColors.ink2 } as ViewStyle,
  hint: { fontSize: 11, color: KarateColors.ink3 } as TextStyle,
  editor: { gap: 8, borderWidth: 1, borderColor: KarateColors.border2, borderRadius: KarateRadius.sm, padding: 10, backgroundColor: KarateColors.bg2 } as ViewStyle,
  editorTitle: { fontSize: 12.5, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  closeHit: { padding: 6 } as ViewStyle,
  segRow: { flexDirection: "row", gap: 8 } as ViewStyle,
  seg: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: KarateRadius.sm, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: KarateColors.surface } as ViewStyle,
  segOk: { backgroundColor: KarateColors.okSoft, borderColor: KarateColors.okLine } as ViewStyle,
  segOff: { backgroundColor: KarateColors.dangerSoft, borderColor: KarateColors.danger } as ViewStyle,
  segTxt: { fontSize: 12.5, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  fieldLbl: { fontSize: 11, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  input: { borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: KarateColors.ink, backgroundColor: KarateColors.surface } as TextStyle,
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 } as ViewStyle,
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: KarateColors.surface, maxWidth: 200 } as ViewStyle,
  chipOn: { borderColor: KarateColors.primary, backgroundColor: KarateColors.primarySoft } as ViewStyle,
  chipTxt: { fontSize: 12, fontWeight: "600", color: KarateColors.ink2 } as TextStyle,
  chipTxtOn: { color: KarateColors.primary, fontWeight: "800" } as TextStyle,
  err: { fontSize: 11.5, color: KarateColors.danger, fontWeight: "600" } as TextStyle,
  btnRow: { flexDirection: "row", alignItems: "center", gap: 8, justifyContent: "flex-end" } as ViewStyle,
  delBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 8, paddingHorizontal: 4, minHeight: 36 } as ViewStyle,
  delTxt: { fontSize: 12.5, fontWeight: "700", color: KarateColors.danger } as TextStyle,
  dangerPanel: { gap: 8, backgroundColor: KarateColors.dangerSoft, borderWidth: 1, borderColor: KarateColors.danger, borderRadius: KarateRadius.sm, padding: 10 } as ViewStyle,
  dangerTxt: { fontSize: 12, color: KarateColors.ink2, lineHeight: 16 } as TextStyle,
});
