// ============================================================
// AURA. — Regras puras da tela Aparelhos (ap-35)
//
// Sem React e sem rede: o texto do último contato ("agora", "há 2 h",
// "há 3 dias"), a situação da licença offline (válida, aviso, vencida), o nome
// da plataforma, a ordem da lista (bloqueados no fim), quem pode bloquear
// (dono ou admin, a mesma regra do backend) e o "este computador".
//
// Saúde (ap-15, Aura-backend migration 508): fila, última sincronização,
// pendências e recusas da semana, e um resumo (em dia, atenção, travado).
//
// Licença (D4, Aura-backend#1224): vale 7 dias a partir da última renovação e
// avisa a partir do 3º dia sem renovar, ou seja, nos 4 últimos dias.
// ============================================================
import { ehDesktop } from "@/lib/desktop";
import type { Aparelho, CertificadoDaLoja, CofreFiscalDoAparelho, SaudeDoAparelho } from "@/services/aparelhosApi";
import type { EstadoDoCofreLocal } from "@/lib/offline/cofreFiscal";

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
/** Avisa a partir do 3º dia de uma licença de 7: faltando 4 dias ou menos. */
export const DIAS_DE_AVISO_DA_LICENCA = 4;
/** São Paulo, sem horário de verão: -03:00 (o mesmo do backend). */
const FUSO_SP = -3 * HORA;

function ms(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

/** "dd/mm" no horário de São Paulo. */
export function diaEMes(iso: string | null | undefined): string {
  const t = ms(iso);
  if (t == null) return "—";
  const d = new Date(t + FUSO_SP);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return dd + "/" + mm;
}

/** Último contato: "agora", "há 5 min", "há 2 h", "há 1 dia", "há 3 dias". Sem data: "nunca". */
export function tempoDesde(iso: string | null | undefined, agora: number = Date.now()): string {
  const t = ms(iso);
  if (t == null) return "nunca";
  const d = Math.max(0, agora - t);
  if (d < 2 * MIN) return "agora";
  if (d < HORA) return "há " + Math.floor(d / MIN) + " min";
  if (d < DIA) return "há " + Math.floor(d / HORA) + " h";
  const dias = Math.floor(d / DIA);
  return dias === 1 ? "há 1 dia" : "há " + dias + " dias";
}

export type SituacaoDaLicenca = { tipo: "ok" | "aviso" | "vencida" | "sem"; texto: string };

/** "Válida até 18/12", "Vence em 2 dias", "Vence hoje", "Vencida em 10/12". */
export function situacaoDaLicenca(expiraIso: string | null | undefined, agora: number = Date.now()): SituacaoDaLicenca {
  const t = ms(expiraIso);
  if (t == null) return { tipo: "sem", texto: "Sem licença" };
  const resta = t - agora;
  if (resta <= 0) return { tipo: "vencida", texto: "Vencida em " + diaEMes(expiraIso) };
  if (resta <= DIAS_DE_AVISO_DA_LICENCA * DIA) {
    const dias = Math.floor(resta / DIA);
    if (dias === 0) return { tipo: "aviso", texto: "Vence hoje" };
    return { tipo: "aviso", texto: dias === 1 ? "Vence em 1 dia" : "Vence em " + dias + " dias" };
  }
  return { tipo: "ok", texto: "Válida até " + diaEMes(expiraIso) };
}

const PLATAFORMAS: Record<string, { nome: string; tipo: "pc" | "celular" }> = {
  windows: { nome: "Windows", tipo: "pc" },
  mac: { nome: "Mac", tipo: "pc" },
  linux: { nome: "Linux", tipo: "pc" },
  ios: { nome: "iPhone", tipo: "celular" },
  android: { nome: "Android", tipo: "celular" },
};

export function plataformaDoAparelho(p: string | null | undefined): { nome: string; tipo: "pc" | "celular" } {
  return PLATAFORMAS[String(p || "").toLowerCase()] || { nome: "Computador", tipo: "pc" };
}

/** Ativos primeiro (o último contato mais recente em cima), bloqueados no fim. */
export function ordenarAparelhos(lista: Aparelho[]): Aparelho[] {
  return [...(lista || [])].sort((a, b) => {
    if (!!a.bloqueado !== !!b.bloqueado) return a.bloqueado ? 1 : -1;
    return (ms(b.visto_em) ?? 0) - (ms(a.visto_em) ?? 0);
  });
}

/** Só o dono ou um admin da loja bloqueia (o backend recusa os outros com SOMENTE_DONO). Papel ausente = dono, como no resto do app. */
export function podeBloquear(papel: string | null | undefined): boolean {
  const p = papel == null || papel === "" ? "owner" : String(papel);
  return p === "owner" || p === "admin";
}

const DEVICE_ID = /^dev_[0-9A-Za-z]{10,40}$/;

/**
 * O device_id deste computador, quando a tela abre no app para PC e ele já
 * se cadastrou (o app guarda o id em window.auraDesktop, ap-33). Fora do app
 * para PC, ou antes do cadastro, null: a tela só não marca "Este computador".
 */
export function deviceIdDesteComputador(w?: any): string | null {
  const janela = w !== undefined ? w : typeof window !== "undefined" ? window : undefined;
  if (!ehDesktop(janela)) return null;
  try {
    const d: any = janela.auraDesktop;
    const id = d && (d.deviceId ?? d.device_id);
    return typeof id === "string" && DEVICE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Mensagem do bloqueio que falhou, pelo `code` do backend. */
export function mensagemDoBloqueio(err: any): string {
  const code = (err && (err.data?.code || err.code)) || null;
  if (code === "SOMENTE_DONO") return "Só o dono da loja (ou um admin) pode bloquear um computador.";
  if (code === "DEVICE_NOT_FOUND") return "Este computador não está mais na lista. Atualize a página.";
  if (err && (err.isNetworkError || err.status === 0)) return "Sem conexão agora. Tente de novo em instantes.";
  return "Não deu para bloquear agora. Tente de novo.";
}

// ------------------------------------------------------------
// Saúde do aparelho (ap-15)
// ------------------------------------------------------------

/** Fila parada há mais que isto (com vendas esperando) = travado. */
export const FILA_PARADA_MS = HORA;
/** Sem sincronizar há mais que isto = atenção (loja fechada no fim de semana não alarma). */
export const SEM_SINCRONIZAR_MS = 3 * DIA;

const plural = (n: number, um: string, varios: string) => (n === 1 ? "1 " + um : n + " " + varios);

/** "Vazia", "3 a enviar", "3 a enviar · há 2 h". Sem contagem (app antigo): "—". */
export function textoDaFila(s: SaudeDoAparelho | null | undefined, agora: number = Date.now()): string {
  if (!s || s.fila_reportada == null) return "—";
  if (s.fila_reportada === 0) return "Vazia";
  const base = s.fila_reportada + " a enviar";
  return s.fila_mais_antiga_em ? base + " · " + tempoDesde(s.fila_mais_antiga_em, agora) : base;
}

/** Pendências e recusas dos últimos 7 dias: "Nada", "2 para conferir · 1 recusada". */
export function textoDasPendencias(s: SaudeDoAparelho | null | undefined): string {
  if (!s) return "—";
  const p = s.operacoes?.pendentes_7d ?? 0;
  const r = s.operacoes?.rejeitadas_7d ?? 0;
  if (!p && !r) return "Nada";
  const partes: string[] = [];
  if (p) partes.push(plural(p, "para conferir", "para conferir"));
  if (r) partes.push(plural(r, "recusada", "recusadas"));
  return partes.join(" · ");
}

export type SituacaoDaSaude = { tipo: "ok" | "aviso" | "alerta" | "sem"; texto: string };

const ERROS_DO_ENVIO: Record<string, string> = {
  SEQ_GAP: "Envio fora de ordem",
  LOTE_INVALIDO: "Envio com erro",
  LOTE_GRANDE: "Envio grande demais",
};

/**
 * Resumo da saúde, do mais grave ao mais leve:
 *   alerta  envio recusado inteiro; vendas paradas na fila há mais de 1 h
 *   aviso   sem sincronizar há 3 dias ou mais; recusas ou pendências na semana
 *   sem     nunca sincronizou
 *   ok      em dia
 */
export function situacaoDaSaude(s: SaudeDoAparelho | null | undefined, agora: number = Date.now()): SituacaoDaSaude {
  if (!s) return { tipo: "sem", texto: "—" };
  if (s.ultimo_erro && s.ultimo_erro.code) {
    return { tipo: "alerta", texto: ERROS_DO_ENVIO[s.ultimo_erro.code] || "Envio com erro" };
  }
  const antiga = ms(s.fila_mais_antiga_em);
  if ((s.fila_reportada ?? 0) > 0 && antiga != null && agora - antiga > FILA_PARADA_MS) {
    return { tipo: "alerta", texto: "Vendas paradas " + tempoDesde(s.fila_mais_antiga_em, agora) };
  }
  const sync = ms(s.ultima_sincronizacao_em);
  if (sync == null) return { tipo: "sem", texto: "Ainda não sincronizou" };
  if (agora - sync > SEM_SINCRONIZAR_MS) return { tipo: "aviso", texto: "Sem sincronizar " + tempoDesde(s.ultima_sincronizacao_em, agora) };
  const r = s.operacoes?.rejeitadas_7d ?? 0;
  if (r) return { tipo: "aviso", texto: plural(r, "venda recusada", "vendas recusadas") };
  const p = s.operacoes?.pendentes_7d ?? 0;
  if (p) return { tipo: "aviso", texto: plural(p, "venda para conferir", "vendas para conferir") };
  return { tipo: "ok", texto: "Em dia" };
}

// ------------------------------------------------------------
// Emissão sem internet: cofre fiscal do computador (ap-54b)
// ------------------------------------------------------------

export type SituacaoDoCofre = { tipo: "ok" | "aviso" | "alerta" | "sem"; texto: string };

/** "dd/mm/aaaa" no horário de São Paulo. */
export function dataCompleta(iso: string | null | undefined): string {
  const t = ms(iso);
  if (t == null) return "—";
  const d = new Date(t + FUSO_SP);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return dd + "/" + mm + "/" + d.getUTCFullYear();
}

/** A permissão no servidor: permitida (e já entregue), esperando o computador, ou não. */
export function situacaoDaContingencia(c: CofreFiscalDoAparelho | null | undefined): SituacaoDoCofre {
  if (!c) return { tipo: "sem", texto: "—" };
  if (c.permitido && c.ultima_entrega_em) return { tipo: "ok", texto: "Permitida" };
  if (c.permitido) return { tipo: "aviso", texto: "Permitida, falta o computador buscar" };
  if (!c.chave_registrada) return { tipo: "sem", texto: "Não permitida · abra o app nele" };
  return { tipo: "sem", texto: "Não permitida" };
}

/** Validade do A1 da loja (só a data; nunca o arquivo). */
export function situacaoDoCertificado(c: CertificadoDaLoja | null | undefined, agora: number = Date.now()): SituacaoDoCofre {
  if (!c) return { tipo: "sem", texto: "—" };
  if (!c.presente) return { tipo: "alerta", texto: "Não enviado" };
  const t = ms(c.not_after);
  if (t == null) return { tipo: "sem", texto: "Enviado" };
  if (c.vencido || t <= agora) return { tipo: "alerta", texto: "Vencido em " + dataCompleta(c.not_after) };
  if (t - agora <= 30 * DIA) return { tipo: "aviso", texto: "Vence em " + dataCompleta(c.not_after) };
  return { tipo: "ok", texto: "Válido até " + dataCompleta(c.not_after) };
}

/** O que ESTE computador tem no cofre do sistema (estado do processo principal). */
export function situacaoDoCofreLocal(e: EstadoDoCofreLocal | null | undefined, agora: number = Date.now()): SituacaoDoCofre {
  if (!e) return { tipo: "sem", texto: "—" };
  if (!e.disponivel) return { tipo: "alerta", texto: "Sem cofre do sistema" };
  if (!e.temCertificado) return { tipo: "sem", texto: "Nada guardado" };
  const vencido = e.vencido || (ms(e.validoAte) ?? Infinity) <= agora;
  if (vencido) return { tipo: "alerta", texto: "Certificado vencido" };
  return e.cscPresente
    ? { tipo: "ok", texto: "No cofre · CSC ok" }
    : { tipo: "aviso", texto: "No cofre · falta o CSC" };
}

/** Mensagem de permitir/desligar que falhou, pelo `code` do backend. */
export function mensagemDaContingencia(err: any): string {
  const code = (err && (err.data?.code || err.code)) || null;
  const doServidor = err && err.data && typeof err.data.error === "string" ? err.data.error : null;
  if (code === "SOMENTE_DONO") return "Só o dono da loja (ou um admin) permite a emissão sem internet.";
  if (code === "SEM_CHAVE_DO_APARELHO") return "Abra o app Aura neste computador, com internet, e tente de novo.";
  if (code === "MIGRATION_PENDENTE") return "A emissão sem internet ainda não está ligada no servidor.";
  if (code && doServidor) return doServidor;
  if (err && (err.isNetworkError || err.status === 0)) return "Sem conexão agora. Tente de novo em instantes.";
  return "Não deu para mudar agora. Tente de novo.";
}
