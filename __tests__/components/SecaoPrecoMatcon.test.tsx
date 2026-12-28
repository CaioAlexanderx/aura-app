// ============================================================
// SecaoPreco — "Como você vende" do perfil Matcon (22/09/2026,
// docs/mockups/matcon-cadastro-produto.html, pontos ③ e ④).
//
//   - sem perfil: "Preço" de hoje, sem unidade e sem compra;
//   - perfil Matcon: "Vendo por" (un + matcon_units; o resto em
//     "+ outras") ANTES do preço, preço e custo "por m²", e "Como chega do
//     fornecedor" sempre à vista — inclusive em un/pç (decisão do Caio:
//     caixa com 100 parafusos). Desde 28/12/2026 é a mesma frase da nota
//     (conversao/CompraEVenda);
//   - "Cada caixa tem 2,32 metros quadrados" mostra o preço da caixa.
// ============================================================
import React, { useState } from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

import { SecaoPreco } from "@/components/screens/estoque/item-form/SecaoPreco";
import { PERFIL_MATCON } from "@/components/screens/estoque/item-form/perfis";

function Harness({ matcon, unidadeInicial = "un", nome = "" }: { matcon?: boolean; unidadeInicial?: string; nome?: string }) {
  const [preco, setPreco] = useState("54,90");
  const [custo, setCusto] = useState("31,20");
  const [unidade, setUnidade] = useState(unidadeInicial);
  const [purchaseUnit, setPurchaseUnit] = useState<string | null>(null);
  const [purchaseFactor, setPurchaseFactor] = useState("");
  return (
    <SecaoPreco
      type="product"
      narrow={false}
      preco={preco} onPreco={setPreco}
      custo={custo} onCusto={setCusto}
      duracao="" onDuracao={() => {}}
      onSubmit={() => {}}
      perfil={matcon ? PERFIL_MATCON : undefined}
      unidade={unidade} onUnidade={setUnidade}
      unidadesDaLoja={["m²", "m³", "sc"]}
      purchaseUnit={purchaseUnit} purchaseFactor={purchaseFactor} nome={nome}
      onCompra={(m) => {
        if (m.purchaseUnit !== undefined) setPurchaseUnit(m.purchaseUnit);
        if (m.purchaseFactor !== undefined) setPurchaseFactor(m.purchaseFactor);
        if (m.unidade !== undefined) setUnidade(m.unidade);
      }}
    />
  );
}

function texto(tree: any): string {
  return JSON.stringify(tree.toJSON());
}

function porLabel(tree: any, label: string): any {
  return tree.root.findAllByProps({ accessibilityLabel: label })[0];
}

function textoDoNode(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}

function botao(tree: any, rotulo: string): any {
  return tree.root.findAll((n: any) => n.type === Pressable && textoDoNode(n).indexOf(rotulo) >= 0)[0];
}

describe("SecaoPreco — sem perfil", () => {
  test("'Preço' de hoje: sem 'Vendo por' e sem 'Como chega do fornecedor'", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness />); });
    const t = texto(tree);
    expect(t).toContain("Preço de venda");
    expect(t).toContain("por \",\"un.");
    expect(t).not.toContain("Vendo por");
    expect(t).not.toContain("Como chega do fornecedor");
    expect(t).not.toContain("Compro por");
    tree.unmount();
  });
});

describe("SecaoPreco — perfil Matcon: 'Como você vende'", () => {
  test("'Vendo por' vem antes do preço; un + unidades da loja; resto em '+ outras'", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon />); });
    const t = texto(tree);
    expect(t).toContain("Como você vende");
    expect(t.indexOf("Vendo por")).toBeGreaterThan(-1);
    expect(t.indexOf("Vendo por")).toBeLessThan(t.indexOf("Preço de venda"));
    ["un", "m²", "m³", "sc"].forEach((u) => expect(porLabel(tree, u)).toBeTruthy());
    // kg e rolo não estão na config: só aparecem depois de "+ outras".
    expect(porLabel(tree, "kg")).toBeUndefined();
    act(() => { porLabel(tree, "+ outras").props.onPress(); });
    expect(porLabel(tree, "kg")).toBeTruthy();
    expect(porLabel(tree, "rolo")).toBeTruthy();
    tree.unmount();
  });

  // 23/09/2026 (QA em produção): o chip de "sc" mostrava a sigla crua. O
  // rótulo de acessibilidade (achado por porLabel acima) continua a sigla
  // gravada; o texto visível na tela agora é o nome por extenso.
  test("chip de unidade mostra o nome por extenso; o valor gravado continua a sigla", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon />); });
    const chipSc = porLabel(tree, "sc");
    expect(chipSc).toBeTruthy();
    expect(textoDoNode(chipSc)).toContain("saco");
    expect(textoDoNode(chipSc)).not.toContain("sc");
    tree.unmount();
  });

  test("preço e custo dizem 'por m²' depois de escolher m²", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon />); });
    act(() => { porLabel(tree, "m²").props.onPress(); });
    const t = texto(tree);
    expect(t).toContain("por m²");
    tree.unmount();
  });

  test("'Compro por' também em un (caixa com 100 parafusos)", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon unidadeInicial="un" />); });
    expect(texto(tree)).toContain("Você vende do mesmo jeito que compra.");
    act(() => { botao(tree, "Compro de um jeito e vendo de outro").props.onPress(); });
    expect(texto(tree)).toContain("Diga quanto vem em cada caixa.");
    act(() => { porLabel(tree, "Quanto vem em cada").props.onChangeText("100"); });
    expect(texto(tree)).toContain("Cada caixa entra como 100 un no estoque.");
    expect(texto(tree)).toContain("10 caixas → 1.000 un");
    tree.unmount();
  });

  test("caixa de 2,32 m² calcula o preço da caixa; 'embalagem fechada' limpa", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon unidadeInicial="m²" />); });
    act(() => { botao(tree, "Compro de um jeito e vendo de outro").props.onPress(); });
    act(() => { porLabel(tree, "Quanto vem em cada").props.onChangeText("2,32"); });
    const t = texto(tree);
    expect(t).toMatch(/A caixa sai a R\$\s?72,38 de custo e R\$\s?127,37 na venda\./);
    expect(t).toContain("10 caixas → 23,2 m²");

    act(() => { botao(tree, "Vendo a embalagem fechada, sem conversão").props.onPress(); });
    expect(texto(tree)).toContain("Você vende do mesmo jeito que compra.");
    expect(texto(tree)).toContain("por caixa");
    tree.unmount();
  });

  test("escrever 'rolo' com o número no nome: a Aura pergunta e só converte no Sim", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon nome="Mangueira cristal 1/2 rolo 50 m" />); });
    expect(texto(tree)).not.toContain("Cada rolo tem 50 metros?");
    const campo = porLabel(tree, "Como você compra");
    act(() => { campo.props.onChangeText("rolo"); });
    act(() => { porLabel(tree, "Como você compra").props.onBlur(); });
    expect(texto(tree)).toContain("Cada rolo tem 50 metros?");
    expect(texto(tree)).not.toContain("entra como");
    // No cadastro não há nota nem quantidade: nada de "A nota traz" ou "entram 0 m".
    expect(texto(tree)).toContain("O nome traz");
    expect(texto(tree)).toContain("Sim: 50 metros");
    expect(texto(tree)).not.toContain("A nota traz");
    act(() => { botao(tree, "Sim: ").props.onPress(); });
    expect(texto(tree)).toContain("Cada rolo entra como 50 m no estoque.");
    expect(texto(tree)).toContain("por metro");
    tree.unmount();
  });

  test("abrir a frase com a embalagem no nome já pergunta, sem abrir vazio", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon nome="Mangueira cristal rolo 50m" />); });
    act(() => { botao(tree, "Compro de um jeito e vendo de outro").props.onPress(); });
    expect(texto(tree)).toContain("Cada rolo tem 50 metros?");
    act(() => { botao(tree, "Sim: 50 metros").props.onPress(); });
    expect(texto(tree)).toContain("Cada rolo entra como 50 m no estoque.");
    tree.unmount();
  });

  test("sem embalagem no nome, abrir a frase continua pedindo o número", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon nome="Parafuso sextavado" />); });
    act(() => { botao(tree, "Compro de um jeito e vendo de outro").props.onPress(); });
    expect(texto(tree)).toContain("Diga quanto vem em cada caixa.");
    tree.unmount();
  });

  test("'Cimento 50 kg' em saco não é conversão: pergunta se vende o saco fechado", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon nome="Cimento CP II 50 kg" />); });
    act(() => { porLabel(tree, "Como você compra").props.onChangeText("saco"); });
    act(() => { porLabel(tree, "Como você compra").props.onBlur(); });
    expect(texto(tree)).toContain("Você vende o saco fechado?");
    expect(texto(tree)).toContain("O 50 kg do nome parece ser o peso do saco.");
    act(() => { botao(tree, "Sim: vendo o saco fechado").props.onPress(); });
    expect(texto(tree)).toContain("Você vende do mesmo jeito que compra.");
    expect(texto(tree)).toContain("por saco");
    tree.unmount();
  });

  test("a medida troca no toque e o 'Vendo por' acompanha", () => {
    let tree: any;
    act(() => { tree = renderer.create(<Harness matcon unidadeInicial="m" />); });
    act(() => { botao(tree, "Compro de um jeito e vendo de outro").props.onPress(); });
    expect(texto(tree)).toContain("Diga quanto vem em cada rolo.");
    act(() => { porLabel(tree, "Trocar a medida de venda, hoje metros").props.onPress(); });
    expect(porLabel(tree, "Trocar a medida de venda, hoje unidades")).toBeTruthy();
    expect(texto(tree)).toContain("por unidade");
    tree.unmount();
  });
});
