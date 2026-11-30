// ============================================================
// Configurações: o conteúdo de cada grupo no PR A (29/11/2026)
//
// Os componentes de HOJE, sem mexer neles, distribuídos pelos 7 grupos do
// contrato (seção 3). B e C trocam o miolo pelo desenho novo; a rota, o
// índice e os ids dos blocos ficam.
//
//   loja     ProfileHero, Identidade, Contato, CnpjSection, Frente da loja e o
//            botão "Salvar alterações" (só aqui, com o handleSave de hoje)
//   caixa    (PR B) Em toda venda, No fechamento, Restaurante, Caixa por turno, Cartão e Cupons
//   funcoes  (PR B) a grade de cartões de Funções da loja
//   impressao (PR B) Cupom e Desenho da etiqueta
//   equipe   MembersSection (a regra de capacidade é calculada na casca)
//   avisos   SecaoEmails + "Avisos no celular"
//   conta    plano, Indique e ganhe, Minhas empresas, Minha conta, Aplicativo, tema
//
// Um só estado de pdv_settings para todos os blocos (casca/pdv.tsx, montado na
// casca fora do consolidado). No consolidado, os grupos da loja mostram o
// PerCompanyGate de hoje; Plano e conta abre normal.
// ============================================================
import React from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { maskPhone } from "@/utils/masks";
import { tourTarget } from "@/utils/tourTarget";
import { alvoDaSecao, rotaDeConfiguracoesNaSecao } from "@/utils/focoNaSecao";
import { MembersSection } from "@/components/MembersSection";
import { ReferralCard } from "@/components/ReferralCard";
import { ThemeSwitchCard } from "@/components/ThemeSwitchCard";
import { ProfileHero } from "@/components/screens/configuracoes/ProfileHero";
import { CnpjSection } from "@/components/screens/configuracoes/CnpjSection";
import { FrenteDaLoja } from "@/components/screens/configuracoes/FrenteDaLoja";
import { AuraNoCelularCard, LinhaDoAviso } from "@/components/screens/configuracoes/AuraNoCelularCard";
import { AtalhoAssento } from "@/components/screens/blackfriday/AtalhoAssento";
import { SecaoEmails } from "@/components/screens/configuracoes/EmailsSection";
import { useConfigProfile } from "@/components/screens/configuracoes/useConfigProfile";
import { Card, EditField, InfoRow, PLANS, sh } from "@/components/screens/configuracoes/shared";
import { Bloco } from "./Bloco";
import { PerCompanyGate } from "./PerCompanyGate";
import { trocarDeLoja } from "./trocarDeLoja";
import { usePdvDaCasca } from "./pdv";
import { BlocoCartao, BlocoCupons, BlocoEmTodaVenda, BlocoNoFechamento, BlocoRestaurante, BlocoTurno } from "./caixa";
import { FuncoesDaLoja } from "./funcoes";
import { BlocoCupom, BlocoDesenhoEtiqueta } from "./impressao";
import { useCasca } from "./cascaContext";
import type { ChaveGrupo } from "./grupos";

// ── Consolidado: escolher a loja (o PerCompanyGate de hoje) ──────────
function PortaDaLoja() {
  const { availableCompanies, switchCompany } = useAuthStore() as any;
  const { ctx, rotaAtual } = useCasca();
  if (!availableCompanies || availableCompanies.length === 0) return null;
  return (
    <Bloco id="porta" titulo="Configurações específicas" ctx={ctx}>
      <PerCompanyGate availableCompanies={availableCompanies} switchToCompany={(id) => trocarDeLoja(switchCompany, id, rotaAtual)} />
    </Bloco>
  );
}

// ── Frente da loja (Sua loja): o painel de hoje, com o estado único da casca ──
export function FrenteDoPdv() {
  const { display, invalidate, isLoading } = usePdvDaCasca();
  return (
    <Card>
      {isLoading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator color={Colors.violet3} size="small" />
          <Text style={s.loadingText}>Carregando configurações...</Text>
        </View>
      ) : (
        <FrenteDaLoja display={display} onChanged={invalidate} />
      )}
    </Card>
  );
}

// ── Sua loja ─────────────────────────────────────────────────────────
function ConteudoLoja() {
  const { ctx } = useCasca();
  const profile = useConfigProfile();
  if (ctx.consolidado) return <PortaDaLoja />;
  if (profile.loading) {
    return (
      <View style={s.loadingBox}>
        <ActivityIndicator color={Colors.violet3} />
        <Text style={s.loadingText}>Carregando perfil...</Text>
      </View>
    );
  }
  return (
    <>
      <Bloco id="logo" titulo="Logo e nome" ctx={ctx}>
        <ProfileHero
          companyName={profile.companyName}
          cnpj={profile.cnpj}
          cpf={profile.cpf}
          taxRegime={profile.taxRegime}
          profileFields={profile.profileFields}
          onLogoSaved={profile.saveLogoUrl}
          onLogoRemoved={profile.removeLogoUrl}
        />
        <Card>
          <EditField label="Nome da empresa" value={profile.companyName} onChange={profile.setCompanyName} placeholder="Ex: Barbearia do Caio" />
          <View style={sh.fieldDivider} />
          <EditField label="Endereço" value={profile.address} onChange={profile.setAddress} placeholder="Rua, número, cidade - UF" multiline />
        </Card>
      </Bloco>

      <Bloco id="contato" titulo="Contato" ctx={ctx}>
        <Card>
          <EditField label="E-mail da empresa" value={profile.email} onChange={profile.setEmail}
            placeholder="contato@empresa.com" keyboardType="email-address" autoCapitalize="none"
            error={profile.email ? profile.emailError : null}
            hint={!profile.emailError ? "Usado para comunicacoes e notas fiscais" : undefined}
          />
          <View style={sh.fieldDivider} />
          <EditField label="Telefone" value={profile.phone} onChange={(v) => profile.setPhone(maskPhone(v))}
            placeholder="(12) 99999-0000" keyboardType="phone-pad"
            error={profile.phone ? profile.phoneError : null}
            hint={!profile.phoneError ? "Aparece na vitrine e no canal digital" : undefined}
          />
          {!profile.hasErrors && (
            <View style={s.contactNote}>
              <Icon name="info" size={13} color={Colors.ink3} />
              <Text style={s.contactNoteText}>Alterações entram em vigor após salvar.</Text>
            </View>
          )}
        </Card>
      </Bloco>

      <Bloco id="documento" titulo="Documento" ctx={ctx}>
        <CnpjSection cnpj={profile.cnpj} cpf={profile.cpf} taxRegime={profile.taxRegime} onCnpjSaved={profile.onCnpjSaved} />
      </Bloco>

      <Bloco id="frente" titulo="Frente da loja" ctx={ctx}>
        <FrenteDoPdv />
      </Bloco>

      {/* SALVAR: só aqui (some em PR C, quando cada campo salvar sozinho) */}
      <View style={s.saveWrap}>
        {profile.hasErrors && (
          <View style={s.errorBanner}>
            <Icon name="alert" size={14} color={Colors.red} />
            <Text style={s.errorBannerText}>Corrija os campos marcados antes de salvar.</Text>
          </View>
        )}
        <Pressable
          testID="cfg-salvar"
          accessibilityRole="button"
          onPress={() => { profile.handleSave().then(() => { if (!profile.hasErrors) toast.success("Perfil atualizado"); }); }}
          disabled={profile.hasErrors || profile.saving}
          style={[s.saveBtn, profile.savedOk && s.saveBtnOk, profile.hasErrors && s.saveBtnDisabled]}
        >
          {profile.saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : profile.savedOk ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="check" size={16} color="#fff" />
              <Text style={s.saveBtnText}>Salvo com sucesso!</Text>
            </View>
          ) : (
            <Text style={s.saveBtnText}>{profile.hasErrors ? "Corrija os erros acima" : "Salvar alterações"}</Text>
          )}
        </Pressable>
      </View>
    </>
  );
}

// ── Caixa e vendas ───────────────────────────────────────────────────
function ConteudoCaixa() {
  const { ctx } = useCasca();
  if (ctx.consolidado) return <PortaDaLoja />;
  return (
    <>
      <BlocoEmTodaVenda />
      <BlocoNoFechamento />
      <BlocoRestaurante />
      <BlocoTurno />
      <BlocoCartao />
      <BlocoCupons />
    </>
  );
}

// ── Funções da loja ──────────────────────────────────────────────────
function ConteudoFuncoes() {
  const { ctx } = useCasca();
  if (ctx.consolidado) return <PortaDaLoja />;
  return <FuncoesDaLoja />;
}

// ── Impressão e etiquetas ────────────────────────────────────────────
function ConteudoImpressao() {
  const { ctx } = useCasca();
  if (ctx.consolidado) return <PortaDaLoja />;
  return (
    <>
      <BlocoCupom />
      <BlocoDesenhoEtiqueta />
    </>
  );
}

// ── Equipe ───────────────────────────────────────────────────────────
function ConteudoEquipe() {
  const { ctx } = useCasca();
  if (ctx.consolidado) return <PortaDaLoja />;
  // 13/11/2026 (hotfix, regra do Caio): no Essencial o que o plano não tem some,
  // sem cadeado. Sem capacidade de equipe, o grupo nem aparece no menu.
  if (!ctx.equipe) return null;
  return (
    <Bloco id="equipe" ctx={ctx}>
      <MembersSection />
    </Bloco>
  );
}

// ── E-mails e avisos ─────────────────────────────────────────────────
function ConteudoAvisos() {
  const { company, switchCompany } = useAuthStore() as any;
  const { ctx, empresasDoDono } = useCasca();
  return (
    <>
      {/* E-mails: só o dono (tq-89, 24/10/2026). No consolidado, o aviso de escolher a
          empresa, que volta direto para a seção. */}
      {!ctx.consolidado && ctx.dono ? (
        <Bloco id="destinos" ctx={ctx}>
          <SecaoEmails />
        </Bloco>
      ) : null}
      {ctx.consolidado && empresasDoDono.length > 0 ? (
        <Bloco id="destinos" ctx={ctx}>
          <View testID="emails-consolidado" {...tourTarget(alvoDaSecao("emails"))}>
            <PerCompanyGate
              availableCompanies={empresasDoDono}
              switchToCompany={(id) => trocarDeLoja(switchCompany, id, rotaDeConfiguracoesNaSecao("emails"))}
              titulo="E-mails por empresa"
              descricao="Os endereços de aviso, o relatório da semana e os outros e-mails da Aura são de cada CNPJ. Selecione uma empresa para ajustar."
            />
          </View>
        </Bloco>
      ) : null}
      {/* Avisos no celular: só com o app instalado e o navegador com suporte (a regra de hoje). */}
      {ctx.avisoNoCelular ? (
        <Bloco id="celular" titulo="Avisos no celular" ctx={ctx}>
          <Card>
            <LinhaDoAviso companyId={company?.id} />
          </Card>
        </Bloco>
      ) : null}
    </>
  );
}

// ── Plano e conta ────────────────────────────────────────────────────
function ConteudoConta() {
  const { user, company } = useAuthStore() as any;
  const { ctx } = useCasca();
  const plan = company?.plan || "essencial";
  const planDat = PLANS[plan] || PLANS.essencial;
  const totalCompanies = ctx.lojas || 1;
  return (
    <>
      <Bloco id="plano" titulo="Plano" ctx={ctx}>
        {/* Plano é do dono, não da empresa em Multi-CNPJ. */}
        <Card>
          <View style={s.planRow}>
            <View style={s.planBadge}><Text style={s.planBadgeText}>{planDat.label}</Text></View>
            <Text style={s.planPrice}>{planDat.price}</Text>
            <Pressable onPress={() => router.push("/(tabs)/planos")} accessibilityRole="link" style={s.planBtn}>
              <Text style={s.planBtnText}>Ver planos</Text>
              <Icon name="chevron_right" size={14} color={Colors.violet3} />
            </Pressable>
          </View>
        </Card>
        {/* Assento de temporada: a cobrança é da empresa que paga; some junto com a página Black Friday. */}
        {!ctx.consolidado && company?.id ? <AtalhoAssento /> : null}
      </Bloco>

      <Bloco id="indique" titulo="Indique e ganhe" ctx={ctx}>
        <ReferralCard />
      </Bloco>

      <Bloco id="lojas" titulo="Minhas lojas" ctx={ctx}>
        <Pressable onPress={() => router.push("/empresas")} accessibilityRole="link" style={s.linkCard}>
          <View style={s.linkCardIcon}>
            <Icon name="bag" size={18} color={Colors.violet3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.linkCardTitle}>Minhas empresas</Text>
            <Text style={s.linkCardDesc}>
              {totalCompanies > 1
                ? `${totalCompanies} CNPJs cadastrados — gerenciar, trocar ou adicionar`
                : "Adicione mais um CNPJ ou gerencie o atual"}
            </Text>
          </View>
          {totalCompanies > 1 && (
            <View style={s.countBadge}>
              <Text style={s.countBadgeText}>{totalCompanies}</Text>
            </View>
          )}
          <Icon name="chevron_right" size={16} color={Colors.ink3} />
        </Pressable>
      </Bloco>

      <Bloco id="acesso" titulo="Seu acesso" ctx={ctx}>
        <Card>
          <InfoRow label="Nome" value={user?.name || ""} />
          <View style={sh.fieldDivider} />
          <InfoRow label="E-mail de acesso" value={user?.email || ""} />
          <View style={s.accountNote}>
            <Icon name="info" size={13} color={Colors.ink3} />
            <Text style={s.accountNoteText}>Para alterar nome ou e-mail, entre em contato com o suporte.</Text>
          </View>
        </Card>
      </Bloco>

      {/* Aplicativo e tema são deste aparelho. "Avisos no celular" foi para E-mails e avisos. */}
      <Bloco id="aparelho" titulo="Este aparelho" ctx={ctx}>
        <AuraNoCelularCard semAviso />
        <ThemeSwitchCard />
      </Bloco>
    </>
  );
}

export function ConteudoDoGrupo({ chave }: { chave: ChaveGrupo }) {
  switch (chave) {
    case "loja": return <ConteudoLoja />;
    case "caixa": return <ConteudoCaixa />;
    case "funcoes": return <ConteudoFuncoes />;
    case "impressao": return <ConteudoImpressao />;
    case "equipe": return <ConteudoEquipe />;
    case "avisos": return <ConteudoAvisos />;
    case "conta": return <ConteudoConta />;
    default: return null;
  }
}

const s = StyleSheet.create({
  loadingBox:     { alignItems: "center", paddingVertical: 40, gap: 10 },
  loadingText:    { fontSize: 12, color: Colors.ink3 },
  contactNote:    { flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 8, marginTop: 2, paddingHorizontal: 2 },
  contactNoteText:{ fontSize: 11, color: Colors.ink3, flex: 1 },
  planRow:        { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 8, flexWrap: "wrap" },
  planBadge:      { backgroundColor: Colors.violetD, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: Colors.border2 },
  planBadgeText:  { fontSize: 13, color: Colors.violet3, fontWeight: "700" },
  planPrice:      { fontSize: 14, color: Colors.ink, fontWeight: "600", flex: 1 },
  planBtn:        { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  planBtnText:    { fontSize: 13, color: Colors.violet3, fontWeight: "600" },
  linkCard:       { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: Colors.bg3, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 4 },
  linkCardIcon:   { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  linkCardTitle:  { fontSize: 14, color: Colors.ink, fontWeight: "600" },
  linkCardDesc:   { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  countBadge:     { backgroundColor: Colors.violet, borderRadius: 999, minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  countBadgeText: { fontSize: 11, color: "#fff", fontWeight: "700" },
  accountNote:    { flexDirection: "row", gap: 8, alignItems: "flex-start", marginTop: 4, marginBottom: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  accountNoteText:{ fontSize: 11, color: Colors.ink3, flex: 1 },
  saveWrap:       { marginTop: 20, gap: 10 },
  errorBanner:    { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.redD, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: Colors.red + "33" },
  errorBannerText:{ fontSize: 12, color: Colors.red, flex: 1 },
  saveBtn:        { backgroundColor: Colors.violet, borderRadius: 12, paddingVertical: 14, alignItems: "center", minHeight: 48, justifyContent: "center" },
  saveBtnOk:      { backgroundColor: Colors.green },
  saveBtnDisabled:{ backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  saveBtnText:    { color: "#fff", fontSize: 15, fontWeight: "700" },
});
