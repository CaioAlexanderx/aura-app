// ============================================================
// AURA. — Preço mensal de tabela de cada plano (vitrine de Planos)
//
// Um lugar só para o número: a tela de Planos (app/(tabs)/planos.tsx) e o
// convite do limite de notas (F1-4, "Hoje Essencial / Negócio") leem daqui.
// Mudou o preço da vitrine, muda aqui e as duas telas acompanham.
// ============================================================
export const PRECO_MENSAL = {
  essencial: 89,
  negocio: 169,
  expansao: 269,
} as const;

/** "R$ 89/mês" (preço de tabela, sem centavos quando é inteiro). */
export function precoPorMes(plano: keyof typeof PRECO_MENSAL): string {
  const v = PRECO_MENSAL[plano];
  const texto = Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",");
  return "R$ " + texto + "/mês";
}
