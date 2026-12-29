// ============================================================
// Canal digital · aba Entrega — regras puras (QA 26/09)
// ============================================================
import { formatarReais } from "@/utils/filaDePedidos";

export type CampoDeRecebimento = "pickup_enabled" | "delivery_enabled";

/** O aviso quando a loja fica sem nenhum jeito de o cliente receber. */
export const AVISO_SEM_RECEBIMENTO = "Sem retirada nem entrega, o cliente não tem como receber o pedido.";

/** Retirada e entrega desligadas: o checkout não tem como fechar. */
export function semComoReceber(retirada: boolean, entrega: boolean): boolean {
  return !retirada && !entrega;
}

/**
 * Este clique desliga a ÚLTIMA forma de receber? Então a tela pergunta
 * antes de salvar, em vez de gravar calada.
 */
export function desligarPedeConfirmacao(
  campo: CampoDeRecebimento,
  novoValor: boolean,
  atual: { pickup: boolean; delivery: boolean },
): boolean {
  if (novoValor) return false;
  const depois = {
    pickup: campo === "pickup_enabled" ? false : atual.pickup,
    delivery: campo === "delivery_enabled" ? false : atual.delivery,
  };
  const antes = atual.pickup || atual.delivery;
  return antes && semComoReceber(depois.pickup, depois.delivery);
}

/**
 * Os exemplos de prazo. A vitrine Studio vende sob encomenda — ninguém
 * produz uma caneca personalizada "em 30 min" —, então lá os exemplos são
 * em dias úteis e contam a partir da aprovação da arte.
 */
export function textosDoPrazo(vitrine: "comum" | "studio" = "comum") {
  if (vitrine === "studio") {
    return {
      retiradaPlaceholder: "Ex: Pronta em 3 dias úteis após a aprovação da arte",
      retiradaAjuda: "Texto livre. Ex: \"Pronta em 3 dias úteis\", \"Em 5 dias úteis após a aprovação da arte\".",
      entregaPlaceholder: "Ex: Entrega em 5 dias úteis após a aprovação da arte",
      entregaAjuda: "Texto livre. Ex: \"De 3 a 5 dias úteis\", \"Em 7 dias úteis após a aprovação da arte\".",
    };
  }
  return {
    retiradaPlaceholder: "Ex: Em até 1 hora após confirmação",
    retiradaAjuda: "Texto livre. Ex: \"Em 30 min\", \"No mesmo dia\", \"Em 1 dia útil\".",
    entregaPlaceholder: "Ex: Em até 2h corridas",
    entregaAjuda: "Texto livre. Ex: \"Em 2-4 horas\", \"No mesmo dia\", \"1-3 dias úteis\".",
  };
}

// ============================================================
// Horário de funcionamento (19/10/2026)
//
// Fora do horário a vitrine mostra "Fechada" e avisa o cliente de que o
// pedido será entregue quando a loja abrir (o pedido entra normalmente).
// Um horário sem sentido põe o selo e o aviso errados. A regra é a mesma do backend
// (services/horarioDaLoja.js):
//   • fechar depois da meia-noite é válido — 18:00 às 02:00 vale até as
//     02:00 do dia seguinte;
//   • abertura igual ao fechamento não é intervalo e não é salvo;
//   • dia com só um dos dois preenchidos espera a lojista terminar.
// ============================================================

export type SituacaoDoDia = "fechado" | "incompleto" | "formato" | "igual" | "normal" | "vira_a_noite";

function minutos(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((v || "").trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const mn = parseInt(m[2], 10);
  if (h > 23 || mn > 59) return null;
  return h * 60 + mn;
}

/** Como a tela lê um dia da grade. */
export function situacaoDoDia(abre: string, fecha: string): SituacaoDoDia {
  const a = (abre || "").trim();
  const f = (fecha || "").trim();
  if (!a && !f) return "fechado";
  if (!a || !f) return "incompleto";
  const ma = minutos(a);
  const mf = minutos(f);
  if (ma == null || mf == null) return "formato";
  if (ma === mf) return "igual";
  return mf < ma ? "vira_a_noite" : "normal";
}

/** A grade inteira pode ir para o servidor? */
export function horarioPodeSalvar(dias: Array<{ open: string; close: string }>): boolean {
  return dias.every((d) => {
    const s = situacaoDoDia(d.open, d.close);
    return s === "fechado" || s === "normal" || s === "vira_a_noite";
  });
}

/** O texto curto embaixo da linha do dia; "" quando não há o que dizer. */
export function avisoDoDia(s: SituacaoDoDia): string {
  if (s === "vira_a_noite") return "Fecha no dia seguinte";
  if (s === "igual") return "Fechamento igual à abertura. Se fecha depois da meia-noite, use o horário do dia seguinte (ex.: 18:00 às 02:00).";
  if (s === "formato") return "Use HH:MM, de 00:00 a 23:59.";
  return "";
}

// ============================================================
// Pedido mínimo e taxa por bairro (tq-45 e tq-46, 29/12/2026)
//
// As mesmas regras do servidor (services/regrasDaEntrega.js): bairro
// repetido é o mesmo nome sem olhar acento, maiúscula e espaço.
// ============================================================

/** Uma linha da lista como a lojista digita. */
export type LinhaDeBairro = { nome: string; taxa: string; tempo: string };
/** Um bairro como o servidor guarda. */
export type BairroDaEntrega = { name: string; fee: number; eta: string | null };

const limpo = (v: string) => (v || "").replace(/\s+/g, " ").trim();

/** "12", "12,50", "12.50" e "1.200,50" viram número; vazio ou inválido, null. */
export function lerValor(texto: string): number | null {
  let t = (texto || "").replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Math.round(parseFloat(t) * 100) / 100 : null;
}

/** O número como aparece no campo: 1200.5 vira "1.200,50"; sem valor, vazio. */
export function escreverValor(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? "" : formatarReais(n).replace("R$ ", "");
}

export function chaveDoBairro(nome: string): string {
  return limpo(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function linhasDosBairros(lista: any): LinhaDeBairro[] {
  if (!Array.isArray(lista)) return [];
  return lista.map((b: any) => ({
    nome: String(b?.name ?? ""),
    taxa: escreverValor(Number(b?.fee)),
    tempo: String(b?.eta ?? ""),
  }));
}

/** O que falta em cada linha; "" quando ela já vale na loja. */
export function avisosDosBairros(linhas: LinhaDeBairro[]): string[] {
  const vistos = new Set<string>();
  return linhas.map((l) => {
    const chave = chaveDoBairro(l.nome);
    if (!chave) return l.taxa.trim() || l.tempo.trim() ? "Escreva o nome do bairro." : "";
    if (vistos.has(chave)) return "Este bairro já está na lista. Esta linha não foi salva.";
    vistos.add(chave);
    if (lerValor(l.taxa) == null) return "Preencha a taxa. Para entrega grátis, use 0,00.";
    return "";
  });
}

/** Só as linhas completas e sem repetição vão para o servidor. */
export function bairrosParaSalvar(linhas: LinhaDeBairro[]): BairroDaEntrega[] {
  const avisos = avisosDosBairros(linhas);
  return linhas
    .filter((l, i) => !avisos[i] && !!chaveDoBairro(l.nome))
    .map((l) => ({ name: limpo(l.nome), fee: lerValor(l.taxa) as number, eta: limpo(l.tempo) || null }));
}
