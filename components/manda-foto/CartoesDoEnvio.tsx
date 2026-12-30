// O que já chegou e o que está pronto (1.3, 30/12/2026): os mesmos dois cartões
// no Estoque sem produto e no Painel de estreia.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { LoteMandaFoto } from "@/services/mandaFotoApi";
import { textoDaEspera, textoFicamProntos, textoRecebemos } from "@/utils/mandaFoto";
import { BotaoCheio, CartaoLuz, D, Foto, IconeQuadrado, PilulaComIcone } from "./pecas";

const h2 = tx(18, C.ink, "800", { lineHeight: 23 });

function FotosRecebidas({ lote, onMandarMais }: { lote: LoteMandaFoto; onMandarMais: () => void }) {
  const mini = lote.miniaturas || [];
  const resto = lote.fotos - mini.length;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text accessibilityRole="header" style={h2}>{textoRecebemos(lote)}</Text>
          <Text testID="estoque-fotos-prazo" style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoFicamProntos(lote)}</Text>
        </View>
      </View>
      {mini.length ? (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {mini.map((u, i) => <Foto key={i} url={u} indice={i} largura={52} altura={52} raio={12} />)}
          {resto > 0 ? (
            <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: C.line, alignItems: "center", justifyContent: "center" }}>
              <Text style={tx(14, C.ink, "700")}>{"+" + resto}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <PilulaComIcone d={D.camera} onPress={onMandarMais} testID="estoque-mandar-mais">Mandar mais fotos</PilulaComIcone>
    </>
  );
}

/** "Recebemos 14 fotos". `codigo`: o do celular, ao lado, no computador. */
export function CartaoRecebemos({ lote, codigo, onMandarMais, style }: { lote: LoteMandaFoto; codigo?: ReactNode; onMandarMais: () => void; style?: any }) {
  return (
    <CartaoLuz testID="estoque-fotos-recebidas" style={style}>
      <View style={{ flexDirection: codigo ? "row" : "column", gap: codigo ? 32 : 12, alignItems: codigo ? "center" : "stretch" }}>
        <View style={{ gap: 12, flexGrow: 1, flexShrink: 1, flexBasis: codigo ? 0 : "auto", minWidth: 0 }}><FotosRecebidas lote={lote} onMandarMais={onMandarMais} /></View>
        {codigo || null}
      </View>
    </CartaoLuz>
  );
}

/** "9 peças prontas para conferir". */
export function CartaoProntas({ lote, estica, onConferir, style }: { lote: LoteMandaFoto; estica: boolean; onConferir: (loteId: string) => void; style?: any }) {
  return (
    <CartaoLuz forte testID="estoque-pecas-prontas" style={style}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
        <Text accessibilityRole="header" style={[h2, { flex: 1, minWidth: 0 }]}>{textoDaEspera(lote)}</Text>
      </View>
      <BotaoCheio d={D.certo} estica={estica} onPress={() => onConferir(lote.id)} testID="estoque-conferir">{lote.pecas_prontas === 1 ? "Conferir a peça" : "Conferir as peças"}</BotaoCheio>
    </CartaoLuz>
  );
}
