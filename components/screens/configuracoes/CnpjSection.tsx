import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { companiesApi } from "@/services/api";
import { maskCnpj } from "@/utils/masks";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { Card, fmtCNPJ, regimeLabel, sh } from "./shared";
import { nomeDaLojaDe, type EmpresaComNome } from "@/utils/nomeDaLoja";
import { C, SANS, tx, alvo as alvoDeToque } from "./casca/cfgVisual";

// ── Derivação de regime a partir dos dados da Receita Federal ──
// 12/10/2026: a fonte é o bloco `simples` do cnpj.ws (optante do SIMEI →
// MEI; optante do Simples → Simples; fora do Simples → Presumido, que a
// Receita não distingue de Real). Antes era natureza 2135 → MEI, o que
// marcava Empresário Individual no Simples como MEI, e porte → Simples,
// o que marcava LTDA fora do Simples como Simples. Mesma regra do backend
// (services/cnpj.js, regimeDaReceita). Sem o bloco, cai no porte.
export function inferRegime(d: any): string {
  const sim = (v: any) => String(v || "").trim().toLowerCase() === "sim";
  const nao = (v: any) => ["não", "nao"].includes(String(v || "").trim().toLowerCase());
  const s = d?.simples;
  if (s && (sim(s.mei) || sim(s.simples) || nao(s.simples))) {
    if (sim(s.mei)) return "mei";
    if (sim(s.simples)) return "simples_nacional";
    return "lucro_presumido";
  }
  const porte = ((d?.porte?.descricao || "") + "").toUpperCase().trim();
  if (porte === "DEMAIS") return "lucro_presumido";
  return "simples_nacional";
}

type CnpjPreview = {
  name:      string;
  /** 23/11/2026: razão social da Receita (vai para legal_name, o campo fiscal). */
  legalName?: string;
  address:   string;
  phone:     string;
  taxRegime: string;
} | null;

// ── O que salvar quando a lojista confirma o CNPJ (23/11/2026) ──
// Decisão do Caio: a razão social da Receita é gravada em legal_name (é o
// que sai na NFC-e) e o nome da loja fica como está. Em conta que nasceu
// com CPF, o nome digitado no cadastro era a razão social; sem isto, ele
// continuava na nota. Quando a loja não tem nome fantasia, o nome que
// aparece hoje (a razão social antiga) passa a ser o nome fantasia, para
// não mudar. Só uma loja sem nome nenhum recebe o nome da Receita.
export function montarSalvarCnpj(
  company: EmpresaComNome,
  cnpjNums: string,
  preview: CnpjPreview,
): { body: Record<string, string>; aviso: string } {
  const body: Record<string, string> = { cnpj: cnpjNums };
  if (!preview) return { body, aviso: "CNPJ salvo!" };

  const razaoReceita  = String(preview.legalName || "").trim();
  const fantasiaAtual = String(company?.trade_name || "").trim();
  const nomeAtual     = nomeDaLojaDe(company);
  let nomeDaReceita = false;
  if (!fantasiaAtual) {
    if (nomeAtual) body.trade_name = nomeAtual;
    else if (preview.name) { body.trade_name = preview.name; nomeDaReceita = true; }
  }
  if (razaoReceita)      body.legal_name = razaoReceita;
  if (preview.address)   body.address    = preview.address;
  if (preview.phone)     body.phone      = preview.phone;
  if (preview.taxRegime) body.tax_regime = preview.taxRegime;

  const aviso = !razaoReceita
    ? "CNPJ salvo! Dados preenchidos pela Receita Federal."
    : nomeDaReceita
      ? "CNPJ salvo! Razão social e nome da loja preenchidos pela Receita Federal."
      : "CNPJ salvo! Razão social atualizada pela Receita Federal. O nome da sua loja continua o mesmo.";
  return { body, aviso };
}

type Props = {
  cnpj:        string;
  /** 20/10/2026: conta sem CNPJ, cadastrada com CPF. */
  cpf?:        string;
  taxRegime:   string;
  onCnpjSaved: (cnpj: string, preview: CnpjPreview) => void;
  /**
   * Desenho novo (29/11/2026, Configurações em grupos, PR C): o fluxo é o mesmo (busca na Receita e botão
   * Confirmar), só a aparência é a do bloco "Documento". Com CNPJ o bloco mostra os dados, não esta peça.
   */
  novo?: boolean;
};

export function CnpjSection({ cnpj, cpf, taxRegime, onCnpjSaved, novo }: Props) {
  const { company, isDemo } = useAuthStore();
  const [cnpjInput,   setCnpjInput]   = useState("");
  const [cnpjSaving,  setCnpjSaving]  = useState(false);
  const [cnpjLooking, setCnpjLooking] = useState(false);
  const [cnpjPreview, setCnpjPreview] = useState<CnpjPreview>(null);
  const [lookupError, setLookupError] = useState(false);

  const cnpjInputNums  = cnpjInput.replace(/\D/g, "");
  const cnpjInputValid = cnpjInputNums.length === 14;

  async function lookupCNPJ(nums: string) {
    if (nums.length !== 14) { setCnpjPreview(null); setLookupError(false); return; }
    setCnpjLooking(true); setCnpjPreview(null); setLookupError(false);
    try {
      const res = await fetch(`https://publica.cnpj.ws/cnpj/${nums}`);
      if (!res.ok) throw new Error("not found");
      const d   = await res.json();
      const est = d.estabelecimento || {};

      const name = est.nome_fantasia || d.razao_social || "";

      const city      = est.cidade?.nome  || "";
      const state     = est.estado?.sigla || "";
      const cityState = city && state ? `${city}/${state}` : city || state;
      const cep       = est.cep ? `CEP ${est.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}` : "";
      const address   = [est.logradouro, est.numero, est.complemento, est.bairro, cityState, cep]
        .filter(Boolean).join(", ");

      const phone = est.ddd1 && est.telefone1 ? `(${est.ddd1}) ${est.telefone1}` : "";

      setCnpjPreview({ name, legalName: d.razao_social || "", address, phone, taxRegime: inferRegime(d) });
    } catch {
      setCnpjPreview(null);
      setLookupError(true);
    } finally { setCnpjLooking(false); }
  }

  function handleCnpjInputChange(v: string) {
    const masked = maskCnpj(v);
    setCnpjInput(masked);
    const nums = masked.replace(/\D/g, "");
    if (nums.length === 14) lookupCNPJ(nums);
    else { setCnpjPreview(null); setLookupError(false); }
  }

  async function handleSaveCnpj() {
    if (!cnpjInputValid || !company?.id || isDemo) return;
    setCnpjSaving(true);
    try {
      // Salva tudo de uma vez: CNPJ + dados da RF (razão social, endereço,
      // telefone, regime). O nome da loja não muda (montarSalvarCnpj).
      const { body, aviso } = montarSalvarCnpj(company as any, cnpjInputNums, cnpjPreview);

      const res: any = await companiesApi.updateProfile(company.id, body);

      // A empresa guardada já sai com a razão social nova (holerite impresso).
      const atual: any = useAuthStore.getState().company || company;
      const empresaNova = {
        trade_name: res?.trade_name !== undefined ? (res.trade_name || null) : (body.trade_name ?? atual.trade_name ?? null),
        legal_name: res?.legal_name !== undefined ? (res.legal_name || null) : (body.legal_name ?? atual.legal_name ?? null),
      };
      useAuthStore.getState().updateCompany({
        ...empresaNova, cnpj: cnpjInputNums,
        name: nomeDaLojaDe(empresaNova) || atual.name,
      } as any);

      onCnpjSaved(cnpjInputNums, cnpjPreview);
      setCnpjInput(""); setCnpjPreview(null); setLookupError(false);
      toast.success(aviso);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar CNPJ.");
    } finally { setCnpjSaving(false); }
  }

  // ── Já tem CNPJ — exibe somente ──────────────────────────────
  if (cnpj) {
    return (
      <Card style={{ paddingTop: 0, paddingBottom: 0 }}>
        <View style={s.registraisRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.regLabel}>CNPJ</Text>
            <Text style={s.regValue}>{fmtCNPJ(cnpj)}</Text>
          </View>
          <View style={s.regDivider} />
          <View style={{ flex: 1 }}>
            <Text style={s.regLabel}>Regime</Text>
            <Text style={s.regValue}>{regimeLabel(taxRegime) || "—"}</Text>
          </View>
          <Icon name="lock" size={14} color={Colors.ink3} />
        </View>
        <View style={s.regNote}>
          <Text style={s.regNoteText}>Para alterar CNPJ ou regime, contate o suporte da Aura.</Text>
        </View>
      </Card>
    );
  }

  // ── Sem CNPJ — input editável ─────────────────────────────────
  return (
    <Card>
      {cpf ? (
        // 20/10/2026: conta que nasceu com CPF. O CNPJ entra aqui quando ela abrir o seu.
        <View style={{ marginBottom: 12 }} testID="cnpj-section-cpf">
          <Text style={s.regLabel}>CPF</Text>
          <Text style={[s.regValue, { marginBottom: 6 }]}>{fmtCNPJ(cpf)}</Text>
          <Text style={sh.fieldHint}>Sua conta usa CPF. Nota fiscal precisa de CNPJ: quando abrir o seu, informe abaixo.</Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 }}>
          <Icon name="alert" size={14} color={Colors.amber} />
          <Text style={{ fontSize: 12, color: Colors.amber, fontWeight: "600" }}>CNPJ não informado</Text>
        </View>
      )}

      <Text style={sh.fieldLabel}>Seu CNPJ</Text>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
        <View style={{ flex: 1, position: "relative" as any }}>
          <TextInput
            style={[sh.input, cnpjInput && !cnpjInputValid && sh.inputError, { paddingRight: cnpjLooking ? 40 : 14 }]}
            value={cnpjInput} onChangeText={handleCnpjInputChange}
            placeholder="00.000.000/0001-00" placeholderTextColor={Colors.ink3}
            keyboardType="number-pad" maxLength={18}
          />
          {cnpjLooking && (
            <View style={{ position: "absolute" as any, right: 12, top: 0, bottom: 0, justifyContent: "center" }}>
              <ActivityIndicator size="small" color={Colors.violet3} />
            </View>
          )}
        </View>
        <Pressable onPress={handleSaveCnpj} disabled={!cnpjInputValid || cnpjSaving || cnpjLooking}
          style={[s.cnpjBtn, (!cnpjInputValid || cnpjSaving || cnpjLooking) && { opacity: 0.5 }]}>
          {cnpjSaving
            ? <ActivityIndicator size="small" color="#fff" />
            : <Text style={s.cnpjBtnText}>Confirmar</Text>}
        </Pressable>
      </View>

      {cnpjPreview && (
        <View style={s.previewCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <Icon name="check" size={13} color={Colors.green} />
            <Text style={{ fontSize: 11, color: Colors.green, fontWeight: "700" }}>Empresa encontrada na Receita Federal</Text>
          </View>

          {cnpjPreview.name ? (
            <Text style={s.previewName} numberOfLines={1}>{cnpjPreview.name}</Text>
          ) : null}

          {cnpjPreview.address ? (
            <Text style={s.previewAddr} numberOfLines={2}>{cnpjPreview.address}</Text>
          ) : null}

          <View style={s.previewMeta}>
            {cnpjPreview.phone ? (
              <View style={s.previewMetaItem}>
                <Icon name="phone" size={11} color={Colors.ink3} />
                <Text style={s.previewMetaText}>{cnpjPreview.phone}</Text>
              </View>
            ) : null}
            {cnpjPreview.taxRegime ? (
              <View style={s.previewMetaItem}>
                <Icon name="tag" size={11} color={Colors.ink3} />
                <Text style={s.previewMetaText}>{regimeLabel(cnpjPreview.taxRegime)}</Text>
              </View>
            ) : null}
          </View>

          <Text style={[sh.fieldHint, { marginTop: 6 }]}>
            Ao confirmar, nome, endereço, telefone e regime serão preenchidos pela Receita Federal.
          </Text>
        </View>
      )}

      {lookupError && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <Icon name="info" size={13} color={Colors.ink3} />
          <Text style={sh.fieldHint}>CNPJ não encontrado na Receita Federal. Você pode salvar mesmo assim.</Text>
        </View>
      )}

      {cnpjInput && !cnpjInputValid && <Text style={sh.fieldError}>CNPJ deve ter 14 dígitos</Text>}
    </Card>
  );
}

const s = StyleSheet.create({
  registraisRow:   { flexDirection: "row", alignItems: "center", paddingVertical: 16, gap: 12 },
  regLabel:        { fontSize: 10, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 },
  regValue:        { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  regDivider:      { width: 1, height: 36, backgroundColor: Colors.border },
  regNote:         { borderTopWidth: 1, borderTopColor: Colors.border, paddingVertical: 10 },
  regNoteText:     { fontSize: 11, color: Colors.ink3 },
  cnpjBtn:         { backgroundColor: Colors.violet, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", minWidth: 100 },
  cnpjBtnText:     { fontSize: 13, color: "#fff", fontWeight: "700" },
  previewCard:     { backgroundColor: Colors.greenD, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.green + "44", marginBottom: 8 },
  previewName:     { fontSize: 14, color: Colors.ink, fontWeight: "700", marginBottom: 4 },
  previewAddr:     { fontSize: 11, color: Colors.ink3, lineHeight: 16, marginBottom: 8 },
  previewMeta:     { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  previewMetaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  previewMetaText: { fontSize: 11, color: Colors.ink3 },
});
