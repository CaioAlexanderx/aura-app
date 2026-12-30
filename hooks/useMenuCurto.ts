// ============================================================
// AURA. — O menu curto da loja MEI: Vender, Minhas notas e Meu ano
//
// A escolha é da pessoa, vale por loja e fica gravada no servidor, na mesma
// coluna do menu personalizado (GET /auth/sidebar-layout, PUT /auth/menu-curto).
// O servidor também diz quais lojas da pessoa são MEI, então o menu não precisa
// buscar o cadastro da loja. Servidor de antes não manda `menu_curto`: nada muda.
//
// Em "Todas as lojas" e na demonstração não existe: o limite é por CNPJ.
// ============================================================
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sidebarLayoutApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";

const CHAVE = ["sidebar-layout"];

export type MenuCurto = {
  /** A loja aberta é MEI, segundo o servidor. */
  lojaMei: boolean;
  /** As lojas MEI da pessoa; null com o servidor de antes. */
  lojasMei: string[] | null;
  ligado: boolean;
  /** A primeira resposta ainda não chegou. */
  carregando: boolean;
  /** Muda na hora. false: não deu para gravar. */
  mudar: (ligar: boolean) => Promise<boolean>;
};

export function useMenuCurto(): MenuCurto {
  const { token, company, consolidatedView, isDemo } = useAuthStore() as any;
  const qc = useQueryClient();
  // A mesma busca de useSidebarLayout: uma ida só ao servidor.
  const { data, isLoading } = useQuery<any>({
    queryKey: CHAVE,
    queryFn: () => sidebarLayoutApi.get(),
    enabled: !!token,
    staleTime: Infinity,
    retry: 1,
  });

  const gravado = data?.menu_curto;
  const lojasMei: string[] | null = Array.isArray(gravado?.lojas_mei) ? gravado.lojas_mei : null;
  const loja: string | null = company?.id ? String(company.id) : null;
  const lojaMei = !!lojasMei && !!loja && !consolidatedView && !isDemo && lojasMei.includes(loja);
  const ligado = lojaMei && Array.isArray(gravado.ligado) && gravado.ligado.includes(loja);

  async function mudar(ligar: boolean): Promise<boolean> {
    if (!loja || !lojaMei) return false;
    const naTela = (on: boolean) => qc.setQueryData(CHAVE, (antes: any) => {
      if (!antes?.menu_curto) return antes;
      const outras = (antes.menu_curto.ligado || []).filter((id: string) => id !== loja);
      return { ...antes, menu_curto: { ...antes.menu_curto, ligado: on ? [...outras, loja] : outras } };
    });
    naTela(ligar);
    try {
      const r = await sidebarLayoutApi.saveMenuCurto(loja, ligar);
      if (r?.menu_curto) qc.setQueryData(CHAVE, (antes: any) => ({ ...(antes || {}), menu_curto: r.menu_curto }));
      return true;
    } catch {
      // O menu inteiro nunca volta atrás: quem pediu "Ver tudo" fica com ele.
      if (ligar) naTela(false);
      return false;
    }
  }

  return { lojaMei, lojasMei, ligado, carregando: isLoading, mudar };
}
