// ============================================================
// AURA. — Painel do MEI (F1-3): quem vê o ano e a faixa da nota fiscal
//
// Só a loja em tela com regime MEI, em qualquer plano. "Todas as lojas"
// (consolidado multi-CNPJ) e demonstração: nada muda. O limite é por CNPJ,
// então o consolidado nunca mostra somado.
//
// O regime vem do cadastro lido do banco, nunca do JWT (armadilha 1 do
// CLAUDE.md: o que o login guardou fica velho):
//   1. o perfil da empresa (GET /companies/:id/profile, tax_regime), o mesmo
//      cache do topo do Painel (useCompanyProfile);
//   2. só então, para MEI, GET /companies/:id/obligations/mei, que confirma
//      (e_mei) e traz os 12 meses, o limite e o percentual.
// No mount, refaz o /auth/me: plano e módulos decidem se o gráfico abre o
// Financeiro (useVisibleModules lê dali).
// ============================================================
import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useMeiNumeros } from "@/hooks/useMeiNumeros";
import { graficoDoMei, type GraficoMei } from "@/utils/painelMei";

export type PainelMei = {
  /** Loja em tela é MEI (faixa da nota fiscal). */
  ehMei: boolean;
  /** O ano contra o limite; null = a linha de 7 dias de hoje. */
  grafico: GraficoMei | null;
  companyId: string | null;
};

export function usePainelMei(): PainelMei {
  const auth = useAuthStore() as any;
  const company = auth.company;
  const consolidado = !!auth.consolidatedView;
  const isDemo = !!auth.isDemo;
  const refreshMe = auth.refreshMe;

  useEffect(() => {
    if (typeof refreshMe !== "function") return;
    try { Promise.resolve(refreshMe()).catch(() => { }); } catch { /* revalida no próximo mount */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { profile } = useCompanyProfile();
  const companyId: string | null = company?.id || null;
  const regime = String(profile?.tax_regime || "").toLowerCase().trim();
  const ativo = !consolidado && !isDemo && !!companyId && regime === "mei";

  const mei = useMeiNumeros(ativo);

  if (!ativo) return { ehMei: false, grafico: null, companyId };
  // O servidor respondeu que não é MEI (cadastro mudou): vale o servidor.
  if (mei.doServidor && mei.eMei === false) return { ehMei: false, grafico: null, companyId };
  return { ehMei: true, grafico: graficoDoMei(mei), companyId };
}
