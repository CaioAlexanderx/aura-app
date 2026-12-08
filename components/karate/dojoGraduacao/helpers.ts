// ============================================================
// Helpers — exame de faixa do dojô (F10)
//
// Traduz os códigos de erro do lote (karateDojoBeltExamService.js) e os
// motivos por aluno (certificado / espelho na federação) para pt-BR
// acionável. Mesmo racional de components/karate/dojoFederativo/helpers.ts,
// domínio diferente (nunca mistura os dois arquivos).
// ============================================================
import { BeltLadderStep, QuesitoValue } from "@/services/karateDojoBeltExamApi";

// ── Os três quesitos: símbolo é apresentação, dado é o nome ────────────
// Escala OFICIAL da folha de exame (#1492), da maior para a menor. O △°
// ("Regular +") foi pedido pelo Caio e batizado pela Sensei (08/12/2026).
// Nenhuma nota aprova ou reprova sozinha: resultado é crivo do Sensei.
export const QUESITO_ORDER: QuesitoValue[] = [
  "circulo_duplo",
  "circulo",
  "triangulo_plus",
  "triangulo",
  "triangulo_traco",
  "xis",
];

/** Texto curto (lista, PDF, leitor de tela). A tela desenha a marca em SVG (QuesitoMark). */
export const QUESITO_SYMBOL: Record<QuesitoValue, string> = {
  circulo_duplo: "◎",
  circulo: "〇",
  triangulo_plus: "△°",
  triangulo: "△",
  triangulo_traco: "△—",
  xis: "⊗",
};

export const QUESITO_LABEL: Record<QuesitoValue, string> = {
  circulo_duplo: "Ótimo",
  circulo: "Bom",
  triangulo_plus: "Regular +",
  triangulo: "Regular",
  triangulo_traco: "Insuficiente",
  xis: "Reprovado",
};

/** "◎ Ótimo" / "—" quando ausente (ausente é neutro, nunca pendência). */
export function quesitoDisplay(v: QuesitoValue | null | undefined): string {
  if (!v || !QUESITO_SYMBOL[v]) return "—";
  return `${QUESITO_SYMBOL[v]} ${QUESITO_LABEL[v]}`;
}

// ── Erros do lote (POST .../results, 422 — derruba o lote inteiro) ─────
// A mensagem do backend já vem pronta em pt-BR e explica o motivo
// concretamente (ex.: "Marrom tem 3 kyus — informe to_belt_kyu"); este
// mapa só dá um rótulo curto por código para agrupar/destacar.
const RESULT_ERROR_LABEL: Record<string, string> = {
  ID_INVALIDO: "Identificador inválido",
  ALUNO_DUPLICADO: "Aluno duplicado no lote",
  ALUNO_NAO_ENCONTRADO: "Aluno não encontrado neste dojô",
  RESULTADO_INVALIDO: "Resultado não informado",
  QUESITO_INVALIDO: "Quesito fora da escala",
  FAIXA_DESTINO_OBRIGATORIA: "Faixa de destino obrigatória",
  FAIXA_DESCONHECIDA: "Faixa fora da escala da FPKT",
  TETO_DO_SENSEI: "Acima do que o sensei pode conceder",
  GRAU_OBRIGATORIO: "Grau (kyu) obrigatório",
  GRAU_INVALIDO: "Grau (kyu) inválido",
  FAIXA_NAO_SUPERIOR: "Faixa de destino não é superior à atual",
  VALIDATION_ERROR: "Dado inválido",
};

export function resultErrorLabel(code: string): string {
  return RESULT_ERROR_LABEL[code] || "Pendência";
}

// ── Motivo do certificado NÃO ter sido pedido/criado (por aluno) ───────
const CERTIFICATE_REASON_PT: Record<string, string> = {
  ALUNO_NAO_FEDERADO: "aluno não é federado — certificado exige praticante federado",
  SEM_GRADUACAO_FEDERATIVA: "graduação não pôde ser espelhada na federação",
  DOJO_NAO_CONECTADO: "dojô não conectado à federação",
  JA_SOLICITADO: "já existe pedido ativo para esta graduação",
  SCHEMA_PENDING: "serviço de certificados indisponível no momento",
  ERRO: "não foi possível registrar o pedido — a graduação está registrada",
};

export function mapCertificateReason(reason: string | null, fallback?: string | null): string {
  if (!reason) return fallback || "";
  return CERTIFICATE_REASON_PT[reason] || fallback || "não foi possível processar o certificado";
}

// ── Motivo do espelho na federação (karate_belt_history) não ter sido criado ──
const BELT_HISTORY_SKIP_PT: Record<string, string> = {
  ALUNO_NAO_FEDERADO: "aluno não federado — fica registrado só no dojô",
  SEM_FEDERACAO: "dojô sem federação vinculada — fica registrado só no dojô",
};

export function mapBeltHistorySkipReason(reason: string | null): string | null {
  if (!reason) return null;
  return BELT_HISTORY_SKIP_PT[reason] || reason;
}

// ── Erros de chamada (409/403/500/503) das rotas de graduação ──────────
export function mapGraduacaoError(e: any): string {
  const code = e?.data?.code ?? e?.code ?? null;
  const status = e?.status;
  if (code === "PORTAL_READ_ONLY") {
    return "O portal do dojô é somente leitura. Entre com a conta do dojô para lançar graduações.";
  }
  if (code === "EXAME_CANCELADO") {
    return "Este exame foi cancelado — não é possível lançar resultado.";
  }
  if (code === "EXAME_NAO_EDITAVEL") {
    return e?.message || "Este exame não pode mais ser editado.";
  }
  if (code === "EXAME_CONCLUIDO") {
    return "Exame já concluído: cancelar não desfaz graduação. Para desfazer, exclua o exame.";
  }
  if (code === "EXAME_ANTIGO_NAO_ENCONTRADO" || code === "RESULTADO_NAO_ENCONTRADO") {
    return "Registro não encontrado — talvez já tenha sido excluído.";
  }
  if (code === "SCHEMA_PENDING" || status === 503) {
    return "O serviço está indisponível no momento. Tente novamente mais tarde.";
  }
  if (code === "SQL_SCHEMA_MISMATCH" || code === "CHECK_VIOLATION" || status === 500) {
    return "Não foi possível registrar — avise o suporte. Nada foi gravado.";
  }
  return e?.message || "Não foi possível concluir. Tente de novo.";
}

/** 'YYYY-MM-DD' → 'DD/MM/AAAA' tz-safe (parse manual — nunca new Date() direto). */
export function fmtDataCurta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

// ── Próxima faixa (lançamento em massa, #1484) ─────────────────────────
const normBelt = (v: string | null | undefined) =>
  String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_-]+/g, " ").trim();

/**
 * O degrau seguinte da escada a partir do rótulo da faixa atual
 * ("Laranja", "Marrom 3º kyu", "Marrom"). Rótulo sem grau cai no degrau
 * MAIS BAIXO da cor (Marrom → 3º kyu), igual ao backend. Faixa
 * desconhecida → null (a Sensei escolhe na linha do aluno).
 */
export function nextLadderStep(beltLabel: string | null | undefined, ladder: BeltLadderStep[]): BeltLadderStep | null {
  if (!ladder.length) return null;
  const n = normBelt(beltLabel);
  if (!n) return null;
  let idx = ladder.findIndex((s) => normBelt(s.label) === n);
  if (idx === -1) {
    // Só a cor: primeiro degrau cuja cor bate (prefixo mais longo vence).
    let best = -1;
    let bestLen = 0;
    ladder.forEach((s, i) => {
      const c = normBelt(s.color_label || s.label);
      // ">" (não ">="): entre degraus da mesma cor fica o primeiro (o mais baixo).
      if (c && n.startsWith(c) && c.length > bestLen) {
        best = i;
        bestLen = c.length;
      }
    });
    idx = best;
  }
  if (idx === -1) return null;
  return ladder[idx + 1] || null;
}

// ── Regra da folha (Sensei, 08/12/2026) ─────────────────────────────────
// Reprova quem tem ⊗ em algum quesito OU △— (Insuficiente) em 2 ou mais
// quesitos. Um △— sozinho NÃO reprova. A regra é só AVISO: o resultado
// continua sendo escolha do Sensei ("deixe para o crivo do Sensei") — o
// app nunca marca Aprovado/Reprovado sozinho.
export const REGRA_FOLHA_TEXTO = "Pela folha, reprova quem tem ⊗ em algum quesito ou △— em 2 quesitos. Um △— sozinho não reprova.";

export function motivoReprovaPelaFolha(q: { kihon: QuesitoValue | null; kata: QuesitoValue | null; kumite: QuesitoValue | null }): string | null {
  const vals = [q.kihon, q.kata, q.kumite];
  if (vals.includes("xis")) return "tem ⊗ Reprovado";
  const insuf = vals.filter((v) => v === "triangulo_traco").length;
  if (insuf >= 2) return `tem △— Insuficiente em ${insuf} quesitos`;
  return null;
}
