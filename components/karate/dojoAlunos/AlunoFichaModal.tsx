// ============================================================
// AlunoFichaModal — ficha do aluno do dojô (F2; seção Mensalidade F3a;
// seções Presenças + QR de check-in F4; seção Federação F5a; seção
// Turma F9; seção Tags F11)
//
// Dados + responsável + ações: Editar (delega pro AlunoFormModal via
// onEdit), Inativar/Reativar (PATCH status) e Excluir (DELETE real; o
// aviso deixa claro que é definitivo). #1207: aluno com histórico também
// pode ser excluído — a confirmação busca o delete-impact e lista o que
// vai junto (cobranças, pagas e total, presenças, exames, certificados,
// eventos) antes de mandar DELETE ?confirm=true.
//
// F3a: seção "Mensalidade" (AlunoAssinaturaSection) — assinar plano,
// ver assinatura ativa, cancelar. Sub-componente inline (nunca modal
// aninhado — mesmo racional do GuardianPicker já usado aqui dentro).
//
// F4: seções "Presenças" (AlunoPresencasSection) e "QR de check-in"
// (AlunoQrSection) — ambas silenciosas em erro/indisponibilidade (a
// ficha nunca mostra aviso de erro por causa de uma feature opcional).
//
// F5a: seção "Federação" (AlunoFederacaoSection) — o sensei DECLARA se o
// aluno é federado (número FPKT existente ou solicitação de filiação); a
// federação CONFIRMA. Mesmo racional de sub-componente inline das seções
// acima.
//
// F7.0 (30/07/2026): RG + endereço completo — mesmos campos que a
// migration 262 criou em karate_dojo_students. Endereço só aparece
// quando pelo menos um campo está preenchido (mesmo padrão condicional
// de CadastroTab.tsx no lado da federação).
//
// F8.2 (01/08/2026 — pedido do Caio: ficha do aluno igual à ficha do
// praticante da federação): avatar de foto (karate_photo_url) no
// cabeçalho, leitura — trocar a foto acontece via Editar (AlunoFormModal,
// mesmo caminho de upload da ficha do praticante).
//
// F9 (03/08/2026 — pedido do Caio: "já deve ser possível assinalar ele
// para uma turma e plano de pagamento" de dentro da ficha): seção
// "Turma" (AlunoTurmaSection) — matricular/desmatricular sem sair da
// ficha, ao lado de "Mensalidade" (plano de pagamento). As duas seções
// têm títulos e subtítulos que deixam a distinção explícita: turma é
// ONDE o aluno treina; mensalidade é COMO ele paga.
//
// #1485: seção "Histórico de faixas" (AlunoExamesSection) — exames do
// Aura + exames antigos; cor da faixa + data, editar/excluir.
// F11 (09/08/2026): seção "Tags" (AlunoTagsSection) — rótulo livre do
// dojô (local de treino, bolsista, turma da manhã…), logo ao lado de
// Turma para a distinção ficar evidente (turma tem dia/horário e
// controla presença; tag não). Somente leitura aqui — atribuir/remover
// tags é feito pelo Editar (seletor múltiplo em AlunoFormModal.tsx).
//
// Confirmações INLINE dentro do próprio modal (mesmo padrão askConfirm
// da tela de carteirinhas) — o ConfirmHost global não está montado no
// grupo (dojo), então nada de confirmAsync aqui.
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import {
  Modal, View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Image,
  StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { KarateButton } from "@/components/karate/KarateButton";
import { karateDojoStudentsApi, DojoStudent, DojoStudentDeleteImpact } from "@/services/karateDojoStudentsApi";
import { ApiError } from "@/services/api";
import { beltViewFor, isoToBR, maskCpf, maskCep, mapStudentSaveError, formatPhone } from "./helpers";
import { AlunoAssinaturaSection } from "./AlunoAssinaturaSection";
import { AlunoTurmaSection } from "./AlunoTurmaSection";
import { AlunoTagsSection } from "./AlunoTagsSection";
import { AlunoPresencasSection } from "./AlunoPresencasSection";
import { AlunoQrSection } from "./AlunoQrSection";
import { AlunoFederacaoSection } from "./AlunoFederacaoSection";
import { FichaGraduacaoSection } from "./FichaGraduacaoSection";
import { AlunoExamesSection } from "./AlunoExamesSection";
import { AlunoSenseiSection } from "./AlunoSenseiSection";
import { useRouter } from "expo-router";

interface Props {
  visible: boolean;
  federationId: string;
  /** Seed vindo da lista; a ficha refaz o GET pra vir completa (guardian c/ cpf/email). */
  student: DojoStudent | null;
  onClose: () => void;
  onEdit: (s: DojoStudent) => void;
  onChanged: () => void;
}

const SEX_LABEL: Record<string, string> = { M: "Masculino", F: "Feminino", other: "Outro" };

function InfoRow({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || "—"}</Text>
    </View>
  );
}

export function AlunoFichaModal({ visible, federationId, student, onClose, onEdit, onChanged }: Props) {
  // #1520: no celular a janela ocupa a tela inteira (antes era um cartão
  // flutuando com margem) e os botões do topo têm 44px.
  const { isPhone } = useDojoLayout();
  const router = useRouter();
  const [full, setFull] = useState<DojoStudent | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState<null | "inactivate" | "delete">(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // #1207: o que a exclusão leva junto. null = ainda não sabemos.
  const [impact, setImpact] = useState<DojoStudentDeleteImpact | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);

  const load = useCallback(async () => {
    if (!student) return;
    setLoading(true);
    setErr(null);
    try {
      setFull(await karateDojoStudentsApi.getStudent(federationId, student.id));
    } catch {
      setFull(student); // GET falhou → a ficha cai no dado da lista
    } finally {
      setLoading(false);
    }
  }, [federationId, student]);

  useEffect(() => {
    if (visible) {
      setFull(null);
      setConfirm(null);
      setErr(null);
      setImpact(null);
      load();
    }
  }, [visible, load]);

  const s = full ?? student;

  const setStatus = async (status: "active" | "inactive") => {
    if (!s) return;
    setBusy(true);
    setErr(null);
    try {
      const upd = await karateDojoStudentsApi.updateStudent(federationId, s.id, { status });
      setFull(upd);
      setConfirm(null);
      onChanged();
    } catch (e: any) {
      setErr(mapStudentSaveError(e).message);
    } finally {
      setBusy(false);
    }
  };

  // #1207: abre a confirmação já buscando o impacto. Falha na busca não
  // trava: o DELETE sem confirm devolve 409 + impact se houver histórico.
  const askDelete = async () => {
    if (!s) return;
    setConfirm("delete");
    setErr(null);
    setImpact(null);
    setImpactLoading(true);
    try {
      setImpact(await karateDojoStudentsApi.getDeleteImpact(federationId, s.id));
    } catch {
      setImpact(null);
    } finally {
      setImpactLoading(false);
    }
  };

  const doDelete = async () => {
    if (!s) return;
    setBusy(true);
    setErr(null);
    try {
      await karateDojoStudentsApi.deleteStudent(federationId, s.id, { confirm: !!impact?.has_history });
      onChanged();
      onClose();
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 409 && e.data?.code === "HAS_HISTORY" && e.data?.impact) {
        // Histórico apareceu entre a busca e o clique: mostra o que vai junto
        // e pede o clique de novo, agora consciente.
        setImpact(e.data.impact as DojoStudentDeleteImpact);
      } else {
        setErr(mapStudentSaveError(e).message);
      }
    } finally {
      setBusy(false);
    }
  };

  const impactLines = impact ? describeImpact(impact) : [];

  const belt = s ? beltViewFor(s.belt_label) : null;
  const minor = s?.age != null && s.age < 18;
  const hasAddress = !!s && [s.street, s.number, s.complement, s.neighborhood, s.city, s.state, s.zip_code].some(Boolean);

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isPhone && styles.backdropPhone]}>
        <View style={[styles.sheet, isPhone && styles.sheetPhone]}>
          <View style={styles.head}>
            <View style={styles.headIdentity}>
              {/* F8.2: avatar de leitura — trocar a foto acontece via Editar
                  (AlunoFormModal), mesmo caminho de upload da ficha do
                  praticante. */}
              {s?.karate_photo_url ? (
                <Image source={{ uri: s.karate_photo_url }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Icon name="user" size={15} color={KarateColors.ink4} />
                </View>
              )}
              <Text style={styles.headTitle} numberOfLines={1}>{s?.full_name ?? "Ficha do aluno"}</Text>
            </View>
            <View style={styles.headActions}>
              {/* #1507: Editar fixo no cabeçalho (fora do ScrollView), pra não
                  precisar rolar a ficha inteira até o rodapé. Mesmo onEdit do
                  botão de baixo; Inativar/Excluir continuam só no rodapé. */}
              {!!s && !loading && (
                <TouchableOpacity
                  onPress={() => onEdit(s)}
                  accessibilityRole="button"
                  accessibilityLabel="Editar aluno"
                  hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                  style={[styles.editBtn, isPhone && styles.editBtnPhone]}
                >
                  <Icon name="create-outline" size={15} color={KarateColors.ink} />
                  <Text style={styles.editBtnTxt}>Editar</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
                hitSlop={{ top: 7, bottom: 7, left: 7, right: 7 }}
                style={[styles.closeBtn, isPhone && styles.btn44]}
              >
                <Icon name="close" size={18} color={KarateColors.ink3} />
              </TouchableOpacity>
            </View>
          </View>

          {!s || loading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="large" color={KarateColors.primary} />
            </View>
          ) : (
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.body}>
              <View style={styles.badges}>
                {belt && (
                  <View style={[styles.chip, { backgroundColor: belt.color }]}>
                    <Text style={[styles.chipTxt, { color: belt.textColor }]}>{belt.label}</Text>
                  </View>
                )}
                <View style={[styles.statusChip, s.status === "active" ? styles.statusOk : styles.statusOff]}>
                  <Icon
                    name={s.status === "active" ? "checkmark-circle" : "close-circle"}
                    size={13}
                    color={s.status === "active" ? KarateColors.ok : KarateColors.ink3}
                  />
                  <Text style={[styles.statusTxt, { color: s.status === "active" ? KarateColors.ok : KarateColors.ink3 }]}>
                    {s.status === "active" ? "Ativo" : "Inativo"}
                  </Text>
                </View>
              </View>

              <InfoRow label="Nascimento" value={s.birth_date ? `${isoToBR(s.birth_date)}${s.age != null ? ` · ${s.age} anos` : ""}` : null} />
              <InfoRow label="CPF" value={s.cpf ? maskCpf(s.cpf) : null} />
              <InfoRow label="RG" value={s.rg} />
              <InfoRow label="Sexo" value={s.sex ? SEX_LABEL[s.sex] ?? s.sex : null} />
              <InfoRow label="Profissão" value={s.occupation} />
              <InfoRow label="Telefone" value={s.phone ? formatPhone(s.phone) : null} />
              <InfoRow label="E-mail" value={s.email} />
              {hasAddress && (
                <>
                  <InfoRow label="CEP" value={s.zip_code ? maskCep(s.zip_code) : null} />
                  <InfoRow
                    label="Endereço"
                    value={s.street ? `${s.street}${s.number ? `, ${s.number}` : ""}` : (s.number ? `Nº ${s.number}` : null)}
                  />
                  <InfoRow label="Complemento" value={s.complement} />
                  <InfoRow label="Bairro" value={s.neighborhood} />
                  <InfoRow label="Município" value={[s.city, s.state].filter(Boolean).join(" / ") || null} />
                </>
              )}
              <InfoRow label="Início no dojô" value={s.enrolled_at ? isoToBR(s.enrolled_at) : null} />
              <InfoRow label="Consentimento LGPD" value={s.consent_lgpd ? "Registrado" : "Não registrado"} />
              {!!s.notes && <InfoRow label="Observações" value={s.notes} />}

              {/* F10 (migration 272): Filiação — identidade (mãe/pai), distinta do
                  Responsável logo abaixo (quem paga/recebe cobrança; pode
                  ser outra pessoa). Mesma ordem/narrativa do
                  AlunoFormModal: identidade primeiro, responsável depois. */}
              <InfoRow label="Mãe" value={s.mother_name} />
              <InfoRow label="Pai" value={s.father_name} />

              <View style={styles.guardianBox}>
                <Text style={styles.guardianTitle}>Responsáveis{minor ? " · obrigatório (menor de 18)" : ""} · o financeiro paga e recebe cobrança</Text>
                {(() => {
                  // #1487: todos os responsáveis; o financeiro (is_primary) primeiro.
                  const list = s.guardians && s.guardians.length ? s.guardians : s.guardian ? [{ ...s.guardian, is_primary: true }] : [];
                  if (!list.length) {
                    return <Text style={styles.guardianMeta}>{minor ? "Nenhum responsável vinculado — vincule pelo Editar." : "Nenhum responsável vinculado."}</Text>;
                  }
                  return list.map((g) => (
                    <View key={g.id} style={{ marginTop: 4 }}>
                      <Text style={styles.guardianName}>
                        {g.full_name ?? "—"}
                        {g.is_primary && list.length > 1 ? <Text style={styles.guardianFin}>  · Financeiro</Text> : null}
                      </Text>
                      <Text style={styles.guardianMeta}>
                        {[
                          g.relationship,
                          g.phone ? formatPhone(g.phone) : null,
                          g.cpf ? `CPF ${maskCpf(g.cpf)}` : null,
                          g.email ?? null,
                        ].filter(Boolean).join(" · ") || "Sem contato informado"}
                      </Text>
                    </View>
                  ));
                })()}
              </View>

              {/* #1485: histórico de faixas (cor + data, editar/excluir) — exames
                  do Aura + exames antigos lançados à mão. */}
              <AlunoExamesSection
                federationId={federationId}
                studentId={s.id}
                onChanged={onChanged}
                onOpenExam={(examId) => { onClose(); router.push(`/karate/(dojo)/graduacao/${examId}` as any); }}
              />

              {/* 497: marcar como sensei (Professor(es) + Supervisor técnico
                  da Solicitação de Diplomas Kyu da JKA-SP). */}
              <AlunoSenseiSection federationId={federationId} studentId={s.id} />

              <AlunoFederacaoSection federationId={federationId} student={s} onChanged={onChanged} />

              {/* F10: carteira de graduação (10º ao 1º kyu) pronta pra impressão. */}
              <FichaGraduacaoSection federationId={federationId} student={s} />

              {/* F9: Turma (onde treina) ao lado de Mensalidade (como paga) —
                  duas seções distintas, tituladas e subtituladas para deixar
                  a diferença explícita na tela. */}
              <AlunoTurmaSection federationId={federationId} student={s} onChanged={onChanged} />

              {/* F11: Tags — rótulo livre do dojô (local de treino, bolsista…),
                  logo ao lado de Turma para a distinção (dia/horário/presença
                  × rótulo livre) ficar evidente. Somente leitura aqui;
                  atribuir/remover é feito pelo Editar (AlunoFormModal). */}
              <AlunoTagsSection federationId={federationId} studentId={s.id} />

              <AlunoAssinaturaSection federationId={federationId} student={s} onChanged={onChanged} />

              {/* F4: presenças + QR de check-in (seções silenciosas em erro/indisponibilidade) */}
              <AlunoPresencasSection federationId={federationId} studentId={s.id} />
              <AlunoQrSection federationId={federationId} studentId={s.id} />

              {!!err && <Text style={styles.err}>{err}</Text>}

              {confirm === null && (
                <View style={styles.actions}>
                  <KarateButton label="Editar" variant="sumi" size="md" onPress={() => onEdit(s)} style={{ flex: 1 }} />
                  {s.status === "active" ? (
                    <KarateButton label="Inativar" variant="secondary" size="md" onPress={() => setConfirm("inactivate")} style={{ flex: 1 }} />
                  ) : (
                    <KarateButton label="Reativar" variant="secondary" size="md" onPress={() => setStatus("active")} loading={busy} style={{ flex: 1 }} />
                  )}
                  <KarateButton label="Excluir" variant="ghost" size="md" onPress={askDelete} style={{ flex: 1 }} />
                </View>
              )}

              {confirm === "inactivate" && (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmTxt}>
                    Inativar {s.full_name}? O aluno sai da pirâmide de faixas e das listas de ativos, mas o cadastro fica guardado — dá para reativar quando quiser.
                  </Text>
                  <View style={styles.actions}>
                    <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={() => setConfirm(null)} style={{ flex: 1 }} />
                    <KarateButton label="Inativar aluno" variant="sumi" size="sm" onPress={() => setStatus("inactive")} loading={busy} style={{ flex: 1 }} />
                  </View>
                </View>
              )}

              {confirm === "delete" && (
                <View style={[styles.confirmBox, styles.confirmBoxDanger]}>
                  {impactLoading ? (
                    <ActivityIndicator size="small" color={KarateColors.ink3} />
                  ) : impactLines.length > 0 ? (
                    <>
                      <Text style={styles.confirmTxt}>
                        Excluir é definitivo e leva junto todo o histórico de {s.full_name}:
                      </Text>
                      {impactLines.map((line) => (
                        <Text key={line} style={styles.impactLine}>• {line}</Text>
                      ))}
                      <Text style={styles.confirmTxt}>
                        Nada disso tem como recuperar. Se a ideia é só tirar da lista e manter o histórico, prefira Inativar.
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.confirmTxt}>
                      Excluir é definitivo: o cadastro de {s.full_name} some do dojô e não tem como recuperar. Se a ideia é só pausar, prefira Inativar.
                    </Text>
                  )}
                  <View style={styles.actions}>
                    <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={() => setConfirm(null)} style={{ flex: 1 }} />
                    <KarateButton
                      label={impactLines.length > 0 ? "Excluir aluno e histórico" : "Excluir definitivamente"}
                      variant="primary" size="sm" onPress={doDelete} loading={busy}
                      disabled={impactLoading} style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropPhone: { padding: 0, alignItems: "stretch", justifyContent: "flex-start" } as ViewStyle,
  sheetPhone: { maxWidth: "100%" as any, maxHeight: "100%" as any, height: "100%" as any, borderRadius: 0 } as ViewStyle,
  editBtnPhone: { minHeight: 44, paddingHorizontal: 14 } as ViewStyle,
  btn44: { width: 44, height: 44 } as ViewStyle,
  backdrop: { flex: 1, backgroundColor: "rgba(28,23,20,0.45)", alignItems: "center", justifyContent: "center", padding: 16 } as ViewStyle,
  sheet: { width: "100%", maxWidth: 560, maxHeight: "92%", backgroundColor: "#fdf8f2", borderRadius: 16, overflow: "hidden" } as ViewStyle,
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: KarateColors.border } as ViewStyle,
  headIdentity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 } as ViewStyle,
  // F8.2: avatar de leitura no cabeçalho da ficha (mesmo tamanho compacto
  // do resto do header — a ficha não é a tela de edição da foto).
  avatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: KarateColors.bg2 } as ViewStyle,
  avatarPlaceholder: { width: 30, height: 30, borderRadius: 15, backgroundColor: KarateColors.bg2, alignItems: "center", justifyContent: "center" } as ViewStyle,
  headTitle: { flex: 1, fontSize: 16, fontWeight: "800", color: KarateColors.ink } as TextStyle,
  closeBtn: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" } as ViewStyle,
  // #1507: ações do cabeçalho não encolhem; quem trunca é o nome do aluno.
  headActions: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 } as ViewStyle,
  editBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: "#fff" } as ViewStyle,
  editBtnTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  stateBox: { alignItems: "center", justifyContent: "center", paddingVertical: 48 } as ViewStyle,
  body: { padding: 16, gap: 10 } as ViewStyle,
  badges: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 } as ViewStyle,
  chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: "rgba(0,0,0,0.08)" } as ViewStyle,
  chipTxt: { fontSize: 11, fontWeight: "800" } as TextStyle,
  statusChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 } as ViewStyle,
  statusOk: { backgroundColor: KarateColors.okSoft } as ViewStyle,
  statusOff: { backgroundColor: KarateColors.bg2 } as ViewStyle,
  statusTxt: { fontSize: 11, fontWeight: "700" } as TextStyle,
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 } as ViewStyle,
  infoLabel: { width: 130, fontSize: 12, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  infoValue: { flex: 1, fontSize: 13, color: KarateColors.ink, lineHeight: 18 } as TextStyle,
  guardianBox: { gap: 3, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.md, padding: 12, backgroundColor: KarateColors.surface, marginTop: 4 } as ViewStyle,
  guardianTitle: { fontSize: 12, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  guardianName: { fontSize: 13.5, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  guardianFin: { fontSize: 11.5, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  guardianMeta: { fontSize: 12, color: KarateColors.ink3, lineHeight: 17 } as TextStyle,
  err: { fontSize: 12.5, color: KarateColors.danger, fontWeight: "600" } as TextStyle,
  actions: { flexDirection: "row", gap: 8, marginTop: 6 } as ViewStyle,
  confirmBox: { gap: 8, borderWidth: 1, borderColor: KarateColors.border2, borderRadius: KarateRadius.md, padding: 12, backgroundColor: KarateColors.glass2, marginTop: 6 } as ViewStyle,
  confirmBoxDanger: { borderColor: KarateColors.primaryLine, backgroundColor: KarateColors.dangerSoft } as ViewStyle,
  confirmTxt: { fontSize: 12.5, color: KarateColors.ink2, lineHeight: 18 } as TextStyle,
  impactLine: { fontSize: 12.5, color: KarateColors.ink, fontWeight: "700", lineHeight: 18, paddingLeft: 4 } as TextStyle,
});

// #1207 — frases do que vai junto, só das categorias com registros.
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
function describeImpact(i: DojoStudentDeleteImpact): string[] {
  const out: string[] = [];
  if (i.charges > 0) {
    let line = plural(i.charges, "cobrança", "cobranças");
    if (i.charges_paid > 0) line += ` (${plural(i.charges_paid, "paga", "pagas")}, ${brl(i.charges_paid_total)} somem do financeiro)`;
    out.push(line);
  }
  if (i.attendance > 0) out.push(plural(i.attendance, "presença", "presenças"));
  if (i.belt_exam_results > 0) out.push(plural(i.belt_exam_results, "resultado de exame de faixa", "resultados de exame de faixa"));
  if (i.issued_certificates > 0) out.push(`${plural(i.issued_certificates, "certificado emitido", "certificados emitidos")} (o link de verificação deixa de funcionar)`);
  if (i.event_enrollments > 0) out.push(plural(i.event_enrollments, "inscrição em evento", "inscrições em eventos"));
  return out;
}
