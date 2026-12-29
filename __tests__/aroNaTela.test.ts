// "Aro 18" no Caixa e na etiqueta: só em Joias, só número de anel, e nada do
// que é gravado muda (utils/aroNaTela.ts, 29/12/2026).
import { comAro, ehAro, itensComAro, rotuloComAro, segmentoDaLoja } from "@/utils/aroNaTela";
import { buildLabelHtml, LABEL_SIZE_KEYS } from "@/components/screens/estoque/labels/buildLabelHtml";
import { MEDIDA_DOCE_ENCANTO } from "./fixtures/etiquetas-tag-vertical/casos";
import { MEDIDA_LULUME } from "./fixtures/etiquetas-boutique/casos";
import {
  PERFIL_JOIAS, PERFIL_PADRAO, PERFIL_PERFUMARIA, comExemplosDaFrente, perguntaDoSeletor, trocaDoSeletor,
} from "@/components/screens/estoque/item-form/perfis";

describe("aroNaTela", () => {
  it("número de anel em joias vira 'Aro N'; o resto fica como está", () => {
    expect(comAro("joias", "18")).toBe("Aro 18");
    expect(comAro("joias", "16,5")).toBe("Aro 16,5");
    for (const t of ["45 cm", "P", "Aro 18", "", "0", "45", "120"]) expect(comAro("joias", t)).toBe(t);
    for (const seg of ["varejo", "perfumaria", "matcon", null, undefined]) {
      expect(comAro(seg, "18")).toBe("18");
      expect(ehAro(seg, "18")).toBe(false);
    }
  });
  it("com cor, só a parte do tamanho muda", () => {
    expect(rotuloComAro("joias", "Dourado · 18")).toBe("Dourado · Aro 18");
    expect(rotuloComAro("varejo", "Dourado · 18")).toBe("Dourado · 18");
  });
  it("carrinho: só a linha de variação, sem mexer na lista que vai para a venda", () => {
    const itens = [
      { productId: "a__v1", name: "Anel Aurora (18)", qty: 1 },
      { productId: "b", name: "Kit de limpeza (12)", qty: 1 },
      { productId: "c__v2", name: "Colar Lua (45 cm)", qty: 1 },
    ];
    expect(itensComAro("joias", itens).map((i) => i.name)).toEqual(["Anel Aurora (Aro 18)", "Kit de limpeza (12)", "Colar Lua (45 cm)"]);
    expect(itens[0].name).toBe("Anel Aurora (18)"); // o que é gravado na venda
    expect(itensComAro("varejo", itens)).toBe(itens);
  });
  it("vale a frente da loja dona do produto", () => {
    const lojas = [{ id: "1", segment: "joias" }, { id: "2", segment: "varejo" }];
    expect(segmentoDaLoja(lojas[0], lojas, "2")).toBe("varejo");
    expect(segmentoDaLoja(lojas[0], lojas, "9")).toBeNull();
    expect(segmentoDaLoja(lojas[0], lojas, null)).toBe("joias");
    expect(segmentoDaLoja(null, lojas, "1")).toBe("joias"); // todas as lojas
  });
});

describe("etiqueta com o tamanho já escrito", () => {
  const item = { name: "Anel Solitário Aurora", price: 119, barcode: "7891033948208", size: "Aro 18", color: "", qty: 1 };
  it("'Aro 18' sai inteiro em todos os modelos fixos", () => {
    for (const k of LABEL_SIZE_KEYS) {
      expect(buildLabelHtml([{ ...item, tamanhoEscrito: true }], { mode: "barcode", storeName: "", showStoreName: false, labelSize: k })).toContain("Aro 18");
    }
  });
  it("sem o campo, byte a byte igual; com ele, só some o prefixo", () => {
    for (const k of LABEL_SIZE_KEYS) {
      const o: any = { mode: "barcode", storeName: "Loja", showStoreName: true, labelSize: k };
      expect(buildLabelHtml([{ ...item, tamanhoEscrito: true }], o)).toBe(buildLabelHtml([item], o));
    }
  });
  it("tag em pé e boutique: 'Aro 18' sem 'T:' nem 'Tam' na frente; sem o campo, como sempre", () => {
    const opcoes = (customSpec: any): any => ({ mode: "barcode", storeName: "Loja", showStoreName: true, customSpec });
    for (const [medida, com, sem] of [
      [MEDIDA_DOCE_ENCANTO, "<span>Aro 18</span>", "<span>T: 18</span>"],
      [MEDIDA_LULUME, '<div class="var">Aro 18</div>', '<div class="var">Tam 18</div>'],
    ] as const) {
      expect(buildLabelHtml([{ ...item, tamanhoEscrito: true }], opcoes(medida))).toContain(com);
      expect(buildLabelHtml([{ ...item, size: "18" }], opcoes(medida))).toContain(sem);
    }
  });
});

describe("exemplos e perguntas da frente", () => {
  it("adega, ótica e assistência não veem exemplo de roupa; varejo segue igual", () => {
    for (const seg of ["adega", "otica", "assistencia"]) {
      const p = comExemplosDaFrente(PERFIL_PADRAO, seg);
      expect(p.id).toBe("padrao"); // o mesmo cadastro, com o quadro
      expect(p.item.exemploDoNome).not.toMatch(/Vestido/);
      expect(p.item.exemploDoCodigo).not.toBe("VES-001");
      expect(comExemplosDaFrente(PERFIL_PADRAO, seg)).toBe(p);
    }
    for (const seg of ["varejo", "outro", null, undefined]) expect(comExemplosDaFrente(PERFIL_PADRAO, seg)).toBe(PERFIL_PADRAO);
    expect(comExemplosDaFrente(PERFIL_JOIAS, "joias")).toBe(PERFIL_JOIAS);
  });
  it("perfumaria não pergunta Material nem Medidas, e as colunas são as mesmas", () => {
    expect(PERFIL_PERFUMARIA.descricao.ficha.map((l) => l.campo)).toEqual(["brand", "material", "medidas", "cuidados"]);
    expect(PERFIL_PERFUMARIA.descricao.ficha.map((l) => l.rotulo)).toEqual(["Marca", "Frasco", "Tamanho da embalagem", "Como guardar"]);
  });
  it("a janela do Caixa pergunta do jeito da frente", () => {
    expect(["perfumaria", "joias", "adega", "matcon", "mecanica", "varejo", null].map((s) => perguntaDoSeletor(s))).toEqual([
      "Qual apresentação?", "Qual tamanho?", "Qual tamanho?", "Qual medida?", "Qual versão?", "Qual opção?", "Qual opção?",
    ]);
    expect(["perfumaria", "joias", "varejo", null].map((s) => trocaDoSeletor(s))).toEqual(["a opção", "o tamanho", "o tamanho", "o tamanho"]);
  });
});
