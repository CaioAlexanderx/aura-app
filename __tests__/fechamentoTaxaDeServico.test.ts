// ============================================================
// AURA. — Taxa de serviço (10%) no fechamento do caixa (16/12/2026)
// Adegas e Bares, fase 0, item 1: só o cálculo, sem feature nova. O backend
// soma a linha "Taxa de serviço (10%)" das vendas do período
// (total_taxa_servico); o relatório mostra um quadro a mais quando há.
//
//   1. Sem taxa (0 ou ausente): o HTML sai byte a byte igual ao de antes.
//   2. Com taxa: o quadro "Taxa de serviço (10%)" com o valor.
//   3. Reimpressão: o detalhe da sessão leva o total para o relatório.
// ============================================================
import fs from "fs";
import path from "path";
import { buildCashClosePdfHtml } from "@/utils/cashClosePdf";
import { dadosDoFechamentoReimpresso } from "@/utils/fechamentoReimpresso";
import { ENTRADAS_SEM_TROCA } from "./__fixtures__/cashClose/entradasSemTroca";
import { comAssinatura } from "./__fixtures__/cashClose/comAssinatura";

const FIX_DIR = path.join(__dirname, "__fixtures__", "cashClose");
const { nome, data } = ENTRADAS_SEM_TROCA[0];
// 18/12/2026: o gravado + a assinatura da Aura (única mudança desde então).
const antes = comAssinatura(fs.readFileSync(path.join(FIX_DIR, nome + ".html"), "utf8"));

test("sem taxa: igual ao relatório de antes", () => {
  expect(buildCashClosePdfHtml({ ...data, taxaServico: 0 })).toBe(antes);
  expect(buildCashClosePdfHtml({ ...data, taxaServico: undefined })).toBe(antes);
});

test("com taxa: um quadro a mais, com o rótulo que o lojista já conhece", () => {
  const html = buildCashClosePdfHtml({ ...data, taxaServico: 8.4 });
  expect(html).toContain('<div class="l">Taxa de serviço (10%)</div>');
  expect(html).toMatch(/Taxa de serviço \(10%\)<\/div><div class="v">R\$\s?8,40</);
  // Só o quadro novo muda: tirando ele, o resto é o relatório de antes.
  const semQuadro = html.replace(/<div class="kpi"><div class="l">Taxa de serviço \(10%\)<\/div><div class="v">[^<]*<\/div><\/div>/, "");
  expect(semQuadro).toBe(antes);
});

test("reimpressão: o total da sessão vai para o relatório", () => {
  const r = dadosDoFechamentoReimpresso(
    { id: "0f5e2c1a-0000-0000-0000-000000000000", opened_at: "2026-12-16T12:00:00.000Z", total_taxa_servico: "8.40" } as any,
    { companyName: "Bar de teste" },
  );
  expect(r.taxaServico).toBe(8.4);
  const semTaxa = dadosDoFechamentoReimpresso(
    { id: "0f5e2c1a-0000-0000-0000-000000000000", opened_at: "2026-12-16T12:00:00.000Z" } as any,
    { companyName: "Bar de teste" },
  );
  expect(semTaxa.taxaServico).toBe(0);
});
