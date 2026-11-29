// A loja está no teste do WhatsApp (company.whatsapp_loja.fase, backend#1162)?
// Nessa fase a conexão não oferece "número novo" e o Começar fala do celular.
export function emTesteWhatsapp(company: unknown): boolean {
  const fase = (company as any)?.whatsapp_loja?.fase;
  return fase === "teste_conexao" || fase === "teste";
}
