// ============================================================
// AURA. — Calendário do Financeiro: os avisos (28/12/2026)
//
// Junta as duas coisas que a pessoa vê como uma só: o aviso ligado NESTE
// aparelho (Web Push, services/webPush) e quais tipos a empresa recebe (as
// mesmas preferências de "O que me avisa", no sino). O PUT aceita parcial:
// vai só o tipo que mudou.
// ============================================================
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { request } from "@/services/api";
import { notificationsApi } from "@/services/notificationsApi";
import { ativarAviso, desativarAviso, estadoDoAviso, type EstadoDoAviso } from "@/services/webPush";
import { useAuthStore } from "@/stores/auth";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { TEXTO_DO_CONVITE, podeVerConvite } from "@/utils/avisosNoCelular";

export const CHAVE_DO_CONVITE_DO_CALENDARIO = "aura.avisos.calendario.dispensado";

export type TipoDeAviso = "loja_conta_vencendo" | "loja_conta_a_receber_vencendo" | "loja_parcelas_vencendo" | "loja_conta_atrasada";

function lerDispensa(): boolean {
  try { return typeof window !== "undefined" && window.localStorage.getItem(CHAVE_DO_CONVITE_DO_CALENDARIO) === "1"; } catch { return false; }
}

export function useAvisosDoCalendario() {
  const { company, token, consolidatedView, isDemo } = useAuthStore() as any;
  const companyId: string | null = company?.id || null;
  const qc = useQueryClient();
  const [aparelho, setAparelho] = useState<EstadoDoAviso | "carregando">("carregando");
  const [mudando, setMudando] = useState(false);
  const [dispensado, setDispensado] = useState(lerDispensa);
  const naWeb = Platform.OS === "web";

  // A mesma consulta (e o mesmo cache) do convite do Painel.
  const { data: perm } = useQuery({
    queryKey: permissionsQueryKey(companyId as any, consolidatedView),
    queryFn: () => request<any>("/auth/my-permissions"),
    enabled: !!token && naWeb && !isDemo, staleTime: 5 * 60000, retry: 1,
  });
  const chave = ["avisos-do-calendario", companyId];
  const { data: prefs } = useQuery<Record<string, boolean>>({
    queryKey: chave,
    queryFn: () => notificationsApi.getPreferences(companyId as string).then((r) => r?.preferences || {}),
    enabled: !!token && !!companyId && !isDemo, staleTime: 60_000, retry: 1,
  });

  useEffect(() => {
    if (!naWeb) { setAparelho("indisponivel"); return; }
    let vivo = true;
    estadoDoAviso().then((e) => { if (vivo) setAparelho(e); }).catch(() => { if (vivo) setAparelho("indisponivel"); });
    return () => { vivo = false; };
  }, [naWeb]);

  function dispensar() {
    try { window.localStorage.setItem(CHAVE_DO_CONVITE_DO_CALENDARIO, "1"); } catch { /* o convite volta na próxima abertura */ }
    setDispensado(true);
  }

  async function alternarAparelho() {
    if (mudando || !companyId) return;
    setMudando(true);
    try {
      const novo = aparelho === "ativo" ? await desativarAviso(companyId) : await ativarAviso(companyId);
      setAparelho(novo);
      if (novo === "ativo") { toast.success(TEXTO_DO_CONVITE.ligado); dispensar(); }
      else if (novo === "bloqueado") toast.error(TEXTO_DO_CONVITE.bloqueado);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível mudar os avisos agora.");
    } finally { setMudando(false); }
  }

  /** Sem resposta do servidor ainda, todos nascem ligados (o padrão de lá). */
  const recebe = (t: TipoDeAviso) => !prefs || prefs[t] !== false;

  async function alternarTipo(t: TipoDeAviso) {
    if (!companyId) return;
    const novo = !recebe(t);
    qc.setQueryData<Record<string, boolean>>(chave, (p) => ({ ...(p || {}), [t]: novo }));
    try { await notificationsApi.savePreferences(companyId, { [t]: novo }); }
    catch (e: any) {
      qc.setQueryData<Record<string, boolean>>(chave, (p) => ({ ...(p || {}), [t]: !novo }));
      toast.error(e?.message || "Não deu para salvar. Confira a conexão e tente de novo.");
    }
  }

  const decide = (company?.member_role || "owner") === "owner" || podeVerConvite(perm);
  return {
    aparelho, ligado: aparelho === "ativo", mudando, alternarAparelho, recebe, alternarTipo, dispensar,
    mostrarConvite: naWeb && !isDemo && !!companyId && !dispensado && aparelho === "inativo" && decide,
  };
}
