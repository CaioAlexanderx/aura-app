// "Precisa de você": as pendências do dia, cada uma abrindo o item dela.
import { Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { reais } from "@/components/calendario-financeiro/regras";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { Cartao, Linha, TituloDoCartao, numero } from "./pecas";
import type { CorDaPendencia, Pendencia } from "./regras/precisaDeVoce";

const COR: Record<CorDaPendencia, string> = { vermelho: Colors.red, ambar: Colors.amber, verde: Colors.green, violeta: Colors.violet };

export function PrecisaDeVoce({ lista, celular, onAbrir }: { lista: Pendencia[]; celular: boolean; onAbrir: (rota: string) => void }) {
  const { m } = useValoresOcultos();
  return (
    <Cartao variante="glass" celular={celular} rotulo="Precisa de você" testID="painel-precisa"
      style={celular ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 380 }}>
      <TituloDoCartao mb={6} direita={lista.length ? (
        <View style={{ minWidth: 28, height: 28, paddingHorizontal: 8, borderRadius: 14, backgroundColor: C.chip, alignItems: "center", justifyContent: "center" }}>
          <Text style={tx(13, C.chipt, "700")}>{lista.length}</Text>
        </View>
      ) : undefined}>Precisa de você</TituloDoCartao>
      {lista.map((p) => (
        <Linha key={p.chave} altura={60} onPress={() => onAbrir(p.rota)} testID={"precisa-" + p.chave}>
          <View style={{ width: 10, height: 10, borderRadius: 5, flexShrink: 0, backgroundColor: COR[p.cor] }} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={tx(14.5, C.ink, "700", { lineHeight: 19 })}>{p.titulo}</Text>
            {p.sub ? <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{p.sub}</Text> : null}
          </View>
          {p.valor != null ? <Text style={[numero(14.5, 19), { flexShrink: 0 }]}>{m(reais(p.valor))}</Text> : null}
        </Linha>
      ))}
      {lista.length === 0 ? <Text style={tx(14, C.ink2, "400", { paddingVertical: 14 })}>Tudo em dia por aqui.</Text> : null}
    </Cartao>
  );
}
