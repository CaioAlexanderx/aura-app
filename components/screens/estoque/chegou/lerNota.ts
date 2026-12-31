// ============================================================
// AURA. — "Chegou mercadoria": leitura do arquivo da nota (XML da NF-e)
//
// Card A3 da estimativa p-171: o leitor de hoje (DanfeImportModal +
// utils/matconPurchaseReceipt.lerNotaDoFornecedor) não traz o código de
// barras (cEAN), o código do item no fornecedor (cProd) nem a chave da
// nota (chNFe). Este leitor traz tudo numa passada, sem ir ao servidor.
// O DanfeImportModal não muda (continua sendo o caminho do Matcon).
//
// Puro (DOMParser): roda no navegador e no jsdom dos testes.
//
// 30/12/2026 (custo real): custoUnitario e total passam a ser o CUSTO REAL
// do item (com IPI, ICMS-ST, FCP-ST, frete, seguro e outras despesas que a
// nota cobra junto; ver custoReal.ts). Quando a nota traz algum desses
// valores, o item ganha `custoDaNota` (só o produto, por unidade) e
// `impostos` (os valores da linha). Nota sem nenhum deles: o item fica
// exatamente como antes.
// ============================================================
import { lerImpostosDoItem, acrescimoDoItem, custoRealDoItem, temAlgumValor, type ImpostosDoItem } from "./custoReal";

export type ItemDaNota = {
  /** Posição na nota (det nItem), começando em 1. */
  n: number;
  /** xProd, como veio. */
  descricao: string;
  /** cProd: o código do item no fornecedor. */
  codigoFornecedor: string | null;
  /** cEAN (ou cEANTrib), só dígitos; null para "SEM GTIN" ou vazio. */
  codigoBarras: string | null;
  ncm: string | null;
  /** CEST do mesmo produto do NCM, com 7 números; senão null. */
  cest?: string | null;
  /** uCom ("UN", "CX", "PCT"…). */
  unidade: string | null;
  quantidade: number;
  /** Custo real de cada um: com o desconto e com o que a nota cobra junto
   *  (IPI, ICMS-ST, FCP-ST, frete, seguro, outras despesas). */
  custoUnitario: number;
  /** Custo real da linha (vProd − vDesc + acréscimos). */
  total: number;
  /** Só quando a nota cobra algo além do produto: o valor do produto por
   *  unidade (vProd − vDesc, dividido pela quantidade). */
  custoDaNota?: number;
  /** Só quando a nota traz algum imposto ou despesa no item. */
  impostos?: ImpostosDoItem;
  /** 18/12/2026 (perfumaria, fase 1): grupo `rastro` do item (o primeiro).
   *  nLote e dVal ("aaaa-mm-dd"); ausentes quando a nota não traz. */
  lote?: string;
  validade?: string;
  /** 28/12/2026 (material de construção): uTrib e qTrib, só quando a nota
   *  traz uma segunda medida ("2 RL" que são "200 M"). */
  unidadeTributavel?: string;
  quantidadeTributavel?: number;
};

export type NotaLida = {
  numero: string;
  serie: string | null;
  /** 44 dígitos, ou null quando o arquivo não traz. */
  chave: string | null;
  /** "aaaa-mm-dd" da emissão, ou null. */
  emitidaEm: string | null;
  emitente: { nome: string; cnpj: string | null; telefone: string | null };
  /** Custo real dos produtos (ICMSTot vProd − vDesc + vIPI + vST + vFCPST +
   *  vFrete + vSeg + vOutro + vII); null se não vier. É o que a soma das
   *  linhas tem que bater. */
  totalDosProdutos: number | null;
  /** Só quando a nota cobra algo além dos produtos: ICMSTot vProd − vDesc. */
  totalSoDosProdutos?: number | null;
  /** Valor total da nota (vNF); null se não vier. */
  totalDaNota: number | null;
  itens: ItemDaNota[];
};

export type LeituraDaNota = { ok: true; nota: NotaLida } | { ok: false; motivo: "pdf" | "nao_e_nota" };

const so = (v: string | null | undefined) => (v || "").replace(/\D/g, "");

function num(v: string | null | undefined): number {
  const n = parseFloat(String(v || "").trim());
  return Number.isFinite(n) ? n : 0;
}

function texto(el: Element | Document | null, seletores: string[]): string {
  if (!el) return "";
  for (const sel of seletores) {
    const t = el.querySelector(sel)?.textContent?.trim();
    if (t) return t;
  }
  return "";
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Código de barras útil: só dígitos, 8 a 14, nunca "SEM GTIN". */
export function codigoDeBarrasDaNota(v: string | null | undefined): string | null {
  const d = so(v);
  if (d.length < 8 || d.length > 14) return null;
  if (/^0+$/.test(d)) return null;
  return d;
}

/** O arquivo é um PDF? (pelo nome ou pelo começo do conteúdo) */
export function pareceUmPdf(nome: string | null | undefined, conteudo: string | null | undefined): boolean {
  if (nome && /\.pdf$/i.test(nome.trim())) return true;
  return !!conteudo && conteudo.slice(0, 1024).trimStart().startsWith("%PDF");
}

function cestDaNota(v: string): string | null {
  const d = so(v);
  return d.length === 7 ? d : null;
}

export function lerNota(xml: string, nomeDoArquivo?: string | null): LeituraDaNota {
  if (pareceUmPdf(nomeDoArquivo, xml)) return { ok: false, motivo: "pdf" };
  if (!xml || !/<\s*(?:[\w-]+:)?(?:infNFe|NFe|nfeProc)\b/.test(xml)) return { ok: false, motivo: "nao_e_nota" };
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(xml, "text/xml");
  } catch {
    return { ok: false, motivo: "nao_e_nota" };
  }
  if (doc.getElementsByTagName("parsererror").length) return { ok: false, motivo: "nao_e_nota" };

  const itens: ItemDaNota[] = [];
  doc.querySelectorAll("det").forEach((det, i) => {
    const prod = det.querySelector("prod");
    if (!prod) return;
    const descricao = texto(prod, ["xProd"]);
    if (!descricao) return;
    const quantidade = num(texto(prod, ["qCom"]));
    const vProd = num(texto(prod, ["vProd"]));
    const vDesc = num(texto(prod, ["vDesc"]));
    const doProduto = r2(Math.max(0, vProd - vDesc));
    const vUn = num(texto(prod, ["vUnCom"]));
    const custoDoProduto = quantidade > 0 && vDesc > 0 ? Math.round((doProduto / quantidade) * 10000) / 10000 : vUn;
    // Custo real: o que a nota cobra junto do produto, já rateado no item.
    const impostos = lerImpostosDoItem(det);
    const acrescimo = acrescimoDoItem(impostos);
    const total = acrescimo > 0 ? custoRealDoItem(impostos) : doProduto;
    const custoUnitario = acrescimo > 0 && quantidade > 0 ? Math.round((total / quantidade) * 10000) / 10000 : custoDoProduto;
    const doCusto = temAlgumValor(impostos)
      ? { ...(acrescimo > 0 ? { custoDaNota: custoDoProduto } : {}), impostos } : {};
    const nItem = parseInt(det.getAttribute("nItem") || "", 10);
    // Perfumaria, fase 1: lote e validade do fornecedor (rastro), quando vierem.
    const rastro = prod.querySelector("rastro");
    const doRastro: { lote?: string; validade?: string } = {};
    if (rastro) {
      const nLote = texto(rastro, ["nLote"]).slice(0, 40);
      const dVal = texto(rastro, ["dVal"]);
      if (nLote) doRastro.lote = nLote;
      if (/^\d{4}-\d{2}-\d{2}$/.test(dVal)) doRastro.validade = dVal;
    }
    // Segunda medida da nota, quando é outra (material de construção).
    const uTrib = texto(prod, ["uTrib"]);
    const qTrib = num(texto(prod, ["qTrib"]));
    const segunda = uTrib && qTrib > 0 && uTrib.toUpperCase() !== texto(prod, ["uCom"]).toUpperCase()
      ? { unidadeTributavel: uTrib, quantidadeTributavel: qTrib } : {};
    itens.push({
      n: Number.isFinite(nItem) ? nItem : i + 1,
      descricao,
      codigoFornecedor: texto(prod, ["cProd"]) || null,
      codigoBarras: codigoDeBarrasDaNota(texto(prod, ["cEAN"])) || codigoDeBarrasDaNota(texto(prod, ["cEANTrib"])),
      ncm: so(texto(prod, ["NCM"])) || null,
      cest: cestDaNota(texto(prod, ["CEST"])),
      unidade: texto(prod, ["uCom"]) || null,
      quantidade,
      custoUnitario,
      total,
      ...doRastro,
      ...segunda,
      ...doCusto,
    });
  });
  if (!itens.length) return { ok: false, motivo: "nao_e_nota" };

  // Chave: protNFe/infProt/chNFe ou o Id do infNFe ("NFe" + 44 dígitos).
  let chave = so(texto(doc, ["infProt > chNFe", "chNFe"]));
  if (chave.length !== 44) chave = so(doc.querySelector("infNFe")?.getAttribute("Id"));
  const emissao = texto(doc, ["ide > dhEmi", "ide > dEmi"]);
  const vProdTot = texto(doc, ["ICMSTot > vProd"]);
  const vDescTot = texto(doc, ["ICMSTot > vDesc"]);
  const vNF = texto(doc, ["ICMSTot > vNF"]);
  const doTotal = (campo: string) => num(texto(doc, ["ICMSTot > " + campo]));
  const acrescimosDoTotal = r2(["vIPI", "vST", "vFCPST", "vFrete", "vSeg", "vOutro", "vII"].reduce((s, c) => s + doTotal(c), 0));
  const soDosProdutos = vProdTot ? r2(num(vProdTot) - num(vDescTot)) : null;

  return {
    ok: true,
    nota: {
      numero: texto(doc, ["ide > nNF", "nNF"]),
      serie: texto(doc, ["ide > serie"]) || null,
      chave: chave.length === 44 ? chave : null,
      emitidaEm: /^\d{4}-\d{2}-\d{2}/.test(emissao) ? emissao.slice(0, 10) : null,
      emitente: {
        nome: texto(doc, ["emit > xFant", "emit > xNome"]) || texto(doc, ["emit > xNome"]),
        // Produtor rural vem com CPF no lugar do CNPJ.
        cnpj: so(texto(doc, ["emit > CNPJ", "emit > CPF"])) || null,
        telefone: so(texto(doc, ["emit > enderEmit > fone"])) || null,
      },
      totalDosProdutos: soDosProdutos === null ? null : r2(soDosProdutos + acrescimosDoTotal),
      ...(acrescimosDoTotal > 0 ? { totalSoDosProdutos: soDosProdutos } : {}),
      totalDaNota: vNF ? r2(num(vNF)) : null,
      itens,
    },
  };
}
