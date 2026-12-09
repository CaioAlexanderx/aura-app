// ============================================================
// Etiqueta: só o preço desce ou sobe (precoYMm, 09/12/2026)
//
// Tag de 3 colunas com o preço caindo em cima do picote: a loja pediu o
// preço 0,5 mm mais baixo SEM mexer no resto. O que estes testes seguram:
//  1. sem a chave (ou 0) o HTML sai byte a byte igual ao de antes;
//  2. com 0,5 só entra a regra do preço (position relative + top), nada
//     mais muda no HTML;
//  3. o spec só guarda número diferente de 0, em décimos, até ±5 mm.
// ============================================================
import { buildLabelHtml } from "@/components/screens/estoque/labels/buildLabelHtml";
import { sanitizarMedida, customLabelPreset } from "@/components/screens/estoque/labels/customLabel";

const TAG: any = {
  id: "tag35x60", nome: "Tag 35x60 (3 col)", colunas: 3, dobraMm: 40, alturaMm: 60,
  ajusteXMm: 0, ajusteYMm: 0, larguraMm: 35, espacoLadoMm: 0, espacoLinhaMm: 0,
};
const ITENS: any[] = [{ name: "CONJUNTO INFANTIL", price: 39.99, barcode: "2001594859737", size: "", color: "", qty: 3 }];
const html = (spec: any) => buildLabelHtml(ITENS, { labelSize: "99x21", mode: "barcode", storeName: "Loja", showStoreName: true, customSpec: spec } as any);
const REGRA = ".bc-inner .price{position:relative;top:0.5mm}";

test("sem a chave ou com 0, o HTML é o de antes", () => {
  const antes = html(TAG);
  expect(antes).not.toContain("position:relative;top:");
  expect(html({ ...TAG, precoYMm: 0 })).toBe(antes);
  expect(html({ ...TAG, precoYMm: null })).toBe(antes);
});

test("com 0,5 mm só entra a regra do preço", () => {
  const antes = html(TAG);
  const depois = html({ ...TAG, precoYMm: 0.5 });
  expect(depois).toContain(REGRA);
  expect(depois.replace(REGRA, "")).toBe(antes);
});

test("sanitizarMedida: décimos, ±5 mm e 0 sem a chave", () => {
  expect(sanitizarMedida({ ...TAG, precoYMm: 0.54 })!.precoYMm).toBe(0.5);
  expect(sanitizarMedida({ ...TAG, precoYMm: -9 })!.precoYMm).toBe(-5);
  expect("precoYMm" in sanitizarMedida({ ...TAG, precoYMm: 0 })!).toBe(false);
  expect("precoYMm" in sanitizarMedida(TAG)!).toBe(false);
  expect(customLabelPreset({ ...TAG, precoYMm: 0.5 }).precoYMm).toBe(0.5);
  expect("precoYMm" in customLabelPreset(TAG)).toBe(false);
});
