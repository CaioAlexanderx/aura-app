// A loja é da frente de moda? A regra é a do cadastro de produto: a loja comum
// (sem frente, ou "Loja em geral") usa o perfil e o quadro de roupa; as outras
// frentes têm perfil, exemplos ou tela próprios. Na tela: useFrenteDeModa.
import { comExemplosDaFrente, perfilDoCadastro } from "@/components/screens/estoque/item-form/perfis";
import { usaQuadro } from "@/components/screens/estoque/item-form/quadroRegras";

export type LojaComFrente = { segment?: string | null; vertical_active?: string | null } | null | undefined;

export function frenteDeModa(loja: LojaComFrente, pdvSettings?: Record<string, unknown> | null): boolean {
  const perfil = perfilDoCadastro(pdvSettings, loja?.segment ?? null);
  return comExemplosDaFrente(perfil, loja?.segment ?? null) === perfil
    && usaQuadro({ perfil, pdvSettings, company: loja, isProduto: true, ehKit: false });
}
