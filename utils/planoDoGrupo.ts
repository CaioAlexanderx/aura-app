// ============================================================
// AURA. — O plano em "Todas as lojas" (28/12/2026, pv-01)
//
// No consolidado não há empresa atual (`company` null) e `company?.plan ||
// "essencial"` dizia Essencial a quem tem o Negócio. Aqui: um plano só quando
// TODAS as lojas têm o mesmo; senão, nenhum. Funções puras.
// ============================================================

type LojaComPlano = { plan?: string | null };

const ROTULO: Record<string, string> = { essencial: "Essencial", negocio: "Negócio", expansao: "Expansão" };

const chave = (plano: string | null | undefined) => String(plano || "").trim().toLowerCase();

/** O plano que todas as lojas têm. Diferentes, ou lista ainda vazia: null. */
export function planoDoGrupo(lojas: readonly LojaComPlano[] | null | undefined): string | null {
  const planos = new Set((lojas || []).map((l) => chave(l.plan)));
  return planos.size === 1 ? [...planos][0] || null : null;
}

/** Alguma loja está no Negócio ou acima? */
export function algumaLojaNoNegocio(lojas: readonly LojaComPlano[] | null | undefined): boolean {
  return (lojas || []).some((l) => ["negocio", "expansao"].includes(chave(l.plan)));
}

/**
 * A linha embaixo do nome, no rodapé do menu. Numa loja: o plano dela, como
 * sempre. Em "Todas as lojas": o plano, se for o mesmo em todas; senão, "Todas
 * as lojas". Sem empresa ainda (carregando): só "Membro", sem inventar plano.
 */
export function linhaDoPlanoNoMenu(p: {
  company: LojaComPlano | null | undefined;
  consolidado: boolean;
  lojas: readonly LojaComPlano[] | null | undefined;
}): string {
  if (p.consolidado && !p.company) {
    const rotulo = ROTULO[planoDoGrupo(p.lojas) || ""];
    return rotulo ? "Membro " + rotulo : "Todas as lojas";
  }
  if (!p.company) return "Membro";
  return "Membro " + (ROTULO[chave(p.company.plan)] || "Essencial");
}
