// #1487 — vários responsáveis por aluno, um deles o financeiro.
import { slotsFromStudent, filledGuardians, financialOf, newGuardianSlot, slotsWithoutGuardian } from "@/components/karate/dojoAlunos/GuardiansListField";

const mae = { id: "g-mae", full_name: "Ana", phone: "11911112222", relationship: "mãe" };
const pai = { id: "g-pai", full_name: "Beto", phone: "11933334444", relationship: "pai" };

describe("GuardiansListField helpers", () => {
  test("aluno antigo com 1 responsável (só o legado) vira 1 slot financeiro", () => {
    const r = slotsFromStudent(undefined, mae);
    expect(r.slots.map((s) => s.value?.id)).toEqual(["g-mae"]);
    expect(r.financialId).toBe("g-mae");
  });

  test("lista com mãe e pai: o financeiro é o is_primary", () => {
    const r = slotsFromStudent([{ ...mae, is_primary: false }, { ...pai, is_primary: true }], pai);
    expect(r.slots).toHaveLength(2);
    expect(r.financialId).toBe("g-pai");
  });

  test("sem responsável: um slot vazio, sem financeiro", () => {
    const r = slotsFromStudent([], null);
    expect(r.slots).toHaveLength(1);
    expect(r.slots[0].value).toBeNull();
    expect(r.financialId).toBeNull();
  });

  test("financeiro sem marcação cai no primeiro preenchido; ignora vazios e repetidos", () => {
    const slots = [newGuardianSlot(), newGuardianSlot(mae), newGuardianSlot(pai), newGuardianSlot(mae)];
    expect(filledGuardians(slots).map((g) => g.id)).toEqual(["g-mae", "g-pai"]);
    expect(financialOf(slots, null)?.id).toBe("g-mae");
    expect(financialOf(slots, "g-pai")?.id).toBe("g-pai");
    // financeiro que saiu da lista não vale mais
    expect(financialOf([newGuardianSlot(pai)], "g-mae")?.id).toBe("g-pai");
  });
});

describe("#1505 — responsável excluído do dojô", () => {
  test("era o financeiro: sai dos slots e o próximo vira financeiro", () => {
    const r = slotsWithoutGuardian([newGuardianSlot(mae), newGuardianSlot(pai)], "g-mae", "g-mae");
    expect(r!.slots.map((s) => s.value?.id)).toEqual(["g-pai"]);
    expect(r!.financialId).toBe("g-pai");
  });

  test("era o único: sobra um slot vazio, sem financeiro", () => {
    const r = slotsWithoutGuardian([newGuardianSlot(mae)], "g-mae", "g-mae");
    expect(r!.slots).toHaveLength(1);
    expect(r!.slots[0].value).toBeNull();
    expect(r!.financialId).toBeNull();
  });

  test("não era o financeiro: financeiro continua", () => {
    const r = slotsWithoutGuardian([newGuardianSlot(mae), newGuardianSlot(pai)], "g-pai", "g-mae");
    expect(r!.financialId).toBe("g-pai");
  });

  test("não estava no aluno: nada muda", () => {
    expect(slotsWithoutGuardian([newGuardianSlot(pai)], "g-pai", "g-mae")).toBeNull();
  });
});
