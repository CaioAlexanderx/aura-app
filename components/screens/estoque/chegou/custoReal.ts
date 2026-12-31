// ============================================================
// AURA. — "Chegou mercadoria": custo real do item da nota (30/12/2026)
//
// O custo de um item não é só o valor do produto na nota. O lojista também
// paga ao fornecedor, na mesma nota, o IPI, o ICMS-ST (e o FCP-ST), o frete,
// o seguro e as outras despesas, e esses valores já vêm rateados por item no
// XML. Quem aplica o markup sobre o valor do produto sozinho perde margem.
//
//   custo real = vProd − vDesc + vIPI + vICMSST + vFCPST + vFrete + vSeg
//                + vOutro + vII
//
// ICMS próprio, PIS, Cofins, IBS e CBS ficam guardados como informação.
// No Simples Nacional não viram crédito; para Lucro Presumido ou Real, o
// crédito é uma segunda etapa (não é descontado aqui).
//
// Puro (Element do DOMParser): roda no navegador e no jsdom dos testes.
// ============================================================

/** Valores do item, já como totais da linha (não por unidade). */
export type ImpostosDoItem = {
  /** vProd − vDesc: o que a nota cobra pelo produto. */
  produtos: number;
  desconto: number;
  /** O que soma ao custo. */
  ipi: number;
  icmsSt: number;
  fcpSt: number;
  frete: number;
  seguro: number;
  outras: number;
  /** Imposto de importação (nota de importação; raro no varejo). */
  ii: number;
  /** Só informação (não soma ao custo). */
  icms: number;
  pis: number;
  cofins: number;
  /** Reforma tributária: grupos IBSCBS das notas de 2026 em diante. */
  ibs: number;
  cbs: number;
};

export type AcrescimosDaNota = {
  ipi: number;
  icmsSt: number;
  fcpSt: number;
  frete: number;
  seguro: number;
  outras: number;
  ii: number;
  /** Soma de tudo acima. */
  total: number;
};

export const CAMPOS_DO_CUSTO = ["ipi", "icmsSt", "fcpSt", "frete", "seguro", "outras", "ii"] as const;
export const CAMPOS_INFORMATIVOS = ["icms", "pis", "cofins", "ibs", "cbs"] as const;

const r2 = (n: number) => Math.round(n * 100) / 100;

function num(v: string | null | undefined): number {
  const n = parseFloat(String(v || "").trim());
  return Number.isFinite(n) ? n : 0;
}

/** Soma o texto de todos os elementos que casam (o grupo pode repetir). */
function soma(el: Element | null, seletor: string): number {
  if (!el) return 0;
  let s = 0;
  el.querySelectorAll(seletor).forEach((x) => { s += num(x.textContent); });
  return r2(s);
}

/** Lê os valores de um <det> da NF-e. */
export function lerImpostosDoItem(det: Element): ImpostosDoItem {
  const prod = det.querySelector("prod");
  const imposto = det.querySelector("imposto");
  const vProd = soma(prod, "vProd");
  const desconto = soma(prod, "vDesc");
  const ibsUf = soma(imposto, "IBSCBS gIBSUF > vIBSUF");
  const ibsMun = soma(imposto, "IBSCBS gIBSMun > vIBSMun");
  const ibsTotal = soma(imposto, "IBSCBS vIBS");
  return {
    produtos: r2(Math.max(0, vProd - desconto)),
    desconto,
    frete: soma(prod, "vFrete"),
    seguro: soma(prod, "vSeg"),
    outras: soma(prod, "vOutro"),
    // IPI destacado (IPITrib); a devolução de IPI fica fora (impostoDevol).
    ipi: soma(imposto, "IPI vIPI"),
    // ICMS-ST cobrado nesta nota (CST 10, 30, 70, 90; CSOSN 201, 202, 900).
    // O ST retido antes (vICMSSTRet, CST 60 e CSOSN 500) já está no preço.
    icmsSt: soma(imposto, "ICMS vICMSST"),
    fcpSt: soma(imposto, "ICMS vFCPST"),
    ii: soma(imposto, "II vII"),
    icms: soma(imposto, "ICMS vICMS"),
    pis: soma(imposto, "PIS vPIS"),
    cofins: soma(imposto, "COFINS vCOFINS"),
    ibs: ibsTotal > 0 ? ibsTotal : r2(ibsUf + ibsMun),
    cbs: soma(imposto, "IBSCBS gCBS > vCBS"),
  };
}

/** O que a nota cobra além do produto, na linha. */
export function acrescimoDoItem(i: ImpostosDoItem): number {
  return r2(CAMPOS_DO_CUSTO.reduce((s, k) => s + (Number(i[k]) || 0), 0));
}

/** Total da linha com tudo o que o lojista paga ao fornecedor. */
export function custoRealDoItem(i: ImpostosDoItem): number {
  return r2(i.produtos + acrescimoDoItem(i));
}

/** O item traz algum valor de imposto ou despesa (para guardar)? */
export function temAlgumValor(i: ImpostosDoItem): boolean {
  return acrescimoDoItem(i) > 0 || CAMPOS_INFORMATIVOS.some((k) => Number(i[k]) > 0);
}

/** Soma dos acréscimos de todos os itens. */
export function acrescimosDaNota(itens: Array<{ impostos?: ImpostosDoItem }>): AcrescimosDaNota {
  const a: AcrescimosDaNota = { ipi: 0, icmsSt: 0, fcpSt: 0, frete: 0, seguro: 0, outras: 0, ii: 0, total: 0 };
  for (const it of itens) {
    if (!it.impostos) continue;
    for (const k of CAMPOS_DO_CUSTO) a[k] = r2(a[k] + (Number(it.impostos[k]) || 0));
  }
  a.total = r2(CAMPOS_DO_CUSTO.reduce((s, k) => s + a[k], 0));
  return a;
}

const NOMES: Record<(typeof CAMPOS_DO_CUSTO)[number], string> = {
  ipi: "IPI", icmsSt: "ICMS-ST", fcpSt: "FCP-ST", frete: "frete", seguro: "seguro", outras: "outras despesas", ii: "imposto de importação",
};

/** "IPI R$ 12,00, ICMS-ST R$ 30,50 e frete R$ 8,00" (só o que veio). */
export function oQueSomouAoCusto(a: Pick<AcrescimosDaNota, (typeof CAMPOS_DO_CUSTO)[number]>, brl: (n: number) => string): string {
  const partes = CAMPOS_DO_CUSTO.filter((k) => Number(a[k]) > 0).map((k) => NOMES[k] + " " + brl(a[k]));
  if (partes.length <= 1) return partes.join("");
  return partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1];
}

type LinhaComImpostos = { quantidade: number; total: number; impostos?: ImpostosDoItem };

/**
 * O que vai ao servidor junto do item (cost_detail): os valores POR UNIDADE
 * (4 casas), só os que vieram, somando as linhas da nota que formam o item
 * (no passo por modelo, uma célula pode juntar várias linhas).
 *
 * null quando nenhuma linha traz imposto ou despesa, quando o custo não vai,
 * ou quando o custo que vai não é mais o custo real da nota (a pessoa
 * corrigiu): aí o detalhe não explicaria o custo gravado.
 */
export function detalheDasLinhas(linhas: LinhaComImpostos[], custoQueVai: number | null | undefined): Record<string, number> | null {
  if (!linhas.length || custoQueVai === null || custoQueVai === undefined || !(Number(custoQueVai) > 0)) return null;
  if (!linhas.some((l) => l.impostos && temAlgumValor(l.impostos))) return null;
  const q = linhas.reduce((s, l) => s + (Number(l.quantidade) || 0), 0);
  if (!(q > 0)) return null;
  const somado: ImpostosDoItem = {
    produtos: 0, desconto: 0, ipi: 0, icmsSt: 0, fcpSt: 0, frete: 0, seguro: 0, outras: 0, ii: 0, icms: 0, pis: 0, cofins: 0, ibs: 0, cbs: 0,
  };
  for (const l of linhas) {
    const i = l.impostos;
    if (!i) { somado.produtos += Number(l.total) || 0; continue; }
    for (const k of Object.keys(somado) as Array<keyof ImpostosDoItem>) somado[k] += Number(i[k]) || 0;
  }
  const por = (v: number) => Math.round((v / q) * 10000) / 10000;
  const real = por(custoRealDoItem(somado));
  if (Math.abs(real - Number(custoQueVai)) > 0.011) return null;
  const out: Record<string, number> = { produto: por(somado.produtos) };
  if (somado.desconto > 0) out.desconto = por(somado.desconto);
  for (const k of [...CAMPOS_DO_CUSTO, ...CAMPOS_INFORMATIVOS]) {
    if (somado[k] > 0) out[CHAVES_DO_SERVIDOR[k]] = por(somado[k]);
  }
  out.custo_real = real;
  return out;
}

/** Nomes das chaves no servidor (Aura-backend, stock_movements.cost_detail). */
export const CHAVES_DO_SERVIDOR: Record<(typeof CAMPOS_DO_CUSTO)[number] | (typeof CAMPOS_INFORMATIVOS)[number], string> = {
  ipi: "ipi", icmsSt: "icms_st", fcpSt: "fcp_st", frete: "frete", seguro: "seguro", outras: "outras", ii: "ii",
  icms: "icms", pis: "pis", cofins: "cofins", ibs: "ibs", cbs: "cbs",
};

const NOMES_DO_SERVIDOR: Array<[string, string]> = [
  ["ipi", "IPI"], ["icms_st", "ICMS-ST"], ["fcp_st", "FCP-ST"], ["frete", "frete"], ["seguro", "seguro"], ["outras", "outras despesas"], ["ii", "II"],
];
const INFORMATIVOS_DO_SERVIDOR: Array<[string, string]> = [["icms", "ICMS"], ["pis", "PIS"], ["cofins", "Cofins"], ["ibs", "IBS"], ["cbs", "CBS"]];

/**
 * Ficha do produto ("Compras deste produto"): o detalhe gravado na entrada,
 * em texto, nos totais da entrada (quantidade × valor por unidade), que são
 * os números do DANFE. `custo`: "Nota R$ 279,30 + IPI R$ 14,25 = R$ 293,55
 * (R$ 29,355 cada)"; `informativo`: os impostos que vieram na nota e não
 * entram no custo.
 */
export function textoDoDetalhe(
  d: Record<string, number> | null | undefined, quantidade: number | null | undefined, brl: (n: number) => string,
): { custo: string | null; informativo: string | null } {
  const q = Number(quantidade);
  if (!d || typeof d !== "object" || !(Number(d.custo_real) > 0) || !(q > 0)) return { custo: null, informativo: null };
  const tot = (k: string) => r2((Number(d[k]) || 0) * q);
  const somas = NOMES_DO_SERVIDOR.filter(([k]) => tot(k) > 0).map(([k, nome]) => nome + " " + brl(tot(k)));
  const total = r2(tot("produto") + NOMES_DO_SERVIDOR.reduce((s, [k]) => s + tot(k), 0));
  const custo = somas.length
    ? "Nota " + brl(tot("produto")) + " + " + somas.join(" + ") + " = " + brl(total) + (q !== 1 ? " (" + brl(Number(d.custo_real)) + " cada)" : "")
    : null;
  const info = INFORMATIVOS_DO_SERVIDOR.filter(([k]) => tot(k) > 0).map(([k, nome]) => nome + " " + brl(tot(k)));
  const informativo = info.length
    ? "Também na nota, fora do custo: " + (info.length === 1 ? info[0] : info.slice(0, -1).join(", ") + " e " + info[info.length - 1])
    : null;
  return { custo, informativo };
}
