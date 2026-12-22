// ============================================================
// AURA. — Aparelhos do modo offline (ap-35, tela Aparelhos)
//
// As duas rotas da tela, no contrato do Aura-backend#1224 (ap-07,
// src/routes/syncDevices.js), sempre em /companies/:id:
//
//   GET    /sync/devices            { aparelhos: [...] }: os computadores com o app instalado
//                                   (dono/admin: cada um com `saude`, ap-15)
//   DELETE /sync/devices/:deviceId  { device_id, bloqueado: true, bloqueado_em }
//                                   só dono ou admin (403 code SOMENTE_DONO)
//   GET    /sync/devices/nfce/guia-rudfto  guia do termo no livro RUDFTO (ap-54a)
//   PUT    /sync/devices/:deviceId/cofre-fiscal/permissao { permitir }  (ap-54b)
//                                   dono ou admin liga a emissão em contingência
//
// ap-54b (Aura-backend, migration 531): cada aparelho traz `cofre_fiscal`
// (permitido, chave cadastrada, última entrega; null sem a 531) e a lista traz
// a validade do A1 da loja (`nfce.certificado`), que aqui vai para cada
// aparelho em `nfce_certificado`. Nunca o certificado, a senha ou o CSC.
//
// ap-54a (Aura-backend, migration 526): cada computador de loja que emite
// NFC-e tem uma série só dele (`nfce_serie`). Backend sem a 526: null.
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
  /** ap-15: só para dono ou admin. */
  saude?: SaudeDoAparelho;
  /** ap-54a: série de NFC-e deste computador (null = sem série; a loja não emite NFC-e). */
  nfce_serie?: number | null;
  /** ap-54b: emissão em contingência neste computador (null = backend sem a 531). */
  cofre_fiscal?: CofreFiscalDoAparelho | null;
  /** ap-54b: validade do A1 da loja (repetida em cada aparelho da lista). */
  nfce_certificado?: CertificadoDaLoja | null;
};

export type CofreFiscalDoAparelho = {
  permitido: boolean;
  permitido_em: string | null;
  /** O computador já cadastrou a chave do cofre dele (abriu o app com internet). */
  chave_registrada: boolean;
  /** Última vez que o certificado foi entregue (cifrado) a ele. */
  ultima_entrega_em: string | null;
};

export type CertificadoDaLoja = { presente: boolean; not_before: string | null; not_after: string | null; vencido: boolean };

/** Resposta de PUT .../cofre-fiscal/permissao (o estado, sem segredo). */
export type EstadoDoCofreFiscal = {
  device_id: string;
  permitido: boolean;
  permitido_em: string | null;
  chave_registrada: boolean;
  pronto: boolean;
  pendencias: { code: string; mensagem: string }[];
  ultima_entrega_em: string | null;
};

/** ap-54a: guia do termo no livro RUDFTO, com os dados da loja. */
export type GuiaRudfto = {
  titulo: string;
  uf: string;
  /** Só as regras de SP estão confirmadas. */
  confirmado_para_uf: boolean;
  introducao: string[];
  passos: string[];
  /** Modelo do termo, pronto para copiar. */
  termo: string;
  avisos: string[];
};

/**
 * Saúde do aparelho (ap-15, Aura-backend migration 508). Só vem para dono ou
 * admin; backend sem a 508 manda só as contagens de `operacoes`.
 */
export type SaudeDoAparelho = {
  ultimo_push_em: string | null;
  ultimo_pull_em: string | null;
  /** O mais recente entre subida e descida. */
  ultima_sincronizacao_em: string | null;
  /** Operações esperando para subir, como o aparelho contou. null = nunca contou (app antigo). */
  fila_reportada: number | null;
  fila_reportada_em: string | null;
  /** Hora da operação mais velha ainda na fila. */
  fila_mais_antiga_em: string | null;
  ultimo_lote: Record<string, number> | null;
  /** Último lote recusado inteiro, só se for mais novo que o último envio bom. */
  ultimo_erro: { code: string; em: string } | null;
  operacoes: {
    aplicadas: number; pendentes: number; rejeitadas: number;
    pendentes_7d: number; rejeitadas_7d: number; ultima_em: string | null;
  };
};

export type RespostaDoBloqueio = { device_id: string; bloqueado: true; bloqueado_em: string | null };

function rota(companyId: string, resto = ""): string {
  return "/companies/" + encodeURIComponent(companyId) + "/sync/devices" + resto;
}

export const aparelhosApi = {
  listar: async (companyId: string): Promise<Aparelho[]> => {
    const r = await request<{ aparelhos?: Aparelho[]; nfce?: { certificado?: CertificadoDaLoja | null } }>(rota(companyId), { retry: 1 });
    const lista = Array.isArray(r && r.aparelhos) ? (r.aparelhos as Aparelho[]) : [];
    const cert = (r && r.nfce && r.nfce.certificado) || null;
    return cert ? lista.map((a) => ({ ...a, nfce_certificado: cert })) : lista;
  },
  guiaRudfto: (companyId: string): Promise<GuiaRudfto> =>
    request<GuiaRudfto>(rota(companyId, "/nfce/guia-rudfto"), { retry: 1 }),
  /** Bloquear não se repete sozinho: uma tentativa, a pessoa decide se tenta de novo. */
  bloquear: (companyId: string, deviceId: string): Promise<RespostaDoBloqueio> =>
    request<RespostaDoBloqueio>(rota(companyId, "/" + encodeURIComponent(deviceId)), { method: "DELETE", retry: 0 }),
  /**
   * ap-54b: dono/admin permite (ou desliga) a emissão em contingência no computador.
   * `chaveImpressao`: a impressão da chave do cofre vista NO PRÓPRIO computador;
   * com ela o servidor só aprova essa chave (409 CHAVE_NAO_CONFERE se for outra).
   */
  permitirContingencia: (companyId: string, deviceId: string, permitir: boolean, chaveImpressao?: string | null): Promise<EstadoDoCofreFiscal> =>
    request<EstadoDoCofreFiscal>(rota(companyId, "/" + encodeURIComponent(deviceId) + "/cofre-fiscal/permissao"), {
      method: "PUT",
      body: permitir && chaveImpressao ? { permitir, chave_impressao: chaveImpressao } : { permitir },
      retry: 0,
    }),
};
