// Últimas vendas: cada linha abre aquela venda.
import { Text, View } from "react-native";
import { C, MONO, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { reais } from "@/components/calendario-financeiro/regras";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { Cartao, Linha, LinkTexto, TituloDoCartao, numero } from "./pecas";
import type { LinhaDeVenda } from "./regras/vendas";

export function UltimasVendas({ linhas, celular, onAbrir, onVerHoje }: {
  linhas: LinhaDeVenda[];
  celular: boolean;
  onAbrir: (rota: string) => void;
  /** Sem acesso às Vendas: só leitura, sem o link. */
  onVerHoje?: () => void;
}) {
  const { m } = useValoresOcultos();
  if (linhas.length === 0) return null;
  return (
    <Cartao variante="dry" celular={celular} rotulo="Últimas vendas" testID="painel-ultimas-vendas"
      style={celular ? null : { flexGrow: 1.4, flexShrink: 1, flexBasis: 420 }}>
      <TituloDoCartao direita={onVerHoje ? <LinkTexto onPress={onVerHoje} celular={celular} testID="ultimas-ver-hoje">Ver as de hoje</LinkTexto> : undefined}>Últimas vendas</TituloDoCartao>
      {linhas.map((v) => {
        const rota = v.rota;
        const valor = m(reais(v.valor));
        return (
          <Linha key={v.id} altura={54} onPress={rota ? () => onAbrir(rota) : undefined} rotulo={v.aria + ", " + valor} testID={"venda-" + v.id}>
            <Text style={tx(12.5, C.ink3, "400", { fontFamily: MONO, width: 42, flexShrink: 0 })}>{v.hora}</Text>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text numberOfLines={1} style={tx(14, C.ink, "600", { lineHeight: 19 })}>{v.quem}</Text>
              {v.meio ? <Text numberOfLines={1} style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{v.meio}</Text> : null}
            </View>
            <Text style={[numero(14.5, 19), { flexShrink: 0 }]}>{valor}</Text>
          </Linha>
        );
      })}
    </Cartao>
  );
}
