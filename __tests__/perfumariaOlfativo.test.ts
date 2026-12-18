// ============================================================
// Mapa olfativo e preferências (Perfumaria, fase 4): contas puras
// (utils/olfativo.ts). Listas iguais às do servidor
// (Aura-backend services/olfativo.js), notas sem repetir, o que vai no PUT,
// "já levou N amadeirados", texto da busca e chips de família do Caixa.
// ============================================================
import {
  CLASSIFICACOES, FAMILIAS, FIXACOES, OCASIOES, PROJECOES, FICHA_VAZIA, FRASE_DA_FICHA,
  alternarNota, corpoDasPreferencias, familiasComProduto, fichaDoServidor, fichaVazia,
  mapaDasFichas, mapaOlfativoLigado, marcarFamilia, marcarNota, mesmaFicha, mesmasPreferencias,
  normalizarNota, preferenciasDoServidor, preferenciasVazias, quantasDaFamilia, textoDaBusca, textoDoLevou,
  PREFERENCIAS_VAZIAS,
} from "@/utils/olfativo";

test("listas fixas iguais às do servidor (chaves e ordem)", () => {
  expect(FAMILIAS.map((f) => f.id)).toEqual(["amadeirado", "floral", "oriental", "citrico", "frutado", "aromatico", "chipre", "aquatico", "gourmand", "verde"]);
  expect(FIXACOES.map((f) => f.id)).toEqual(["curta", "media", "longa"]);
  expect(PROJECOES.map((f) => f.id)).toEqual(["leve", "media", "forte"]);
  expect(OCASIOES.map((f) => f.id)).toEqual(["dia", "noite", "calor", "frio", "trabalho", "festa"]);
  expect(CLASSIFICACOES.map((f) => f.id)).toEqual(["masculino", "feminino", "unissex"]);
});

test("textos do mockup (tela 1)", () => {
  expect(FIXACOES.find((f) => f.id === "longa")!.rotulo).toBe("Longa · 8 h ou mais");
  expect(FRASE_DA_FICHA).toBe("Preenchido uma vez na linha. Vale para todos os tamanhos e versões.");
});

test("liga só na frente perfumaria", () => {
  expect(mapaOlfativoLigado("perfumaria")).toBe(true);
  for (const s of ["varejo", "adega", "", null, undefined]) expect(mapaOlfativoLigado(s as any)).toBe(false);
});

describe("notas", () => {
  test("normaliza e não repete (acento e maiúscula)", () => {
    expect(normalizarNota("  cedro   do atlas ")).toBe("Cedro do atlas");
    expect(normalizarNota("   ")).toBeNull();
    let l = alternarNota([], "âmbar", 10);
    expect(l).toEqual(["Âmbar"]);
    l = alternarNota(l, "AMBAR", 10); // tocar de novo tira
    expect(l).toEqual([]);
  });
  test("respeita o teto e o tamanho", () => {
    const cheia = Array.from({ length: 10 }, (_, i) => "N" + i);
    expect(alternarNota(cheia, "Cedro", 10)).toHaveLength(10);
    expect(alternarNota([], "x".repeat(31), 10)).toEqual([]);
  });
});

describe("ficha do produto", () => {
  test("do servidor (ou null) vira ficha completa; vazia e igual", () => {
    expect(fichaDoServidor(null)).toEqual(FICHA_VAZIA);
    expect(fichaVazia(fichaDoServidor(null))).toBe(true);
    const f = fichaDoServidor({ familia: "amadeirado", ocasioes: ["frio", "noite"] as any });
    expect(f.ocasioes).toEqual(["noite", "frio"]);
    expect(fichaVazia(f)).toBe(false);
    expect(mesmaFicha(f, { ...f })).toBe(true);
    expect(mesmaFicha(f, { ...f, projecao: "forte" })).toBe(false);
  });
  test("texto da busca: família e notas, sem acento", () => {
    const f = fichaDoServidor({ familia: "citrico", notas_saida: ["Limão"], notas_fundo: ["Âmbar"] });
    expect(textoDaBusca(f)).toBe("citrico limao ambar");
    expect(textoDaBusca(null)).toBe("");
  });
  test("chips de família: só as que têm produto da lista, na ordem", () => {
    const fichas = mapaDasFichas([
      { product_id: "a", ...fichaDoServidor({ familia: "floral" }) },
      { product_id: "b", ...fichaDoServidor({ familia: "amadeirado" }) },
      { product_id: "c", ...fichaDoServidor({ familia: "amadeirado" }) },
      { product_id: "z", ...fichaDoServidor({ familia: "verde" }) }, // não está no catálogo
      { product_id: "d", ...fichaDoServidor({ notas_saida: ["Rosa"] }) }, // sem família
    ]);
    expect(familiasComProduto(fichas, ["a", "b", "c", "d", "x"])).toEqual([
      { id: "amadeirado", label: "Amadeirado", count: 2 },
      { id: "floral", label: "Floral", count: 1 },
    ]);
  });
});

describe("preferências do cliente", () => {
  test("gostar e não gostar da mesma família não combina", () => {
    let p = marcarFamilia(PREFERENCIAS_VAZIAS, "gosta", "oriental");
    p = marcarFamilia(p, "gosta", "amadeirado");
    expect(p.gosta_familias).toEqual(["amadeirado", "oriental"]);
    p = marcarFamilia(p, "evita", "oriental");
    expect(p.gosta_familias).toEqual(["amadeirado"]);
    expect(p.evita_familias).toEqual(["oriental"]);
    p = marcarFamilia(p, "evita", "oriental"); // tocar de novo tira
    expect(p.evita_familias).toEqual([]);
  });
  test("a mesma regra nas notas", () => {
    let p = marcarNota(PREFERENCIAS_VAZIAS, "gosta", "baunilha");
    expect(p.gosta_notas).toEqual(["Baunilha"]);
    p = marcarNota(p, "evita", "Baunilha");
    expect(p.gosta_notas).toEqual([]);
    expect(p.evita_notas).toEqual(["Baunilha"]);
  });
  test("corpo do PUT, vazias e iguais", () => {
    const p = { ...PREFERENCIAS_VAZIAS, observacao: "   " };
    expect(preferenciasVazias(p)).toBe(true);
    expect(corpoDasPreferencias(p).observacao).toBeNull();
    const q = preferenciasDoServidor({ gosta_familias: ["oriental", "amadeirado"] as any, tamanho_ml: 100 });
    expect(q.gosta_familias).toEqual(["amadeirado", "oriental"]);
    expect(preferenciasVazias(q)).toBe(false);
    expect(mesmasPreferencias(q, { ...q, observacao: "" })).toBe(true);
    expect(mesmasPreferencias(q, { ...q, tamanho_ml: 50 })).toBe(false);
  });
});

describe("já levou (mockup tela 5)", () => {
  test("plural e singular", () => {
    expect(quantasDaFamilia({ familia: "amadeirado", quantidade: 3 })).toBe("3 amadeirados");
    expect(quantasDaFamilia({ familia: "floral", quantidade: 1 })).toBe("1 floral");
    expect(quantasDaFamilia({ familia: "oriental", quantidade: 2 })).toBe("2 orientais");
  });
  test("no máximo duas famílias; vazio sem compra", () => {
    expect(textoDoLevou([
      { familia: "amadeirado", quantidade: 3 }, { familia: "citrico", quantidade: 1 }, { familia: "floral", quantidade: 1 },
    ])).toBe("já levou 3 amadeirados e 1 cítrico");
    expect(textoDoLevou([])).toBe("");
    expect(textoDoLevou(null)).toBe("");
  });
});
