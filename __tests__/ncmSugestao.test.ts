// ============================================================
// AURA. — Sugestão de NCM (utils/ncm.ts)
//
// O que estes testes provam:
//   1. Os falsos positivos medidos no catálogo da Finesse morreram. Cada caso
//      abaixo é um nome REAL que hoje recebe NCM errado — e NCM errado vai pra
//      nota fiscal.
//   2. Roupa passou a ter cobertura (capítulos 61 e 62), que era 0% antes.
//   3. Quando o sinal é ambíguo, a função devolve null. Não sugerir é o
//      resultado certo — nunca chutar.
//
// Os nomes com grafia torta ("bermuda jens botao dourado") são literais do
// catálogo. Não corrigir: é exatamente esse texto que quebra a heurística.
// ============================================================
import {
  suggestNcm,
  gerarNcm,
  ncmFamilyByCode,
  normalizeProductName,
  groupFromCategory,
  __NCM_RULES__,
  __codigosDaRegra__,
} from "@/utils/ncm";
import * as fs from "fs";
import * as path from "path";

describe("1. falsos positivos medidos na Finesse", () => {
  test('"botão" não é bota', () => {
    const r = suggestNcm("bermuda jens botao dourado");
    expect(r?.ncm).not.toBe("64039190");
    expect(r?.label).toMatch(/Short\/bermuda/);
  });

  test('"blusa social" não é sapato de couro', () => {
    const r = suggestNcm("Blusa social manga longa");
    expect(r?.ncm).not.toBe("64039900");
    expect(r?.label).toMatch(/Blusa/);
  });

  test('peça que VEM com cinto não é cinto', () => {
    const r = suggestNcm("Bermuda alfaiataria com cinto corda");
    expect(r?.ncm).not.toBe("42033000");
    // "alfaiataria" no nome resolve o capítulo: tecido plano, sem chute.
    expect(r?.ncm).toBe("62046300");
    expect(r?.fabric).toBe("plano");
    // Com jeans o cinto continua fora, e o código é o de algodão.
    expect(suggestNcm("Bermuda jeans com cinto corda")?.ncm).toBe("62046200");
  });

  test('"meia taça" não é meia', () => {
    const r = suggestNcm("Vestido Midi em tricot meia taca");
    expect(r?.ncm).not.toBe("61159500");
    // "tricot" diz que é malha — capítulo 61, não 62.
    expect(r?.ncm).toBe("61044300");
  });

  test('"casual" não é sapatilha', () => {
    const r = suggestNcm("Blusa casual manga longa");
    expect(r?.ncm).not.toBe("64041900");
    expect(r?.label).toMatch(/Blusa/);
  });

  test('"slip dress" não é chinelo', () => {
    const r = suggestNcm("Vestido slip dress");
    expect(r?.ncm).not.toBe("64022000");
    expect(r?.label).toMatch(/Vestido/);
  });

  test('"conjunto esportivo" não é tênis', () => {
    const r = suggestNcm("Conjunto esportivo feminino");
    expect(r?.ncm).not.toBe("64041100");
    expect(r?.label).toMatch(/Conjunto/);
  });

  // Os dois casos abaixo isolam uma defesa cada. Nos nomes acima o
  // substantivo-núcleo já resolveria sozinho, então eles não provam que a
  // fronteira de palavra e o veto de conectivo estão de pé — estes provam.
  test("token inteiro, sozinho: sem outro tipo no nome, botão não vira bota", () => {
    expect(suggestNcm("Botao dourado avulso")).toBeNull();
    expect(suggestNcm("Social feminino P")).toBeNull();
  });

  test("veto de conectivo, sozinho: o que vem depois de 'com' é detalhe", () => {
    // "manta" não tem regra: se o cinto não fosse vetado, sobraria ele.
    expect(suggestNcm("Manta com cinto")).toBeNull();
    // E couro no cinto confirma o código, não contradiz.
    expect(suggestNcm("Cinto de couro fivela")?.ncm).toBe("42033000");
  });

  test('"tam" solto é tamanho, não tamanco', () => {
    expect(suggestNcm("Blusa tam 38")?.label).toMatch(/Blusa/);
    // No início do nome a abreviação do catálogo antigo continua valendo.
    expect(suggestNcm("TAM. SALTO 37 PRETO")?.ncm).toBe("64029990");
  });
});

describe("2. o quarto defeito: \\b não casa depois de letra acentuada", () => {
  test('"boné" recebe a mesma sugestão que "bone"', () => {
    // /\b(boné)\b/ nunca casava — o \b depois do "é" não é fronteira.
    expect(suggestNcm("Boné algodão")?.ncm).toBe("65050011");
    expect(suggestNcm("Bone algodao")?.ncm).toBe("65050011");
  });

  test("a normalização derruba acento e pontuação sem colar tokens", () => {
    expect(normalizeProductName("Vestido Midi — Tricô/Bordô")).toBe("vestido midi trico bordo");
    expect(normalizeProductName("Aplicação")).toBe("aplicacao");
  });
});

describe("3. cobertura de vestuário (capítulos 61 e 62)", () => {
  const casos: Array<[string, string]> = [
    ["Vestido longo fenda", "62044300"],
    ["Saia midi plissada", "62045300"],
    ["Short alfaiataria", "62046300"],
    ["Calca pantalona", "62046300"],
    ["Conjunto cropped e saia", "62042300"],
    ["Macacao pantacourt", "62114300"],
    ["Body manga longa", "61143000"],
    ["Corselet preto", "62129000"],
    ["Cropped canelado", "61091000"],
    ["Blazer alfaiataria", "62043300"],
    ["Colete alfaiataria", "62114300"],
    ["Biquini cortininha", "61124100"],
    ["Sutia sem bojo", "62121000"],
  ];
  test.each(casos)("%s → %s", (nome, ncm) => {
    expect(suggestNcm(nome)?.ncm).toBe(ncm);
  });

  test("empate no início do nome: ganha o termo mais específico", () => {
    // "top" sozinho é cropped; "top sutiã" é sutiã. Os dois casam no índice 0.
    expect(suggestNcm("Top cropped canelado")?.ncm).toBe("61091000");
    expect(suggestNcm("Top sutia sem bojo")?.ncm).toBe("62121000");
  });

  test("todas as peças novas eram buraco antes: 0 regra pra roupa", () => {
    for (const [nome] of casos) {
      expect(suggestNcm(nome)).not.toBeNull();
    }
  });
});

describe("4. malha vs. tecido plano", () => {
  test("o nome decide quando diz o tecido", () => {
    expect(suggestNcm("Vestido de tricot")?.ncm).toBe("61044300");
    expect(suggestNcm("Vestido chiffon")?.ncm).toBe("62044300");
  });

  test("a ficha técnica decide quando o nome não diz", () => {
    const r = suggestNcm("Vestido midi", { material: "Malha canelada com elastano" });
    expect(r?.ncm).toBe("61044300");
    expect(r?.fabric).toBe("malha");
  });

  test("sem sinal nenhum, assume e AVISA na família", () => {
    const r = suggestNcm("Vestido midi");
    expect(r?.fabric).toBe("assumido");
    expect(r?.family).toMatch(/confira se é malha/);
  });

  test("peça de capítulo único não carrega o aviso", () => {
    expect(suggestNcm("Biquini cortininha")?.family).not.toMatch(/confira/);
  });
});

describe("5. categoria como veto", () => {
  test("categoria que contradiz o nome cancela a sugestão", () => {
    // Sem categoria, o nome mandaria — com ela, o conflito vira silêncio.
    expect(suggestNcm("Sandalia boneca")?.ncm).toBe("64029990");
    expect(suggestNcm("Sandalia boneca", { category: "Roupas" })).toBeNull();
  });

  test("categoria que confirma o nome mantém a sugestão", () => {
    expect(suggestNcm("Sandalia boneca", { category: "Calçados" })?.ncm).toBe("64029990");
  });

  test("categoria desempata entre dois tipos citados no nome", () => {
    // "Kit bolsa e cinto": sem categoria ganha o primeiro (bolsa, que não tem
    // código sem o material); com categoria "Cintos", ganha o cinto.
    expect(suggestNcm("Kit bolsa e cinto")).toBeNull();
    expect(suggestNcm("Kit bolsa e cinto couro")?.ncm).toBe("42022100");
    expect(suggestNcm("Kit bolsa e cinto couro", { category: "Cintos" })?.ncm).toBe("42033000");
  });

  test("o veto é grosso: cinto em 'Bolsas' e biquíni em 'Moda praia' passam", () => {
    // Vetar por diferença fina apagaria sugestão certa — é assim que o varejo
    // organiza de verdade.
    expect(suggestNcm("Cinto couro fivela dourada", { category: "Bolsas" })?.ncm).toBe("42033000");
    expect(suggestNcm("Biquini cortininha", { category: "Moda praia" })?.ncm).toBe("61124100");
    expect(suggestNcm("Meia soquete kit 3 pares", { category: "Acessórios" })?.ncm).toBe("61159500");
    expect(suggestNcm("Calcinha renda", { category: "Roupas" })?.ncm).toBe("61082200");
  });

  test("categoria que não mapeia pra grupo nenhum não interfere", () => {
    expect(groupFromCategory("Promoções")).toBeNull();
    expect(suggestNcm("Vestido longo", { category: "Promoções" })?.ncm).toBe("62044300");
  });
});

describe("6. marca é sinal fraco", () => {
  test("marca não vence o tipo, mesmo vindo antes no nome", () => {
    expect(suggestNcm("Nike blusa dry fit")?.label).toMatch(/Blusa/);
  });

  test("marca sozinha ainda classifica", () => {
    expect(suggestNcm("Nike Revolution 6 preto")?.ncm).toBe("64041100");
  });
});

describe("7. calçado, que já funcionava, continua funcionando", () => {
  const casos: Array<[string, string]> = [
    ["Tenis Olympikus corrida 38", "64041100"],
    ["Bota coturno tratorada", "64039190"],
    ["Chinelo de dedo feminino", "64022000"],
    ["Slide feminino", "64029990"],
    ["Sandalia salto bloco", "64029990"],
    ["Sapatilha bailarina bico fino", "64041900"],
    ["Meia soquete kit 3 pares", "61159500"],
  ];
  test.each(casos)("%s → %s", (nome, ncm) => {
    expect(suggestNcm(nome)?.ncm).toBe(ncm);
  });
});

describe("8. silêncio quando não dá pra afirmar", () => {
  test.each([
    ["Colar dourado ponto de luz"],
    ["Produto teste 123"],
    ["Kit presente"],
    ["ab"],
    [""],
  ])("%s → null", (nome) => {
    expect(suggestNcm(nome)).toBeNull();
  });
});

describe("9. helper de família", () => {
  test("código conhecido devolve o capítulo", () => {
    expect(ncmFamilyByCode("61044300")).toMatch(/Capítulo 61/);
    expect(ncmFamilyByCode("62044300")).toMatch(/Capítulo 62/);
  });

  test("código fora da tabela devolve null, sem inventar", () => {
    expect(ncmFamilyByCode("99999999")).toBeNull();
    expect(ncmFamilyByCode("6204")).toBeNull();
  });
});

describe("10. só código que existe na tabela oficial", () => {
  const oficiais = new Set(
    fs.readFileSync(path.join(__dirname, "fixtures", "ncm-codigos-oficiais.txt"), "utf8")
      .split(/\r?\n/).filter((l) => /^\d{8}$/.test(l)),
  );
  const usados = __NCM_RULES__.flatMap((r) => __codigosDaRegra__(r).map((c) => [r.id, c] as [string, string]));

  test("a lista oficial veio inteira", () => {
    expect(oficiais.size).toBe(10516);
    expect(usados.length).toBeGreaterThan(150);
  });

  test.each(usados)("regra %s: %s existe", (_id, ncm) => {
    expect(oficiais.has(ncm)).toBe(true);
  });

  test.each([
    ["Bolsa transversal media"], ["Mochila escolar"], ["Sapato boneca"], ["Scarpin preto"],
    ["Palmilha gel"],
  ])("%s: o código que havia não existe, então não sugere", (nome) => {
    expect(suggestNcm(nome)).toBeNull();
  });

  test("a regra sem código segura o nome: não cai na regra seguinte", () => {
    expect(suggestNcm("Sapato tipo bota")).toBeNull();
    expect(suggestNcm("Bolsa carteira cinto")).toBeNull();
    expect(suggestNcm("Palmilha para tenis")).toBeNull();
    // Agasalho de moletom ou tricô é da posição do suéter (revisão fiscal).
    expect(suggestNcm("Casaco de moletom")?.ncm).toBe("61103000");
    expect(suggestNcm("Jaqueta de malha")?.ncm).toBe("61023000");
  });
});

describe("11. público e material que o nome diz", () => {
  test.each([
    ["Conjunto infantil verao"], ["Vestido menina floral"], ["Camiseta infantil dino"],
    ["Meia bebe kit 3"], ["Tenis infantil 28"],
    ["Conjunto masculino"], ["Blusa masculina"], ["Pijama masculino"],   // sem código masculino revisado
    ["Camisa de seda"], ["Cardigan de lã"], ["Jaqueta de couro"],         // têm código próprio
    ["Cropped jeans"], ["Biquini de algodao"], ["Blusa de tricô de lã"],
    // Camisa sem dizer de quem é: 6105/6205 ou 6106/6206, ninguém sabe
    ["Camisa social xadrez"], ["Camisa polo"], ["Camisa unissex algodao"], ["Jaqueta masculina de linho"],
    ["Papete"], ["Babuche"], ["Slip on"],
    ["Conjunto calcinha e sutia renda"], ["Legging modeladora"],
    ["Chuteira society"], ["Chinelo masculino"], ["Necessaire couro"], ["Pochete"],
    ["Chapeu de palha"], ["Viseira"], ["Meia-calça fio 40"], ["Cinto sintetico"], ["Cinto fivela"],
    ["Sapato couro sola de couro"], ["Tamanco de madeira"],
  ])("%s → não sugere", (nome) => {
    expect(gerarNcm(nome)).toBeNull();
    expect(suggestNcm(nome)).toBeNull();
  });

  test.each([
    // Jeans vai no algodão da peça, sem pergunta
    ["Calça jeans feminina", "62046200"], ["Short jeans", "62046200"], ["Saia jeans", "62045200"],
    ["Jaqueta jeans", "62023000"], ["Vestido jeans", "62044200"],
    ["Calça jeans masculina", "62034200"], ["Bermuda jeans masculina", "62034200"], ["Jaqueta jeans masculina", "62013000"],
    // O nome diz a fibra
    ["Vestido de algodão", "62044200"], ["Vestido viscose midi", "62044400"], ["Vestido poliester", "62044300"],
    ["Saia de linho", "62045900"], ["Bermuda masculina de linho", "62034900"], ["Calcinha algodao", "61082100"],
    ["Camiseta algodao", "61091000"], ["Camiseta poliester", "61099000"], ["Regata dry fit", "61099000"],
    ["Blusa de moletom algodao", "61102000"], ["Blusa de tricô acrilico", "61103000"],
    ["Camisa social feminina algodao", "62063000"], ["Camisa xadrez feminina viscose", "62064000"], ["Camisa feminina de malha algodao", "61061000"],
    ["Jaqueta masculina algodao", "62013000"], ["Jaqueta masculina nylon", "62014000"],
    ["Blusa de viscose", "61062000"], ["Camisa polo masculina algodao", "61051000"], ["Camisa masculina linho", "62059090"],
    ["Camisola cetim poliester", "62082200"], ["Robe algodao malha", "61089100"], ["Meia poliamida", "61159600"],
    // O nome diz o material de fora
    ["Bolsa de couro", "42022100"], ["Bolsa couro sintético", "42022210"], ["Clutch PU", "42022210"], ["Bolsa tecido com alça de couro", "42022220"],
    ["Carteira de couro", "42023100"], ["Mochila nylon", "42029200"], ["Sapato social couro", "64039990"],
    ["Bota couro ecológico", "64029190"], ["Tenis de couro", "64039990"], ["Tenis lona", "64041100"], ["Rasteirinha de couro", "64039990"],
    // Um código só
    ["Sunga praia", "61123100"], ["Cinta modeladora", "62122000"], ["Body modelador", "62123000"], ["Modelador", "62123000"],
    ["Chinelo feminino de dedo", "64022000"], ["Havaianas de dedo", "64022000"],
  ])("%s → %s, sem perguntar", (nome, ncm) => {
    expect(gerarNcm(nome)).toMatchObject({ tipo: "direto", ncm });
    expect(suggestNcm(nome)?.ncm).toBe(ncm);
  });

  test("a ficha e a categoria também contam", () => {
    expect(suggestNcm("Vestido midi", { material: "100% algodão" })?.ncm).toBe("62044200");
    expect(suggestNcm("Bolsa tiracolo", { material: "Couro sintético" })?.ncm).toBe("42022210");
    expect(suggestNcm("Calca reta", { category: "Calças Masculinas" })?.ncm).toBe("62034300");
    expect(suggestNcm("Conjunto verao", { category: "Roupas infantis" })).toBeNull();
  });

  test.each([
    ["Jaqueta corta vento", "62024000"],
    ["Camiseta masculina basica", "61091000"], // posição sem público
    ["Calca unissex", "62046300"],
    ["Baby look canelada", "61091000"],    // "baby" aqui não é bebê
  ])("o cadastro supõe o mais comum: %s → %s", (nome, ncm) => {
    expect(suggestNcm(nome)?.ncm).toBe(ncm);
  });
});

describe("12. uma pergunta, só quando falta o material", () => {
  const opcoes = (nome: string) => {
    const g = gerarNcm(nome);
    return g && g.tipo === "pergunta" ? g.opcoes.map((o) => [o.material, o.ncm]) : g;
  };

  test("vestido: as quatro fibras, 'Não sei' no sintético e o tecido suposto", () => {
    expect(opcoes("Vestido midi floral")).toEqual([
      ["algodao", "62044200"], ["viscose", "62044400"], ["sintetico", "62044300"], ["outro", "62044900"],
    ]);
    expect(gerarNcm("Vestido midi floral")).toMatchObject({ sobre: "fibra", tecidoSuposto: "plano", naoSei: { ncm: "62044300" } });
    // O nome disse a malha: nada suposto no tecido.
    expect(gerarNcm("Vestido canelado")).toMatchObject({ tecidoSuposto: null, naoSei: { ncm: "61044300" } });
  });

  test("bolsa e calçado perguntam o material, sem 'Não sei'", () => {
    expect(opcoes("Bolsa transversal")).toEqual([
      ["couro", "42022100"], ["sintetico", "42022210"], ["tecido", "42022220"], ["outro", "42022900"],
    ]);
    expect(opcoes("Sapato fechado")).toEqual([["couro", "64039990"], ["sintetico", "64029990"], ["tecido", "64041900"]]);
    expect(gerarNcm("Sapato fechado")).toMatchObject({ sobre: "material", naoSei: null, tecidoSuposto: null });
  });

  test("camiseta e meia: 'Não sei' cai no algodão", () => {
    expect(gerarNcm("Camiseta estampada")).toMatchObject({ naoSei: { material: "algodao", ncm: "61091000" }, tecidoSuposto: null });
    expect(gerarNcm("Meia soquete")).toMatchObject({ naoSei: { material: "algodao", ncm: "61159500" } });
  });

  test("boné pergunta a fibra", () => {
    expect(opcoes("Boné aba reta")).toEqual([["algodao", "65050011"], ["sintetico", "65050012"], ["outro", "65050019"]]);
    expect(suggestNcm("Boné aba reta")).toBeNull();
  });

  test("dois materiais no nome: pergunta, e o cadastro não supõe", () => {
    expect(gerarNcm("Vestido algodao e poliester")?.tipo).toBe("pergunta");
    expect(suggestNcm("Vestido algodao e poliester")).toBeNull();
    expect(gerarNcm("Bolsa couro e lona")?.tipo).toBe("pergunta");
  });

  test("jeans masculina não recebe código feminino, nem camisa social masculina", () => {
    const g = gerarNcm("Camisa social masculina");
    expect(g).toMatchObject({ tipo: "pergunta", tecidoSuposto: null });
    expect(gerarNcm("Camisa masculina")).toMatchObject({ tipo: "pergunta", tecidoSuposto: "plano" });
    expect(gerarNcm("Camisa social", { category: "Camisas masculinas" })).toMatchObject({ tipo: "pergunta" });
    expect(suggestNcm("Jaqueta de moletom")?.label).toBe("Moletom/suéter");
    expect(opcoes("Camisa social masculina")).toEqual([
      ["algodao", "62052000"], ["viscose", "62053000"], ["sintetico", "62053000"], ["outro", "62059090"],
    ]);
  });
});
