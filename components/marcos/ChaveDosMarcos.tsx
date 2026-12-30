// "Mostrar os marcos da loja no Painel", em Configurações › Sua loja
// (30/12/2026). Uma chave por loja. Servidor antigo: o bloco não aparece.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { marcosApi, type MarcosDaLoja } from "@/services/marcosApi";
import { useAuthStore } from "@/stores/auth";
import { BlocoSolido, Interruptor, LinhaAjuste, Salvo, useSalvos } from "@/components/screens/configuracoes/casca/pecas";
import { toast } from "@/components/Toast";
import { TEXTOS_MARCOS as T } from "./regras";

export const CHAVE_DOS_MARCOS = "marcos-da-loja-chave";

export function BlocoMarcos() {
  const loja = useAuthStore((s) => s.company?.id);
  const cache = useQueryClient();
  const { marcar, salvo } = useSalvos();
  const chave = [CHAVE_DOS_MARCOS, loja];
  const { data, isError } = useQuery({ queryKey: chave, queryFn: () => marcosApi.ler(loja!), enabled: !!loja, retry: false });
  if (isError || (data && data.pode_mudar === false)) return null;

  const mudar = (ligados: boolean) => {
    const por = (v: boolean) => cache.setQueryData<MarcosDaLoja>(chave, (d) => (d ? { ...d, ligados: v } : d));
    por(ligados);
    void marcar("marcos", marcosApi.ligar(loja!, ligados).then(() => true, () => {
      por(!ligados);
      toast.error("Não foi possível salvar. Tente de novo.");
      return false;
    }));
  };
  return (
    <BlocoSolido id="marcos" carregando={!data}>
      <LinhaAjuste
        ajuste="marcos-da-loja"
        titulo={T.chave}
        texto="A primeira venda, o terceiro dia de vendas e os dez produtos. Cada um aparece uma vez."
        semBorda
        salvo={<Salvo visivel={salvo("marcos")} />}
        direita={<Interruptor value={data?.ligados !== false} onValueChange={mudar} label={T.chave} testID="toggle-marcos-da-loja" />}
      />
    </BlocoSolido>
  );
}
