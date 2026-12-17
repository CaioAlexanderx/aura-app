// ============================================================
// AURA. — Tester no Caixa (perfumaria, fase 0, 17/12/2026)
//
// Apresentação marcada "Não vende" (product_variants.nao_vende, migration
// 515 do backend) é o tester: tem estoque (o frasco aberto), mas não se
// vende. O servidor recusa a venda com 409
// { code: 'APRESENTACAO_NAO_VENDE', message: 'Este item é tester e não pode
// ser vendido.' }. No app:
//   · o seletor de variante mostra o tester desabilitado, "Tester · não vende";
//   · o bipe do código de um tester avisa e não entra no carrinho;
//   · o 409 mostra a frase do servidor.
// Variante sem o campo (backend antigo, outras frentes) vende como sempre.
// ============================================================

export const CODIGO_TESTER = "APRESENTACAO_NAO_VENDE";
export const MSG_TESTER_NAO_VENDE = "Este item é tester e não pode ser vendido.";
export const ROTULO_TESTER_NO_SELETOR = "Tester · não vende";

/** A variante é tester (não vende)? Só `nao_vende === true` conta. */
export function varianteNaoVende(v: any): boolean {
  return !!v && v.nao_vende === true;
}

/** A frase do 409 APRESENTACAO_NAO_VENDE, ou null quando o erro é outro. */
export function mensagemDoTester(err: any): string | null {
  const data = err && err.data;
  const code = (data && data.code) || (err && err.code);
  if (code !== CODIGO_TESTER) return null;
  const doServidor = String((data && (data.message || data.error)) || "").trim();
  return doServidor || MSG_TESTER_NAO_VENDE;
}
