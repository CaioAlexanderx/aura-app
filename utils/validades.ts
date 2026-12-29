// ============================================================
// AURA. — Tela Validades: textos e contas puras (perfumaria, fase 1)
//
// Mockup perfumaria.html, tela 3 ("Validades"). Os textos marcados
// "(mockup)" estão lá; os outros são novos e vão listados no PR.
// ============================================================
import { fmtQty } from "@/utils/matconUnits";
import { diaMesDaValidade, textoDaValidade } from "@/utils/loteValidade";
import type { LoteDaLista, MotivoDaBaixa, RespostaValidades } from "@/services/validadesApi";

export const TEXTOS_VALIDADES = {
  titulo: "Validades", // (mockup)
  meta: "Estoque",
  imprimir: "Imprimir lista", // (mockup)
  chegou: "Chegou mercadoria", // (mockup)
  cartaoVencidos: "Vencidos na prateleira", // (mockup)
  cartao30: "Vencem em 30 dias", // (mockup)
  cartao60: "Vencem em 60 dias", // (mockup)
  cartaoTesters: "Testers abertos", // (mockup)
  colProduto: "Produto", // (mockup)
  colLoja: "Loja",
  colLote: "Lote", // (mockup)
  colValidade: "Validade", // (mockup)
  colQtd: "Qtd.", // (mockup)
  colAcao: "O que fazer", // (mockup)
  tirar: "Tirar do estoque", // (mockup)
  promocao: "Fazer promoção", // (mockup)
  // 18/12/2026 (revisão, parecer da Célia): o lote da venda é estimado.
  // 29/12/2026 (qa-pf-05): antes dele sai o que está sem lote (contrato da fase 1).
  rodape: "No Caixa, a Aura considera que sai primeiro o estoque sem lote e depois o lote que vence primeiro. Se o produto estiver vencido, a Aura avisa antes da venda; a loja escolhe se só avisa ou se trava.",
  vazioTitulo: "Nenhum lote vencido ou vencendo nos próximos 60 dias.",
  vazioTexto: "Os lotes entram com a validade em Chegou mercadoria ou na entrada de um produto.",
  erroAoCarregar: "Não deu para carregar as validades agora.",
  tentarDeNovo: "Tentar de novo",
  semLote: "sem lote",
  todasAsLojas: "Todas as lojas",
  // Modal "Tirar do estoque"
  baixaTitulo: "Tirar do estoque",
  baixaQuantidade: "Quantidade",
  baixaRestam: (n: string) => "Restam " + n + " neste lote.",
  baixaMotivo: "Motivo",
  baixaObservacao: "Observação (opcional)",
  baixaObservacaoExemplo: "Ex.: frasco quebrado na vitrine",
  baixaCancelar: "Cancelar",
  baixaConfirmar: "Tirar do estoque",
  baixaPassou: (n: string) => "Neste lote restam " + n + ".",
  baixaQtdInvalida: "Diga quantas saem do estoque.",
  // Sem resposta (timeout, rede) o POST pode ter gravado: nunca dizer que não gravou.
  baixaErro: "Não deu para confirmar. Confira a lista antes de tentar de novo.",
  baixaFeita: (n: string) => n + " un. saíram do estoque.",
  // 18/12/2026 (parecer da Célia): só para loja que não é MEI.
  baixaNotaFiscal: "Baixa por vencimento ou avaria pode pedir nota fiscal de baixa. A Aura ainda não emite essa nota. A baixa fica registrada no histórico de estoque.",
};

export const MOTIVOS_DA_BAIXA: Array<{ motivo: MotivoDaBaixa; rotulo: string }> = [
  { motivo: "vencido", rotulo: "Vencido" },
  { motivo: "avariado", rotulo: "Avariado" },
  // 18/12/2026 (parecer da Célia): tester aberto sai como motivo próprio.
  { motivo: "tester", rotulo: "Tester" },
  { motivo: "outro", rotulo: "Outro" },
];

export const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** "7 unidades", "1 unidade", "2,5 unidades". (mockup: "7 unidades") */
export function textoDeUnidades(v: unknown): string {
  const n = num(v);
  return fmtQty(n) + (n === 1 ? " unidade" : " unidades");
}

/** O nome do produto com a apresentação ("Noite de Âmbar · Eau de Parfum 100 ml"). */
export function nomeDoLote(l: Pick<LoteDaLista, "produto" | "apresentacao">): string {
  return l.apresentacao ? l.produto + " · " + l.apresentacao : l.produto;
}

/** Texto da coluna Validade: "Venceu 30/11" no vencido (mockup), "28/12" nos outros. */
export function textoDaColunaValidade(l: Pick<LoteDaLista, "validade" | "situacao">): string {
  const dm = diaMesDaValidade(l.validade);
  if (!dm) return "—";
  return l.situacao === "vencido" ? "Venceu " + dm : dm;
}

/** A ação da linha: vencido tira do estoque; os que vencem em até 60 dias vão para a promoção. */
export function acaoDoLote(l: Pick<LoteDaLista, "situacao">): "tirar" | "promocao" {
  return l.situacao === "vencido" ? "tirar" : "promocao";
}

/** Os quatro cartões, na ordem do mockup. */
export function cartoesDoResumo(r: RespostaValidades["resumo"] | null | undefined): Array<{ id: string; rotulo: string; valor: string; tom: "erro" | "aviso" | null }> {
  const rz = r || ({} as any);
  return [
    { id: "vencidos", rotulo: TEXTOS_VALIDADES.cartaoVencidos, valor: textoDeUnidades(rz.vencidos && rz.vencidos.unidades), tom: "erro" },
    { id: "ate_30", rotulo: TEXTOS_VALIDADES.cartao30, valor: textoDeUnidades(rz.ate_30 && rz.ate_30.unidades), tom: "aviso" },
    { id: "ate_60", rotulo: TEXTOS_VALIDADES.cartao60, valor: textoDeUnidades(rz.ate_60 && rz.ate_60.unidades), tom: null },
    { id: "testers", rotulo: TEXTOS_VALIDADES.cartaoTesters, valor: fmtQty(num(rz.testers)), tom: null },
  ];
}

/** Vencidos primeiro, depois pela validade (o servidor já manda assim; a tela garante). */
export function ordenarLotes(lotes: LoteDaLista[] | null | undefined): LoteDaLista[] {
  const peso = (s: string) => (s === "vencido" ? 0 : s === "ate_30" ? 1 : 2);
  return [...(lotes || [])].sort((a, b) => {
    const p = peso(a.situacao) - peso(b.situacao);
    if (p) return p;
    return String(a.validade || "9999").localeCompare(String(b.validade || "9999"));
  });
}

/** A quantidade da baixa digitada: número > 0 e até o que resta. */
export function conferirBaixa(texto: string, resta: number): { ok: true; quantidade: number } | { ok: false; erro: string } {
  const q = Number(String(texto || "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(q) || !(q > 0)) return { ok: false, erro: TEXTOS_VALIDADES.baixaQtdInvalida };
  if (q > resta + 1e-9) return { ok: false, erro: TEXTOS_VALIDADES.baixaPassou(fmtQty(resta)) };
  return { ok: true, quantidade: Math.round(q * 1000) / 1000 };
}

/** A nota de baixa só vale para quem emite NF-e: regime conhecido e que não
 *  é MEI (nem conta de pessoa física). Sem o regime, o texto não aparece. */
export function mostraNotaDeBaixa(regime: unknown): boolean {
  const v = String(regime || "").toLowerCase().trim();
  if (!v) return false;
  return v !== "mei" && v !== "pessoa_fisica" && v !== "autonomo";
}

/** Linha de apoio do modal: "Lote H2207 · venceu em 30/11/2026". */
export function apoioDaBaixa(l: Pick<LoteDaLista, "lote" | "validade" | "situacao">): string {
  const partes: string[] = [];
  if (l.lote) partes.push("Lote " + l.lote);
  const v = textoDaValidade(l.validade);
  if (v) partes.push((l.situacao === "vencido" ? "venceu em " : "vence em ") + v);
  return partes.join(" · ");
}
