// ============================================================
// AURA. — Noites (Adegas e Bares, fase 3): consultas e gravações
//
// A tela segue a loja ativa (company.id): numa loja só é ela; no consolidado
// multi-CNPJ a rota pede a escolha da loja antes (RequireCompanyScope), porque
// a noite, o couvert e o cachê são de UMA empresa.
//
// Uma leitura só traz as noites dos últimos 45 dias e dos próximos 60: a
// tela separa as próximas e a última que já acabou (o resultado).
//
// Respostas do backend que a tela trata (backend da fase 3):
//   · 404 sem código (rota ainda não existe) e 503 NOITES_UNAVAILABLE
//     (migration 514 ainda não aplicada): `semRota`, aviso curto.
//   · 403 NOITES_PLANO e 403 COMANDA_DISABLED: `bloqueio`, aviso curto do
//     motivo (o /auth/me ou o pdv_settings do app ainda estavam velhos).
//   · 404 NOITE_NOT_FOUND, 409 NOITE_CANCELADA, 400 NOITE_INVALIDA: o texto
//     do servidor vai para o formulário; no 409 a lista é lida de novo.
// ============================================================
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api";
import { noitesApi } from "@/services/noitesApi";
import { hojeNaLoja, somarDias, type Noite, type NoiteParaGravar, type ResultadoDaNoite } from "@/utils/noites";

export const NOITES_QUERY_KEY = "noites";
export const RESULTADO_DA_NOITE_KEY = "noite-resultado";
/** Quantos dias para trás a leitura vai buscar a última noite (o resultado). */
export const DIAS_PARA_TRAS = 45;
/** Até quando a agenda vai (o padrão do backend sem parâmetros). */
export const DIAS_PARA_FRENTE = 60;

export function codigoDoErro(e: unknown): string | null {
  const c = e && (e as any).data && (e as any).data.code;
  return typeof c === "string" ? c : null;
}

/** Rota ainda inexistente (404 sem código) ou tabela ainda não criada (503 NOITES_UNAVAILABLE). */
export function rotaAusente(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  const codigo = codigoDoErro(e);
  if (e.status === 404) return !codigo || codigo === "NOT_FOUND";
  return e.status === 503 && codigo === "NOITES_UNAVAILABLE";
}

export type BloqueioDasNoites = "plano" | "comanda" | null;

/** 403 do gate: plano abaixo do Negócio ou comanda desligada. */
export function bloqueioDoErro(e: unknown): BloqueioDasNoites {
  if (!(e instanceof ApiError) || e.status !== 403) return null;
  const codigo = codigoDoErro(e);
  if (codigo === "NOITES_PLANO") return "plano";
  if (codigo === "COMANDA_DISABLED") return "comanda";
  return null;
}

export type ListaDeNoites = { noites: Noite[]; semRota: boolean; bloqueio?: BloqueioDasNoites };

export function useListaDeNoites(companyId: string | null | undefined, agora: number = Date.now()) {
  const hoje = hojeNaLoja(agora);
  const de = somarDias(hoje, -DIAS_PARA_TRAS);
  const ate = somarDias(hoje, DIAS_PARA_FRENTE);
  return useQuery<ListaDeNoites>({
    queryKey: [NOITES_QUERY_KEY, companyId, de, ate],
    queryFn: async () => {
      try {
        const r = await noitesApi.listar(String(companyId), de, ate);
        return { noites: Array.isArray(r && r.noites) ? r.noites : [], semRota: false };
      } catch (e) {
        if (rotaAusente(e)) return { noites: [], semRota: true };
        const bloqueio = bloqueioDoErro(e);
        if (bloqueio) return { noites: [], semRota: false, bloqueio };
        throw e;
      }
    },
    enabled: !!companyId,
    staleTime: 30_000,
    retry: false,
  });
}

export type LeituraDoResultado = { resultado: ResultadoDaNoite | null; semRota: boolean };

export function useResultadoDaNoite(companyId: string | null | undefined, noiteId: string | null | undefined) {
  return useQuery<LeituraDoResultado>({
    queryKey: [RESULTADO_DA_NOITE_KEY, companyId, noiteId],
    queryFn: async () => {
      try {
        const r = await noitesApi.resultado(String(companyId), String(noiteId));
        return { resultado: r || null, semRota: false };
      } catch (e) {
        if (rotaAusente(e)) return { resultado: null, semRota: true };
        throw e;
      }
    },
    enabled: !!companyId && !!noiteId,
    staleTime: 60_000,
    retry: false,
  });
}

/** Criar, editar e cancelar. Depois de qualquer um, a lista é lida de novo. */
export function useGravarNoite(companyId: string | null | undefined) {
  const qc = useQueryClient();
  const recarregar = () => qc.invalidateQueries({ queryKey: [NOITES_QUERY_KEY, companyId] });
  const salvar = useMutation({
    mutationFn: (v: { id?: string | null; corpo: NoiteParaGravar }) =>
      v.id ? noitesApi.editar(String(companyId), v.id, v.corpo) : noitesApi.criar(String(companyId), v.corpo),
    onSuccess: () => { void recarregar(); },
    // 409 NOITE_CANCELADA (cancelada em outro aparelho) e 404 NOITE_NOT_FOUND: a lista estava velha.
    onError: (e) => { const c = codigoDoErro(e); if (c === "NOITE_CANCELADA" || c === "NOITE_NOT_FOUND") void recarregar(); },
  });
  const cancelar = useMutation({
    mutationFn: (id: string) => noitesApi.cancelar(String(companyId), id),
    onSuccess: () => { void recarregar(); },
    onError: (e) => { const c = codigoDoErro(e); if (c === "NOITE_CANCELADA" || c === "NOITE_NOT_FOUND") void recarregar(); },
  });
  return { salvar, cancelar };
}
