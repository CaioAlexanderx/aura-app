// ============================================================
// AURA. — Aparelhos do modo offline (ap-35, tela Aparelhos)
//
// As duas rotas da tela, no contrato do Aura-backend#1224 (ap-07,
// src/routes/syncDevices.js), sempre em /companies/:id:
//
//   GET    /sync/devices            { aparelhos: [...] }: os computadores com o app instalado
//   DELETE /sync/devices/:deviceId  { device_id, bloqueado: true, bloqueado_em }
//                                   só dono ou admin (403 code SOMENTE_DONO)
//
// O cadastro (POST) e a renovação da licença são do próprio app para PC
// (ap-33), não desta tela. Erros trazem `code` no corpo (ApiError.data.code).
// Antes do backend entrar, o GET volta 404 "Rota nao encontrada": a tela trata
// como lista vazia (useAparelhos), nunca como erro.
// ============================================================
import { request } from "./api";

export type PlataformaDoAparelho = "windows" | "mac" | "linux" | "ios" | "android" | string;

export type Aparelho = {
  device_id: string;
  nome: string;
  plataforma: PlataformaDoAparelho;
  app_version: string | null;
  /** Nome de quem cadastrou (null se a pessoa saiu da conta). */
  cadastrado_por: string | null;
  criado_em: string | null;
  /** Último contato com o servidor (cadastro, renovação, sincronização). */
  visto_em: string | null;
  /** Horário de São Paulo, "...-03:00". */
  licenca_expira_em: string | null;
  bloqueado: boolean;
  bloqueado_em: string | null;
};

export type RespostaDoBloqueio = { device_id: string; bloqueado: true; bloqueado_em: string | null };

function rota(companyId: string, resto = ""): string {
  return "/companies/" + encodeURIComponent(companyId) + "/sync/devices" + resto;
}

export const aparelhosApi = {
  listar: async (companyId: string): Promise<Aparelho[]> => {
    const r = await request<{ aparelhos?: Aparelho[] }>(rota(companyId), { retry: 1 });
    return Array.isArray(r && r.aparelhos) ? (r.aparelhos as Aparelho[]) : [];
  },
  /** Bloquear não se repete sozinho: uma tentativa, a pessoa decide se tenta de novo. */
  bloquear: (companyId: string, deviceId: string): Promise<RespostaDoBloqueio> =>
    request<RespostaDoBloqueio>(rota(companyId, "/" + encodeURIComponent(deviceId)), { method: "DELETE", retry: 0 }),
};
