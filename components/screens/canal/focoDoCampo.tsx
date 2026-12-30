// ============================================================
// Canal Digital · o campo em foco (29/12/2026)
//
// Borda na cor da loja e halo leve, como no checkout da loja online, no
// lugar do contorno preto do navegador. Vale para mouse e teclado: quem
// passa de campo em campo com o Tab continua vendo onde está.
// ============================================================
import { useState } from "react";
import { Platform, TextInput, View, type TextInputProps, type ViewProps } from "react-native";
import { useAccent } from "@/contexts/AccentTheme";

const WEB = Platform.OS === "web";

/** Tira o contorno do navegador do campo; quem mostra o foco é a borda. */
export const SEM_CONTORNO: any = WEB ? { outlineStyle: "none" } : null;

/** "#7c3aed" com 15% de opacidade, o mesmo halo do checkout. */
function halo(cor: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  return `0 0 0 3px rgba(${r},${g},${b},0.15)`;
}

function useFoco() {
  const { primary } = useAccent();
  const [emFoco, setEmFoco] = useState(false);
  const estilo: any = emFoco ? { borderColor: primary, ...(WEB ? { boxShadow: halo(primary) } : null) } : null;
  return { estilo, ligar: () => setEmFoco(true), desligar: () => setEmFoco(false) };
}

/** Campo com a própria borda. `erro` fica por cima: o vermelho não some no foco. */
export function CampoComFoco({ style, erro, onFocus, onBlur, ...resto }: TextInputProps & { erro?: any }) {
  const foco = useFoco();
  return (
    <TextInput
      {...resto}
      style={[style, SEM_CONTORNO, foco.estilo, erro]}
      onFocus={(e) => { foco.ligar(); onFocus?.(e); }}
      onBlur={(e) => { foco.desligar(); onBlur?.(e); }}
    />
  );
}

/** A caixa em volta do campo ("R$", "km"): acende quando o campo de dentro recebe o foco. */
export function MolduraDoCampo({ style, ...resto }: ViewProps) {
  const foco = useFoco();
  // No navegador o foco do campo sobe até a caixa.
  const ouvir: any = { onFocus: foco.ligar, onBlur: foco.desligar };
  return <View {...resto} {...ouvir} style={[style, foco.estilo]} />;
}
