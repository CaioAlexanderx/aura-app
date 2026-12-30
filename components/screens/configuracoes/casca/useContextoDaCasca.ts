// ============================================================
// Configurações: monta o contexto de acesso da casca (PR A)
//
// Roda UMA vez, na casca (app/(tabs)/configuracoes/_layout.tsx). Junta o que
// o app já sabe: store, módulos visíveis, capacidade de equipe, pdv-settings
// e e-mails que JÁ estão no cache. Não faz ida nova ao backend além das duas
// que a tela de hoje já fazia (/auth/me e members/billing) e da volta combinada
// (o aviso da manhã só aparece para quem combinou).
//
// 12/05, 13/05 e 15/06/2026 (a regra de equipe, intacta): o gate é CAPACIDADE
// de equipe, não plano hardcoded. seats_included > 1, ou plano acima do
// Essencial, ou acesso extra pago (extra_seats_granted) sempre libera.
// Armadilha 1 do CLAUDE.md: o plano do JWT pode estar velho; o refetch de
// /auth/me no mount atualiza plano, módulos extras, frente e assentos.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { authApi, companiesApi, request, pdvSettingsApi } from "@/services/api";
import { emailsApi } from "@/services/emailsApi";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useCondicionalAcesso } from "@/hooks/useAbaCondicionais";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { estadoDoAviso } from "@/services/webPush";
import { nomeDaFrente } from "@/components/screens/configuracoes/FrenteDaLoja";
import { regimeLabel } from "@/components/screens/configuracoes/shared";
import { podeVerEmails } from "@/components/screens/configuracoes/EmailsSection";
import { empresaSandbox, whatsappOficialLiberadoPara } from "@/utils/whatsappOficialLiberado";
import { qrNosPapeisDisponivel, secaoDosPapeisAparece, useWaPapeis } from "@/stores/waPapeis";
import type { ContextoDeAcesso, RelatorioLido } from "./contexto";
import { ehDesktop } from "@/lib/desktop";
import { useVolta } from "@/components/volta/useVolta";

/** "Avisos no celular" existe: app instalado e navegador com suporte (a regra de hoje). */
function useAvisoNoCelularDisponivel(): boolean {
  const { instalado } = useInstalarApp();
  const [suporte, setSuporte] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web" || !instalado) { setSuporte(false); return; }
    let vivo = true;
    estadoDoAviso().then((e) => { if (vivo) setSuporte(e !== "indisponivel"); }).catch(() => { if (vivo) setSuporte(false); });
    return () => { vivo = false; };
  }, [instalado]);
  return !!instalado && suporte;
}

export function useContextoDaCasca(): { ctx: ContextoDeAcesso; empresasDoDono: any[] } {
  const { company, token, availableCompanies, consolidatedView, isStaff, user } = useAuthStore() as any;

  // Plano stale no JWT (armadilha 1): revalida no mount, uma vez, com todos os campos de hoje.
  useEffect(() => {
    if (!token || !company?.id) return;
    authApi.me(token)
      .then((fresh: any) => {
        if (fresh?.company?.plan && fresh.company.plan !== company.plan) {
          useAuthStore.getState().updateCompany({ plan: fresh.company.plan });
        }
        if (fresh?.company?.module_overrides) {
          useAuthStore.getState().updateCompany({ module_overrides: fresh.company.module_overrides });
        }
        if (fresh?.company?.vertical_active !== undefined) {
          useAuthStore.getState().updateCompany({ vertical_active: fresh.company.vertical_active });
        }
        // 13/05/2026: sincroniza extra_seats_granted pro fallback do gate de equipe.
        if ((fresh?.company as any)?.extra_seats_granted !== undefined) {
          useAuthStore.getState().updateCompany({ extra_seats_granted: (fresh.company as any).extra_seats_granted } as any);
        }
      })
      .catch(() => { /* silencioso: se /me falhar, segue com o cache */ });
  }, [token, company?.id]);

  const { data: billingData } = useQuery({
    queryKey: ["members-billing", company?.id],
    queryFn: () => request<any>("/companies/" + company!.id + "/members/billing"),
    enabled: !!token && !!company?.id && !consolidatedView,
    staleTime: 30_000,
  });

  // A mesma consulta (e a mesma chave) do PdvSettingsCard e do Caixa: o cache é um só.
  const pdvQ = useQuery({
    queryKey: ["pdv-settings", company?.id],
    queryFn: () => pdvSettingsApi.get(company!.id),
    enabled: !!token && !!company?.id && !consolidatedView,
    staleTime: Infinity,
    retry: 1,
  });
  // E-mails: só lê o que a seção já buscou. Não puxa nada novo.
  const emailsQ = useQuery({
    queryKey: ["emails", company?.id],
    queryFn: () => emailsApi.get(company!.id),
    enabled: false,
  });

  // Equipe e perfil: idem, só o que já está no cache (Equipe aberta, Painel, Sua loja).
  const equipeQ = useQuery<any>({ queryKey: ["members-unified", company?.id], queryFn: () => companiesApi.membersUnified(company!.id), enabled: false });
  const perfilQ = useQuery<any>({ queryKey: ["company-profile", company?.id], queryFn: () => companiesApi.getProfile(company!.id), enabled: false });

  const condicional = useCondicionalAcesso().visivel;
  const modulos = useVisibleModules();
  // PR B: "QR no cupom e no carnê" só quando o WhatsApp aparece para a loja (a tela nova do WhatsApp:
  // equipe Aura, empresa sandbox ou a trava aberta) e os papéis da loja existem. Sem isso nem se lê.
  const waNovo = whatsappOficialLiberadoPara(user, undefined, empresaSandbox(company, !!consolidatedView));
  const papeisLigados = !!token && !!company?.id && !consolidatedView && waNovo && modulos.has("whatsapp");
  const papeis = useWaPapeis(company?.id, papeisLigados);
  const qrNoCupom = papeisLigados && papeis.estado === "ok" && qrNosPapeisDisponivel(papeis.dados) && secaoDosPapeisAparece(papeis.estado, papeis.erro);
  const aviso = useAvisoNoCelularDisponivel();
  const avisoDaManha = !!useVolta().volta?.combinado;

  const plano: string = company?.plan || "essencial";
  const seatsIncluded: number | null = billingData?.seats_included ?? null;
  const extraSeatsGranted = (((company as any)?.extra_seats_granted ?? 0) as number) > 0;
  const equipe = (seatsIncluded !== null && seatsIncluded > 1) || plano !== "essencial" || extraSeatsGranted;

  // E-mails no consolidado: só as lojas de que a pessoa é dona (o backend recusa as outras), ou todas para a equipe Aura.
  const empresasDoDono = useMemo(
    () => (availableCompanies || []).filter((c: any) => isStaff || c.role === "owner"),
    [availableCompanies, isStaff],
  );

  const pdv = ((pdvQ.data as any)?.settings || null) as ContextoDeAcesso["pdv"];
  const pr: any = (emailsQ.data as any)?.preferencias?.relatorio;
  const relatorio: RelatorioLido | null = pr && typeof pr.ligado === "boolean"
    ? { ligado: pr.ligado, dia: typeof pr.dia === "number" ? pr.dia : null, hora: typeof pr.hora === "number" ? pr.hora : null }
    : null;
  const usados = billingData?.seats_used;
  const membros: any[] | null = Array.isArray(equipeQ.data?.members) ? equipeQ.data.members : null;
  const ativas = membros ? membros.filter((m) => m.status === "active" && m.is_active !== false).length : null;
  const pendentes = membros ? membros.filter((m) => m.status === "pending").length : 0;
  // Mesma regra da FrenteDaLoja: dono, admin ou equipe Aura (papel ausente = dono).
  const papel = company?.member_role || "owner";
  const podeTrocarFrente = !!company?.id && (!!isStaff || papel === "owner" || papel === "admin");
  const segmento = (company as any)?.segment || null;
  const frente = segmento || pdv ? nomeDaFrente(segmento, pdv || {}) : null;
  const regime = regimeLabel(String(perfilQ.data?.tax_regime || "")) || null;

  const ctx: ContextoDeAcesso = useMemo(() => ({
    consolidado: !!consolidatedView,
    dono: podeVerEmails(company?.member_role, !!isStaff),
    staff: !!isStaff,
    equipe,
    condicional,
    avisoNoCelular: aviso,
    avisoDaManha,
    qrNoCupom,
    podeTrocarFrente,
    empresasDoDono: empresasDoDono.length,
    lojas: (availableCompanies || []).length || 1,
    food: (company as any)?.vertical_active === "food",
    modulos,
    pdv,
    relatorio,
    pessoas: typeof usados === "number" ? usados : null,
    equipeLida: ativas != null ? { ativas, pendentes } : null,
    frente: consolidatedView ? null : frente,
    regime: consolidatedView ? null : regime,
    // No consolidado não há loja atual: sem dado de plano, sem etiqueta (o valor padrão diria "Essencial").
    plano: consolidatedView ? "" : plano,
    desktop: ehDesktop(),
  }), [consolidatedView, company?.member_role, isStaff, equipe, condicional, aviso, avisoDaManha, qrNoCupom, podeTrocarFrente, empresasDoDono, availableCompanies, company, modulos, pdv, relatorio?.ligado, relatorio?.dia, relatorio?.hora, usados, ativas, pendentes, frente, regime, plano]);

  return { ctx, empresasDoDono };
}
