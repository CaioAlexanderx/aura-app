// ============================================================================
// AURA. — Minha etiqueta em folha A4 (opt-in)
//
// Caso: folha A4 de 65 etiquetas de 38,2 x 21,2 mm (5 colunas x 13 linhas,
// coladas, margem esquerda 9,5 mm e de cima 10,7 mm).
//
// O que este arquivo trava:
//   1. sem folhaA4 o HTML da medida de rolo sai byte a byte igual ao de antes
//      (hash do HTML gerado pelo código anterior à folha);
//   2. 65 etiquetas = 1 folha; 66 = 2 folhas;
//   3. "Começar na etiqueta nº": as posições anteriores ficam em branco só na
//      1ª folha;
//   4. geometria (posição da etiqueta 1 e da 65 em mm, pelas margens);
//   5. sanitização, atalho e a conta de "cabe na A4".
// ============================================================================
import { createHash } from "crypto";
import {
  ATALHO_FOLHA_65, comFolhaA4, customLabelPreset, erroDaFolha, etiquetasPorFolha, medidasDaFolha, sanitizarMedida,
  type CustomLabelSpec,
} from "@/components/screens/estoque/labels/customLabel";
import { buildLabelHtml, buildCustomLabelTestHtml, comecoDaFolha, labelPreviewGeometry } from "@/components/screens/estoque/labels/buildLabelHtml";

const FOLHA: CustomLabelSpec = {
  id: "folha65", larguraMm: 38.2, alturaMm: 21.2, colunas: 5, espacoLadoMm: 0, espacoLinhaMm: 0,
  ajusteXMm: 0, ajusteYMm: 0, folhaA4: true, linhas: 13, margemEsquerdaMm: 9.5, margemTopoMm: 10.7,
};
const ROLO: CustomLabelSpec = {
  id: "rolo", larguraMm: 40, alturaMm: 25, colunas: 2, espacoLadoMm: 2, espacoLinhaMm: 2.5, ajusteXMm: -1.2, ajusteYMm: 0.5,
};
const ROLO_PE: CustomLabelSpec = { ...ROLO, id: "rolo-pe", paginaEmPe: true, barrasTermicas: true };
const ROLO_BOUTIQUE: CustomLabelSpec = { ...ROLO, id: "rolo-b", estilo: "boutique", colunas: 3, larguraMm: 33, alturaMm: 21 };
const item = (qty: number) => [{ name: "Camiseta Básica", price: 59.9, barcode: "7891234567895", size: "M", color: "Azul", qty }];
const OPTS = { mode: "barcode" as const, storeName: "Loja Teste", showStoreName: true };
const html = (spec: CustomLabelSpec, qty: number, extra: object = {}) => buildLabelHtml(item(qty), { ...OPTS, customSpec: spec, ...extra });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const folhas = (h: string) => h.split('<div class="folha">').length - 1;
const celulas = (h: string) => (h.match(/<td class="cell"/g) || []).length;
const brancas = (h: string) => (h.match(/<td class="cell"><\/td>/g) || []).length;

describe("sem folhaA4 nada muda (medida de rolo)", () => {
  // Hashes do HTML gerado pelo código de ANTES da folha A4 (origin/main).
  const ESPERADO: Record<string, string> = {
    rolo: "7f24f7c032b3d5f01923107c65bba1aeaa67cc002d317f38ac341153c4325e73", "rolo-pe": "663c56bf5786d45f88a733d61a477b18f23355e8ea99217b3f4f2fb796acd331", "rolo-b": "6497bc81d1be11369f31d3482fe8a5cb01670ea5652c15538c82171efd26194c", "rolo-teste": "10b4384299d6d86fe99143704f588e01aae4f78577ac98a2a884c96fc1bcce29",
  };
  it("HTML idêntico ao de antes", () => {
    const got: Record<string, string> = {
      rolo: sha(html(ROLO, 7)), "rolo-pe": sha(html(ROLO_PE, 7)), "rolo-b": sha(html(ROLO_BOUTIQUE, 7)),
      "rolo-teste": sha(buildCustomLabelTestHtml(ROLO)),
    };
    if (process.env.IMPRIMIR_HASHES) console.log("HASHES " + JSON.stringify(got));
    expect(got).toEqual(ESPERADO);
  });
  it("o HTML do rolo não tem nada de folha", () => {
    const h = html(ROLO, 7);
    expect(h).not.toContain("folha");
    expect(h).not.toContain("210mm");
  });
  it("as chaves da folha não entram no spec de rolo", () => {
    const s = sanitizarMedida({ ...ROLO, linhas: 9, margemTopoMm: 5, margemEsquerdaMm: 5, folhaA4: false }) as CustomLabelSpec;
    expect(s).toEqual(ROLO);
    expect(Object.keys(s)).not.toContain("folhaA4");
  });
  it("sem folha, colunas continua de 1 a 3", () => {
    expect((sanitizarMedida({ ...ROLO, colunas: 6 }) as CustomLabelSpec).colunas).toBe(3);
  });
});

describe("folha A4 de 65 etiquetas", () => {
  it("65 etiquetas = 1 folha, 65 posições, nenhuma em branco", () => {
    const h = html(FOLHA, 65);
    expect(folhas(h)).toBe(1);
    expect(celulas(h)).toBe(65);
    expect(brancas(h)).toBe(0);
    expect(h).toContain("@page{margin:0;size:210mm 297mm}");
  });
  it("66 etiquetas = 2 folhas (a 2ª com 1 etiqueta; só fecha a linha em branco)", () => {
    const h = html(FOLHA, 66);
    expect(folhas(h)).toBe(2);
    expect(celulas(h)).toBe(70);
    expect(brancas(h)).toBe(4);
    expect(h).toContain("66 etiquetas");
  });
  it("uma etiqueta só = 1 folha", () => {
    expect(folhas(html(FOLHA, 1))).toBe(1);
  });
  it("começar na 10 deixa 9 posições em branco só na 1ª folha", () => {
    const h = html(FOLHA, 70, { comecarNaEtiqueta: 10 });
    const partes = h.split('<div class="folha">').slice(1);
    expect(partes).toHaveLength(2); // 9 + 70 = 79 posições -> 2 folhas
    expect(brancas(partes[0])).toBe(9);
    expect(partes[0]).toMatch(/<table[^>]*>\s*<tr>(<td class="cell"><\/td>){5}<\/tr>/); // 1ª linha toda em branco
    expect(brancas(partes[1])).toBe(1); // só fecha a última linha
    // as 56 etiquetas da 1ª folha + 14 da 2ª
    expect((partes[0].match(/data-code=/g) || []).length).toBe(56);
    expect((partes[1].match(/data-code=/g) || []).length).toBe(14);
  });
  it("começar na 1 (ou sem a opção) é igual ao padrão", () => {
    expect(html(FOLHA, 10, { comecarNaEtiqueta: 1 })).toBe(html(FOLHA, 10));
  });
  it("começar fora da faixa fica dentro da folha", () => {
    expect(comecoDaFolha(undefined, 65)).toBe(1);
    expect(comecoDaFolha("abc", 65)).toBe(1);
    expect(comecoDaFolha(0, 65)).toBe(1);
    expect(comecoDaFolha(999, 65)).toBe(65);
    expect(comecoDaFolha("10", 65)).toBe(10);
  });
  it("começar na 65: só a última posição da 1ª folha tem etiqueta", () => {
    const h = html(FOLHA, 2, { comecarNaEtiqueta: 65 });
    const partes = h.split('<div class="folha">').slice(1);
    expect(brancas(partes[0])).toBe(64);
    expect((partes[0].match(/data-code=/g) || []).length).toBe(1);
    expect((partes[1].match(/data-code=/g) || []).length).toBe(1);
  });

  describe("geometria em mm", () => {
    const h = html(FOLHA, 65);
    it("a grade nasce nas margens e a etiqueta tem o tamanho certo", () => {
      expect(h).toMatch(/\.folha table\{position:absolute;left:9\.5mm;top:10\.7mm\}/);
      expect(h).toMatch(/\.cell\{width:38\.2mm;height:21\.2mm;/);
      expect(h).toMatch(/table\{border-collapse:collapse;width:191mm;table-layout:fixed\}tr\{height:21\.2mm/);
    });
    it("etiqueta 1 em (9,5; 10,7) e a 65 termina em (200,5; 286,3) dentro da A4", () => {
      const p = customLabelPreset(FOLHA);
      const larg = p.pageWidthMm, alt = 13 * p.pageHeightMm;
      expect(p.cols).toBe(5);
      expect(9.5 + larg).toBeCloseTo(200.5, 5);
      expect(10.7 + alt).toBeCloseTo(286.3, 5);
      expect(9.5 + larg).toBeLessThanOrEqual(210);
      expect(10.7 + alt).toBeLessThanOrEqual(297);
      const m = medidasDaFolha(FOLHA);
      expect(m.larguraMm).toBe(200.5);
      expect(m.alturaMm).toBe(286.3);
    });
    it("cada folha é uma caixa de 210 mm com quebra de página", () => {
      expect(h).toMatch(/\.folha\{width:210mm;height:296\.5mm;overflow:hidden;position:relative;page-break-after:always/);
      expect(h).toContain(".folha:last-child{page-break-after:auto");
    });
    it("ajuste X/Y (calibração) vale como no rolo", () => {
      const a = html({ ...FOLHA, ajusteXMm: 1.5, ajusteYMm: -0.5 }, 3);
      expect(a).toContain("transform:translate(1.5mm,-0.5mm)");
      const b = html({ ...FOLHA, ajusteXMm: 1.5 }, 3);
      expect(b).toContain("transform:translateX(1.5mm)");
    });
    it("espaços entre colunas e linhas entram na grade", () => {
      const p = customLabelPreset({ ...FOLHA, larguraMm: 36, alturaMm: 20, espacoLadoMm: 2, espacoLinhaMm: 1.5 });
      expect(p.pageWidthMm).toBe(5 * 36 + 4 * 2);
      expect(p.pageHeightMm).toBe(21.5);
      expect(p.colGapMm).toBe(2);
    });
  });

  it("o teste de posição mostra a moldura em todas as posições da folha", () => {
    const t = buildCustomLabelTestHtml(FOLHA);
    expect(celulas(t)).toBe(65);
    expect(folhas(t)).toBe(1);
  });
  it("a prévia mostra a 1ª folha A4 (e respeita 'começar na')", () => {
    const g = labelPreviewGeometry(item(100), { ...OPTS, customSpec: FOLHA });
    expect(g).toEqual({ rows: 13, labels: 65, widthMm: 210, heightMm: 297 });
    const g2 = labelPreviewGeometry(item(100), { ...OPTS, customSpec: FOLHA, comecarNaEtiqueta: 10 });
    expect(g2.labels).toBe(56);
  });
});

describe("spec da folha", () => {
  it("sanitiza: colunas até 8, linhas 1-40, margens 0-40, uma casa decimal", () => {
    const s = sanitizarMedida({ ...FOLHA, colunas: 12, linhas: 99, margemEsquerdaMm: 99, margemTopoMm: 10.74 }) as CustomLabelSpec;
    expect(s.colunas).toBe(8);
    expect(s.linhas).toBe(40);
    expect(s.margemEsquerdaMm).toBe(40);
    expect(s.margemTopoMm).toBe(10.7);
  });
  it("folha sem linhas/margens cai em 1 linha e margem 0", () => {
    const s = sanitizarMedida({ id: "x", larguraMm: 30, alturaMm: 20, folhaA4: true }) as CustomLabelSpec;
    expect(s).toMatchObject({ folhaA4: true, linhas: 1, margemEsquerdaMm: 0, margemTopoMm: 0 });
  });
  it("o atalho de 65 é 5 x 13, 2,5 mm entre colunas, margens 4,5 e 10,7, e cabe na A4 centrado", () => {
    expect(ATALHO_FOLHA_65).toEqual({ larguraMm: 38.2, alturaMm: 21.2, colunas: 5, linhas: 13, espacoLadoMm: 2.5, espacoLinhaMm: 0, margemEsquerdaMm: 4.5, margemTopoMm: 10.7 });
    expect(medidasDaFolha(ATALHO_FOLHA_65)).toEqual({ larguraMm: 205.5, alturaMm: 286.3 });
    expect(etiquetasPorFolha(ATALHO_FOLHA_65)).toBe(65);
    expect(erroDaFolha(FOLHA)).toBeNull();
  });
  it("recusa folha que não cabe na A4 (largura ou altura), em português", () => {
    expect(erroDaFolha({ ...FOLHA, margemEsquerdaMm: 20 })).toMatch(/largura da folha A4/);
    expect(erroDaFolha({ ...FOLHA, margemTopoMm: 30 })).toMatch(/altura da folha A4/);
    expect(erroDaFolha(ROLO)).toBeNull();
  });
  it("comFolhaA4 liga e desliga sem deixar lixo", () => {
    const on = comFolhaA4(ROLO, true);
    expect(on).toMatchObject({ folhaA4: true, linhas: 1, margemEsquerdaMm: 0, margemTopoMm: 0 });
    expect(comFolhaA4(on, false)).toEqual(ROLO);
    expect(comFolhaA4(FOLHA, false).colunas).toBe(3);
  });
});
