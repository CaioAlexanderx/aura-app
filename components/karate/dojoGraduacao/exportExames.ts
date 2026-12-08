// ============================================================
// exportExames — "Exportar" dos exames de faixa do dojô
//
// Pedido da Sensei (08/12/2026): planilha com Nome, Faixa original, Faixa
// nova, Data e Sensei examinador. Acrescentamos Resultado e Exame porque,
// sem elas, um reprovado (faixa nova = a PRETENDIDA) e um convocado
// (ainda sem resultado) seriam indistinguíveis de um aprovado.
//
// Dois pontos de entrada:
//   • ficha do exame  → só aquele exame;
//   • aba Exames      → todos os exames da lista filtrada (menos cancelados).
// Exame em rascunho sai com os convocados (494): faixa original = a atual,
// faixa nova = o destino já marcado (se houver), resultado "Convocado".
//
// Mesmo molde do exportAlunos (#1486): web-only, SheetJS sob demanda e
// download via Blob. A montagem das linhas é pura (examesExportAoa).
// ============================================================
import {
  karateDojoBeltExamApi, DojoBeltExam, DojoBeltExamResultRow, RosterItem, BeltLadderStep,
} from "@/services/karateDojoBeltExamApi";
import { isoToBR } from "@/components/karate/dojoAlunos/helpers";

export const EXAMES_EXPORT_HEADERS = [
  "Nome", "Faixa original", "Faixa nova", "Data do exame", "Sensei examinador", "Resultado", "Exame",
] as const;

export interface ExameExportInput {
  exam: DojoBeltExam;
  results: DojoBeltExamResultRow[];
  roster?: RosterItem[];
}

const RESULTADO: Record<string, string> = { approved: "Aprovado", failed: "Reprovado" };

function destinoDoRascunho(item: RosterItem, ladder: BeltLadderStep[]): string {
  const d = item.draft;
  if (!d.to_belt_level) return "";
  const step = ladder.find(
    (s) =>
      s.level === d.to_belt_level &&
      (s.kyu ?? null) === (d.to_belt_kyu ?? null) &&
      (s.dan ?? null) === (d.to_belt_dan ?? null)
  );
  return step ? step.label : "";
}

/** Cabeçalho + uma linha por aluno de cada exame (ordem: exame, depois nome). */
export function examesExportAoa(inputs: ExameExportInput[], ladder: BeltLadderStep[] = []): (string | number)[][] {
  const rows: (string | number)[][] = [[...EXAMES_EXPORT_HEADERS]];
  const byName = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" });
  for (const { exam, results, roster } of inputs) {
    const data = exam.exam_date ? isoToBR(exam.exam_date) : "";
    const examinador = exam.examiner_name || "";
    const titulo = exam.title || "";
    const done = new Set(results.map((r) => r.student_id));
    const linhas: (string | number)[][] = results.map((r) => [
      r.name || "",
      r.from_belt?.label || "",
      r.to_belt?.label || r.to_belt_name || "",
      data,
      examinador,
      RESULTADO[r.result] || "",
      titulo,
    ]);
    for (const c of roster || []) {
      if (done.has(c.student_id)) continue;
      linhas.push([
        c.name || "",
        c.belt_label || "",
        destinoDoRascunho(c, ladder),
        data,
        examinador,
        c.draft.result ? `${RESULTADO[c.draft.result]} (não confirmado)` : "Convocado",
        titulo,
      ]);
    }
    linhas.sort((a, b) => byName(String(a[0]), String(b[0])));
    rows.push(...linhas);
  }
  return rows;
}

async function loadInput(federationId: string, exam: DojoBeltExam): Promise<ExameExportInput> {
  const res = await karateDojoBeltExamApi.getExam(federationId, exam.id);
  let roster: RosterItem[] = [];
  if (exam.status === "draft") {
    roster = await karateDojoBeltExamApi.getRoster(federationId, exam.id).then((r) => r.data).catch(() => []);
  }
  return { exam: res.exam || exam, results: res.results, roster };
}

/** Gera o .xlsx dos exames dados e baixa. Devolve quantas linhas (alunos) saíram. */
export async function exportExamesXlsx(federationId: string, exams: DojoBeltExam[]): Promise<number> {
  const alvo = exams.filter((e) => e.status !== "cancelled");
  const inputs: ExameExportInput[] = [];
  for (const e of alvo) inputs.push(await loadInput(federationId, e));
  const ladder = await karateDojoBeltExamApi.getBeltLadder(federationId).then((r) => r.data).catch(() => []);
  const aoa = examesExportAoa(inputs, ladder);

  const xlsx = await import("xlsx");
  const ws = xlsx.utils.aoa_to_sheet(aoa);
  ws["!cols"] = EXAMES_EXPORT_HEADERS.map((h) => ({
    wch: h === "Nome" || h === "Exame" ? 32 : h === "Sensei examinador" ? 26 : 18,
  }));
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, "Exames");

  const nome =
    alvo.length === 1 && alvo[0].exam_date
      ? `exame_${alvo[0].exam_date}`
      : `exames_${new Date().toISOString().slice(0, 10)}`;
  const out = xlsx.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nome}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return aoa.length - 1;
}
