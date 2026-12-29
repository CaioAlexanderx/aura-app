// "Resultado": os números do período, as barras de peças vendidas e o ritmo.
import { Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { HistoricoDoProduto } from "./tipos";
import { TITULO_DAS_BARRAS, barrasProntas, estoqueDoRitmo, fraseDoRitmo, numerosDoResultado } from "./regras/resultado";
import { faixaCurta } from "./regras/textos";
import { destinoDaCompra, eloDaVenda, type Destino, type Portas } from "./regras/linhas";
import { CartaoHist, LinkDoDestino, SEM_QUEBRA, SUBLINHADO, TituloComPeriodo, mini, sub } from "./pecas";

function Barras({ dados, celular }: { dados: HistoricoDoProduto; celular: boolean }) {
  const r = dados.resultado;
  const barras = barrasProntas(r.barras, r.barrasPor, dados.produto.unidade);
  const muitas = barras.length > 14;
  if (!barras.length) return null;
  const titulo = TITULO_DAS_BARRAS[r.barrasPor];
  return (
    <View style={{ gap: 6 }}>
      <Text style={mini(C.ink3, "600")}>{titulo}</Text>
      <View testID="historico-barras" accessibilityRole="image" accessibilityLabel={titulo + ". " + barras.map((b) => b.aria).join("; ")}
        style={{ flexDirection: "row", alignItems: "flex-end", gap: muitas ? 2 : 6, height: celular ? 96 : 108 }}>
        {barras.map((b, i) => (
          <View key={i} style={{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "flex-end", gap: 3, height: "100%" }}>
            <Text style={tx(muitas ? 9.5 : 11, C.ink2, "700", { lineHeight: 14, ...SEM_QUEBRA })}>{b.numero || " "}</Text>
            <View style={{ width: "100%", maxWidth: 44, height: b.altura, backgroundColor: C.acc2, opacity: b.vazia ? 0.35 : 1, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
            <Text style={tx(10.5, C.ink3, "400", { height: 14, lineHeight: 14, ...SEM_QUEBRA })}>{b.rotulo || " "}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function Resultado({ dados, celular, portas, onOutraLoja }: { dados: HistoricoDoProduto; celular: boolean; portas: Portas; onOutraLoja: (d: Destino) => void }) {
  const { m } = useValoresOcultos();
  const p = dados.produto;
  const r = dados.resultado;
  const kpis = numerosDoResultado(r, p);
  const ultima = r.ultima ? r.ultima.venda : null;
  const abreUltima = ultima ? destinoDaCompra(ultima, portas) : null;
  return (
    <CartaoHist rotulo="Resultado no período" celular={celular} atraso={0.1} base={400} gap={16} testID="historico-resultado">
      <TituloComPeriodo titulo="Resultado" periodo={faixaCurta(dados.periodo.de, dados.periodo.ate)} celular={celular} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: celular ? 8 : 10 }}>
        {kpis.map((k) => (
          <View key={k.chave} testID={"resultado-" + k.chave}
            style={[superficie("dry", celular ? 14 : 16), { flexGrow: 1, flexShrink: 1, flexBasis: celular ? "46%" : 150, minWidth: 0, paddingVertical: celular ? 10 : 12, paddingHorizontal: celular ? 12 : 14, gap: 4 }]}>
            <Text style={mini(C.ink3, "600")}>{k.rotulo}</Text>
            <Text style={numero(celular ? 17 : 20, celular ? 22 : 26)}>{m(k.valor)}</Text>
            {k.sub && k.chave === "ultima" && ultima && abreUltima ? (
              <>
              <LinkDoDestino destino={abreUltima} aria={eloDaVenda(ultima).aria} onOutraLoja={onOutraLoja} testID="resultado-abrir-ultima">
                <Text style={mini(Colors.violet3, "600", SUBLINHADO)}>{eloDaVenda(ultima).texto + "\u00a0·\u00a0" + eloDaVenda(ultima).dia}</Text>
              </LinkDoDestino>
              {r.ultima?.vendedor ? <Text style={mini()}>{"vendeu " + r.ultima.vendedor}</Text> : null}
              </>
            ) : k.sub ? <Text style={mini()}>{m(k.sub)}</Text> : null}
          </View>
        ))}
      </View>
      <Barras dados={dados} celular={celular} />
      <Text testID="historico-ritmo" style={sub()}>
        {fraseDoRitmo(r.ritmo, p.unidade, estoqueDoRitmo(dados))}
      </Text>
    </CartaoHist>
  );
}
