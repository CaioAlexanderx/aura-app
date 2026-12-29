// ============================================================
// AURA. — Histórico do produto: o que grava (entrega 3, 28/12/2026)
//
//   PUT  …/products/:pid/historico/motivos/:hid              dizer o que houve
//   POST …/products/:pid/historico/saidas                    registrar saída
//   POST …/products/:pid/historico/contagens                 contar agora
//   POST …/products/:pid/historico/operacoes/:oid/desfazer   desfazer a saída ou a contagem
//
// Saída e contagem levam uma Idempotency-Key: o toque duplo e a nova tentativa
// depois de cair a internet não mexem no estoque duas vezes. Nada repete sozinho.
// ============================================================
import { request } from "@/services/api";

/** A loja e o produto como ele se chama nela. */
export type LojaEProduto = { companyId: string; produto: string };
export type MotivoGuardado = { motivo: string | null; observacao: string | null };
export type AntesEDepois = { antes: number; depois: number };
export type Contado = { variant_id: string | null; contado: number; na_tela: number };
export type EstoqueQueMudou = { variante: string | null; estoque: number };

const base = (a: LojaEProduto) => "/companies/" + a.companyId + "/products/" + encodeURIComponent(a.produto) + "/historico";
const num = (v: any): number => { const x = Number(v); return isFinite(x) ? x : 0; };
const texto = (v: any): string | null => (v === null || v === undefined || v === "" ? null : String(v));
const estoque = (r: any): AntesEDepois | null =>
  (r && r.estoque && r.estoque.antes != null && r.estoque.depois != null ? { antes: num(r.estoque.antes), depois: num(r.estoque.depois) } : null);
const gravar = { retry: 0, timeout: 20000 };

export const historicoProdutoAcoesApi = {
  /** Devolve o que havia antes, para o Desfazer. */
  guardarMotivo: (a: LojaEProduto, historicoId: string, m: MotivoGuardado): Promise<MotivoGuardado> =>
    request<any>(base(a) + "/motivos/" + encodeURIComponent(historicoId), { method: "PUT", body: m, ...gravar }).then((r) => {
      const antes = (r && r.anterior) || {};
      const chave = antes.motivo && typeof antes.motivo === "object" ? antes.motivo.chave : antes.motivo;
      return { motivo: texto(chave), observacao: texto(antes.observacao) };
    }),
  registrarSaida: (a: LojaEProduto, s: { variant_id: string | null; quantidade: number; motivo: string; observacao: string | null }, chave: string): Promise<{ operacao: string | null; estoque: AntesEDepois | null }> =>
    request<any>(base(a) + "/saidas", { method: "POST", body: s, headers: { "Idempotency-Key": chave }, ...gravar })
      .then((r) => ({ operacao: texto(r && r.operacao_id), estoque: estoque(r) })),
  contar: (a: LojaEProduto, itens: Contado[], chave: string): Promise<{ operacao: string | null; bateu: boolean }> =>
    request<any>(base(a) + "/contagens", { method: "POST", body: { itens }, headers: { "Idempotency-Key": chave }, ...gravar })
      .then((r) => ({ operacao: texto(r && r.operacao_id), bateu: !!r && r.bateu === true })),
  desfazer: (a: LojaEProduto, operacao: string): Promise<void> =>
    request<any>(base(a) + "/operacoes/" + encodeURIComponent(operacao) + "/desfazer", { method: "POST", ...gravar }).then(() => undefined),
};

export const codigoDoErro = (e: any): string => String((e && e.data && e.data.code) || (e && e.code) || "");
/** 409 ESTOQUE_MUDOU: o número da Aura de cada cor e tamanho que mudou. */
export function estoqueQueMudou(e: any): EstoqueQueMudou[] | null {
  if (codigoDoErro(e) !== "ESTOQUE_MUDOU" || !Array.isArray(e.data.itens)) return null;
  return e.data.itens.map((i: any) => ({ variante: texto(i && i.variant_id), estoque: num(i && i.estoque) }));
}
