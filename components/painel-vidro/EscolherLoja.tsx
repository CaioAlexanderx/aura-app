// "Em qual loja?": em "Todas as lojas", o que cria alguma coisa pergunta antes.
import { Text, View } from "react-native";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { TituloDoCartao } from "./pecas";

export type LojaParaAbrir = { id: string; nome: string };

export function EscolherLoja({ acao, lojas, abrindo, celular, onEscolher, onVoltar }: {
  /** "Novo produto", "Nova venda"... */
  acao: string;
  lojas: LojaParaAbrir[];
  /** Id da loja que está abrindo. */
  abrindo: string | null;
  celular: boolean;
  onEscolher: (lojaId: string) => void;
  onVoltar: () => void;
}) {
  return (
    <View testID="painel-escolher-loja" accessibilityLabel={acao} {...(WEB ? ({ role: "dialog" } as any) : null)}
      style={[superficie("solid", 24), { padding: celular ? 16 : 20, gap: 12 }, animaRise(0)]}>
      <TituloDoCartao mb={0}>{acao}</TituloDoCartao>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={tx(13.5, C.ink, "700")}>Em qual loja?</Text>
        {lojas.map((l) => (
          <Pilula key={l.id} disabled={!!abrindo} onPress={() => onEscolher(l.id)} testID={"painel-abrir-em-" + l.id}>{l.nome}</Pilula>
        ))}
      </View>
      <Pilula onPress={onVoltar} disabled={!!abrindo} testID="painel-voltar" estilo={{ alignSelf: "flex-start" }}>Voltar ao Painel</Pilula>
    </View>
  );
}
