// ============================================================
// AURA. — Lote e validade (perfumaria, fase 1, 18/12/2026)
//
// Contrato perfumaria-fase1-contrato.md. Vale para qualquer frente: a loja
// liga em Configurações › Funções da loja. Vem ligado sozinho só na frente
// perfumaria (pdv_settings.lote_validade ausente + segment 'perfumaria').
//
// Aqui só contas puras, sem tela:
//   · loteValidadeLigado / modoVencidoNoCaixa: o valor efetivo do pdv_settings;
//   · validadeDoTexto: "MM/AAAA" vira o último dia do mês, "DD/MM/AAAA" a
//     data; data inválida recusa;
//   · camposDoLote: o { lote, validade } que vai no corpo da entrada, ao lado
//     da quantidade (nada quando os dois estão vazios: o corpo fica igual);
//   · rótulos de data da tela Validades.
// ============================================================

import { hojeEmBrasilia } from "@/utils/crediarioRecebimento";

export const LOTE_MAX = 40;

export type ModoVencidoNoCaixa = "avisa" | "trava";

/** O controle de lote e validade está ligado nesta loja? Ausente = só na frente perfumaria. */
export function loteValidadeLigado(pdv: any, segment?: string | null): boolean {
  const v = pdv ? pdv.lote_validade : undefined;
  if (typeof v === "boolean") return v;
  return segment === "perfumaria";
}

/** "Produto vencido no Caixa": só avisa (padrão) ou não deixa vender. */
export function modoVencidoNoCaixa(pdv: any): ModoVencidoNoCaixa {
  return pdv && pdv.vencido_no_caixa === "trava" ? "trava" : "avisa";
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/**
 * A validade digitada. Vazio = sem validade (ok, null). Aceita "MM/AAAA"
 * (último dia do mês) e "DD/MM/AAAA"; também só os dígitos ("122027",
 * "15122027"). Ano de 2000 a 2099. Qualquer outra coisa recusa.
 */
export function validadeDoTexto(texto: string | null | undefined): { ok: true; iso: string | null } | { ok: false } {
  const t = String(texto || "").trim();
  if (!t) return { ok: true, iso: null };
  let dia: number | null = null, mes: number, ano: number;
  let m = /^(\d{1,2})\/(\d{4})$/.exec(t) || /^(\d{2})(\d{4})$/.exec(t);
  if (m) {
    mes = Number(m[1]); ano = Number(m[2]);
  } else {
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t) || /^(\d{2})(\d{2})(\d{4})$/.exec(t);
    if (!m) return { ok: false };
    dia = Number(m[1]); mes = Number(m[2]); ano = Number(m[3]);
  }
  if (!(mes >= 1 && mes <= 12) || !(ano >= 2000 && ano <= 2099)) return { ok: false };
  const ultimo = ultimoDiaDoMes(ano, mes);
  if (dia === null) dia = ultimo;
  else if (!(dia >= 1 && dia <= ultimo)) return { ok: false };
  return { ok: true, iso: ano + "-" + pad2(mes) + "-" + pad2(dia) };
}

/** A validade digitada já passou? No próprio dia ainda vale. Vazia ou inválida: não. */
export function validadeJaVenceu(texto: string | null | undefined, hoje: string = hojeEmBrasilia()): boolean {
  const v = validadeDoTexto(texto);
  return v.ok && !!v.iso && v.iso < hoje;
}

/** Só dígitos e barra, até 10 caracteres (o campo de validade). */
export function mascaraDaValidade(t: string): string {
  return String(t || "").replace(/[^\d/]/g, "").slice(0, 10);
}

/** "2027-02-28" → "28/02/2027". */
export function textoDaValidade(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

/** "2027-02-28" → "28/02" (a coluna Validade da tela). */
export function diaMesDaValidade(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] : "";
}

/** O que a pessoa digitou numa linha da entrada. */
export type LoteDigitado = { lote: string; validade: string };

export const LOTE_VAZIO: LoteDigitado = { lote: "", validade: "" };

export const TEXTOS_DO_LOTE = {
  lote: "Lote",
  validade: "Validade",
  placeholderLote: "Ex.: L2311",
  placeholderValidade: "MM/AAAA",
  validadeInvalida: "Validade inválida. Use MM/AAAA ou DD/MM/AAAA.",
  // 29/12/2026 (qa-pf-05): só avisa; a entrada segue.
  validadeVencida: "Esta validade já venceu. Confira a data na embalagem.",
  loteLongo: "O lote tem no máximo 40 caracteres.",
};

/**
 * Os campos do lote no corpo da entrada. Vazio = nenhum campo (o corpo fica
 * como sempre foi). Validade inválida ou lote longo = erro.
 */
export function camposDoLote(l: Partial<LoteDigitado> | null | undefined):
  { erro: string } | { campos: { lote?: string; validade?: string } } {
  const lote = String((l && l.lote) || "").trim();
  if (lote.length > LOTE_MAX) return { erro: TEXTOS_DO_LOTE.loteLongo };
  const v = validadeDoTexto(l && l.validade);
  if (!v.ok) return { erro: TEXTOS_DO_LOTE.validadeInvalida };
  const campos: { lote?: string; validade?: string } = {};
  if (lote) campos.lote = lote;
  if (v.iso) campos.validade = v.iso;
  return { campos };
}

/** A linha tem lote digitado que não pode ir (validade inválida, lote longo)? */
export function loteComErro(l: Partial<LoteDigitado> | null | undefined): boolean {
  return "erro" in camposDoLote(l);
}
