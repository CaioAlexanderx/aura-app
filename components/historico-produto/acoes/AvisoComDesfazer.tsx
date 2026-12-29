// "Saída registrada. O estoque foi de 6 para 5." com Desfazer. Fica até a pessoa
// fechar: um aviso que some sozinho leva o Desfazer junto. Sai pelo corpo da
// página (e não pelo WebPortal, que cobre a tela e trava a rolagem).
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";

export type Aviso = { texto: string; desfazer?: () => Promise<void> };

export function AvisoComDesfazer({ aviso, celular, onFechar, onFalhou }: {
  aviso: Aviso | null; celular: boolean; onFechar: () => void;
  /** Não deu para desfazer: o texto do servidor, e o botão continua. */
  onFalhou: (erro: any) => void;
}) {
  const [desfazendo, setDesfazendo] = useState(false);
  useEffect(() => { setDesfazendo(false); }, [aviso]);
  if (!aviso) return null;
  async function desfazer() {
    if (desfazendo || !aviso?.desfazer) return;
    setDesfazendo(true);
    try { await aviso.desfazer(); onFechar(); } catch (e) { setDesfazendo(false); onFalhou(e); }
  }
  const barra = (
    <View testID="historico-aviso" accessibilityLiveRegion="polite" {...(WEB ? ({ role: "status" } as any) : null)}
      style={[superficie("solid", 18), { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, paddingVertical: 12, paddingLeft: 18, paddingRight: 12, width: "100%", maxWidth: 720 }, animaRise(0)]}>
      <Text style={tx(14, C.ink, "600", { flexGrow: 1, flexShrink: 1, flexBasis: celular ? "100%" : 200, minWidth: 0, lineHeight: 20 })}>{aviso.texto}</Text>
      {aviso.desfazer ? <Pilula onPress={desfazer} disabled={desfazendo} testID="historico-aviso-desfazer">{desfazendo ? "Desfazendo…" : "Desfazer"}</Pilula> : null}
      <Pilula onPress={onFechar} testID="historico-aviso-fechar">Fechar</Pilula>
    </View>
  );
  if (!WEB || typeof document === "undefined") return <View style={{ position: "absolute", left: 16, right: 16, bottom: 16, zIndex: 5 }}>{barra}</View>;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createPortal } = require("react-dom");
  return createPortal(
    <div style={{ position: "fixed", left: 0, right: 0, bottom: celular ? "calc(72px + env(safe-area-inset-bottom, 0px))" : 24, zIndex: 900, display: "flex", justifyContent: "center", pointerEvents: "none", padding: celular ? "0 16px" : "0 32px 0 272px", boxSizing: "border-box" }}>
      <div style={{ pointerEvents: "auto", display: "flex", justifyContent: "center", width: "100%" }}>{barra}</div>
    </div>,
    document.body,
  );
}
