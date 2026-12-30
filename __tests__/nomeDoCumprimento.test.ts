import { nomeDoCumprimento } from "@/utils/nomeDoCumprimento";

test("o nome do cumprimento não para no tratamento", () => {
  const casos: [any, string][] = [
    ["Marina Teste", "Marina"], ["Dona Maria Souza", "Dona Maria"], ["seu José", "seu José"], ["Sr. Paulo Lima", "Sr. Paulo"], ["Dra Ana", "Dra Ana"],
    ["Dona", "Dona"], ["Donatella Reis", "Donatella"], ["  Seuma  Lima ", "Seuma"], ["", ""], [null, ""],
  ];
  for (const [nome, sai] of casos) expect(nomeDoCumprimento(nome)).toBe(sai);
});
