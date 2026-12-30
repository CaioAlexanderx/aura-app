// ============================================================
// Perfumaria, fase 1 (18/12/2026): lote e validade — as regras puras.
//   - o campo de validade (MM/AAAA vira o último dia do mês; inválida recusa);
//   - o controle (ausente = ligado só na perfumaria; o valor salvo vale mais);
//   - os corpos da entrada levam lote/validade SÓ com o controle ligado, no
//     mesmo nível da quantidade (produto, linha da grade, item do receipt);
//   - o rastro do XML da NF-e (nLote, dVal) preenche lote e validade;
//   - tela Validades (cartões, coluna, ação, baixa) e o Caixa (vencido);
//   - nav, plano e permissão do módulo `validades`.
// ============================================================
import * as fs from "fs";
import * as path from "path";
import {
  validadeDoTexto, loteValidadeLigado, modoVencidoNoCaixa, camposDoLote, mascaraDaValidade, textoDaValidade, diaMesDaValidade, LOTE_VAZIO,
} from "@/utils/loteValidade";
import { corpoDaEntrada } from "@/utils/entradaDeMercadoria";
import { itensDaConferencia, montarCorpos } from "@/components/screens/estoque/chegou/gravarEntrada";
import { indexarProdutos, conferirLinha, algumLoteComErro } from "@/components/screens/estoque/chegou/chegouRegras";
import { conferirDigitadas, type LinhaDigitada } from "@/components/screens/estoque/chegou/digitarRegras";
import { lerNota } from "@/components/screens/estoque/chegou/lerNota";
import { XML_CONFERENCIA, PRODUTOS_CONFERENCIA } from "./fixtures/chegouNotas";
import {
  acaoDoLote, cartoesDoResumo, conferirBaixa, mostraNotaDeBaixa, nomeDoLote, ordenarLotes, textoDaColunaValidade, textoDeUnidades, MOTIVOS_DA_BAIXA,
} from "@/utils/validades";
import {
  chaveDoVencido, entraVencido, kitZeradoPorVencido, mapaDoVencido, mensagemDoVencido, noCarrinhoDe, TEXTOS_DO_VENCIDO, comPrefixoDoLote,
  precisaPerguntar, limparConferidos,
} from "@/utils/vencidoNoCaixa";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import { computeVisibleModules } from "@/hooks/useVisibleModules";

describe("campo de validade", () => {
  test("MM/AAAA vira o último dia do mês (fevereiro e bissexto)", () => {
    expect(validadeDoTexto("02/2027")).toEqual({ ok: true, iso: "2027-02-28" });
    expect(validadeDoTexto("02/2028")).toEqual({ ok: true, iso: "2028-02-29" });
    expect(validadeDoTexto("12/2026")).toEqual({ ok: true, iso: "2026-12-31" });
    expect(validadeDoTexto("4/2027")).toEqual({ ok: true, iso: "2027-04-30" });
    expect(validadeDoTexto("092028")).toEqual({ ok: true, iso: "2028-09-30" });
  });
  test("DD/MM/AAAA vale como está", () => {
    expect(validadeDoTexto("15/03/2027")).toEqual({ ok: true, iso: "2027-03-15" });
    expect(validadeDoTexto("15032027")).toEqual({ ok: true, iso: "2027-03-15" });
    expect(validadeDoTexto("29/02/2028")).toEqual({ ok: true, iso: "2028-02-29" });
  });
  test("vazio é sem validade; data inválida recusa", () => {
    expect(validadeDoTexto("")).toEqual({ ok: true, iso: null });
    for (const t of ["13/2027", "31/04/2027", "29/02/2027", "00/2027", "12/1999", "abc", "1/1/27"]) {
      expect(validadeDoTexto(t).ok).toBe(false);
    }
  });
  test("máscara, texto e dia/mês", () => {
    expect(mascaraDaValidade("ab09/2028xyz")).toBe("09/2028");
    expect(textoDaValidade("2027-02-28")).toBe("28/02/2027");
    expect(diaMesDaValidade("2026-11-30")).toBe("30/11");
    expect(textoDaValidade(null)).toBe("");
  });
  test("camposDoLote: vazio não manda nada; lote longo e validade inválida dão erro", () => {
    expect(camposDoLote(LOTE_VAZIO)).toEqual({ campos: {} });
    expect(camposDoLote({ lote: " L2311 ", validade: "02/2027" })).toEqual({ campos: { lote: "L2311", validade: "2027-02-28" } });
    expect("erro" in camposDoLote({ lote: "x".repeat(41), validade: "" })).toBe(true);
    expect(camposDoLote({ lote: "", validade: "31/02/2027" })).toEqual({ erro: "Validade inválida. Use MM/AAAA ou DD/MM/AAAA." });
  });
});

describe("controle de lote e validade", () => {
  test("ausente = ligado só na perfumaria; o valor salvo vale mais; o modo padrão é avisar", () => {
    expect(loteValidadeLigado({} as any, "perfumaria")).toBe(true);
    expect(loteValidadeLigado({} as any, "moda")).toBe(false);
    expect(loteValidadeLigado({} as any, null)).toBe(false);
    expect(loteValidadeLigado({ lote_validade: false } as any, "perfumaria")).toBe(false);
    expect(loteValidadeLigado({ lote_validade: true } as any, "farmacia")).toBe(true);
    expect(modoVencidoNoCaixa({} as any)).toBe("avisa");
    expect(modoVencidoNoCaixa({ vencido_no_caixa: "trava" } as any)).toBe("trava");
  });
});

describe("entrada de um produto (stock-entries)", () => {
  const base = { fornecedor: null, custo: null, usarCustoMedio: true, semCusto: true };
  test("controle desligado (sem lote): o corpo de sempre", () => {
    expect(corpoDaEntrada({ ...base, quantidade: "3" })).toEqual({ corpo: { quantity: 3 }, total: 3 });
  });
  test("ligado: lote e validade no mesmo nível da quantidade; grade por linha", () => {
    const r: any = corpoDaEntrada({ ...base, quantidade: "3", lote: { lote: "L2311", validade: "02/2027" } });
    expect(r.corpo).toEqual({ quantity: 3, lote: "L2311", validade: "2027-02-28" });
    const g: any = corpoDaEntrada({ ...base, grade: [
      { variant_id: "v50", quantidade: "2", lote: { lote: "A1", validade: "10/2027" } },
      { variant_id: "v100", quantidade: "1", lote: LOTE_VAZIO },
    ] });
    expect(g.corpo.items).toEqual([{ variant_id: "v50", quantity: 2, lote: "A1", validade: "2027-10-31" }, { variant_id: "v100", quantity: 1 }]);
  });
  test("validade inválida não grava", () => {
    expect(corpoDaEntrada({ ...base, quantidade: "3", lote: { lote: "", validade: "13/2027" } })).toEqual({ erro: "Validade inválida. Use MM/AAAA ou DD/MM/AAAA." });
  });
});

describe("Chegou mercadoria (stock-receipts)", () => {
  const XML_RASTRO = XML_CONFERENCIA.replace(
    "<vProd>38.40</vProd></prod>",
    "<vProd>38.40</vProd><rastro><nLote>AC-778</nLote><qLote>12</qLote><dFab>2026-06-01</dFab><dVal>2028-05-31</dVal></rastro></prod>",
  );
  function linhas(xml: string, ajustes: Record<number, any> = {}) {
    const r = lerNota(xml);
    if (!r.ok) throw new Error("fixture");
    const indice = indexarProdutos(PRODUTOS_CONFERENCIA);
    return r.nota.itens.map((it) => conferirLinha(it, { indice, codigos: { "AL-0391": "p-acetona" }, decisao: it.n === 4 ? { tipo: "fora" } as any : undefined, ajuste: ajustes[it.n], semCusto: false }));
  }
  test("o rastro do XML (nLote, dVal) vira lote e validade da linha", () => {
    const r = lerNota(XML_RASTRO);
    if (!r.ok) throw new Error();
    expect(r.nota.itens[1]).toMatchObject({ lote: "AC-778", validade: "2028-05-31" });
    expect((r.nota.itens[0] as any).lote).toBeUndefined();
  });
  test("ligado: o item leva lote e validade ao lado da quantidade; desligado, o corpo de sempre", () => {
    const ls = linhas(XML_RASTRO, { 1: { lote: { lote: "ES-1", validade: "06/2027" } } });
    const cab = { chave: "3f1c2b8e-1111-4222-8333-944455556666", origem: "nfe", usarMedio: true, fornecedorId: null } as any;
    const com: any = montarCorpos(itensDaConferencia(ls, false, true), cab)[0].corpo;
    expect(com.items[0]).toMatchObject({ product_id: "p-esmalte", quantity: 24, lote: "ES-1", validade: "2027-06-30" });
    expect(com.items[1]).toMatchObject({ product_id: "p-acetona", quantity: 12, lote: "AC-778", validade: "2028-05-31" });
    expect(com.items[2].lote).toBeUndefined();
    const sem: any = montarCorpos(itensDaConferencia(ls, false), cab)[0].corpo;
    sem.items.forEach((i: any) => { expect(i.lote).toBeUndefined(); expect(i.validade).toBeUndefined(); });
    // Sem lote em lugar nenhum, a linha conferida é a de sempre (nem a chave existe).
    expect("lote" in linhas(XML_CONFERENCIA)[0]).toBe(false);
  });
  test("validade inválida trava a entrada", () => {
    const ls = linhas(XML_CONFERENCIA, { 1: { lote: { lote: "", validade: "31/02/2027" } } });
    expect(algumLoteComErro(ls)).toBe(true);
    expect(algumLoteComErro(linhas(XML_CONFERENCIA))).toBe(false);
  });
  test("Digitar os itens: lote por linha e por tamanho só com o controle ligado", () => {
    const P = { id: "p", name: "Colônia", barcode: "", code: "", stock: 4, cost: 3.1, price: 7.9, unit: "un" };
    const G = { id: "g", name: "Perfume", barcode: "", code: "", stock: 2, cost: 20, price: 49.9, unit: "un", has_variants: true };
    const porId = indexarProdutos([P, G]).porId;
    const linha = (id: string, d: Partial<LinhaDigitada>): LinhaDigitada => ({ id, produtoId: null, novo: null, quantidade: null, grade: null, custo: null, ...d });
    const ls = [
      linha("a", { produtoId: "p", quantidade: 5, lote: { lote: "C1", validade: "01/2028" } }),
      linha("b", { produtoId: "g", grade: { v1: 2 }, lotesDaGrade: { v1: { lote: "P9", validade: "15/03/2028" } } }),
    ];
    const com = conferirDigitadas(ls, porId, true, true);
    expect(com.itens[0]).toMatchObject({ lote: "C1", validade: "2028-01-31" });
    expect(com.itens[1].variantes).toEqual([{ variant_id: "v1", quantity: 2, lote: "P9", validade: "2028-03-15" }]);
    const sem = conferirDigitadas(ls, porId, true);
    expect((sem.itens[0] as any).lote).toBeUndefined();
    expect(sem.itens[1].variantes).toEqual([{ variant_id: "v1", quantity: 2 }]);
    const ruim = conferirDigitadas([linha("a", { produtoId: "p", quantidade: 5, lote: { lote: "", validade: "99/2028" } })], porId, true, true);
    expect(ruim.podeDarEntrada).toBe(false);
  });
});

describe("tela Validades: regras", () => {
  const L = (x: any) => ({ id: "l", product_id: "p", variant_id: null, produto: "Colônia Brisa", apresentacao: null, lote: "C3310", validade: "2026-12-28", quantidade: 4, situacao: "ate_30", ...x });
  test("cartões na ordem do mockup, com unidades", () => {
    const c = cartoesDoResumo({ vencidos: { unidades: 7, lotes: 3 }, ate_30: { unidades: 12, lotes: 2 }, ate_60: { unidades: 31, lotes: 4 }, testers: 14 } as any);
    expect(c.map((x) => x.rotulo)).toEqual(["Vencidos na prateleira", "Vencem em 30 dias", "Vencem em 60 dias", "Testers abertos"]);
    expect(c.map((x) => x.valor)).toEqual(["7 unidades", "12 unidades", "31 unidades", "14"]);
    expect(textoDeUnidades(1)).toBe("1 unidade");
  });
  test("vencido: Venceu DD/MM e Tirar do estoque; até 60 dias: DD/MM e Fazer promoção", () => {
    expect(textoDaColunaValidade(L({ situacao: "vencido", validade: "2026-11-30" }))).toBe("Venceu 30/11");
    expect(acaoDoLote(L({ situacao: "vencido" }))).toBe("tirar");
    expect(textoDaColunaValidade(L({}))).toBe("28/12");
    expect(acaoDoLote(L({ situacao: "ate_60" }))).toBe("promocao");
    expect(nomeDoLote(L({ produto: "Noite de Âmbar", apresentacao: "Eau de Parfum 100 ml" }))).toBe("Noite de Âmbar · Eau de Parfum 100 ml");
  });
  test("vencidos primeiro, depois pela validade", () => {
    const o = ordenarLotes([L({ id: "a", situacao: "ate_60", validade: "2027-01-20" }), L({ id: "b", situacao: "vencido", validade: "2026-12-10" }), L({ id: "c", validade: "2026-12-28" })] as any);
    expect(o.map((x) => x.id)).toEqual(["b", "c", "a"]);
  });
  test("baixa: quantidade > 0 e até o que resta; motivos com Tester; nota de baixa só fora do MEI", () => {
    expect(conferirBaixa("4", 4)).toEqual({ ok: true, quantidade: 4 });
    expect(conferirBaixa("0", 4).ok).toBe(false);
    expect(conferirBaixa("5", 4)).toEqual({ ok: false, erro: "Neste lote restam 4." });
    expect(MOTIVOS_DA_BAIXA.map((m) => m.motivo)).toEqual(["vencido", "avariado", "tester", "outro"]);
    expect(mostraNotaDeBaixa("simples_nacional")).toBe(true);
    expect(mostraNotaDeBaixa("lucro_presumido")).toBe(true);
    expect(mostraNotaDeBaixa("mei")).toBe(false);
    expect(mostraNotaDeBaixa(undefined)).toBe(false);
  });
});

describe("Caixa: kit zerado porque o que resta venceu", () => {
  const mapa = mapaDoVencido({ controle: true, vencido_no_caixa: "avisa", itens: [
    { product_id: "k1", variant_id: null, antes_do_vencido: 0, lote: "L", validade: "2026-12-01", vencidas: 1, kit: true },
    { product_id: "p1", variant_id: null, antes_do_vencido: 0, lote: "L", validade: "2026-12-01", vencidas: 3 },
  ] } as any);
  test("continua na lista do Caixa; os outros zerados seguem a regra de sempre", () => {
    expect(kitZeradoPorVencido({ id: "k1", kitModo: "na_hora", stock: 0 }, mapa)).toBe(true);
    expect(kitZeradoPorVencido({ id: "k1", kitModo: "na_hora", stock: 2 }, mapa)).toBe(false);
    expect(kitZeradoPorVencido({ id: "k2", kitModo: "na_hora", stock: 0 }, mapa)).toBe(false);
    expect(kitZeradoPorVencido({ id: "p1", stock: 0 }, mapa)).toBe(false);
    // Controle desligado (ou servidor sem a resposta): nada muda.
    expect(kitZeradoPorVencido({ id: "k1", kitModo: "na_hora", stock: 0 }, mapaDoVencido(null))).toBe(false);
  });
  test("a grade e o contador de zerados do Caixa usam a regra", () => {
    const src = require("fs").readFileSync(require("path").join(process.cwd(), "hooks/usePdvState.ts"), "utf8");
    expect((src.match(/kitZeradoPorVencido\(p, mapaVencidos\)/g) || []).length).toBe(2);
  });
});

describe("Caixa: produto vencido", () => {
  const resp = { controle: true, vencido_no_caixa: "avisa" as const, itens: [
    { product_id: "p1", variant_id: null, antes_do_vencido: 2, lote: "H2207", validade: "2026-11-30", vencidas: 4 },
    { product_id: "p2", variant_id: "v1", antes_do_vencido: 0, lote: null, validade: "2026-12-05", vencidas: 1 },
  ] };
  test("passa do que sai antes do lote vencido: avisa", () => {
    const m = mapaDoVencido(resp);
    const item = m.get(chaveDoVencido("p1"));
    expect(entraVencido(item, 0)).toBe(false);
    expect(entraVencido(item, 1)).toBe(false);
    expect(entraVencido(item, 2)).toBe(true);
    expect(entraVencido(m.get(chaveDoVencido("p2", "v1")), 0)).toBe(true);
    expect(entraVencido(m.get("p3"), 10)).toBe(false);
    expect(noCarrinhoDe([{ productId: "p1", qty: 1 }, { productId: "p1~c2", qty: 1 }, { productId: "p9", qty: 3 }], "p1")).toBe(2);
  });
  test("Só avisar pergunta uma vez por produto e apresentação, até o item sair do carrinho", () => {
    const m = mapaDoVencido(resp);
    const chave = chaveDoVencido("p1");
    const item = m.get(chave);
    const conferidos = new Set<string>();
    // 3 unidades: só a que passa do antes_do_vencido pergunta; respondida, as outras entram.
    expect(precisaPerguntar({ modo: "avisa", conferidos, chave, item, noCarrinho: 1 })).toBe(false);
    expect(precisaPerguntar({ modo: "avisa", conferidos, chave, item, noCarrinho: 2 })).toBe(true);
    conferidos.add(chave); // "A embalagem está no prazo"
    expect(precisaPerguntar({ modo: "avisa", conferidos, chave, item, noCarrinho: 3 })).toBe(false);
    expect(precisaPerguntar({ modo: "avisa", conferidos, chave, item, noCarrinho: 4 })).toBe(false);
    // Outra apresentação do mesmo produto pergunta de novo.
    const outra = chaveDoVencido("p2", "v1");
    expect(precisaPerguntar({ modo: "avisa", conferidos, chave: outra, item: m.get(outra), noCarrinho: 0 })).toBe(true);
    // Não deixar vender: pergunta sempre.
    expect(precisaPerguntar({ modo: "trava", conferidos, chave, item, noCarrinho: 3 })).toBe(true);
    // Item ainda no carrinho (linha ~c2 conta): fica; saiu ou carrinho vazio: volta a perguntar.
    limparConferidos(conferidos, [{ productId: "p1~c2" }]);
    expect(conferidos.has(chave)).toBe(true);
    limparConferidos(conferidos, [{ productId: "p9" }]);
    expect(conferidos.has(chave)).toBe(false);
    conferidos.add(chave);
    limparConferidos(conferidos, []);
    expect(conferidos.size).toBe(0);
  });
  test("controle desligado no servidor: mapa vazio", () => {
    expect(mapaDoVencido({ ...resp, controle: false }).size).toBe(0);
    expect(mapaDoVencido(null).size).toBe(0);
  });
  test("textos do parecer da Célia", () => {
    expect(TEXTOS_DO_VENCIDO.avisa("H2207", "2026-11-30")).toBe("Pelo controle de lotes, este produto pode ser do lote H2207, que venceu em 30/11/2026. Olhe a data na embalagem. Produto vencido não pode ser vendido.");
    expect(TEXTOS_DO_VENCIDO.avisa(null, "2026-12-05")).toBe("Pelo controle de lotes, este produto pode estar vencido desde 05/12/2026. Olhe a data na embalagem. Produto vencido não pode ser vendido.");
    expect(TEXTOS_DO_VENCIDO.trava("H2207", "2026-11-30")).toBe("Pelo controle de lotes, este produto está vencido (lote H2207, venceu em 30/11/2026). Tire do estoque em Validades.");
    expect(TEXTOS_DO_VENCIDO.noPrazo).toBe("A embalagem está no prazo");
  });
  test("409 PRODUTO_VENCIDO: a frase do servidor, com o prefixo se faltar", () => {
    const comPrefixo = "Pelo controle de lotes, este produto está vencido (lote H2207, venceu em 30/11/2026). Tire do estoque em Validades.";
    expect(mensagemDoVencido({ status: 409, data: { code: "PRODUTO_VENCIDO", message: comPrefixo } })).toBe(comPrefixo);
    expect(mensagemDoVencido({ status: 409, data: { code: "PRODUTO_VENCIDO", message: "Este produto está vencido (venceu em 30/11/2026). Tire do estoque em Validades." } }))
      .toBe("Pelo controle de lotes, este produto está vencido (venceu em 30/11/2026). Tire do estoque em Validades.");
    expect(textoDoErro({ status: 409, data: { code: "PRODUTO_VENCIDO", message: comPrefixo } }, "padrão")).toBe(comPrefixo);
    expect(mensagemDoVencido({ status: 409, data: { code: "OUTRO" } })).toBeNull();
    expect(comPrefixoDoLote("")).toBe(TEXTOS_DO_VENCIDO.padrao409);
  });
  test("o Caixa só consulta a rota com o controle ligado (e nunca no demo ou consolidado)", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "hooks", "usePdvState.ts"), "utf8");
    expect(src).toMatch(/enabled: loteNoCaixa && !!company\?\.id && !isDemo && !consolidatedView/);
    expect(src).toMatch(/if \(!loteNoCaixa \|\| mapaVencidos\.size === 0 \|\| !\(entra > 0\)\) return false;/);
    // O aviso aberto desliga o leitor (e o Enter fica segurado).
    expect(src).toMatch(/!avisoVencido &&/);
    expect(src).toMatch(/seguraEnterDesligado: true/);
    // "Não deixar vender" nunca lança; "A embalagem está no prazo" guarda a resposta.
    expect(src).toMatch(/if \(!a \|\| a\.modo === "trava"\) return;\s+vencidoConferido\.current\.add\(a\.chave\);\s+a\.vender\(\);/);
    expect(src).toMatch(/vencidoAoLancar\(\{ modo: modoDoVencido, conferidos: vencidoConferido\.current/);
    expect(src).toMatch(/useEffect\(function\(\) \{ limparConferidos\(vencidoConferido\.current, cart as any, itensDosKits\); \}, \[cart, itensDosKits\]\);/);
  });
});

describe("nav, plano e permissão", () => {
  test("módulo próprio no mesmo plano do Estoque; Estoque escondido por override esconde junto", () => {
    expect(computeVisibleModules("essencial", {}, null).has("validades")).toBe(true);
    expect(computeVisibleModules("essencial", {}, null).has("estoque")).toBe(true);
    expect(computeVisibleModules("negocio", { estoque: false }, null).has("validades")).toBe(false);
    expect(computeVisibleModules("negocio", { validades: false }, null).has("estoque")).toBe(true);
  });
  test("permissão: vem com Estoque (e com Estoque só consulta); sem ela, não", () => {
    const membro = (permissions: any) => ({ is_owner: false, permissions });
    expect(computeVisibleModules("negocio", {}, membro({ vendas: true })).has("validades")).toBe(false);
    expect(computeVisibleModules("negocio", {}, membro({ estoque: true })).has("validades")).toBe(true);
    expect(computeVisibleModules("negocio", {}, membro({ estoque_consulta: true })).has("validades")).toBe(true);
  });
  test("o item do menu só aparece com o controle ligado", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "_layout.tsx"), "utf8");
    expect(src).toContain('{ r: "/validades", l: "Validades", ic: "calendar", mod: "validades", loteToggle: true }');
    expect(src).toContain("if (item.loteToggle && loteValidadeOn !== true) return false;");
    expect((src.match(/const loteValidadeNav = loteValidadeLigado\(pdvSettingsNav, \(co as any\)\?\.segment \?\? null\);/g) || []).length).toBe(2);
    const rota = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "validades.tsx"), "utf8");
    expect(rota).toContain("useMeAtualizado()");
    expect(rota).toContain('if (!visiveis.has(MOD_VALIDADES)) return <Redirect href={"/" as any} />;');
    // Consolidado (company null): pede a loja antes, como a Conferência.
    expect(rota).toContain('<RequireCompanyScope context={MOD_VALIDADES} actionLabel="ver as validades">');
    expect(rota).toContain('if (!ligado) return <Redirect href={"/" as any} />;');
  });
});
