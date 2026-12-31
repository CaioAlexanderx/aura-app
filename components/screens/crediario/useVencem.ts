// Quem tem fiado vencendo num dia: uma loja ou todas, conforme o seletor. A
// chave começa por "calendario-financeiro": receber, mudar a data ou excluir no
// Crediário já limpa esta lista junto.
import { useQuery } from "@tanstack/react-query";
import { creditApi, type FiadosDoDia } from "@/services/creditApi";
import { useAuthStore } from "@/stores/auth";

export function useVencem({ dia, ligado, hoje }: { dia: string; ligado: boolean; hoje?: string }) {
  const { company, token, isDemo, consolidatedView } = useAuthStore();
  const loja = (company?.id as string | undefined) || null;
  const todas = !!consolidatedView;
  const q = useQuery<FiadosDoDia>({
    // `hoje` na chave: "amanhã" muda quando o dia vira com o app aberto.
    queryKey: ["calendario-financeiro", "vencem", todas ? "all" : loja, dia, hoje || null],
    queryFn: () => creditApi.vencem(todas ? null : loja, dia),
    enabled: ligado && !!token && !isDemo && (todas || !!loja),
    staleTime: 30_000,
    // Loja com o Crediário desligado responde 403: não adianta insistir.
    retry: false,
  });
  return { ...q, todas, loja };
}
