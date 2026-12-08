// ============================================================
// exportAlunos — "Exportar planilha" da aba Meus Alunos (#1486)
//
// Pedido da Sensei: a Profissão (e o resto da ficha) precisa sair numa
// exportação. Até aqui o lado do DOJÔ não exportava alunos (as duas
// exportações que existem são da federação e leem a ficha do praticante).
//
// Mesmo molde do DojoExportModal: web-only, SheetJS carregado sob demanda
// (import dinâmico, fora do bundle inicial) e download via Blob.
//
// Busca TODOS os alunos (ativos e inativos), página a página no teto do
// backend (DOJO_STUDENTS_MAX_LIMIT), em vez de exportar só o que a tela
// carregou: dojô com mais de 500 alunos não pode perder ninguém em
// silêncio. A montagem das linhas é pura (alunosExportAoa) para ser
// testável sem DOM.
// ============================================================
import {
  karateDojoStudentsApi, DojoStudent, DOJO_STUDENTS_MAX_LIMIT,
} from "@/services/karateDojoStudentsApi";
import { isoToBR, maskCpf, maskCep, formatPhone } from "./helpers";

const SEX_LABEL: Record<string, string> = { M: "Masculino", F: "Feminino", other: "Outro" };

// Ordem = a da ficha do aluno. Profissão logo depois de Sexo, como lá.
export const ALUNOS_EXPORT_HEADERS = [
  "Nome", "Nascimento", "Idade", "CPF", "RG", "Sexo", "Profissão",
  "Telefone", "E-mail", "Faixa", "Situação", "Início no dojô",
  "CEP", "Logradouro", "Número", "Complemento", "Bairro", "Cidade", "UF",
  "Mãe", "Pai", "Responsável", "Telefone do responsável",
  "Nº FPKT", "Observações",
] as const;

const t = (v: string | null | undefined) => (v == null ? "" : String(v));

export function alunoExportRow(s: DojoStudent): (string | number)[] {
  return [
    t(s.full_name),
    s.birth_date ? isoToBR(s.birth_date) : "",
    s.age != null ? s.age : "",
    s.cpf ? maskCpf(s.cpf) : "",
    t(s.rg),
    s.sex ? SEX_LABEL[s.sex] ?? s.sex : "",
    t(s.occupation),
    s.phone ? formatPhone(s.phone) : "",
    t(s.email),
    t(s.belt_label),
    s.status === "inactive" ? "Inativo" : "Ativo",
    s.enrolled_at ? isoToBR(s.enrolled_at) : "",
    s.zip_code ? maskCep(s.zip_code) : "",
    t(s.street),
    t(s.number),
    t(s.complement),
    t(s.neighborhood),
    t(s.city),
    t(s.state),
    t(s.mother_name),
    t(s.father_name),
    t(s.guardian?.full_name),
    s.guardian?.phone ? formatPhone(s.guardian.phone) : "",
    t(s.fpkt_number),
    t(s.notes),
  ];
}

/** Cabeçalho + uma linha por aluno, na ordem recebida. */
export function alunosExportAoa(students: DojoStudent[]): (string | number)[][] {
  return [[...ALUNOS_EXPORT_HEADERS], ...students.map(alunoExportRow)];
}

/** Todos os alunos do dojô (ativos e inativos), ordem alfabética. */
export async function fetchAllAlunos(federationId: string): Promise<DojoStudent[]> {
  const all: DojoStudent[] = [];
  // Trava de segurança: 40 páginas × 500 = 20 mil alunos.
  for (let page = 0; page < 40; page++) {
    const res = await karateDojoStudentsApi.listStudents(federationId, {
      sort: "name",
      order: "asc",
      limit: DOJO_STUDENTS_MAX_LIMIT,
      offset: page * DOJO_STUDENTS_MAX_LIMIT,
    });
    const data = res.data ?? [];
    all.push(...data);
    const total = typeof res.count === "number" ? res.count : all.length;
    if (data.length < DOJO_STUDENTS_MAX_LIMIT || all.length >= total) break;
  }
  return all;
}

/** Monta o .xlsx e dispara o download. Devolve quantos alunos saíram. */
export async function exportAlunosXlsx(federationId: string): Promise<number> {
  const students = await fetchAllAlunos(federationId);
  const xlsx = await import("xlsx");
  const ws = xlsx.utils.aoa_to_sheet(alunosExportAoa(students));
  ws["!cols"] = ALUNOS_EXPORT_HEADERS.map((h) => ({
    wch: h === "Nome" || h === "Mãe" || h === "Pai" || h === "Responsável" ? 32 : h === "Observações" ? 40 : 16,
  }));
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, "Alunos");

  const today = new Date().toISOString().slice(0, 10);
  const out = xlsx.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `alunos_${today}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return students.length;
}
