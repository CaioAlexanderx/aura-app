// ============================================================
// Perfumaria, fase 0 (17/12/2026) — frente, perfil da ficha, rótulo da
// apresentação, margem e a grade de apresentação no Estoque.
// Mockup perfumaria.html, tela 1. Outras frentes: nada muda.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text, TextInput } from "react-native";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

import { FRENTES, SEGMENTOS, SEGMENT_LABEL, frenteDe, tituloDaFrente } from "@/constants/primeirosPassos";
import { opcoesDeFrente } from "@/utils/checkinRegras";
import {
  PERFIL_PADRAO, PERFIL_MATCON, PERFIL_PERFUMARIA, perfilDoCadastro,
} from "@/components/screens/estoque/item-form/perfis";
import {
  CONCENTRACOES, EXEMPLO_DO_ML, rotuloDaApresentacao, mlDoTexto, margemDaApresentacao, fmtMargem,
  mapasDaApresentacao, apresentacoesDoServidor, mascaraDaApresentacao, valorParaGravar,
} from "@/components/screens/estoque/item-form/apresentacao";
import { normalizarMapaDaGrade, resumoDoItem } from "@/components/screens/estoque/item-form/types";
import { SecaoEstoque } from "@/components/screens/estoque/item-form/SecaoEstoque";
import { GradeDeApresentacao } from "@/components/screens/estoque/item-form/GradeDeApresentacao";

describe("frente Perfumaria", () => {
  it("tem rótulo, entra antes de Adega e Outro e aparece em qualquer plano", () => {
    expect(SEGMENT_LABEL.perfumaria).toBe("Perfumaria");
    expect(SEGMENTOS).toContain("perfumaria");
    expect(SEGMENTOS.indexOf("perfumaria")).toBeLessThan(SEGMENTOS.indexOf("outro"));
    expect(opcoesDeFrente("essencial")).toContain("perfumaria");
    expect(opcoesDeFrente("negocio")).toContain("perfumaria");
  });

  it("mesmos primeiros passos do varejo, sem módulo próprio", () => {
    expect(FRENTES.perfumaria.passos).toBe(FRENTES.varejo.passos);
    expect(frenteDe("perfumaria")).toBe(FRENTES.perfumaria);
    expect(tituloDaFrente("perfumaria")).toBe("Sua Aura já abre como perfumaria.");
  });

  it("as frentes que já existiam continuam iguais", () => {
    // 18/12/2026: "joias" (Joias fase 0) também entrou depois.
    // 19/12/2026: "mecanica" (Mecânica fase 1) também.
    expect(SEGMENTOS.filter((s) => s !== "perfumaria" && s !== "joias" && s !== "mecanica")).toEqual(["varejo", "matcon", "otica", "assistencia", "studio", "adega", "outro"]);
    expect(SEGMENTOS.indexOf("adega")).toBe(SEGMENTOS.indexOf("outro") - 1);
  });
});

describe("perfilDoCadastro — perfumaria", () => {
  it("frente perfumaria sem Matcon usa o perfil perfumaria", () => {
    expect(perfilDoCadastro({}, "perfumaria")).toBe(PERFIL_PERFUMARIA);
    expect(perfilDoCadastro(null, "perfumaria")).toBe(PERFIL_PERFUMARIA);
  });

  it("Matcon ligado continua vencendo", () => {
    expect(perfilDoCadastro({ matcon_enabled: true }, "perfumaria")).toBe(PERFIL_MATCON);
  });

  it("outras frentes e sem frente: o mesmo PERFIL_PADRAO de sempre", () => {
    ["varejo", "adega", "otica", "outro", null, undefined, ""].forEach((seg) => {
      expect(perfilDoCadastro({}, seg as any)).toBe(PERFIL_PADRAO);
    });
    expect(perfilDoCadastro({})).toBe(PERFIL_PADRAO);
    expect(PERFIL_PADRAO.estoque.apresentacoes).toBe(false);
    expect(PERFIL_MATCON.estoque.apresentacoes).toBe(false);
  });

  it("mostra a Marca e chama o eixo de Apresentação", () => {
    expect(PERFIL_PERFUMARIA.descricao.ficha[0]).toEqual(expect.objectContaining({ campo: "brand", rotulo: "Marca" }));
    expect(PERFIL_PERFUMARIA.descricao.subRotulos).toBe(true);
    expect(PERFIL_PERFUMARIA.vendoPorNoPreco).toBe(false);
    expect(PERFIL_PERFUMARIA.estoque.apresentacoes).toBe(true);
    // A outra opção (revisão da Nina): Cor e tamanho, com os textos de sempre.
    expect(PERFIL_PERFUMARIA.estoque.rotuloDaGrade).toBe("Cor e tamanho");
    expect(PERFIL_PERFUMARIA.estoque.rotuloDosTamanhos).toBe(PERFIL_PADRAO.estoque.rotuloDosTamanhos);
    expect(PERFIL_PERFUMARIA.estoque.botaoDeTamanho).toBe(PERFIL_PADRAO.estoque.botaoDeTamanho);
  });
});

describe("rótulo da apresentação", () => {
  it("as concentrações da lista", () => {
    expect(CONCENTRACOES).toEqual(["Eau de Cologne", "Eau de Toilette", "Eau de Parfum", "Parfum", "Extrait", "Body splash", "Outro"]);
  });

  it("concentração · tamanho em ml, como no mockup", () => {
    expect(rotuloDaApresentacao({ concentracao: "Eau de Parfum", ml: "100" })).toBe("Eau de Parfum · 100 ml");
    expect(rotuloDaApresentacao({ concentracao: "Eau de Toilette", ml: "50 ml" })).toBe("Eau de Toilette · 50 ml");
    expect(rotuloDaApresentacao({ concentracao: "Body splash", ml: "7,5" })).toBe("Body splash · 7,5 ml");
    expect(rotuloDaApresentacao({ concentracao: "Parfum", ml: "075" })).toBe("Parfum · 75 ml");
  });

  it("tester: \"Tester · Eau de Parfum 100 ml\"", () => {
    expect(rotuloDaApresentacao({ concentracao: "Eau de Parfum", ml: "100", tester: true })).toBe("Tester · Eau de Parfum 100 ml");
  });

  it("Outro usa o nome escrito; sem nome, só o tamanho", () => {
    expect(rotuloDaApresentacao({ concentracao: "Outro", ml: "200", outro: " Hair  mist " })).toBe("Hair mist · 200 ml");
    expect(rotuloDaApresentacao({ concentracao: "Outro", ml: "200", outro: "" })).toBe("200 ml");
  });

  it("sem tamanho válido não cria nada", () => {
    expect(rotuloDaApresentacao({ concentracao: "Parfum", ml: "" })).toBeNull();
    expect(rotuloDaApresentacao({ concentracao: "Parfum", ml: "0" })).toBeNull();
    expect(rotuloDaApresentacao({ concentracao: "Parfum", ml: "abc" })).toBeNull();
    expect(mlDoTexto("100,0")).toBe("100");
  });
});

describe("margem da apresentação", () => {
  const prod = { precoDoProduto: 300, custoDoProduto: 150 };
  it("(preço − custo) / preço, com os valores da apresentação", () => {
    expect(margemDaApresentacao({ preco: 749, custo: 420, ...prod })).toBe(43.9);
    expect(fmtMargem(margemDaApresentacao({ preco: 329, custo: 180, ...prod }))).toBe("45,3%");
  });
  it("sem custo na apresentação usa o do produto; sem preço, o do produto", () => {
    expect(margemDaApresentacao({ preco: 300, custo: null, ...prod })).toBe(50);
    expect(margemDaApresentacao({ preco: null, custo: 240, ...prod })).toBe(20);
  });
  it("sem custo nenhum ou sem preço nenhum: sem margem", () => {
    expect(margemDaApresentacao({ preco: 300, custo: null, precoDoProduto: 0, custoDoProduto: 0 })).toBeNull();
    expect(margemDaApresentacao({ preco: null, custo: 100, precoDoProduto: 0, custoDoProduto: 0 })).toBeNull();
    expect(fmtMargem(null)).toBe("—");
  });
});

describe("mapas do PUT e leitura do GET", () => {
  it("vazio vai null (usa o do produto); nunca inventa preço", () => {
    const m = mapasDaApresentacao(
      ["|EDP 100", "|EDP 50"],
      { "|EDP 100": "749,00" },
      { "|EDP 50": "230,00" },
      { "|EDP 100": true },
    );
    expect(m).toEqual({
      prices: { "|EDP 100": 749, "|EDP 50": null },
      costs: { "|EDP 100": null, "|EDP 50": 230 },
      nao_vende: { "|EDP 100": true, "|EDP 50": false },
    });
  });
  it("custo oculto não manda costs", () => {
    const m = mapasDaApresentacao(["|A"], {}, { "|A": "10,00" }, {}, { semCusto: true });
    expect(m).toEqual({ prices: { "|A": null }, nao_vende: { "|A": false } });
  });
  it("apagar o campo deixa vazio (não volta 0,00)", () => {
    expect(mascaraDaApresentacao("")).toBe("");
    expect(mascaraDaApresentacao("0,0")).toBe("");
    expect(mascaraDaApresentacao("32900")).toBe("329,00");
    expect(valorParaGravar("")).toBeNull();
  });
  it("lê prices, costs e nao_vende do GET; backend antigo sem os mapas = vazio", () => {
    const r = apresentacoesDoServidor(
      { prices: { "|A": 749, "|B": null }, costs: { "|A": 420 }, nao_vende: { "|A": false, "|B": true } },
      normalizarMapaDaGrade,
    );
    expect(r).toEqual({ precos: { "|A": "749,00" }, custos: { "|A": "420,00" }, naoVende: { "|B": true } });
    expect(apresentacoesDoServidor({}, normalizarMapaDaGrade)).toEqual({ precos: {}, custos: {}, naoVende: {} });
  });
  it("mapas esparsos do GET: chave ausente é vazio / false, e o PUT a manda como null / false", () => {
    const r = apresentacoesDoServidor({ prices: { "|A": 10 }, costs: {}, nao_vende: { "|B": true } }, normalizarMapaDaGrade);
    expect(r.precos["|B"]).toBeUndefined();
    expect(r.naoVende["|A"]).toBeUndefined();
    const m = mapasDaApresentacao(["|A", "|B"], r.precos, r.custos, r.naoVende);
    expect(m.prices).toEqual({ "|A": 10, "|B": null });
    expect(m.costs).toEqual({ "|A": null, "|B": null });
    expect(m.nao_vende).toEqual({ "|A": false, "|B": true });
  });
  it("o rodapé diz \"3 apresentações\" só na perfumaria", () => {
    const base = { nome: "Noite", preco: 10, isProduto: true, stockMode: "variants" as const, cores: [], tamanhos: ["a", "b", "c"], minutos: null };
    expect(resumoDoItem({ ...base, apresentacoes: true })).toBe("Noite · R$ 10,00 · 3 apresentações");
    expect(resumoDoItem(base)).toBe("Noite · R$ 10,00 · 0 cores · 3 tam.");
  });
});

// ── render ───────────────────────────────────────────────────
function textoDe(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" | ");
}
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
}

function apresentacao(extra: Record<string, any> = {}) {
  return {
    precos: {}, custos: {}, naoVende: {},
    precoDoProduto: 300, custoDoProduto: 150, semCusto: false,
    onPreco: jest.fn(), onCusto: jest.fn(), onNaoVende: jest.fn(),
    ativa: true, onModo: jest.fn(),
    ...extra,
  };
}

function montarSecao(extra: Record<string, any> = {}) {
  const noop = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SecaoEstoque
        narrow={false}
        modoEdicao={false}
        unidade="un" onUnidade={noop}
        stockMode="variants" onStockMode={noop}
        estoque="" onEstoque={noop}
        minimo="" onMinimo={noop}
        cores={[]} onCores={noop}
        tamanhos={[]} onTamanhos={noop}
        celulas={{}} onCelula={noop}
        barras={{}} onBarra={noop}
        onSubmit={noop}
        {...extra}
      />
    );
  });
  return tree;
}

describe("SecaoEstoque — grade de apresentação", () => {
  it("perfumaria: tabela com Apresentação, Estoque, Custo, Preço, Margem e Não vende", () => {
    const tree = montarSecao({
      perfil: PERFIL_PERFUMARIA,
      tamanhos: ["Eau de Parfum · 100 ml", "Tester · Eau de Parfum 100 ml"],
      celulas: { "|Eau de Parfum · 100 ml": "1" },
      apresentacao: apresentacao({
        precos: { "|Eau de Parfum · 100 ml": "749,00" },
        custos: { "|Eau de Parfum · 100 ml": "420,00" },
        naoVende: { "|Tester · Eau de Parfum 100 ml": true },
      }),
    });
    const grade = porId(tree, "grade-apresentacao")[0];
    expect(grade).toBeTruthy();
    const t = textoDe(grade);
    ["Apresentação", "Estoque", "Custo", "Preço", "Margem", "Não vende"].forEach((c) => expect(t).toContain(c));
    expect(textoDe(porId(tree, "margem-Eau de Parfum · 100 ml")[0])).toBe("43,9%");
    // Tester não tem margem.
    expect(textoDe(porId(tree, "margem-Tester · Eau de Parfum 100 ml")[0])).toBe("—");
    expect(porId(tree, "nao-vende-Tester · Eau de Parfum 100 ml")[0].props.accessibilityState).toEqual({ checked: true });
    // Sem cores nem a grade de um eixo de hoje.
    expect(textoDe(tree.root)).not.toContain("Cores");
    expect(textoDe(tree.root)).toContain("Apresentação");
    expect(textoDe(tree.root)).toContain("Cor e tamanho");
    expect(textoDe(tree.root)).toContain("Preço vazio usa o preço do produto.");
  });

  it("qa-pf-06: os códigos de barras já vêm abertos na apresentação; dá para fechar; na cor e tamanho seguem fechados", () => {
    const codigos = (t: any) => t.root.findAll((n: any) => n.type === TextInput && /^Código de barras de /.test(String(n.props.accessibilityLabel))).length;
    const perfumaria = PERFIL_PERFUMARIA;
    const tree = montarSecao({ perfil: perfumaria, tamanhos: ["Parfum · 75 ml", "Parfum · 50 ml"], apresentacao: apresentacao() });
    expect(codigos(tree)).toBe(2);
    const cab = tree.root.findAll((n: any) => n.type === Pressable && /^Códigos de barras, /.test(String(n.props.accessibilityLabel)))[0];
    act(() => { cab.props.onPress(); });
    expect(codigos(tree)).toBe(0);
    const comCor = montarSecao({ perfil: perfumaria, tamanhos: ["P", "M"], cores: [{ hex: "#ffffff", name: "Branco" }], apresentacao: apresentacao() });
    expect(codigos(comCor)).toBe(0);
  });

  it("preço vazio não é preenchido: o campo fica vazio e o placeholder mostra o do produto", () => {
    const tree = montarSecao({
      perfil: PERFIL_PERFUMARIA,
      tamanhos: ["Parfum · 75 ml"],
      apresentacao: apresentacao(),
    });
    const preco = tree.root.findAll((n: any) => n.type === TextInput && n.props.accessibilityLabel === "Preço de Parfum · 75 ml")[0];
    expect(preco.props.value).toBe("");
    expect(preco.props.placeholder).toBe("300,00");
    // custo do produto 150 e preço do produto 300: 50%.
    expect(textoDe(porId(tree, "margem-Parfum · 75 ml")[0])).toBe("50,0%");
  });

  it("custo oculto: sem as colunas Custo e Margem", () => {
    const tree = montarSecao({
      perfil: PERFIL_PERFUMARIA,
      tamanhos: ["Parfum · 75 ml"],
      apresentacao: apresentacao({ semCusto: true }),
    });
    const t = textoDe(porId(tree, "grade-apresentacao")[0]);
    expect(t).not.toContain("Custo");
    expect(t).not.toContain("Margem");
  });

  it("perfumaria: escolher Cor e tamanho dá a grade de sempre, com P/M/G", () => {
    const onModo = jest.fn();
    const onTamanhos = jest.fn();
    const tree = montarSecao({
      perfil: PERFIL_PERFUMARIA,
      onTamanhos,
      apresentacao: apresentacao({ ativa: false, onModo }),
    });
    expect(porId(tree, "grade-apresentacao")).toHaveLength(0);
    const t = textoDe(tree.root);
    expect(t).toContain("Cores");
    expect(t).toContain("Tamanhos");
    expect(t).toContain("Preço é o mesmo para todas.");
    // O atalho P M G GG da grade de sempre.
    const atalho = tree.root.findAll((n: any) => n.type === Pressable && n.props.accessibilityLabel === "Adicionar P, M, G e GG")[0];
    act(() => { atalho.props.onPress(); });
    expect(onTamanhos).toHaveBeenCalledWith(["P", "M", "G", "GG"]);
    // Os rádios trocam o modo.
    const radio = (titulo: string) => tree.root.findAll((n: any) => n.type === Pressable && textoDe(n) === titulo)[0];
    act(() => { radio("Apresentação").props.onPress(); });
    expect(onModo).toHaveBeenLastCalledWith(true);
    act(() => { radio("Cor e tamanho").props.onPress(); });
    expect(onModo).toHaveBeenLastCalledWith(false);
  });

  it("tester na grade de cor e tamanho: o controle aparece só para a variante marcada e desmarca", () => {
    const onNaoVende = jest.fn();
    const tree = montarSecao({
      cores: [{ hex: "#EF4444", name: "Vermelho" }],
      tamanhos: ["P", "M"],
      testers: { marcadas: ["#EF4444|P"], naoVende: { "#EF4444|P": true }, onNaoVende },
    });
    const bloco = porId(tree, "grade-testers")[0];
    expect(textoDe(bloco)).toContain("Vermelho · P");
    expect(textoDe(bloco)).not.toContain("Vermelho · M");
    const marca = porId(tree, "tester-nao-vende-#EF4444|P")[0];
    expect(marca.props.accessibilityState).toEqual({ checked: true });
    act(() => { marca.props.onPress(); });
    expect(onNaoVende).toHaveBeenCalledWith("#EF4444|P", false);
  });

  it("sem tester marcado, o controle não aparece", () => {
    const tree = montarSecao({ cores: [{ hex: "#EF4444", name: "Vermelho" }], tamanhos: ["P"], testers: null });
    expect(porId(tree, "grade-testers")).toHaveLength(0);
  });

  it("perfil padrão: a seção de hoje, sem grade de apresentação", () => {
    const tree = montarSecao({ tamanhos: ["P", "M"] });
    expect(porId(tree, "grade-apresentacao")).toHaveLength(0);
    expect(textoDe(tree.root)).toContain("Por cor e tamanho");
    expect(textoDe(tree.root)).not.toContain("Apresentação");
    expect(textoDe(tree.root)).toContain("Cores");
    expect(textoDe(tree.root)).toContain("Preço é o mesmo para todas.");
  });

  it("perfumaria com cor já gravada segue na grade de hoje (não esconde nada)", () => {
    const tree = montarSecao({
      perfil: PERFIL_PERFUMARIA,
      cores: [{ hex: "#EF4444", name: "Vermelho" }],
      tamanhos: ["100 ml"],
      apresentacao: apresentacao(),
    });
    expect(porId(tree, "grade-apresentacao")).toHaveLength(0);
    expect(textoDe(tree.root)).toContain("Cores");
  });
});

describe("GradeDeApresentacao — Nova apresentação", () => {
  function montar(extra: Record<string, any> = {}) {
    const props = {
      narrow: false,
      tamanhos: [] as string[],
      onTamanhos: jest.fn(),
      celulas: {},
      onCelula: jest.fn(),
      apresentacao: apresentacao(),
      botao: "Nova apresentação",
      exemploDoMl: "100",
      ...extra,
    };
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<GradeDeApresentacao {...props} />); });
    return { tree, props };
  }
  function tocar(tree: any, rotulo: string) {
    const alvo = tree.root.findAll((n: any) => n.type === Pressable && n.props.accessibilityLabel === rotulo)[0];
    act(() => { alvo.props.onPress(); });
  }
  function digitarMl(tree: any, v: string) {
    const campo = tree.root.findAll((n: any) => n.type === TextInput && n.props.accessibilityLabel === "Tamanho em ml")[0];
    act(() => { campo.props.onChangeText(v); });
  }

  it("escolhe a concentração, digita o ml e o rótulo sai \"Eau de Parfum · 100 ml\"", () => {
    const { tree, props } = montar({ tamanhos: ["Eau de Toilette · 50 ml"] });
    tocar(tree, "Nova apresentação");
    tocar(tree, "Eau de Parfum");
    digitarMl(tree, "100");
    expect(textoDe(porId(tree, "apresentacao-previa")[0])).toBe("Entra como Eau de Parfum · 100 ml");
    tocar(tree, "Adicionar apresentação");
    expect(props.onTamanhos).toHaveBeenCalledWith(["Eau de Parfum · 100 ml", "Eau de Toilette · 50 ml"]);
    expect(props.apresentacao.onNaoVende).not.toHaveBeenCalled();
    // Nunca preenche preço.
    expect(props.apresentacao.onPreco).not.toHaveBeenCalled();
  });

  it("qa-pf-06: o campo de ml diz \"Ex.:\" e, com o + apagado, a tela diz o que falta", () => {
    const { tree } = montar({ exemploDoMl: EXEMPLO_DO_ML });
    tocar(tree, "Nova apresentação");
    const campo = tree.root.findAll((n: any) => n.type === TextInput && n.props.accessibilityLabel === "Tamanho em ml")[0];
    expect(campo.props.placeholder).toBe("Ex.: 100");
    const falta = () => textoDe(porId(tree, "apresentacao-falta")[0]);
    expect(falta()).toBe("Escolha a concentração e digite o tamanho em ml.");
    digitarMl(tree, "100");
    expect(falta()).toBe("Escolha a concentração para adicionar.");
    digitarMl(tree, "");
    tocar(tree, "Eau de Parfum");
    expect(falta()).toBe("Digite o tamanho em ml para adicionar.");
    digitarMl(tree, "100");
    expect(porId(tree, "apresentacao-falta")).toHaveLength(0);
  });

  it("tester entra marcado como Não vende", () => {
    const { tree, props } = montar();
    tocar(tree, "Nova apresentação");
    tocar(tree, "Eau de Parfum");
    digitarMl(tree, "100");
    tocar(tree, "Tester (não vende)");
    tocar(tree, "Adicionar apresentação");
    expect(props.onTamanhos).toHaveBeenCalledWith(["Tester · Eau de Parfum 100 ml"]);
    expect(props.apresentacao.onNaoVende).toHaveBeenCalledWith("|Tester · Eau de Parfum 100 ml", true);
  });

  it("sem concentração ou sem ml, nada é criado; repetida não duplica", () => {
    const { tree, props } = montar({ tamanhos: ["Parfum · 75 ml"] });
    tocar(tree, "Nova apresentação");
    digitarMl(tree, "75");
    tocar(tree, "Adicionar apresentação");
    expect(props.onTamanhos).not.toHaveBeenCalled();
    tocar(tree, "Parfum");
    tocar(tree, "Adicionar apresentação");
    expect(props.onTamanhos).not.toHaveBeenCalled();
  });

  it("marcar e desmarcar Não vende numa apresentação", () => {
    const { tree, props } = montar({ tamanhos: ["Parfum · 75 ml"] });
    act(() => { porId(tree, "nao-vende-Parfum · 75 ml")[0].props.onPress(); });
    expect(props.apresentacao.onNaoVende).toHaveBeenCalledWith("|Parfum · 75 ml", true);
  });
});
