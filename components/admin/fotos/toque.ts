// No celular, nada para tocar fica menor que 44 px, e campo com letra menor que
// 16 px faz o iPhone aumentar a tela. No computador, a medida de sempre.
import { useWindowDimensions } from "react-native";

const LARGURA_CELULAR = 768;

export function useToque(): { celular: boolean; toque: (px: number) => number } {
  const celular = useWindowDimensions().width <= LARGURA_CELULAR;
  return { celular, toque: (px) => (celular ? Math.max(44, px) : px) };
}
