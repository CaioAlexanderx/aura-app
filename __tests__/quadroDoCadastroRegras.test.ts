// ============================================================
// Cadastro de um produto · quadro de cores e tamanhos: as regras (28/12/2026)
// ============================================================
import {
  MAX_CORES, MAX_TAMANHOS, aplicarNoQuadro, chavesVivas, comOsNomesDeAgora, corGravada, emOrdem, hexParaCor, modeloDoCadastro, mudancasVivas,
  passosDeRenome, usaQuadro, type AcaoDoQuadro, type Contexto, type EstadoDoQuadro,
} from "@/components/screens/estoque/item-form/quadroRegras";
import { PERFIL_JOIAS, PERFIL_MATCON, PERFIL_MECANICA, PERFIL_PADRAO, PERFIL_PERFUMARIA } from "@/components/screens/estoque/item-form/perfis";
import { GRADES_PRONTAS, TQ } from "@/components/screens/estoque/item-form/textosDoQuadro";

const ROSA = "#F472B6";
const nada: EstadoDoQuadro = {
  cores: [], tamanhos: [], celulas: {}, porLoja: {}, barras: {}, precos: {}, custos: {}, minimos: {}, naoVende: {}, testers: [], mudancas: [],
  sujos: { precos: false, custos: false, minimos: false, naoVende: false },
};
const novo: Contexto = { doServidor: [] };
const m = "cadastro";
function fazer(e: EstadoDoQuadro, acoes: AcaoDoQuadro[], ctx: Contexto = novo) {
  return acoes.reduce((x, a) => aplicarNoQuadro(x, a, ctx).estado, e);
}
/** Produto gravado: Rosa em P, M e G. */
const gravado: EstadoDoQuadro = {
  ...nada, cores: [{ hex: ROSA, name: "Rosa" }], tamanhos: ["P", "M", "G"],
  celulas: { [ROSA + "|P"]: "2", [ROSA + "|M"]: "3", [ROSA + "|G"]: "4" },
  barras: { [ROSA + "|P"]: "7890000000017" }, precos: { [ROSA + "|G"]: "59,90" },
};
const doGravado: Contexto = { doServidor: [ROSA + "|P", ROSA + "|M", ROSA + "|G"] };

describe("grade pronta, tamanhos e cores", () => {
  it("a grade pronta só acrescenta os tamanhos que faltam, na ordem da criança", () => {
    const bebe = GRADES_PRONTAS[0].tamanhos.join(", ");
    const e = fazer({ ...nada, tamanhos: ["M"] }, [{ tipo: "acrescentarTamanho", modeloId: m, tamanho: bebe }, { tipo: "acrescentarTamanho", modeloId: m, tamanho: "1, 2" }]);
    expect(e.tamanhos).toEqual(["RN", "P", "M", "G", "GG", "1", "2"]);
  });
  it("tamanho que já existe avisa, também escrito de outro jeito", () => {
    const r = aplicarNoQuadro({ ...nada, tamanhos: ["4"] }, { tipo: "acrescentarTamanho", modeloId: m, tamanho: "04" }, novo);
    expect(r.aviso).toBe(TQ.jaTem("04"));
    expect(r.estado.tamanhos).toEqual(["4"]);
  });
  it("30 cores e 30 tamanhos: o próximo não entra e a tela diz por quê", () => {
    const muitos = Array.from({ length: MAX_TAMANHOS }, (_, i) => String(i + 1));
    expect(aplicarNoQuadro({ ...nada, tamanhos: muitos }, { tipo: "acrescentarTamanho", modeloId: m, tamanho: "50" }, novo).aviso).toBe(TQ.limiteDeTamanhos(30));
    const cores = Array.from({ length: MAX_CORES }, (_, i) => ({ hex: "#0000" + (16 + i).toString(16).toUpperCase(), name: "Cor " + i }));
    const r = aplicarNoQuadro({ ...nada, cores }, { tipo: "acrescentarCor", modeloId: m, nome: "Preto" }, novo);
    expect([r.aviso, r.estado.cores.length]).toEqual([TQ.limiteDeCores(30), 30]);
  });
  it("a cor nova pega o tom da paleta; nome desconhecido ganha um tom fixo e avisa", () => {
    const a = aplicarNoQuadro(nada, { tipo: "acrescentarCor", modeloId: m, nome: "preto" }, novo);
    expect(a.estado.cores[0]).toMatchObject({ name: "Preto", nomeConfirmado: true });
    expect(a.aviso).toBeUndefined();
    const b = aplicarNoQuadro(a.estado, { tipo: "acrescentarCor", modeloId: m, nome: "Floral 3307" }, novo);
    expect(b.aviso).toBe(TQ.semTom("Floral 3307"));
    expect(b.estado.cores[1].hex).toMatch(/^#[0-9A-F]{6}$/);
  });
  it("duas cores nunca dividem o mesmo tom", () => {
    const { hex } = hexParaCor("Preto", []);
    expect(hexParaCor("Preto", [hex]).hex).not.toBe(hex);
  });
  it("a primeira cor fica com as quantidades que os tamanhos já tinham", () => {
    const e = fazer({ ...nada, tamanhos: ["P"], celulas: { "|P": "5" } }, [{ tipo: "acrescentarCor", modeloId: m, nome: "Preto" }]);
    expect(e.celulas).toEqual({ [e.cores[0].hex + "|P"]: "5" });
  });
  it("cor nova herda o outro preço do tamanho", () => {
    const e = fazer(gravado, [{ tipo: "acrescentarCor", modeloId: m, nome: "Preto" }], doGravado);
    expect(e.precos[e.cores[1].hex + "|G"]).toBe("59,90");
    expect(e.sujos.precos).toBe(true);
  });
});

describe("mudar o nome não cria outra variação", () => {
  it("cor gravada: só o nome muda, o tom (a identidade) fica", () => {
    const r = aplicarNoQuadro(gravado, { tipo: "mudarCor", modeloId: m, corId: ROSA, nome: "Rosa bebê" }, doGravado);
    expect(r.estado.cores).toEqual([{ hex: ROSA, name: "Rosa bebê", nomeConfirmado: true }]);
    expect(r.estado.celulas).toBe(gravado.celulas);
    expect(aplicarNoQuadro(gravado, { tipo: "escolherBolinha", hex: ROSA, para: "#000000" }, doGravado).estado).toBe(gravado);
  });
  it("cor nova: o tom acompanha o nome, e a foto que espera vai junto", () => {
    const a = fazer({ ...nada, tamanhos: ["P"] }, [{ tipo: "acrescentarCor", modeloId: m, nome: "Preto" }, { tipo: "mudarBarras", modeloId: m, corId: "", tamanho: "P", barras: null }]);
    const de = a.cores[0].hex;
    const r = aplicarNoQuadro({ ...a, celulas: { [de + "|P"]: "7" } }, { tipo: "mudarCor", modeloId: m, corId: de, nome: "Branco" }, novo);
    const para = r.estado.cores[0].hex;
    expect(para).not.toBe(de);
    expect(r.estado.celulas).toEqual({ [para + "|P"]: "7" });
    expect(r.hexTrocado).toEqual({ de, para });
  });
  it("depois de escolher a bolinha, o nome não troca mais o tom", () => {
    const a = fazer(nada, [{ tipo: "acrescentarCor", modeloId: m, nome: "Preto" }]);
    const b = fazer(a, [{ tipo: "escolherBolinha", hex: a.cores[0].hex, para: "#123456" }, { tipo: "mudarCor", modeloId: m, corId: "#123456", nome: "Noite" }]);
    expect(b.cores[0]).toMatchObject({ hex: "#123456", name: "Noite" });
  });
  it("tamanho gravado: tudo da casa muda de chave e o Salvar sabe qual linha era", () => {
    const e = fazer(gravado, [{ tipo: "mudarTamanho", modeloId: m, tamanho: "G", para: "GG" }, { tipo: "mudarTamanho", modeloId: m, tamanho: "P", para: "PP" }], doGravado);
    expect(e.tamanhos).toEqual(["PP", "M", "GG"]);
    expect(e.celulas).toEqual({ [ROSA + "|PP"]: "2", [ROSA + "|M"]: "3", [ROSA + "|GG"]: "4" });
    expect(e.barras).toEqual({ [ROSA + "|PP"]: "7890000000017" });
    expect(e.precos).toEqual({ [ROSA + "|GG"]: "59,90" });
    expect(e.mudancas).toEqual([{ de: ROSA + "|G", para: ROSA + "|GG" }, { de: ROSA + "|P", para: ROSA + "|PP" }]);
    // Mudou de ideia: volta ao que era, nada a renomear.
    const volta = fazer(e, [{ tipo: "mudarTamanho", modeloId: m, tamanho: "PP", para: "P" }, { tipo: "mudarTamanho", modeloId: m, tamanho: "GG", para: "G" }], doGravado);
    expect(volta.mudancas).toEqual([]);
  });
  it("um nome depois do outro (M→G2, P→M) sai na ordem que o servidor aceita", () => {
    const e = fazer(gravado, [{ tipo: "mudarTamanho", modeloId: m, tamanho: "M", para: "XG" }, { tipo: "mudarTamanho", modeloId: m, tamanho: "P", para: "M" }], doGravado);
    expect(e.celulas[ROSA + "|M"]).toBe("2");
    expect(emOrdem([{ de: "|P", para: "|M" }, { de: "|M", para: "|XG" }])).toEqual([{ de: "|M", para: "|XG" }, { de: "|P", para: "|M" }]);
    expect(emOrdem([{ de: "|P", para: "|M" }, { de: "|M", para: "|P" }])).toBeNull();
  });
  it("não junta dois tamanhos em silêncio, nem toma o nome de um que acabou de sair", () => {
    expect(aplicarNoQuadro(gravado, { tipo: "mudarTamanho", modeloId: m, tamanho: "P", para: "m" }, doGravado)).toEqual({ estado: gravado, aviso: TQ.jaTem("m") });
    const semM = fazer(gravado, [{ tipo: "tirarTamanho", tamanho: "M" }], doGravado);
    expect(aplicarNoQuadro(semM, { tipo: "mudarTamanho", modeloId: m, tamanho: "P", para: "M" }, doGravado)).toEqual({ estado: semM, aviso: TQ.salveAntes("M") });
  });
  it("cor dada a um produto que só tinha tamanhos continua nas mesmas linhas", () => {
    const ctx = { doServidor: ["|P", "|M"] };
    const e = fazer({ ...nada, tamanhos: ["P", "M"], celulas: { "|P": "1", "|M": "2" } }, [{ tipo: "acrescentarCor", modeloId: m, nome: "Preto" }], ctx);
    const hex = e.cores[0].hex;
    expect(e.mudancas).toEqual([{ de: "|P", para: hex + "|P" }, { de: "|M", para: hex + "|M" }]);
    expect(corGravada(hex, ctx, e.mudancas)).toBe(false);
    // Tirou a cor: as linhas voltam a ser as sem cor.
    expect(fazer(e, [{ tipo: "tirarCor", hex }], ctx).mudancas).toEqual([]);
  });
});

describe("o que vai para o servidor", () => {
  const variantes = [
    { id: "v-p", is_active: true, attributes: [{ attribute: "Cor", value: ROSA }, { attribute: "Tamanho", value: "P" }] },
    { id: "v-m", is_active: true, attributes: [{ attribute: "Cor", value: ROSA.toLowerCase() }, { attribute: "tamanho", value: "M" }] },
    { id: "v-velha", is_active: false, attributes: [{ attribute: "Cor", value: ROSA }, { attribute: "Tamanho", value: "P" }] },
  ];
  it("renomeia a linha ativa, com o nome de atributo que ela já usa", () => {
    expect(passosDeRenome(variantes, [{ de: ROSA + "|P", para: ROSA + "|PP" }, { de: ROSA + "|M", para: ROSA + "|MM" }])).toEqual([
      { id: "v-p", attributes: [{ attribute: "Tamanho", value: "PP" }] },
      { id: "v-m", attributes: [{ attribute: "tamanho", value: "MM" }] },
    ]);
  });
  it("tentar de novo não renomeia duas vezes", () => {
    const jaFoi = [{ id: "v-p", attributes: [{ attribute: "Cor", value: ROSA }, { attribute: "Tamanho", value: "PP" }] }];
    expect(passosDeRenome(jaFoi, [{ de: ROSA + "|P", para: ROSA + "|PP" }])).toEqual([]);
  });
  it("a matriz do servidor se lê com os nomes de agora; o que saiu não renomeia", () => {
    const mud = [{ de: ROSA + "|P", para: ROSA + "|PP" }];
    expect(comOsNomesDeAgora({ [ROSA.toLowerCase() + "|P"]: 2, [ROSA + "|M"]: 3 }, mud)).toEqual({ [ROSA + "|PP"]: 2, [ROSA + "|M"]: 3 });
    expect(mudancasVivas(mud, [ROSA + "|M"])).toEqual([]);
  });
  it("preço e custo por tamanho valem em todas as cores; o custo igual ao do produto não é outro custo", () => {
    const duas = { ...gravado, precos: {}, cores: [...gravado.cores, { hex: "#000000", name: "Preto" }] };
    const e = fazer(duas, [{ tipo: "mudarPrecoDosTamanhos", modeloId: m, tamanhos: ["G"], preco: 69.9 }, { tipo: "mudarCusto", modeloId: m, tamanho: "P", custo: 12.5 }], { ...doGravado, custoDoProduto: 20 });
    expect(e.precos).toEqual({ [ROSA + "|G"]: "69,90", "#000000|G": "69,90" });
    expect(e.custos).toEqual({ [ROSA + "|P"]: "12,50", "#000000|P": "12,50" });
    expect(e.sujos).toMatchObject({ precos: true, custos: true, minimos: false });
    expect(fazer(e, [{ tipo: "mudarCusto", modeloId: m, tamanho: "P", custo: 20 }], { ...doGravado, custoDoProduto: 20 }).custos).toEqual({});
  });
  it("a quantidade de outra loja não mexe na da loja ativa", () => {
    const r = aplicarNoQuadro(gravado, { tipo: "mudarQuantidade", modeloId: m, corId: ROSA, tamanho: "P", quantidade: 9 }, { ...novo, outraLoja: "loja-2" });
    expect(r.estado.celulas).toBe(gravado.celulas);
    expect(r.estado.porLoja).toEqual({ "loja-2": { [ROSA + "|P"]: "9" } });
  });
  it("quantidade quebrada: fica a parte inteira e a tela diz", () => {
    const r = aplicarNoQuadro(gravado, { tipo: "mudarQuantidade", modeloId: m, corId: ROSA, tamanho: "P", quantidade: 1.5 }, doGravado);
    expect([r.estado.celulas[ROSA + "|P"], r.aviso]).toEqual(["1", TQ.soInteiras]);
  });
});

describe("o modelo que a grade desenha", () => {
  it("mostra a mesma quantidade que o Salvar manda e o custo do produto quando o tamanho não tem outro", () => {
    const x = modeloDoCadastro(gravado, { nome: "Vestido", preco: 50, custo: 20, ncm: "61112000", minimo: "2", matriz: { [ROSA + "|P"]: 2, [ROSA + "|M"]: 3, [ROSA + "|G"]: 4 } });
    expect(x.celulas.map((c) => [c.tamanho, c.quantidade, c.custo, c.preco])).toEqual([["P", 2, 20, null], ["M", 3, 20, null], ["G", 4, 20, 59.9]]);
    expect(x).toMatchObject({ tipo: "novo", minimo: 2, preco: 50 });
    expect(chavesVivas(nada)).toEqual([]);
  });
});

describe("só a loja comum recebe o quadro", () => {
  const base = { perfil: PERFIL_PADRAO, pdvSettings: {}, company: {}, isProduto: true, ehKit: false };
  it("produto da loja comum: sim", () => {
    expect(usaQuadro(base)).toBe(true);
    expect(usaQuadro({ ...base, pdvSettings: null, company: null })).toBe(true);
  });
  it.each([
    ["serviço", { isProduto: false }], ["kit", { ehKit: true }],
    ["material de construção", { perfil: PERFIL_MATCON }], ["joias", { perfil: PERFIL_JOIAS }], ["perfumaria", { perfil: PERFIL_PERFUMARIA }], ["mecânica", { perfil: PERFIL_MECANICA }],
    ["ótica", { pdvSettings: { otica_enabled: true } }], ["Studio", { pdvSettings: { studio_enabled: true } }], ["food", { company: { vertical_active: "food" } }],
  ])("%s: não", (_n, muda) => {
    expect(usaQuadro({ ...base, ...(muda as any) })).toBe(false);
  });
});
