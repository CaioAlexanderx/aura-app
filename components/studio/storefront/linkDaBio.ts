// A loja aberta pelo link da bio (?de=bio, 30/12/2026): a home ganha "Chamar
// no WhatsApp" no topo, como na loja comum (Aura-backend, link_da_bio.js).
// O valor é só comparado, nunca escrito na página.

/** Só `de=bio`, uma vez. Repetido, vazio ou outro valor: home comum. */
export function vemDaBio(search: string | null | undefined): boolean {
  try {
    const v = new URLSearchParams(String(search || "")).getAll("de");
    return v.length === 1 && v[0] === "bio";
  } catch {
    return false;
  }
}

/** O endereço desta aba traz a marca? Fora do navegador, não. */
export function vemDaBioNoNavegador(): boolean {
  try { return typeof window !== "undefined" && vemDaBio(window.location?.search); } catch { return false; }
}
