// ============================================================
// AURA. — Fiado: o vencimento digitado e a mensagem do lembrete (30/12/2026)
// Regras puras, sem tela.
// ============================================================
import { DIAS_DA_SEMANA, dataValida, ddmm, diaDaSemana, diaEMes, diasEntre, reais } from "@/components/calendario-financeiro/regras";
import type { FiadoDoDia } from "@/services/creditApi";
import { preencher, type DadosDaMensagem, type ModeloDeMensagem, type Situacao } from "@/utils/crediarioMensagem";

// ── Anotar ──────────────────────────────────────────────────
/** Só os números, com as barras no lugar. "5/2" vira "05/2". */
export function mascararDia(texto: string): string {
  const d = String(texto || "").replace(/^\s*(\d)\//, "0$1/").replace(/^(\d{2}\/)(\d)\//, "$10$2/").replace(/\D/g, "").slice(0, 8);
  return d.length <= 2 ? d : d.length <= 4 ? d.slice(0, 2) + "/" + d.slice(2) : d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4);
}

/** "10/02" é o próximo 10 de fevereiro. Com ano ("10/02/2027" ou "10/02/27"), é aquele. */
export function lerVencimento(texto: string, hoje: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(String(texto || "").trim());
  if (!m) return null;
  const resto = "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  if (m[3]) {
    const iso = (m[3].length === 2 ? "20" + m[3] : m[3]) + resto;
    return dataValida(iso) && Math.abs(Number(iso.slice(0, 4)) - Number(hoje.slice(0, 4))) <= 10 ? iso : null;
  }
  // 29/02 pode demorar até oito anos.
  for (let a = 0; a <= 8; a++) {
    const iso = String(Number(hoje.slice(0, 4)) + a) + resto;
    if (dataValida(iso) && iso >= hoje) return iso;
  }
  return null;
}

/** "quarta, 10 de fevereiro de 2027": o dia que a tela entendeu. */
export function diaPorExtenso(iso: string): string {
  return DIAS_DA_SEMANA[diaDaSemana(iso)] + ", " + diaEMes(iso) + " de " + iso.slice(0, 4);
}

const igualar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
/** Quem já tem cadastro com exatamente este nome (sem olhar acento nem maiúscula). */
export function mesmoNome<T extends { name: string }>(lista: T[], nome: string): T[] {
  return lista.filter((c) => igualar(c.name) === igualar(nome));
}

/** O fim do telefone, para saber qual Joana é. */
export function fimDoTelefone(telefone: string | null | undefined): string {
  const d = String(telefone || "").replace(/\D/g, "");
  return d.length >= 8 ? "final " + d.slice(-4) : "sem telefone";
}

// ── Quem vence ──────────────────────────────────────────────
export type Quando = "amanha" | "hoje" | "passou" | "depois";
export function quando(dia: string, hoje: string): Quando {
  const d = diasEntre(hoje, dia);
  return d === 1 ? "amanha" : d === 0 ? "hoje" : d < 0 ? "passou" : "depois";
}

export function tituloDoDia(n: number, dia: string, hoje: string): string {
  const q = quando(dia, hoje);
  const verbo = n === 1 ? "vence" : "vencem";
  if (q === "passou") return n === 0 ? "Nada em aberto de " + ddmm(dia) : (n === 1 ? "Venceu " : "Venceram ") + n + " em " + ddmm(dia);
  const quandoE = q === "amanha" ? "Amanhã" : q === "hoje" ? "Hoje" : "Dia " + ddmm(dia);
  return n === 0 ? quandoE + " não vence nenhum fiado" : quandoE + " " + verbo + " " + n;
}

export const SELO_DO_DIA: Record<Quando, string> = { amanha: "vence amanhã", hoje: "vence hoje", passou: "já venceu", depois: "vai vencer" };
const SITUACAO: Record<Quando, Situacao> = { amanha: "a_vencer", hoje: "vence_hoje", passou: "em_atraso", depois: "a_vencer" };

const TRATAMENTO = /^(dona|seu|sr|sra|dr|dra|tia|tio|prof|profa)\.?$/i;
/** Como chamar na mensagem: o primeiro nome, junto do tratamento ("Dona Cida"). */
export function comoChamar(nome: string): string {
  const partes = String(nome || "").trim().split(/\s+/);
  return partes.slice(0, partes.length > 1 && TRATAMENTO.test(partes[0]) ? 2 : 1).join(" ");
}

/** O modelo que a própria loja salvou para esta situação. Os prontos da Aura não entram. */
export function modeloDaLoja(modelos: ModeloDeMensagem[] | null | undefined, q: Quando): ModeloDeMensagem | null {
  const dela = (modelos || []).filter((m) => m.origin === "loja" && m.situation === SITUACAO[q]);
  return dela.find((m) => m.is_default) || dela[0] || null;
}

/** O texto pronto: o modelo da loja vence o da tela. */
export function mensagemDoLembrete(f: FiadoDoDia, hoje: string, modelo: ModeloDeMensagem | null, pix: string | null): string {
  const nome = comoChamar(f.nome);
  const valor = reais(f.valor);
  const q = quando(f.vencimento, hoje);
  if (modelo) {
    const dados: DadosDaMensagem = {
      nome, loja: f.loja, valor, vencimento: ddmm(f.vencimento), parcela: f.parcela, saldo: reais(f.saldo), pix,
      dias: q === "passou" ? String(diasEntre(f.vencimento, hoje)) : null,
    };
    const { texto } = preencher(modelo.body, dados);
    if (texto) return texto;
  }
  const vence = q === "amanha" ? "que vence amanhã" : q === "hoje" ? "que vence hoje" : (q === "passou" ? "que venceu dia " : "que vence dia ") + ddmm(f.vencimento);
  return "Oi, " + nome + "! Passando para lembrar do fiado de " + valor + ", " + vence + ". Qualquer coisa, me chama.";
}
