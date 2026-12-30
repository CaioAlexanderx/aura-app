// "Precisa de você": as pendências do dia, cada uma abrindo o item dela.
import { Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { reais } from "@/components/calendario-financeiro/regras";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { Ponto } from "./movimento";
import { CabecaDoCartao, Cartao, IconeNoTom, Linha, Selo, TituloDoCartao, numero } from "./pecas";
import { tomMaisGrave, type Pendencia } from "./regras/precisaDeVoce";
import { ICONE, TOM } from "./tons";

export function PrecisaDeVoce({ lista, celular, entra, onAbrir }: { lista: Pendencia[]; celular: boolean; entra?: number; onAbrir: (rota: string) => void }) {
  const { m } = useValoresOcultos();
  return (
    <Cartao nivel="principal" celular={celular} entra={entra} rotulo="Precisa de você" testID="painel-precisa"
      style={celular ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 380 }}>
      <CabecaDoCartao celular={celular} mb={celular ? 4 : 6}><TituloDoCartao mb={0} direita={lista.length ? (
        <Selo tom={tomMaisGrave(lista)} testID="precisa-quantas" style={{ minWidth: 28, minHeight: 28, borderRadius: 14, justifyContent: "center", alignSelf: "center" }}>{String(lista.length)}</Selo>
      ) : undefined}>Precisa de você</TituloDoCartao></CabecaDoCartao>
      {lista.map((p) => (
        <Linha key={p.chave} altura={60} onPress={() => onAbrir(p.rota)} testID={"precisa-" + p.chave}>
          <View style={{ flexShrink: 0 }}>
            <IconeNoTom d={ICONE[p.icone]} tom={p.tom} lado={36} raio={12} tam={17} />
            {/* Só o que já passou do dia pulsa. */}
            {p.tom === "ruim" ? <Ponto cor={TOM.ruim.cheio} tam={10} estilo={{ position: "absolute", top: -3, right: -3 }} /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={tx(14.5, C.ink, "700", { lineHeight: 19 })}>{p.titulo}</Text>
            {p.sub ? <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{p.sub}</Text> : null}
          </View>
          {p.valor != null ? <Text style={[numero(14.5, 19), { flexShrink: 0 }, p.tom === "ruim" || p.tom === "bom" ? { color: TOM[p.tom].texto } : null]}>{m(reais(p.valor))}</Text> : null}
        </Linha>
      ))}
      {lista.length === 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <IconeNoTom d={ICONE.certo} tom="bom" lado={36} raio={12} tam={17} traco={2.4} />
          <Text style={tx(14.5, C.ink, "700", { flex: 1, minWidth: 0 })}>Tudo em dia por aqui.</Text>
        </View>
      ) : null}
    </Cartao>
  );
}
