// ============================================================
// AURA. — A linha sobre a loja online na tela de pausa (29/12/2026)
//
// Com o acesso pausado (Caixa pausado no atraso, ou teste encerrado) a loja
// online continua no ar e para de receber pedido novo. A tela de pausa conta
// isso à lojista, só quando a loja online dela está publicada.
//
// Quem decide é o servidor: GET /digital-channel traz `acesso_pausado`
// ("atraso" | "teste" | null), a mesma conta que fecha a loja. Aqui não se
// refaz conta de dias. Sem o campo (servidor anterior), sem loja publicada,
// sem o módulo no plano ou com a consulta falhando, não há linha.
//
// É componente, e não hook na tela, para a consulta só existir enquanto o
// aviso da pausa está desenhado.
// ============================================================
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";

export const LINHA_DA_LOJA_NO_ATRASO =
  "Sua loja online continua no ar, mas sem receber pedidos novos até a mensalidade ficar em dia.";
export const LINHA_DA_LOJA_NO_FIM_DO_TESTE =
  "Sua loja online continua no ar, mas sem receber pedidos novos até você assinar.";

/** A linha a partir da resposta do /digital-channel, ou null. */
export function linhaDaLojaOnline(canal: any): string | null {
  if (!canal || canal.exists === false || canal.is_published !== true) return null;
  if (canal.acesso_pausado === "atraso") return LINHA_DA_LOJA_NO_ATRASO;
  if (canal.acesso_pausado === "teste") return LINHA_DA_LOJA_NO_FIM_DO_TESTE;
  return null;
}

export function LinhaDaLojaOnline({ companyId, style }: { companyId?: string | null; style?: StyleProp<TextStyle> }) {
  const q = useQuery<any>({
    // Mesma queryKey do useDigitalChannel: divide o cache com o Canal Digital.
    queryKey: ["digitalChannel", companyId],
    queryFn: () => request<any>("/companies/" + companyId + "/digital-channel"),
    enabled: !!companyId,
    staleTime: 60_000,
    retry: false,
  });
  const linha = linhaDaLojaOnline(q.data);
  return linha ? <Text testID="linha-loja-online" style={style}>{linha}</Text> : null;
}
