// O fundo do Painel anda, mas para no aparelho que não acompanha.
import fs from "fs";
import path from "path";
import { intervaloTipico } from "@/components/whatsapp/waVisual";

const quadros = (n: number, ms: number) => Array.from({ length: n }, () => ms);

test("o aparelho mais lento também é medido: 15 quadros por segundo dão uns 37 em 2,5 s", () => {
  expect(intervaloTipico(quadros(37, 67), false)).toBe(67);
});
test("aparelho bom, com um tropeço ou outro, continua bom", () => {
  expect(intervaloTipico([...quadros(80, 17), ...quadros(9, 90)], false)).toBe(17);
});
test("aba oculta ou quadros de menos: não conclui nada", () => {
  expect(intervaloTipico(quadros(80, 200), true)).toBeNull();
  expect(intervaloTipico(quadros(5, 200), false)).toBeNull();
});
test("a lista medida não muda de ordem", () => {
  const ds = [...quadros(6, 30), ...quadros(8, 10)];
  intervaloTipico(ds, false);
  expect(ds[0]).toBe(30);
});
test("o Painel mede com o movimento ligado e obedece ao resultado", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "components/painel-vidro/FundoDoPainel.tsx"), "utf8");
  expect(src).toContain("const anda = !useFundoPesa(quer) && quer;");
});
