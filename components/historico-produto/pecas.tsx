// Peças pequenas da tela do histórico: cartão, título, textos e os links.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { LinkDeRota } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, ESCURO, ESTILO_PONTO, WEB, animaRise, estiloMeta, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BORDA_AVISO, COR_CANC, FUNDO_AVISO } from "@/components/screens/vendas/vendasVidro";
import { useAuthStore } from "@/stores/auth";
import type { Destino } from "./regras/linhas";

export const VERDE = { cor: C.ok, fundo: ESCURO ? "rgba(52,211,153,.13)" : "rgba(5,150,105,.10)", borda: C.ok };
export const AVISO = { cor: C.warn, fundo: FUNDO_AVISO, borda: BORDA_AVISO };
export const CORES = { entrou: C.ok, saiu: COR_CANC, aviso: C.warn, neutro: C.ink3 };
export const SEM_QUEBRA: any = WEB ? { whiteSpace: "nowrap" } : {};
export const SUBLINHADO: any = { textDecorationLine: "underline", ...(WEB ? { textUnderlineOffset: "3px" } : {}) };
export const mini = (cor: string = C.ink3, peso: any = "400", extra?: any) => tx(12.5, cor, peso, { lineHeight: 17, ...extra });
export const sub = (cor: string = C.ink2) => tx(13.5, cor, "400", { lineHeight: 20 });

/** O vidro da casa, sem o desfoque do que está atrás: rolar a tela com ele fica pesado. */
function vidro(raio: number): any {
  const { backdropFilter, WebkitBackdropFilter, ...resto } = superficie("glass", raio);
  return resto;
}

export function CartaoHist({ rotulo, celular, atraso = 0, base, cresce = 1, gap = 14, testID, children }: {
  rotulo: string; celular: boolean; atraso?: number; base?: number; cresce?: number; gap?: number; testID?: string; children: ReactNode;
}) {
  const lado = !celular && base ? { flexGrow: cresce, flexShrink: 1, flexBasis: base } : null;
  return (
    <View testID={testID} accessibilityLabel={rotulo} {...(WEB ? ({ role: "region" } as any) : null)}
      style={[vidro(celular ? 24 : 28), { padding: celular ? 18 : 24, gap: celular ? 12 : gap, minWidth: 0 }, lado, animaRise(atraso)]}>
      {children}
    </View>
  );
}

/** Título do cartão com o ponto violeta. */
export function Titulo({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={tx(22, C.ink, "800", { lineHeight: 27, letterSpacing: -0.66 })}>
      {children}<Text style={ESTILO_PONTO}>.</Text>
    </Text>
  );
}
export function TituloComPeriodo({ titulo, periodo, frase, celular }: { titulo: string; periodo: string; frase?: string; celular: boolean }) {
  return (
    <View style={{ flexDirection: celular ? "column" : "row", alignItems: celular ? "stretch" : "flex-start", gap: celular ? 3 : 12 }}>
      <View style={{ ...(celular ? {} : { flex: 1 }), minWidth: 0, gap: 4 }}>
        <Titulo>{titulo}</Titulo>
        {frase && !celular ? <Text style={sub()}>{frase}</Text> : null}
      </View>
      <Text style={[estiloMeta(celular ? 11 : 12), celular ? null : { paddingTop: 6 }, SEM_QUEBRA]}>{periodo}</Text>
    </View>
  );
}

/**
 * Abre uma venda ou um cliente. Na loja aberta (ou em "Todas as lojas") é um
 * link de verdade, que abre em outra aba; de outra loja, um botão que antes
 * troca para ela.
 */
export function LinkDoDestino({ destino, aria, onOutraLoja, aoAbrir, altura = 44, estilo, testID, children }: {
  destino: Destino; aria?: string; onOutraLoja: (d: Destino) => void; aoAbrir?: () => void; altura?: number; estilo?: any; testID?: string; children: ReactNode;
}) {
  const { company, consolidatedView } = useAuthStore();
  const caixa = [{ minHeight: altura, justifyContent: "center" as const, alignItems: "flex-start" as const }, estilo];
  const daqui = consolidatedView ? !destino.soNaLoja || !destino.loja : !destino.loja || destino.loja === company?.id;
  if (daqui) {
    return (
      <LinkDeRota href={consolidatedView ? destino.rotaEmTodas : destino.rota} label={aria} testID={testID} style={caixa} aoAbrir={aoAbrir}
        estiloWeb={{ display: "inline-flex", maxWidth: "100%" }}>{children}</LinkDeRota>
    );
  }
  return (
    <Pressable onPress={() => onOutraLoja(destino)} accessibilityRole="link" accessibilityLabel={aria} testID={testID} style={caixa}>{children}</Pressable>
  );
}
