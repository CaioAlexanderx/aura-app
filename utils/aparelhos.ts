// ============================================================
// AURA. — Regras puras da tela Aparelhos (ap-35)
//
// Sem React e sem rede: o texto do último contato ("agora", "há 2 h",
// "há 3 dias"), a situação da licença offline (válida, aviso, vencida), o nome
// da plataforma, a ordem da lista (bloqueados no fim), quem pode bloquear
// (dono ou admin, a mesma regra do backend) e o "este computador".
//
// Licença (D4, Aura-backend#1224): vale 7 dias a partir da última renovação e
// avisa a partir do 3º dia sem renovar, ou seja, nos 4 últimos dias.
// ============================================================
import { ehDesktop } from "@/lib/desktop";
import type { Aparelho } from "@/services/aparelhosApi";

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
