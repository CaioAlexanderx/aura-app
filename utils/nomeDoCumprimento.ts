// Como a Aura chama a pessoa: a primeira palavra do nome, ou as duas primeiras
// quando a primeira é tratamento ("Dona Maria", e não "Dona").
const TRATAMENTO = /^(dona|seu|sr|sra|dr|dra)\.?$/i;

export function nomeDoCumprimento(nome: string | null | undefined): string {
  const [um = "", dois = ""] = String(nome || "").trim().split(/\s+/);
  return dois && TRATAMENTO.test(um) ? um + " " + dois : um;
}
