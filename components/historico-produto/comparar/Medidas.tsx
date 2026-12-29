// "Este produto e a média": cada medida é um botão que escolhe a fila.
import { Pressable, Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import { AVISO, mini, sub } from "../pecas";
import type { Comparacao, Medida } from "./tipos";
import { fatiaPronta, lugar, medidaPronta, notasDasMedidas, quantosProdutos, type Mascara, type MedidaPronta } from "./regras";
import { Barra, Subtitulo, web } from "./pecasDoComparar";

function Regua({ rotulo, largura, valor, cor, opacidade, apagada }: { rotulo: string; largura: number | null; valor: string; cor: string; opacidade?: number; apagada?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text style={mini(C.ink3, "400", { width: 46 })}>{rotulo}</Text>
      {largura === null ? <View style={{ flex: 1 }} /> : <Barra cresce altura={10} largura={largura} cor={cor} opacidade={opacidade} />}
      <Text style={[numero(13.5, 18), { minWidth: 96, textAlign: "right" }, apagada ? { color: C.ink2 } : null]}>{valor}</Text>
    </View>
  );
}

function Uma({ x, escolhida, onEscolher }: { x: MedidaPronta; escolhida: boolean; onEscolher: () => void }) {
  return (
    <Pressable {...(x.media === null ? { disabled: true } : { onPress: onEscolher, accessibilityRole: "button" as const, ...web({ "aria-pressed": escolhida }) })} testID={"comparar-medida-" + x.chave}
      style={{ gap: 6, minWidth: 0, flexGrow: 1, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: escolhida ? C.selb : C.line, backgroundColor: escolhida ? C.sel : "transparent" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 23 }}>
        <Text style={tx(14, C.ink, "700", { flex: 1, minWidth: 0 })}>{x.rotulo}</Text>
        {x.posicao ? (
          <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: C.chip }}><Text style={mini(C.chipt, "700")}>{x.posicao}</Text></View>
        ) : null}
      </View>
      <Regua rotulo="Este" largura={x.media === null ? null : x.larguraEste} valor={x.este} cor={x.aviso ? AVISO.cor : C.acc2} />
      {x.media !== null ? <Regua rotulo="Média" largura={x.larguraMedia} valor={x.media} cor={C.ink3} opacidade={0.55} apagada /> : null}
    </Pressable>
  );
}

export function Medidas({ c, escolhida, unidade, m, celular, onEscolher }: {
  c: Comparacao; escolhida: Medida; unidade: string | null; m: Mascara; celular: boolean; onEscolher: (x: Medida) => void;
}) {
  const fatia = fatiaPronta(c);
  const notas = notasDasMedidas(c);
  return (
    <View testID="comparar-medidas" style={{ gap: 8 }}>
      <Subtitulo celular={celular} nota={quantosProdutos(c)}>{"Este produto e a média " + lugar(c).da}</Subtitulo>
      <View style={celular ? { gap: 8 } : web({ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(250px, 100%), 1fr))", gap: 8 }) || { gap: 8 }}>
        {c.medidas.map((x) => <Uma key={x.chave} x={medidaPronta(x, { unidade, m, misturadas: c.unidadesMisturadas })} escolhida={x.chave === escolhida} onEscolher={() => onEscolher(x.chave)} />)}
      </View>
      {notas.length ? <View testID="comparar-notas" style={{ paddingHorizontal: 2, gap: 2 }}>{notas.map((n) => <Text key={n} style={mini(C.ink3, "400")}>{n}</Text>)}</View> : null}
      <View testID="comparar-fatia" style={{ paddingTop: 4, paddingHorizontal: 2, maxWidth: 520, gap: 6 }}>
        <Text style={sub()}>{fatia.texto}</Text>
        {fatia.largura !== null ? <Barra altura={6} largura={fatia.largura} /> : null}
      </View>
    </View>
  );
}
