// ============================================================
// AURA. — O cartão do marco (30/12/2026)
//
// O mesmo vidro com luz do Painel. Aparece uma vez, não é aviso nem janela:
// nada nele prende a tela nem pede resposta.
// ============================================================
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { CSS_DO_MOVIMENTO, Feixe, marca } from "@/components/painel-vidro/movimento";
import { IconeNoTom, Traco } from "@/components/painel-vidro/pecas";
import { ICONE, LUZ, SECAO } from "@/components/painel-vidro/tons";
import { TEXTOS_MARCOS as T } from "./regras";

const BRILHO = "M12 3v4 M12 17v4 M3 12h4 M17 12h4 M5.6 5.6l2.8 2.8 M15.6 15.6l2.8 2.8 M5.6 18.4l2.8-2.8 M15.6 8.4l2.8-2.8";
export const ICONES_DO_MARCO = {
  loja: "M3 9l1.5-5h15L21 9 M4 9v11h16V9 M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0 M9 20v-6h6v6",
  etiqueta: "M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z M7 7h.01",
  guardar: ICONE.certo,
};

export function PilulaDoMarco({ d, children, onPress, testID }: { d: string; children: string; onPress: () => void; testID: string }) {
  return (
    <Pilula onPress={onPress} testID={testID} estilo={{ paddingHorizontal: 15, flexShrink: 0 }}>
      <Traco d={d} tam={16} cor={C.ink} />
      <Text style={tx(13.5, C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)}>{children}</Text>
    </Pilula>
  );
}

export function CartaoDoMarco({ titulo, texto, celular, testID, rodape, children }: {
  titulo?: string;
  texto?: string | null;
  celular: boolean;
  testID?: string;
  rodape?: string | null;
  /** Os botões, quando houver o que fazer. */
  children?: ReactNode;
}) {
  useCfgBase();
  const [degrade, chapado] = celular ? [SECAO.cartao, SECAO.cartaoChapado] : [SECAO.leve, SECAO.leveChapado];
  return (
    <View testID={testID} accessibilityLabel={T.meta} {...marca("luz-forte")} {...(WEB ? ({ role: "region" } as any) : null)}
      style={[{ position: "relative", width: "100%", borderRadius: 20, borderWidth: 1, borderColor: LUZ.linha, padding: 18, gap: 12, ...(WEB ? { backgroundImage: degrade } : { backgroundColor: chapado }) } as any, animaRise(0.05)]}>
      {/* Fora do Painel, o fundo dele (que traz este CSS) não está montado. */}
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
      <Feixe raio={20} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconeNoTom d={BRILHO} tom="acao" lado={40} raio={14} tam={18} />
        <Meta>{T.meta}</Meta>
      </View>
      {titulo ? (
        <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 })}>{titulo}</Text>
      ) : null}
      {texto ? <Text style={tx(titulo ? 15 : 15.5, C.ink, "400", { lineHeight: titulo ? 22 : 23 })}>{texto.replace("R$ ", "R$\u00a0")}</Text> : null}
      {children ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View> : null}
      {rodape ? <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{rodape}</Text> : null}
    </View>
  );
}
