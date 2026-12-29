// Últimas vendas: cada linha abre aquela venda.
import { useState } from "react";
import { Text, View } from "react-native";
import { C, MONO, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { reaisComSinal } from "./regras/resultado";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { marca } from "./movimento";
import { Cartao, IconeNoTom, Linha, LinkTexto, TituloDoCartao, numero } from "./pecas";
import { vendasQueChegaram, type LinhaDeVenda } from "./regras/vendas";
import { ICONE, type NomeDoIcone, type Tom } from "./tons";

/** Paga na hora é dinheiro que entrou; no crediário, ainda vai entrar. */
const JEITO: Record<LinhaDeVenda["jeito"], { tom: Tom; icone: NomeDoIcone }> = {
  paga: { tom: "bom", icone: "entra" },
  prazo: { tom: "atenc", icone: "prazo" },
  troca: { tom: "neutro", icone: "troca" },
};

export function UltimasVendas({ linhas, escopo, entra, celular, onAbrir, onVerHoje }: {
  linhas: LinhaDeVenda[];
  /** A loja (ou todas): trocou, nada é "venda nova". */
  escopo: string;
  entra?: number;
  celular: boolean;
  onAbrir: (rota: string) => void;
  /** Sem acesso às Vendas: só leitura, sem o link. */
  onVerHoje?: () => void;
}) {
  const { m } = useValoresOcultos();
  // A venda que chegou com a tela aberta entra por cima, com o brilho.
  const ids = linhas.map((v) => v.id);
  const [visto, setVisto] = useState<{ escopo: string; ids: string[]; novas: string[] }>({ escopo, ids, novas: [] });
  if (visto.escopo !== escopo) setVisto({ escopo, ids, novas: [] });
  else if (visto.ids.join() !== ids.join()) setVisto({ escopo, ids, novas: vendasQueChegaram(visto.ids, ids) });
  if (linhas.length === 0) return null;
  return (
    <Cartao nivel="segundo" celular={celular} entra={entra} rotulo="Últimas vendas" testID="painel-ultimas-vendas"
      style={celular ? null : { flexGrow: 1.4, flexShrink: 1, flexBasis: 420 }}>
      <TituloDoCartao direita={onVerHoje ? <LinkTexto onPress={onVerHoje} celular={celular} testID="ultimas-ver-hoje">Ver as de hoje</LinkTexto> : undefined}>Últimas vendas</TituloDoCartao>
      {linhas.map((v) => {
        const rota = v.rota;
        const valor = m(reaisComSinal(v.valor));
        const jeito = JEITO[v.jeito];
        return (
          <Linha key={v.id} altura={54} onPress={rota ? () => onAbrir(rota) : undefined} rotulo={v.aria + ", " + valor} testID={"venda-" + v.id} marca={visto.novas.includes(v.id) ? marca("chega") : undefined}>
            <Text style={tx(12.5, C.ink3, "400", { fontFamily: MONO, width: 42, flexShrink: 0 })}>{v.hora}</Text>
            <IconeNoTom d={ICONE[jeito.icone]} tom={jeito.tom} lado={30} raio={10} tam={14} traco={2.2} />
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
