// ============================================================
// components/studio/storefront/slugDaVitrine.ts
//
// Qual loja abrir.
//
// A vitrine passou a existir em dois endereços (04/09/2026):
//
//   loja.getaura.com.br/sheid-mania                 ← o endereço público
//   app.getaura.com.br/cardapio/studio/sheid-mania  ← o de dentro de casa
//
// No primeiro, quem serve a página é o backend, que injeta
// `window.__AURA_VITRINE__` antes do bundle carregar. No segundo, o slug
// vem do caminho, como sempre.
//
// O injetado vence quando existe: ele é o que o servidor sabe, e sobrevive
// a qualquer diferença entre o caminho visível e a rota que casou. O
// parâmetro da rota é o padrão de quem abre direto no app.
//
// Fica em módulo, e não dentro da tela, porque é regra — e porque tela
// que importa Icon não carrega no jest.
// ============================================================

export type RecadoDaVitrine = { slug?: unknown; base?: unknown; unica?: unknown };

/** O que o backend injetou na página, se injetou. */
export function recadoInjetado(): RecadoDaVitrine | null {
  if (typeof window === "undefined") return null;
  const r = (window as any).__AURA_VITRINE__;
  return r && typeof r === "object" ? (r as RecadoDaVitrine) : null;
}

/**
 * O slug da loja a abrir.
 *
 * `doCaminho` é o parâmetro da rota. Devolve "" quando não há loja
 * nenhuma para abrir — a tela mostra o erro em vez de pedir `/storefront//`
 * à API, que responderia 404 sem explicar nada.
 */
export function slugDaVitrine(doCaminho?: unknown, injetado?: RecadoDaVitrine | null): string {
  const recado = injetado === undefined ? recadoInjetado() : injetado;
  const doServidor = typeof recado?.slug === "string" ? recado.slug.trim() : "";
  if (doServidor) return doServidor.toLowerCase();

  const daRota = typeof doCaminho === "string" ? doCaminho.trim() : "";
  return daRota.toLowerCase();
}

/** As telas do endereço da loja que o app segue desenhando na loja única. */
const TELAS_DO_APP = ["pedido", "acompanhar", "aprovacao", "personalizar"];

/**
 * Loja única (13/12/2026): a loja publicada é a comum, desenhada pelo
 * servidor, e o app só abre as páginas com token e o personalizador. Quando
 * a cliente sai delas ("voltar para a loja", "pedir outro igual"), o app não
 * desenha a vitrine antiga: carrega o endereço, e o servidor responde.
 */
export function saiDoAppNaLojaUnica(
  segmentos: readonly string[] | null | undefined,
  recado?: RecadoDaVitrine | null,
): boolean {
  const r = recado === undefined ? recadoInjetado() : recado;
  if (r?.unica !== true || !segmentos?.length) return false;
  const tela = String(segmentos[1] ?? "").split("#")[0];
  return !TELAS_DO_APP.includes(tela);
}

/**
 * O endereço a carregar no servidor, a partir da rota do app. No domínio
 * próprio da loja o slug não aparece no caminho (o servidor o põe).
 */
export function enderecoNaLojaDoServidor(caminho: string, slug: string, host: string): string {
  const h = String(host || "").toLowerCase();
  const daAura = !h || h === "localhost" || h === "127.0.0.1" || h.endsWith(".getaura.com.br");
  const p = caminho || `/${slug}`;
  if (daAura) return p;
  const primeiro = p.split("/")[1] || "";
  if (primeiro.split("#")[0].toLowerCase() !== String(slug).toLowerCase()) return p;
  const resto = p.slice(primeiro.split("#")[0].length + 1);
  return resto.startsWith("/") ? resto : "/" + resto;
}
