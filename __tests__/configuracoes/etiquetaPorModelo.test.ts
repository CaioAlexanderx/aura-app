// ============================================================================
// AURA. — Etiqueta: o HTML impresso não muda com a reorganização (29/11/2026)
//
// Clientes imprimem etiqueta hoje. Este teste fixa o hash (sha256) do HTML de
// buildLabelHtml para cada modelo (LABEL_SIZE_KEYS) nos dois desenhos
// (classico e editorial), com um produto fictício fixo. As cinco opções de
// modelo × dois desenhos cobrem também os modelos que ignoram a escolha
// (40x25 e 58mm). Hash gravado a partir do código de hoje; NUNCA regravar
// para o teste passar: se mudar, a impressão mudou.
// ============================================================================
import { createHash } from "crypto";
import { buildLabelHtml, LABEL_SIZE_KEYS, type LabelDesign } from "@/components/screens/estoque/labels/buildLabelHtml";

const ITENS = [
  { name: "Camiseta Exemplo Algodao", price: 89.9, barcode: "7891234567896", size: "M", color: "Azul", qty: 2 },
  { name: "Produto Exemplo Sem Variante", price: 1234.56, barcode: "7891234567895", size: "", color: "", qty: 4 },
];

const hash = (html: string) => createHash("sha256").update(html).digest("hex");

const ESPERADO: Record<string, string> = {
  "99x21 classico": "c71e0d6d702c0032196ae939a23a113c7969ca0a377586e8a106180c1eabbf07",
  "99x21 editorial": "a3270652fb246aca837c69f5c5427dc864a64f8b2bc0ebbf4ed1fc3728ab9428",
  "105x21 classico": "457a46068a269c4f10ec3fe9d4eca8277626288ee148f83578fd6c7e916b3322",
  "105x21 editorial": "03db7bb87d5e8302d5f2a6733557e45ef03bd70739a09275332ed56231e1964e",
  "30x25 classico": "b6450c1736b65d8e567399c273775f820bf3682a2895b0c8d6a072b54fb69844",
  "30x25 editorial": "1ecc4fe8aea16ba06971aeee2a7757a3199e016bf46944d461c68ac045c65a5a",
  "58mm classico": "b95cbd61e4b3bec638bc8cd75499149ad1c880744687e67281d1a403e92ea366",
  "58mm editorial": "b95cbd61e4b3bec638bc8cd75499149ad1c880744687e67281d1a403e92ea366",
  "40x25 classico": "2d474b93fc6b6a9a9b6db5bca8867c7c7ae46c3319261550188a480726bd4736",
  "40x25 editorial": "2d474b93fc6b6a9a9b6db5bca8867c7c7ae46c3319261550188a480726bd4736",
};

describe("HTML da etiqueta por modelo e desenho", () => {
  it("cobre todos os modelos que existem hoje", () => {
    expect(LABEL_SIZE_KEYS).toEqual(["99x21", "105x21", "30x25", "58mm", "40x25"]);
  });

  const casos: Array<[string, any, LabelDesign]> = [];
  LABEL_SIZE_KEYS.forEach((k) => (["classico", "editorial"] as LabelDesign[]).forEach((d) => casos.push([k + " " + d, k, d])));

  it.each(casos)("%s", (nome, size, design) => {
    const html = buildLabelHtml(ITENS as any, { mode: "barcode", storeName: "Loja Exemplo", showStoreName: true, labelSize: size, design } as any);
    expect(html.length).toBeGreaterThan(500);
    expect(hash(html)).toBe(ESPERADO[nome]);
  });

  it("sem escolha (design ausente) = o desenho padrão de cada modelo", () => {
    const padrao: Record<string, LabelDesign> = { "99x21": "classico", "105x21": "editorial", "30x25": "classico", "58mm": "classico", "40x25": "editorial" };
    LABEL_SIZE_KEYS.forEach((k) => {
      const sem = buildLabelHtml(ITENS as any, { mode: "barcode", storeName: "Loja Exemplo", showStoreName: true, labelSize: k } as any);
      const com = buildLabelHtml(ITENS as any, { mode: "barcode", storeName: "Loja Exemplo", showStoreName: true, labelSize: k, design: padrao[k] } as any);
      expect(hash(sem)).toBe(hash(com));
    });
  });
});
