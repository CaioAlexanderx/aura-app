// #1482 — ordenação da lista "Meus alunos" por nome, faixa e idade.
import { ordenarAlunos, alunosSortLabel } from "@/components/karate/dojoAlunos/helpers";

const A = (id: string, full_name: string, belt_label: string | null, birth_date: string | null, belt_order: number | null = null) =>
  ({ id, full_name, belt_label, belt_order, birth_date });

const alunos = [
  A("1", "Bruna", "Preta 2º dan", "1990-05-01"),
  A("2", "álvaro", "Branca", "2015-01-10"),
  A("3", "Carlos", "Laranja", null, 9), // belt_order antigo (1..9) não manda
  A("4", "Ana", null, "2010-03-03"),
  A("5", "Davi", "Marrom 1°kyu", "2015-01-10"),
];
const ids = (l: { id: string }[]) => l.map((x) => x.id).join(",");

describe("#1482 ordenarAlunos", () => {
  test("nome A→Z ignora acento/caixa; Z→A inverte", () => {
    expect(ids(ordenarAlunos(alunos, { key: "name", dir: "asc" }))).toBe("2,4,1,3,5");
    expect(ids(ordenarAlunos(alunos, { key: "name", dir: "desc" }))).toBe("5,3,1,4,2");
  });
  test("faixa usa a escala única (Laranja abaixo de Marrom, Preta no topo); sem faixa no fim", () => {
    expect(ids(ordenarAlunos(alunos, { key: "belt", dir: "asc" }))).toBe("2,3,5,1,4");
    expect(ids(ordenarAlunos(alunos, { key: "belt", dir: "desc" }))).toBe("1,5,3,2,4");
  });
  test("idade: mais novos primeiro / mais velhos primeiro; sem nascimento no fim; empate por nome", () => {
    expect(ids(ordenarAlunos(alunos, { key: "age", dir: "asc" }))).toBe("2,5,4,1,3");
    expect(ids(ordenarAlunos(alunos, { key: "age", dir: "desc" }))).toBe("1,4,2,5,3");
  });
  test("não muta a lista original", () => {
    const copia = [...alunos];
    ordenarAlunos(alunos, { key: "belt", dir: "desc" });
    expect(alunos).toEqual(copia);
  });
  test("rótulo diz o sentido", () => {
    expect(alunosSortLabel({ key: "belt", dir: "desc" })).toBe("Faixa: Preta → Branca");
  });
});
