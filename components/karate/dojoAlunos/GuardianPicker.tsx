// ============================================================
// GuardianPicker — escolher, cadastrar ou editar responsável (F2)
//
// Painel INLINE (expande dentro do AlunoFormModal — modal aninhado em
// RN-web é frágil, então nada de Modal próprio aqui). Ações:
//   • escolher um responsável existente (GET /dojo/guardians, com
//     contagem de alunos vinculados)
//   • cadastrar um novo inline (nome + telefone + e-mail + parentesco)
//   • editar o responsável JÁ VINCULADO (nome/telefone/e-mail/parentesco)
//
// QA 27/07 (item 1, o mais grave): não havia campo de e-mail no cadastro
// — como menor de 18 é cobrado do responsável e a régua envia por
// e-mail, nenhum aluno menor recebia lembrete. O backend já aceita
// `email` no POST/PATCH de /dojo/guardians; só faltava o campo aqui.
//
// QA 27/07 (item 2): o bloco só oferecia Trocar/Remover — corrigir um
// responsável já cadastrado exigia criar outro. Agora "Editar" abre um
// formulário inline pré-preenchido, salva via PATCH /dojo/guardians/:id
// e atualiza o valor selecionado (onChange) sem fechar nada — reflete
// na ficha/lista assim que os dados forem recarregados (mesmo padrão de
// atualização em cascata do resto do form de aluno).
//
// QA prod 30/07 (item 6): "Editar" abria o telefone CRU (ex.:
// "91993334444"), enquanto o cartão logo acima mostra formatado (via
// formatPhone, de ./helpers). startEditCurrent agora aplica maskPhone
// (@/utils/masks — mesma máscara usada em configuracoes.tsx) ao
// pré-preencher o campo.
//
// F8.2 (01/08/2026 — pedido do Caio: ficha do aluno igual à ficha do
// praticante da federação): a federação já pede CPF do responsável
// (karate_dojo_guardians.cpf já existe na coluna, só não estava na
// tela) — cadastro e edição ganham o campo, mesma máscara/validação do
// CPF do aluno (11 dígitos; ver AlunoFormModal.tsx).
//
// #1505 (08/12/2026 — QA da Sensei no #1487): cada responsável da lista
// ganha "Excluir". Antes de apagar, a confirmação (INLINE, mesmo racional
// de não aninhar Modal) mostra o impacto que o backend calcula: quais
// alunos ficam sem ele, quem passa a ser o financeiro, menor que fica sem
// responsável e plano/cobranças que ele pagava. Padrão do #1207: nada
// bloqueia, tudo é confirmado. Botão sempre visível (nada de hover-reveal,
// que não existe em touch).
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator,
  StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { FormField } from "@/components/karate/FormField";
import {
  karateDojoStudentsApi, DojoGuardian, DojoStudentGuardianRef, DojoGuardianDeleteImpact,
} from "@/services/karateDojoStudentsApi";
import { maskPhone } from "@/utils/masks";
import { TELEFONE_MAX_CARACTERES, erroDoTelefone, telefoneParaEnviar } from "@/utils/telefone";
import { formatPhone, isValidEmail, maskCpf, onlyDigits } from "./helpers";
import { fmtBRL } from "@/components/karate/dojoMensalidades/helpers";

interface Props {
  federationId: string;
  value: DojoStudentGuardianRef | null;
  onChange: (g: DojoStudentGuardianRef | null) => void;
  errorText?: string | null;
  /** #1505 — avisa o pai que um responsável foi EXCLUÍDO do dojô (outros slots podem estar com ele). */
  onDeleted?: (guardianId: string) => void;
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export function GuardianPicker({ federationId, value, onChange, errorText, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [guardians, setGuardians] = useState<DojoGuardian[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCpf, setNewCpf] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRel, setNewRel] = useState("");
  const [saving, setSaving] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  // Editar o responsável JÁ VINCULADO (item 2) — painel próprio, separado
  // do de trocar/cadastrar (que fica dentro de `open`).
  const [editingCurrent, setEditingCurrent] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCpf, setEditCpf] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRel, setEditRel] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editErr, setEditErr] = useState<string | null>(null);

  // #1505 — excluir um responsável da lista (confirmação inline).
  const [toDelete, setToDelete] = useState<DojoGuardian | null>(null);
  const [delImpact, setDelImpact] = useState<DojoGuardianDeleteImpact | null>(null);
  const [delLoading, setDelLoading] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await karateDojoStudentsApi.listGuardians(federationId);
      setGuardians(res.data ?? []);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [federationId]);

  useEffect(() => {
    if (open && guardians === null) load();
  }, [open, guardians, load]);

  const pick = (g: DojoGuardian) => {
    onChange({
      id: g.id,
      full_name: g.full_name,
      phone: g.phone,
      relationship: g.relationship,
      cpf: g.cpf,
      email: g.email,
    });
    setOpen(false);
    setCreating(false);
  };

  // CPF do responsável: mesma validação do CPF do aluno (11 dígitos quando
  // preenchido — ver cpfDigits em AlunoFormModal.tsx). Opcional: vazio passa.
  function validateCpf(raw: string): string | null {
    const d = onlyDigits(raw);
    if (d.length > 0 && d.length !== 11) return "CPF incompleto — são 11 dígitos.";
    return null;
  }

  // #1488: telefone do responsável com máscara; salva só DDD + número.
  function validatePhone(raw: string): string | null {
    const longErr = erroDoTelefone(raw);
    if (longErr) return longErr;
    const d = telefoneParaEnviar(raw);
    if (d.length > 0 && d.length < 10) return "Telefone incompleto — informe o DDD e o número, como (11) 91234-5678.";
    return null;
  }

  const createNew = async () => {
    if (!newName.trim()) {
      setCreateErr("Informe o nome do responsável.");
      return;
    }
    const cpfErr = validateCpf(newCpf);
    if (cpfErr) {
      setCreateErr(cpfErr);
      return;
    }
    const phoneErr = validatePhone(newPhone);
    if (phoneErr) {
      setCreateErr(phoneErr);
      return;
    }
    if (!isValidEmail(newEmail)) {
      setCreateErr("E-mail inválido.");
      return;
    }
    setSaving(true);
    setCreateErr(null);
    try {
      const g = await karateDojoStudentsApi.createGuardian(federationId, {
        full_name: newName.trim(),
        cpf: onlyDigits(newCpf) || null,
        phone: telefoneParaEnviar(newPhone) || null,
        email: newEmail.trim() || null,
        relationship: newRel.trim() || null,
      });
      setNewName("");
      setNewCpf("");
      setNewPhone("");
      setNewEmail("");
      setNewRel("");
      setGuardians(null); // lista mudou — recarrega na próxima abertura
      pick(g);
    } catch (e: any) {
      setCreateErr(e?.data?.error || e?.message || "Não foi possível salvar o responsável.");
    } finally {
      setSaving(false);
    }
  };

  const startEditCurrent = () => {
    if (!value) return;
    setEditName(value.full_name ?? "");
    setEditCpf(value.cpf ? maskCpf(value.cpf) : "");
    setEditPhone(value.phone ? maskPhone(value.phone) : "");
    setEditEmail(value.email ?? "");
    setEditRel(value.relationship ?? "");
    setEditErr(null);
    setOpen(false);
    setCreating(false);
    setEditingCurrent(true);
  };

  const saveEditCurrent = async () => {
    if (!value) return;
    if (!editName.trim()) {
      setEditErr("Informe o nome do responsável.");
      return;
    }
    const cpfErr = validateCpf(editCpf);
    if (cpfErr) {
      setEditErr(cpfErr);
      return;
    }
    const phoneErr = validatePhone(editPhone);
    if (phoneErr) {
      setEditErr(phoneErr);
      return;
    }
    if (!isValidEmail(editEmail)) {
      setEditErr("E-mail inválido.");
      return;
    }
    setEditSaving(true);
    setEditErr(null);
    try {
      const g = await karateDojoStudentsApi.updateGuardian(federationId, value.id, {
        full_name: editName.trim(),
        cpf: onlyDigits(editCpf) || null,
        phone: telefoneParaEnviar(editPhone) || null,
        email: editEmail.trim() || null,
        relationship: editRel.trim() || null,
      });
      setGuardians(null); // lista mudou — recarrega na próxima abertura
      onChange({
        id: g.id,
        full_name: g.full_name,
        phone: g.phone,
        relationship: g.relationship,
        cpf: g.cpf,
        email: g.email,
      });
      setEditingCurrent(false);
    } catch (e: any) {
      setEditErr(e?.data?.error || e?.message || "Não foi possível salvar as alterações.");
    } finally {
      setEditSaving(false);
    }
  };

  const startDelete = async (g: DojoGuardian) => {
    setToDelete(g);
    setDelImpact(null);
    setDelErr(null);
    setCreating(false);
    setDelLoading(true);
    try {
      setDelImpact(await karateDojoStudentsApi.getGuardianDeleteImpact(federationId, g.id));
    } catch (e: any) {
      setDelErr(e?.data?.error || e?.message || "Não foi possível ver o que muda ao excluir.");
    } finally {
      setDelLoading(false);
    }
  };

  const cancelDelete = () => {
    setToDelete(null);
    setDelImpact(null);
    setDelErr(null);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDelBusy(true);
    setDelErr(null);
    try {
      // Já mostramos o impacto: a confirmação é esta tela.
      await karateDojoStudentsApi.deleteGuardian(federationId, toDelete.id, { confirm: true });
      const id = toDelete.id;
      setGuardians((cur) => (cur ? cur.filter((x) => x.id !== id) : cur));
      cancelDelete();
      // Com onDeleted o pai limpa todos os slots de uma vez (chamar os dois
      // aqui faria o segundo partir do estado velho do primeiro).
      if (onDeleted) onDeleted(id);
      else if (value?.id === id) onChange(null);
    } catch (e: any) {
      setDelErr(e?.data?.error || e?.message || "Não foi possível excluir o responsável.");
    } finally {
      setDelBusy(false);
    }
  };

  const list = (guardians ?? []).filter(
    (g) => !q.trim() || g.full_name.toLowerCase().includes(q.trim().toLowerCase())
  );

  return (
    <View style={{ gap: 8 }}>
      {value ? (
        <View style={styles.selected}>
          <Icon name="person-outline" size={16} color={KarateColors.ink2} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.selName} numberOfLines={1}>{value.full_name ?? "Responsável"}</Text>
            <Text style={styles.selMeta} numberOfLines={1}>
              {[
                value.relationship,
                value.phone ? formatPhone(value.phone) : null,
                value.cpf ? `CPF ${maskCpf(value.cpf)}` : null,
                value.email ?? null,
              ].filter(Boolean).join(" · ") || "Sem contato informado"}
            </Text>
          </View>
          <TouchableOpacity onPress={startEditCurrent} accessibilityRole="button" style={styles.linkBtn}>
            <Text style={styles.linkTxt}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setEditingCurrent(false); setOpen(!open); }} accessibilityRole="button" style={styles.linkBtn}>
            <Text style={styles.linkTxt}>Trocar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => { onChange(null); setOpen(false); setEditingCurrent(false); }}
            accessibilityRole="button"
            style={styles.linkBtn}
          >
            <Text style={[styles.linkTxt, { color: KarateColors.danger }]}>Remover</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.pickBtn} onPress={() => setOpen(!open)} accessibilityRole="button">
          <Icon name="user-plus" size={15} color={KarateColors.primary} />
          <Text style={styles.pickBtnTxt}>{open ? "Fechar" : "Escolher ou cadastrar responsável"}</Text>
        </TouchableOpacity>
      )}

      {!!errorText && <Text style={styles.err}>{errorText}</Text>}

      {editingCurrent && value && (
        <View style={styles.panel}>
          <FormField
            label="Nome do responsável"
            required
            value={editName}
            onChangeText={setEditName}
            placeholder="Nome completo"
          />
          <FormField
            label="CPF do responsável"
            value={editCpf}
            onChangeText={(t) => setEditCpf(maskCpf(t))}
            placeholder="000.000.000-00"
            keyboardType="numeric"
          />
          <FormField
            label="Telefone"
            value={editPhone}
            onChangeText={(t) => setEditPhone(maskPhone(t))}
            maxLength={TELEFONE_MAX_CARACTERES}
            placeholder="(91) 90000-0000"
            keyboardType="phone-pad"
          />
          <FormField
            label="E-mail"
            value={editEmail}
            onChangeText={setEditEmail}
            placeholder="email@exemplo.com"
            autoCapitalize="none"
            keyboardType="email-address"
            hint="É pra onde vai o lembrete de mensalidade."
          />
          <FormField
            label="Parentesco"
            value={editRel}
            onChangeText={setEditRel}
            placeholder="mãe, pai, avó…"
          />
          {!!editErr && <Text style={styles.err}>{editErr}</Text>}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={() => setEditingCurrent(false)} style={{ flex: 1 }} />
            <KarateButton label="Salvar alterações" variant="sumi" size="sm" onPress={saveEditCurrent} loading={editSaving} style={{ flex: 2 }} />
          </View>
        </View>
      )}

      {open && (
        <View style={styles.panel}>
          {loading && <ActivityIndicator size="small" color={KarateColors.primary} />}
          {failed && (
            <TouchableOpacity onPress={load} accessibilityRole="button">
              <Text style={styles.err}>Não foi possível carregar os responsáveis. Tocar para tentar de novo.</Text>
            </TouchableOpacity>
          )}
          {!!toDelete && (
            <GuardianDeleteConfirm
              guardian={toDelete}
              impact={delImpact}
              loading={delLoading}
              busy={delBusy}
              error={delErr}
              onCancel={cancelDelete}
              onConfirm={confirmDelete}
            />
          )}
          {!loading && !failed && !toDelete && (
            <>
              {(guardians ?? []).length > 0 && (
                <>
                  <View style={styles.search}>
                    <Icon name="search" size={14} color={KarateColors.ink3} />
                    <TextInput
                      style={styles.searchInput}
                      value={q}
                      onChangeText={setQ}
                      placeholder="Buscar responsável"
                      placeholderTextColor={KarateColors.ink4}
                    />
                  </View>
                  <ScrollView style={{ maxHeight: 180 }}>
                    {list.map((g) => (
                      <View key={g.id} style={styles.gRow}>
                      <TouchableOpacity style={styles.gPick} onPress={() => pick(g)} accessibilityRole="button">
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.gName} numberOfLines={1}>{g.full_name}</Text>
                          <Text style={styles.gMeta} numberOfLines={1}>
                            {[g.relationship, g.phone ? formatPhone(g.phone) : null].filter(Boolean).join(" · ") || "Sem contato"}
                            {typeof g.students_count === "number" && g.students_count > 0
                              ? ` · ${g.students_count} aluno${g.students_count === 1 ? "" : "s"}`
                              : ""}
                          </Text>
                        </View>
                        <Icon name="chevron-right" size={14} color={KarateColors.ink4} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => startDelete(g)}
                        accessibilityRole="button"
                        accessibilityLabel={`Excluir o responsável ${g.full_name}`}
                        style={styles.delBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Icon name="trash-outline" size={15} color={KarateColors.danger} />
                      </TouchableOpacity>
                      </View>
                    ))}
                    {list.length === 0 && <Text style={styles.gMeta}>Nenhum responsável com esse nome.</Text>}
                  </ScrollView>
                </>
              )}

              {!creating ? (
                <TouchableOpacity style={styles.newBtn} onPress={() => setCreating(true)} accessibilityRole="button">
                  <Icon name="add" size={14} color={KarateColors.primary} />
                  <Text style={styles.pickBtnTxt}>Cadastrar novo responsável</Text>
                </TouchableOpacity>
              ) : (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <FormField
                    label="Nome do responsável"
                    required
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Nome completo"
                  />
                  <FormField
                    label="CPF do responsável"
                    value={newCpf}
                    onChangeText={(t) => setNewCpf(maskCpf(t))}
                    placeholder="000.000.000-00"
                    keyboardType="numeric"
                  />
                  <FormField
                    label="Telefone"
                    value={newPhone}
                    onChangeText={(t) => setNewPhone(maskPhone(t))}
                    maxLength={TELEFONE_MAX_CARACTERES}
                    placeholder="(91) 90000-0000"
                    keyboardType="phone-pad"
                  />
                  <FormField
                    label="E-mail"
                    value={newEmail}
                    onChangeText={setNewEmail}
                    placeholder="email@exemplo.com"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    hint="É pra onde vai o lembrete de mensalidade (importante pra aluno menor de 18)."
                  />
                  <FormField
                    label="Parentesco"
                    value={newRel}
                    onChangeText={setNewRel}
                    placeholder="mãe, pai, avó…"
                  />
                  {!!createErr && <Text style={styles.err}>{createErr}</Text>}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={() => setCreating(false)} style={{ flex: 1 }} />
                    <KarateButton label="Salvar responsável" variant="sumi" size="sm" onPress={createNew} loading={saving} style={{ flex: 2 }} />
                  </View>
                </View>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

// ── #1505 — confirmação de exclusão do responsável ──
function GuardianDeleteConfirm({
  guardian, impact, loading, busy, error, onCancel, onConfirm,
}: {
  guardian: DojoGuardian;
  impact: DojoGuardianDeleteImpact | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const students = impact?.students ?? [];
  const minors = students.filter((s) => s.left_without_guardian && s.is_minor);
  return (
    <View style={styles.delPanel}>
      <Text style={styles.delTitle}>Excluir {guardian.full_name}?</Text>
      {loading && <ActivityIndicator size="small" color={KarateColors.primary} />}
      {!loading && impact && (
        <>
          {students.length === 0 ? (
            <Text style={styles.delTxt}>Não está vinculado a nenhum aluno. Some da lista de responsáveis do dojô.</Text>
          ) : (
            <>
              <Text style={styles.delTxt}>
                Está vinculado a {plural(students.length, "aluno", "alunos")}. Ao excluir:
              </Text>
              {students.map((s) => (
                <View key={s.id} style={styles.delStudent}>
                  <Text style={styles.delStudentName} numberOfLines={1}>
                    {s.full_name}{s.is_minor ? " (menor de 18)" : ""}
                  </Text>
                  <Text style={[styles.delTxt, s.left_without_guardian && s.is_minor && { color: KarateColors.danger, fontWeight: "700" }]}>
                    {s.left_without_guardian
                      ? "Fica sem nenhum responsável. A mensalidade passa a ser cobrada do próprio aluno."
                      : s.was_financial
                        ? `${s.financial_after?.full_name ?? "Outro responsável"} passa a ser o financeiro.`
                        : `Continua com ${s.financial_after?.full_name ?? "o outro responsável"} como financeiro.`}
                  </Text>
                </View>
              ))}
            </>
          )}
          {minors.length > 0 && (
            <View style={styles.delWarn}>
              <Icon name="warning-outline" size={14} color={KarateColors.danger} />
              <Text style={styles.delWarnTxt}>
                {minors.length === 1
                  ? `${minors[0].full_name} é menor de 18 e vai ficar sem responsável.`
                  : `${minors.length} alunos menores de 18 vão ficar sem responsável.`}{" "}
                A ficha vai pedir um responsável novo na próxima vez que for salva.
              </Text>
            </View>
          )}
          {(impact.subscriptions_active > 0 || impact.charges_pending > 0) && (
            <Text style={styles.delTxt}>
              Ele paga{impact.subscriptions_active > 0 ? ` ${plural(impact.subscriptions_active, "plano ativo", "planos ativos")}` : ""}
              {impact.subscriptions_active > 0 && impact.charges_pending > 0 ? " e" : ""}
              {impact.charges_pending > 0 ? ` ${plural(impact.charges_pending, "cobrança pendente", "cobranças pendentes")} (${fmtBRL(impact.charges_pending_total)})` : ""}
              . Isso passa para o novo financeiro, ou para o aluno quando não houver outro.
            </Text>
          )}
          {impact.charges_paid > 0 && (
            <Text style={styles.delMeta}>
              {plural(impact.charges_paid, "cobrança já paga continua", "cobranças já pagas continuam")} no histórico, sem o nome dele como pagador.
            </Text>
          )}
        </>
      )}
      {!!error && <Text style={styles.err}>{error}</Text>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={onCancel} style={{ flex: 1 }} />
        <KarateButton
          label="Excluir responsável"
          variant="primary"
          size="sm"
          onPress={onConfirm}
          loading={busy}
          disabled={loading || !impact}
          style={{ flex: 2 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  selected: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: KarateColors.surface, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, padding: 10 } as ViewStyle,
  selName: { fontSize: 13, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  selMeta: { fontSize: 11.5, color: KarateColors.ink3, marginTop: 1 } as TextStyle,
  linkBtn: { paddingVertical: 4, paddingHorizontal: 6 } as ViewStyle,
  linkTxt: { fontSize: 12, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  pickBtn: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.5, borderStyle: "dashed", borderColor: KarateColors.primaryLine, borderRadius: KarateRadius.sm, paddingVertical: 10, paddingHorizontal: 12 } as ViewStyle,
  pickBtnTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  err: { fontSize: 11.5, color: KarateColors.danger, fontWeight: "600" } as TextStyle,
  panel: { gap: 8, backgroundColor: KarateColors.glass2, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, padding: 10 } as ViewStyle,
  search: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, paddingHorizontal: 10 } as ViewStyle,
  searchInput: { flex: 1, fontSize: 13, color: KarateColors.ink, paddingVertical: 8 } as TextStyle,
  gRow: { flexDirection: "row", alignItems: "center", gap: 4, borderBottomWidth: 1, borderBottomColor: KarateColors.border } as ViewStyle,
  gPick: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 } as ViewStyle,
  delBtn: { padding: 8 } as ViewStyle,
  delPanel: { gap: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: KarateColors.danger, borderRadius: KarateRadius.sm, padding: 10 } as ViewStyle,
  delTitle: { fontSize: 13.5, fontWeight: "800", color: KarateColors.ink } as TextStyle,
  delTxt: { fontSize: 12, color: KarateColors.ink2, lineHeight: 17 } as TextStyle,
  delMeta: { fontSize: 11.5, color: KarateColors.ink3 } as TextStyle,
  delStudent: { gap: 1, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: KarateColors.border } as ViewStyle,
  delStudentName: { fontSize: 12.5, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  delWarn: { flexDirection: "row", gap: 6, alignItems: "flex-start" } as ViewStyle,
  delWarnTxt: { flex: 1, fontSize: 12, color: KarateColors.danger, fontWeight: "600", lineHeight: 17 } as TextStyle,
  gName: { fontSize: 13, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  gMeta: { fontSize: 11.5, color: KarateColors.ink3, marginTop: 1 } as TextStyle,
  newBtn: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 8 } as ViewStyle,
});
