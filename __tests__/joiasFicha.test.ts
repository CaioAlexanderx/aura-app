// ============================================================
// Joias e semijoias, fase 0: as regras puras da ficha da peça
// (components/screens/estoque/item-form/joia.ts), o perfil do cadastro e a
// frente "Joias e semijoias". Contrato joias-fase0-contrato.md; mockup
// joias.html, tela 1.
// ============================================================
import {
  FICHA_DA_PECA_VAZIA, cabecalhoDaGrade, corpoDoPutDaPeca, etiquetaDaPeca, fichaDaPecaDoServidor, fichaDaPecaLigada,
  fichaDaPecaVazia, normalizarTamanhoDoEixo, perfilComEixo, pesoDigitado, rotuloDaLinha, seloDaLinha,
} from "@/components/screens/estoque/item-form/joia";
import { PERFIL_JOIAS, PERFIL_MATCON, PERFIL_PADRAO, PERFIL_PERFUMARIA, perfilDoCadastro } from "@/components/screens/estoque/item-form/perfis";
import { FRENTES, SEGMENTOS, SEGMENT_LABEL, frenteDe, tituloDaFrente } from "@/constants/primeirosPassos";
import { opcoesDeFrente } from "@/utils/checkinRegras";
import { lerKitsEnabled } from "@/utils/kits";
import { loteValidadeLigado } from "@/utils/loteValidade";
import { mapaOlfativoLigado } from "@/utils/olfativo";
import { ordenarTamanhos } from "@/utils/ordemDeTamanhos";
import { joiaApi } from "@/services/joiaApi";

const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

describe("perfil do cadastro", () => {
  it("'joias' sem Matcon usa PERFIL_JOIAS; Matcon continua vencendo", () => {
    expect(perfilDoCadastro({}, "joias")).toBe(PERFIL_JOIAS);
    expect(perfilDoCadastro({ matcon_enabled: true }, "joias")).toBe(PERFIL_MATCON);
  });
  it("as outras frentes não mudam", () => {
    for (const seg of ["varejo", "adega", "outro", null, undefined, "otica"]) {
      expect(perfilDoCadastro({}, seg as any)).toBe(PERFIL_PADRAO);
    }
    expect(perfilDoCadastro({}, "perfumaria")).toBe(PERFIL_PERFUMARIA);
  });
  it("a Descrição da joia fica só com 'Como cuidar' (material e dimensões estão no card Peça)", () => {
    expect(PERFIL_JOIAS.descricao.ficha.map((l) => l.campo)).toEqual(["cuidados"]);
    expect(PERFIL_JOIAS.descricao.ficha[0].rotulo).toBe("Como cuidar");
    expect(PERFIL_JOIAS.estoque.apresentacoes).toBe(false);
    expect(PERFIL_JOIAS.estoque.rotuloDaGrade).toBe("Por aro, comprimento ou cor");
  });
});

describe("eixo da grade", () => {
  it("textos por eixo; 'Tamanho' devolve o mesmo perfil", () => {
    const aro = perfilComEixo(PERFIL_JOIAS, "aro");
    expect(aro.estoque).toMatchObject({ rotuloDosTamanhos: "Aros", botaoDeTamanho: "+ Aro", exemploDeTamanho: "14, 15, 16…", abreviacaoDoTamanho: "aro" });
    const comp = perfilComEixo(PERFIL_JOIAS, "comprimento");
    expect(comp.estoque).toMatchObject({ rotuloDosTamanhos: "Comprimentos", botaoDeTamanho: "+ Comprimento", exemploDeTamanho: "40, 45, 50…" });
    expect(perfilComEixo(PERFIL_JOIAS, null)).toBe(PERFIL_JOIAS);
    // outro perfil nunca muda
    expect(perfilComEixo(PERFIL_PADRAO, "aro")).toBe(PERFIL_PADRAO);
  });
  it("cabeçalho do mockup", () => {
    expect(cabecalhoDaGrade("aro")).toBe("Grade · numeração do aro");
    expect(cabecalhoDaGrade("comprimento")).toBe("Grade · comprimento");
    expect(cabecalhoDaGrade(null)).toBe("Grade · tamanho");
  });
  it("aro: 'Aro 16' na tela, '16' gravado; comprimento: '45' vira '45 cm'", () => {
    expect(rotuloDaLinha("aro", "16")).toBe("Aro 16");
    expect(rotuloDaLinha("aro", "16,5")).toBe("Aro 16,5");
    expect(rotuloDaLinha("aro", "P")).toBe("P");
    expect(rotuloDaLinha("comprimento", "45 cm")).toBe("45 cm");
    expect(rotuloDaLinha(null, "16")).toBe("16");
    expect(normalizarTamanhoDoEixo("comprimento", "45")).toBe("45 cm");
    expect(normalizarTamanhoDoEixo("comprimento", "45 cm")).toBe("45 cm");
    expect(normalizarTamanhoDoEixo("aro", "16")).toBe("16");
    expect(normalizarTamanhoDoEixo(null, "45")).toBe("45");
  });
  it("a ordem de sempre já põe aro e comprimento em ordem numérica", () => {
    expect(ordenarTamanhos(["19", "14", "17", "15"])).toEqual(["14", "15", "17", "19"]);
    expect(ordenarTamanhos(["50 cm", "40 cm", "45 cm"])).toEqual(["40 cm", "45 cm", "50 cm"]);
  });
  it("selo da linha: 0 → Em falta, 1 → Último, 2 ou vazio → nada", () => {
    expect(seloDaLinha("0")).toBe("Em falta");
    expect(seloDaLinha(0)).toBe("Em falta");
    expect(seloDaLinha("1")).toBe("Último");
    expect(seloDaLinha("2")).toBeNull();
    expect(seloDaLinha("")).toBeNull();
    expect(seloDaLinha(undefined)).toBeNull();
  });
});

describe("ficha da peça", () => {
  it("do servidor para a tela e de volta (peso com vírgula)", () => {
    const f = fichaDaPecaDoServidor({
      tipo: "semijoia", banho: "Ouro 18k", pedra: "Zircônia", acabamento: null, peso_g: 3.2, modelo: "Solitário",
      fecho: null, colecao: "Aurora", garantia_banho_meses: 12, grade_eixo: "aro",
    });
    expect(f).toEqual({
      tipo: "semijoia", banho: "Ouro 18k", pedra: "Zircônia", acabamento: "", peso: "3,2", modelo: "Solitário",
      fecho: "", colecao: "Aurora", garantia: "12", eixo: "aro",
    });
    expect(corpoDoPutDaPeca(f)).toEqual({
      tipo: "semijoia", banho: "Ouro 18k", pedra: "Zircônia", acabamento: "", peso_g: 3.2, modelo: "Solitário",
      fecho: "", colecao: "Aurora", garantia_banho_meses: "12", grade_eixo: "aro",
    });
  });
  it("sem ficha no servidor: vazia; tudo em branco vai como { limpar: true }", () => {
    expect(fichaDaPecaDoServidor(null)).toEqual(FICHA_DA_PECA_VAZIA);
    expect(fichaDaPecaVazia(FICHA_DA_PECA_VAZIA)).toBe(true);
    expect(corpoDoPutDaPeca({ ...FICHA_DA_PECA_VAZIA, banho: "  " })).toEqual({ limpar: true });
  });
  it("peso: '3,2' → 3.2; vazio → null; inválido vai como texto (o servidor responde 'Confira o campo Peso.')", () => {
    expect(pesoDigitado("3,2")).toBe(3.2);
    expect(pesoDigitado("")).toBeNull();
    expect(Number.isNaN(pesoDigitado("3,255") as number)).toBe(true);
    expect(corpoDoPutDaPeca({ ...FICHA_DA_PECA_VAZIA, peso: "3,255" }).peso_g).toBe("3,255");
  });
  it("etiqueta do título: o tipo, ou o nome da frente", () => {
    expect(etiquetaDaPeca("semijoia")).toBe("Semijoia");
    expect(etiquetaDaPeca(null)).toBe("joias e semijoias");
  });
});

describe("frente Joias e semijoias", () => {
  it("rótulo, lista e passos do varejo", () => {
    expect(SEGMENT_LABEL.joias).toBe("Joias e semijoias");
    expect(SEGMENTOS).toContain("joias");
    expect(opcoesDeFrente("essencial")).toContain("joias");
    expect(FRENTES.joias.passos).toBe(FRENTES.varejo.passos);
    expect(FRENTES.joias.prontoMods).toEqual([]);
    expect(frenteDe("joias")).toBe(FRENTES.joias);
    expect(tituloDaFrente("joias")).toBe("Sua Aura já abre como loja de joias e semijoias.");
  });
  it("liga só a ficha da peça: nada do que é da perfumaria", () => {
    expect(fichaDaPecaLigada("joias")).toBe(true);
    expect(fichaDaPecaLigada("perfumaria")).toBe(false);
    expect(lerKitsEnabled({}, "joias")).toBe(false);
    expect(loteValidadeLigado({}, "joias")).toBe(false);
    expect(mapaOlfativoLigado("joias")).toBe(false);
  });
});

describe("joiaApi.gravarFicha", () => {
  beforeEach(() => mockRequest.mockReset().mockResolvedValue({ ficha: null }));
  it("ficha toda em branco: o PUT leva exatamente { limpar: true } (o servidor responde 400 a corpo em branco sem limpar)", async () => {
    await joiaApi.gravarFicha("empresa-1", "p-7", { ...FICHA_DA_PECA_VAZIA, banho: "  ", pedra: "" });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    const [url, opcoes] = mockRequest.mock.calls[0];
    expect(url).toBe("/companies/empresa-1/joia/produtos/p-7");
    expect(opcoes.method).toBe("PUT");
    expect(opcoes.body).toStrictEqual({ limpar: true });
  });
  it("com algum campo: a ficha inteira, sem limpar", async () => {
    await joiaApi.gravarFicha("empresa-1", "p-7", { ...FICHA_DA_PECA_VAZIA, eixo: "aro" });
    const corpo = mockRequest.mock.calls[0][1].body;
    expect(corpo.limpar).toBeUndefined();
    expect(corpo.grade_eixo).toBe("aro");
  });
});
