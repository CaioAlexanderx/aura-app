// A escolha de aparecer nas respostas, de uma loja (30/12/2026). A chave muda
// no toque; se o servidor não gravar, volta ao que era.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/services/api";
import type { NasRespostas } from "@/utils/nasRespostas";

const rota = (cid: string) => `/companies/${cid}/digital-channel/nas-respostas`;

export function useNasRespostas(cid: string | null | undefined) {
  const qc = useQueryClient();
  const chave = ["nasRespostas", cid];
  const lida = useQuery<NasRespostas>({
    queryKey: chave, queryFn: () => request<NasRespostas>(rota(cid as string)), enabled: !!cid, staleTime: 0, retry: false,
  });
  const gravar = useMutation({
    mutationFn: (ligada: boolean) => request<NasRespostas>(rota(cid as string), { method: "PUT", body: { ligada } }),
    onMutate: async (ligada: boolean) => {
      await qc.cancelQueries({ queryKey: chave });
      const antes = qc.getQueryData<NasRespostas>(chave);
      if (antes) qc.setQueryData<NasRespostas>(chave, { ...antes, ligada });
      return { antes };
    },
    onSuccess: (nova) => qc.setQueryData(chave, nova),
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(chave, ctx.antes);
      void qc.invalidateQueries({ queryKey: chave });
    },
  });
  return { lida, gravar };
}
