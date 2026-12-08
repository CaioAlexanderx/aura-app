// ============================================================
// QuesitoMark — a marca da nota desenhada como na folha oficial (#1492)
//
//   ◎ Ótimo · 〇 Bom · △° Regular + · △ Regular · △— Insuficiente · ⊗ Reprovado
//
// SVG em vez de caractere: o △° (bolinha em expoente, acima e à direita do
// triângulo) e o △— (traço saindo do topo) não existem como glifo único
// em nenhuma fonte — desenhar garante o mesmo traço em web, iOS e Android.
// ============================================================
import React from "react";
import Svg, { Circle, Path } from "react-native-svg";
import { QuesitoValue } from "@/services/karateDojoBeltExamApi";

interface Props {
  value: QuesitoValue;
  size?: number;
  color: string;
}

export function QuesitoMark({ value, size = 22, color }: Props) {
  const sw = 2.6;
  const common = { fill: "none", stroke: color, strokeWidth: sw } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityElementsHidden importantForAccessibility="no">
      {value === "circulo_duplo" && (
        <>
          <Circle cx={20} cy={20} r={15} {...common} />
          <Circle cx={20} cy={20} r={8.5} {...common} />
        </>
      )}
      {value === "circulo" && <Circle cx={20} cy={20} r={14} {...common} />}
      {value === "triangulo_plus" && (
        <>
          <Path d="M17 10 L30 33 H4 Z" {...common} strokeLinejoin="round" />
          <Circle cx={32} cy={8} r={4} {...common} strokeWidth={2.3} />
        </>
      )}
      {value === "triangulo" && <Path d="M20 7 L35 33 H5 Z" {...common} strokeLinejoin="round" />}
      {value === "triangulo_traco" && (
        <>
          <Path d="M15 10 L28 33 H2 Z" {...common} strokeLinejoin="round" />
          <Path d="M22 12 H38" {...common} strokeLinecap="round" />
        </>
      )}
      {value === "xis" && (
        <>
          <Circle cx={20} cy={20} r={14} {...common} />
          <Path d="M13 13 L27 27 M27 13 L13 27" {...common} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
