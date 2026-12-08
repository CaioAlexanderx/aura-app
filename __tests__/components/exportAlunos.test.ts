// ============================================================
// exportAlunos (#1486) — planilha de alunos do dojô, com Profissão.
// Testa a parte pura (linhas) e a paginação da busca, sem DOM.
// ============================================================
jest.mock("@/services/karateDojoStudentsApi", () => ({
  karateDojoStudentsApi: { listStudents: jest.fn() },
  DOJO_STUDENTS_MAX_LIMIT: 2,
}));

import { karateDojoStudentsApi } from "@/services/karateDojoStudentsApi";
import {
  ALUNOS_EXPORT_HEADERS, alunosExportAoa, fetchAllAlunos,
} from "@/components/karate/dojoAlunos/exportAlunos";

const aluno = (over: Record<string, any> = {}): any => ({
  id: "s1", full_name: "Ana Lima", birth_date: "2000-03-05", age: 26,
  cpf: "12345678901", rg: "11.222.333-4", sex: "F", occupation: "Engenheira",
  phone: "11912345678", email: "ana@exemplo.com", belt_label: "Verde",
  status: "active", enrolled_at: "2024-01-10", zip_code: "01310100",
  street: "Av. Paulista", number: "1000", complement: null, neighborhood: "Bela Vista",
  city: "São Paulo", state: "SP", mother_name: "Maria", father_name: null,
  guardian: null, fpkt_number: null, notes: null,
  ...over,
});

describe("alunosExportAoa", () => {
  test("cabeçalho tem Profissão logo depois de Sexo", () => {
    const h = [...ALUNOS_EXPORT_HEADERS];
    expect(h.indexOf("Profissão")).toBe(h.indexOf("Sexo") + 1);
  });

  test("uma linha por aluno, com a profissão e campos formatados", () => {
    const [head, row] = alunosExportAoa([aluno()]);
    const col = (name: string) => row[head.indexOf(name)];
    expect(col("Profissão")).toBe("Engenheira");
    expect(col("Nascimento")).toBe("05/03/2000");
    expect(col("CPF")).toBe("123.456.789-01");
    expect(col("Sexo")).toBe("Feminino");
    expect(col("Situação")).toBe("Ativo");
    expect(row).toHaveLength(head.length);
  });

  test("campo vazio vira célula vazia (nunca 'null')", () => {
    const [head, row] = alunosExportAoa([aluno({ occupation: null, guardian: null, age: null })]);
    expect(row[head.indexOf("Profissão")]).toBe("");
    expect(row[head.indexOf("Responsável")]).toBe("");
    expect(row).not.toContain("null");
  });
});

describe("fetchAllAlunos", () => {
  test("pagina até trazer todos os alunos (ninguém some em silêncio)", async () => {
    const list = karateDojoStudentsApi.listStudents as jest.Mock;
    list
      .mockResolvedValueOnce({ data: [aluno({ id: "1" }), aluno({ id: "2" })], count: 3 })
      .mockResolvedValueOnce({ data: [aluno({ id: "3" })], count: 3 });
    const all = await fetchAllAlunos("fed-1");
    expect(all.map((s) => s.id)).toEqual(["1", "2", "3"]);
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][1]).toMatchObject({ offset: 2, limit: 2 });
    // Sem filtro de status: ativos e inativos.
    expect(list.mock.calls[0][1].status).toBeUndefined();
  });
});
