// A sugestão de arte no Painel: um cartão discreto, no máximo uma vez por dia.
// "Agora não" esconde até amanhã, e o que já apareceu num dia não volta no
// outro. Sem novidade, com servidor antigo ou com erro, não aparece nada.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { segundoNivel } from "@/components/painel-vidro/tons";
import { useSugestoesDeArte } from "@/hooks/useArtes";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { dispensarHoje, sugestoesDeHoje } from "@/utils/arte/preferencias";
import { ROTA_AVISAR, tituloDasSugestoes } from "@/utils/arte/sugestoes";

export function SugestaoDeArte({ celular, onAbrir }: { celular: boolean; onAbrir: (rota: string) => void }) {
  const { data, quem } = useSugestoesDeArte();
  const moda = useFrenteDeModa();
  const [dispensou, setDispensou] = useState("");
  const itens = useMemo(() => {
    if (!data?.ativo || !data.itens?.length) return [];
    const novas = sugestoesDeHoje(quem, data.dia, data.itens.map((i) => i.chave));
    return data.itens.filter((i) => novas.includes(i.chave));
  }, [data, quem]);
  if (!data || !itens.length || dispensou === quem + data.dia) return null;

  return (
    <View testID="painel-artes" style={[segundoNivel(20), { flexDirection: "row", alignItems: "center", gap: celular ? 10 : 14, flexWrap: "wrap", paddingVertical: 16, paddingHorizontal: celular ? 16 : 20 }]}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 2 }}>
        <Text style={tx(15, C.ink, "700")}>{tituloDasSugestoes(itens, moda)}</Text>
        <Text style={tx(13, C.ink2, "400", { lineHeight: 19 })}>{itens.length > 1 ? "As artes para postar já estão prontas." : "A arte para postar já está pronta."}</Text>
      </View>
      <Pilula peq={!celular} onPress={() => onAbrir(ROTA_AVISAR)} testID="artes-ver">Avisar clientes</Pilula>
      <Pilula peq={!celular} onPress={() => { dispensarHoje(quem, data.dia); setDispensou(quem + data.dia); }} testID="artes-agora-nao">Agora não</Pilula>
    </View>
  );
}
