// "Baixar a lista": a planilha do filtro e do período da tela.
// SheetJS chega por parâmetro (require na hora do clique), como em Vendas.
import { FORMATO_QTD, FORMATO_VALOR, dataHoraSP, type Celula } from "@/utils/planilhaDeVendas";
import type { LinhaDoHistorico } from "../tipos";
import { nomeDaLinha, textoNoLugar } from "./linhas";
import { num } from "./textos";

export type OpcoesDaLista = { comCusto: boolean; lojaDe: (id: string | null) => string | null; comLoja: boolean };

const txt = (v: string): Celula => ({ t: "s", v });
const dinheiro = (n: number | null): Celula => (n == null ? txt("") : { t: "n", v: Math.round(n * 100) / 100, z: FORMATO_VALOR });
const qtd = (n: number | null): Celula => (n == null ? txt("") : { t: "n", v: n, z: Number.isInteger(n) ? "#,##0" : FORMATO_QTD });

export function colunasDaLista(o: { comCusto: boolean; comLoja: boolean }): string[] {
  return ["Data", "O que houve", "Cor e tamanho", "Peças", "Estoque depois", "Motivo", "Cliente", "Quem registrou"]
    .concat(o.comLoja ? ["Loja"] : [], ["Valor"], o.comCusto ? ["Custo"] : []);
}

export function linhasDaLista(linhas: LinhaDoHistorico[], o: OpcoesDaLista): Celula[][] {
  const corpo = linhas.map((l) => {
    const uma = l.variacoes.length === 1 ? l.variacoes[0].rotulo : l.variacoes.map((v) => v.rotulo + " (" + num(Math.abs(v.pecas)) + ")").join(", ");
    const c = [
      txt(dataHoraSP(l.quando)),
      txt([nomeDaLinha(l).titulo, l.notaFiscal ? "Nota " + l.notaFiscal : "", l.fornecedor || "", l.cancelada ? "cancelada depois" : "", l.noLugar ? textoNoLugar(l.noLugar.lancadaEm) : ""].filter(Boolean).join(" · ")),
      txt(uma),
      qtd(l.pecas), qtd(l.ficou),
      txt([l.motivo || (l.semMotivo ? "sem motivo" : l.observacao || ""), l.recado || ""].filter(Boolean).join(" · ")),
      txt(l.cliente ? l.cliente.nome : ""),
      txt(l.quem || (l.venda && l.venda.vendedor) || ""),
    ];
    if (o.comLoja) c.push(txt(l.restrita ? "Outra loja" : o.lojaDe(l.loja) || ""));
    c.push(dinheiro(l.valor));
    if (o.comCusto) c.push(dinheiro(l.custo != null ? l.custo : l.custoUnitario != null ? l.custoUnitario * Math.abs(l.pecas) : null));
    return c;
  });
  return [colunasDaLista(o).map(txt), ...corpo];
}

const LARGURAS: Record<string, number> = { "Data": 17, "O que houve": 38, "Cor e tamanho": 24, "Motivo": 24, "Cliente": 26, "Quem registrou": 18, "Loja": 18 };
export function avisoDeCorte(noArquivo: number, total: number): string {
  return "A planilha traz as " + num(noArquivo) + " linhas mais novas de " + num(total) + ". Para ver todas, escolha um período menor.";
}
export function montarLista(XLSX: any, linhas: LinhaDoHistorico[], o: OpcoesDaLista & { aviso?: string | null }): any {
  const celulas = linhasDaLista(linhas, o);
  const colunas = celulas[0].length;
  if (o.aviso) celulas.push([], [txt("Atenção: " + o.aviso)]);
  const ws: any = {};
  celulas.forEach((linha, r) => linha.forEach((c, col) => { ws[XLSX.utils.encode_cell({ r, c: col })] = c; }));
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: celulas.length - 1, c: colunas - 1 } });
  ws["!cols"] = colunasDaLista(o).map((n) => ({ wch: LARGURAS[n] || 13 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Histórico");
  return wb;
}

/** "historico-vestido-midi-floral-2026-11-29-a-2026-12-28.xlsx" */
export function nomeDoArquivo(produto: string, de: string, ate: string): string {
  const limpo = produto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return "historico-" + (limpo || "produto") + "-" + de + "-a-" + ate + ".xlsx";
}
