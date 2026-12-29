/** Abre a rota com o clique normal; com Ctrl, Cmd ou botão do meio, deixa o navegador abrir em outra aba. */
export function cliqueNormal(e: any): boolean {
  if (!e) return true;
  if (e.defaultPrevented) return false;
  if (typeof e.button === "number" && e.button !== 0) return false;
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
}
