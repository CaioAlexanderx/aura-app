// ============================================================
// AURA. — Rolagem lateral com setas (grade cor × tamanho)
//
// 08/12/2026 (incidente): com muitos tamanhos (34 a 44) a grade passa da
// largura do modal. A rolagem lateral estava com a barra escondida e, no
// computador com mouse, não havia como chegar às últimas colunas: arrastar
// não rola no navegador e quase ninguém conhece Shift + roda. As setas
// aparecem só quando sobra coluna para o lado, e a barra de rolagem volta
// a aparecer como segunda pista.
// ============================================================
import { useRef, useState, type ReactNode } from "react";
import { View, Text, Pressable, ScrollView, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";

const WEB = Platform.OS === "web";

/** Quanto cada toque anda: a parte visível menos uma coluna, para o
 *  olho não perder onde estava. Nunca menos que uma coluna. */
export function passoDaRolagem(visivel: number, colunaFixa = 0, coluna = 56): number {
  return Math.max(coluna, Math.round(visivel - colunaFixa - coluna));
}

/** Quais setas valem agora. Folga de 2 px para arredondamento do navegador. */
export function estadoDasSetas(x: number, visivel: number, total: number) {
  const sobra = total - visivel;
  if (!(visivel > 0) || !(sobra > 2)) return { mostrar: false, esquerda: false, direita: false };
  return { mostrar: true, esquerda: x > 2, direita: x < sobra - 2 };
}

type Props = {
  children: ReactNode;
  style?: any;
  /** Largura da coluna que fica parada à esquerda (o nome da cor). */
  colunaFixa?: number;
  /** Largura de uma coluna de tamanho, com o vão. */
  coluna?: number;
  testID?: string;
};

export function RolagemComSetas({ children, style, colunaFixa = 0, coluna = 56, testID }: Props) {
  const ref = useRef<ScrollView>(null);
  const [m, setM] = useState({ x: 0, vis: 0, total: 0 });
  const setas = estadoDasSetas(m.x, m.vis, m.total);

  function andar(dir: 1 | -1) {
    const passo = passoDaRolagem(m.vis, colunaFixa, coluna);
    const max = Math.max(0, m.total - m.vis);
    const x = Math.min(max, Math.max(0, m.x + dir * passo));
    ref.current?.scrollTo?.({ x, y: 0, animated: true });
    setM((a) => ({ ...a, x }));
  }

  return (
    <View>
      {setas.mostrar ? (
        <View testID={testID ? testID + "-setas" : undefined} style={st.barra}>
          <Text style={st.dica} numberOfLines={1}>
            {setas.direita ? "Tem mais tamanhos ao lado" : "Você está no fim da grade"}
          </Text>
          <Seta dir={-1} ativa={setas.esquerda} onPress={() => andar(-1)} testID={testID ? testID + "-esquerda" : undefined} />
          <Seta dir={1} ativa={setas.direita} onPress={() => andar(1)} testID={testID ? testID + "-direita" : undefined} />
        </View>
      ) : null}
      <ScrollView
        ref={ref}
        testID={testID}
        horizontal
        showsHorizontalScrollIndicator
        style={style}
        contentContainerStyle={{ minWidth: "100%" }}
        scrollEventThrottle={32}
        onScroll={(e) => { const x = e.nativeEvent.contentOffset.x; setM((a) => (Math.abs(a.x - x) < 1 ? a : { ...a, x })); }}
        onLayout={(e) => { const vis = e.nativeEvent.layout.width; setM((a) => (a.vis === vis ? a : { ...a, vis })); }}
        onContentSizeChange={(w) => setM((a) => (a.total === w ? a : { ...a, total: w }))}
      >
        {children}
      </ScrollView>
    </View>
  );
}

function Seta({ dir, ativa, onPress, testID }: { dir: 1 | -1; ativa: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={ativa ? onPress : undefined}
      disabled={!ativa}
      accessibilityRole="button"
      accessibilityState={{ disabled: !ativa }}
      accessibilityLabel={dir === 1 ? "Ver os próximos tamanhos" : "Ver os tamanhos anteriores"}
      style={({ pressed }: any) => [st.seta, ativa ? st.setaOn : st.setaOff, pressed && ativa ? { opacity: 0.75 } : null, WEB ? ({ cursor: ativa ? "pointer" : "default" } as any) : null]}
    >
      <Icon name={dir === 1 ? "chevron_right" : "chevron_left"} size={18} color={ativa ? "#fff" : Colors.ink3} />
    </Pressable>
  );
}

const st = {
  barra: {
    flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "flex-end" as const,
    gap: 8, marginTop: 4, marginBottom: 2,
  },
  dica: { flex: 1, minWidth: 0, fontSize: 12, color: Colors.ink2, textAlign: "right" as const },
  seta: {
    width: 44, height: 36, borderRadius: 10, borderWidth: 1,
    alignItems: "center" as const, justifyContent: "center" as const,
  },
  setaOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  setaOff: { backgroundColor: Colors.bg4, borderColor: Colors.border, opacity: 0.6 },
};

export default RolagemComSetas;
