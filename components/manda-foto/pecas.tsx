// ============================================================
// AURA. — Manda foto: as peças da tela (30/12/2026)
//
// Medidas dos mockups aprovados (F1-*). As cores são as do Painel no Vidro
// (cfgVisual e painel-vidro/tons); nada desfoca o que está atrás e nada
// depende do mouse em cima.
// ============================================================
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { C, ESCURO, WEB, animaRise, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Feixe, marca } from "@/components/painel-vidro/movimento";
import { SETA, Traco } from "@/components/painel-vidro/pecas";
import { LUZ, SECAO, TOM, type Tom } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";

export const D = {
  camera: "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z M12 17a4 4 0 100-8 4 4 0 000 8z",
  galeria: "M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z M8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3z M21 15l-5-5L5 21",
  relogio: "M12 22a10 10 0 100-20 10 10 0 000 20z M12 6v6l4 2",
  nota: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8",
  planilha: "M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18",
  lista: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  lapis: "M12 20h9 M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z",
  certo: "M20 6L9 17l-5-5",
  carrinho: "M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6 M9 22a1 1 0 100-2 1 1 0 000 2z M20 22a1 1 0 100-2 1 1 0 000 2z",
  cabide: "M12 7a2 2 0 112-2c0 1.2-2 1.6-2 3.2 M12 8.2L3.5 14.5a1.5 1.5 0 00.9 2.7h15.2a1.5 1.5 0 00.9-2.7z",
  volta: "M19 12H5 M11 18l-6-6 6-6",
  etiqueta: "M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z M7 7h.01",
  denovo: "M23 4v6h-6 M1 20v-6h6 M3.5 9a9 9 0 0114.9-3.4L23 10 M1 14l4.6 4.4A9 9 0 0020.5 15",
} as const;

const LINHA = { flexDirection: "row" as const, alignItems: "center" as const };
const semQuebra = WEB ? { whiteSpace: "nowrap" } : {};

export function useTela(): { celular: boolean; largura: number; altura: number } {
  const { width, height } = useWindowDimensions();
  return { celular: width <= LARGURA_CELULAR, largura: width, altura: height };
}

/**
 * No celular, pelo navegador, quem rola é a casca do app, e ela não passa a
 * altura para a tela: o fundo acabava no meio e o rodapé descia junto com a
 * lista. Aqui a tela mede a área em que está e ocupa toda ela. No computador
 * a casca já dá a altura (é `flex`), e nada muda.
 */
function useAlturaDaArea() {
  const raiz = useRef<any>(null);
  const [altura, setAltura] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!WEB || typeof window === "undefined" || typeof ResizeObserver === "undefined") return;
    let area: HTMLElement | null = raiz.current?.parentElement || null;
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    if (!area || area === document.body || getComputedStyle(area).display === "flex") return;
    const medir = () => setAltura(area!.clientHeight || undefined);
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(area);
    return () => olho.disconnect();
  }, []);
  return { raiz, altura };
}

/** O fundo do Painel atrás da tela inteira. */
export function Fundo({ celular, children }: { celular: boolean; children: ReactNode }) {
  useCfgBase();
  const { raiz, altura } = useAlturaDaArea();
  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <View style={{ flex: 1, minHeight: 0, position: "relative", zIndex: 1 }}>{children}</View>
    </View>
  );
}

/** Tela com voltar, o corpo que rola e, se houver, o rodapé que fica à vista. */
export function TelaComVolta({ titulo, onVoltar, rodape, largura = 640, children, testID }: {
  titulo: string; onVoltar?: () => void; rodape?: ReactNode; largura?: number; children: ReactNode; testID?: string;
}) {
  const { celular, altura } = useTela();
  // Teclado aberto, zoom ou tela deitada: o rodapé entra no corpo que rola,
  // para não tapar o campo nem sumir com o botão.
  const preso = altura >= 520;
  const centro = { width: "100%" as const, maxWidth: largura, alignSelf: "center" as const };
  return (
    <Fundo celular={celular}>
      <View style={[centro, LINHA, { gap: 10, minHeight: 60, paddingTop: 8, paddingHorizontal: 16 }]}>
        {onVoltar ? (
          <Pressable onPress={onVoltar} accessibilityRole="button" accessibilityLabel="Voltar" testID="manda-foto-voltar"
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Traco d={D.volta} tam={18} cor={C.ink2} />
          </Pressable>
        ) : null}
        <Text style={tx(16, C.ink, "700", { flex: 1, minWidth: 0 })}>{titulo}</Text>
      </View>
      <ScrollView testID={testID} style={{ flex: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[centro, { flexGrow: 1, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 20, gap: 12 }]}>
        {children}
        {!preso && rodape ? <View key="rodape-solto" style={{ gap: 8, paddingTop: 4 }}>{rodape}</View> : null}
      </ScrollView>
      {preso && rodape ? (
        <View style={{ flexShrink: 0, backgroundColor: ESCURO ? "#0a0816" : "#ffffff", borderTopWidth: 1, borderTopColor: C.line }}>
          <View style={[centro, { paddingTop: 10, paddingHorizontal: 16, paddingBottom: 16, gap: 8 }]}>{rodape}</View>
        </View>
      ) : null}
    </Fundo>
  );
}

export const cartaoDeVidro: any = {
  borderRadius: 28, borderWidth: 1, borderColor: SECAO.cartaoLinha,
  ...(WEB ? { backgroundImage: SECAO.cartao, boxShadow: SECAO.cartaoSombra } : { backgroundColor: SECAO.cartaoChapado }),
};

/** O cartão que chama: contorno violeta que respira e o feixe que passa. */
export function CartaoLuz({ forte, dentro = 18, children, testID, style }: { forte?: boolean; dentro?: number; children: ReactNode; testID?: string; style?: any }) {
  return (
    <View testID={testID} {...marca(forte ? "luz-forte" : "luz")}
      style={[{ borderRadius: 20, borderWidth: 1, borderColor: LUZ.linha, padding: dentro, gap: 12, position: "relative" },
        WEB ? ({ backgroundImage: SECAO.cartao } as any) : { backgroundColor: SECAO.cartaoChapado }, animaRise(0), style]}>
      <Feixe raio={20} />
      {children}
    </View>
  );
}

export function IconeQuadrado({ d, tom, lado = 40, raio = 14, tam = 18 }: { d: string; tom: Tom; lado?: number; raio?: number; tam?: number }) {
  const c = TOM[tom];
  const neutro = tom === "neutro";
  return (
    <View style={{ width: lado, height: lado, borderRadius: raio, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: c.fundo, ...(neutro || tom === "acao" ? {} : { borderWidth: 1, borderColor: c.linha }) }}>
      <Traco d={d} tam={tam} cor={neutro ? C.ink2 : c.texto} />
    </View>
  );
}

/** A etiqueta pequena (.tom). */
export function Marca({ tom, d, children, testID, noMeio }: { tom: Tom; d?: string; children: string; testID?: string; /** Numa linha com campo: alinha pelo centro. */ noMeio?: boolean }) {
  const c = TOM[tom];
  const cor = tom === "neutro" ? C.ink2 : c.texto;
  return (
    <View testID={testID} style={[LINHA, { gap: 5, minHeight: 24, paddingHorizontal: 9, borderRadius: 12, flexShrink: 0, maxWidth: "100%", alignSelf: noMeio ? "center" : "flex-start", backgroundColor: c.fundo, ...(tom === "atenc" || tom === "bom" ? { borderWidth: 1, borderColor: c.linha } : {}) }]}>
      {d ? <Traco d={d} tam={12} cor={cor} traco={2.6} /> : null}
      <Text style={tx(12, cor, "700", { lineHeight: 16, flexShrink: 1, ...(WEB ? { fontVariant: ["tabular-nums"] } : {}) })}>{children}</Text>
    </View>
  );
}

/** O botão cheio. `estica`: ocupa a linha, com a bola na ponta. */
export function BotaoCheio({ children, d, onPress, ocupado, desligado, estica, testID }: {
  children: string; d: string; onPress: () => void; ocupado?: boolean; desligado?: boolean; estica?: boolean; testID?: string;
}) {
  const parado = !!ocupado || !!desligado;
  return (
    <Pressable onPress={onPress} disabled={parado} accessibilityRole="button" accessibilityState={{ disabled: parado, busy: !!ocupado }} testID={testID}
      style={[LINHA, {
        gap: 12, minHeight: 54, paddingLeft: 22, paddingRight: 9, paddingVertical: 9, borderRadius: 999, backgroundColor: "#7c3aed", opacity: parado ? 0.65 : 1,
        justifyContent: "space-between", alignSelf: estica ? "stretch" : "flex-start", flexShrink: 0,
      }, WEB ? ({
        backgroundImage: GRAD_BTN, cursor: parado ? "default" : "pointer",
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}>
      <Text style={tx(16, "#fff", "700", { flexShrink: 1 })}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

export function PilulaComIcone({ children, d, onPress, desligado, testID, estica }: { children: string; d?: string; onPress: () => void; desligado?: boolean; testID?: string; estica?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" testID={testID}
      style={({ hovered }: any) => [LINHA, {
        gap: 8, minHeight: 44, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.line2, justifyContent: "center",
        backgroundColor: hovered && !desligado ? C.sel : C.d2, opacity: desligado ? 0.55 : 1, alignSelf: estica ? "stretch" : "flex-start", flexShrink: 0,
      }]}>
      {d ? <Traco d={d} tam={16} cor={C.ink} /> : null}
      <Text style={tx(13.5, C.ink, "600", semQuebra)}>{children}</Text>
    </Pressable>
  );
}

export function LinkVioleta({ children, onPress, testID, tamanho = 14 }: { children: string; onPress: () => void; testID?: string; tamanho?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={tx(tamanho, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}

/** "Ou do seu jeito": uma linha inteira que abre um caminho. */
export function LinhaCaminho({ d, children, onPress, desligado, testID, alvo }: { d: string; children: string; onPress: () => void; desligado?: boolean; testID?: string; alvo?: any }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" testID={testID} {...(alvo || {})}
      style={({ hovered, pressed }: any) => [LINHA, { gap: 12, minHeight: 56, borderRadius: 14, opacity: desligado ? 0.55 : 1 }, (hovered || pressed) && { backgroundColor: C.sel }]}>
      <IconeQuadrado d={d} tom="neutro" />
      <Text style={tx(14.5, C.ink, "700", { lineHeight: 20, flex: 1, minWidth: 0 })}>{children}</Text>
      <Traco d={SETA} tam={18} cor={C.ink} />
    </Pressable>
  );
}
export const Risco = () => <View style={{ height: 1, backgroundColor: C.line }} />;

const FUNDO_DA_FOTO = ["linear-gradient(160deg,#efe6d8,#d6c4a9)", "linear-gradient(160deg,#cfe0f2,#98b6d8)", "linear-gradient(160deg,#ecd2b4,#c4935d)", "linear-gradient(160deg,#f6dbe2,#dfa3b3)"];

/**
 * A foto (ou o cabide, sem foto). O link assinado muda a cada leitura: a
 * imagem só troca de endereço quando o que ela tem parou de abrir.
 */
export function Foto({ url, indice = 0, largura, altura, raio, icone = 18, rotulo }: { url: string | null | undefined; indice?: number; largura: number; altura: number; raio: number; icone?: number; rotulo?: string }) {
  const [endereco, setEndereco] = useState(url || null);
  const [quebrou, setQuebrou] = useState<string | null>(null);
  const atual = endereco && endereco !== quebrou ? endereco : url && url !== quebrou ? url : null;
  return (
    <View style={{ width: largura, height: altura, borderRadius: raio, overflow: "hidden", flexShrink: 0, alignItems: "center", justifyContent: "center", ...(WEB ? { backgroundImage: FUNDO_DA_FOTO[indice % 4] } : { backgroundColor: "#d6c4a9" }) } as any}>
      {atual
        ? <Image source={{ uri: atual }} accessibilityLabel={rotulo || ""} resizeMode="cover" style={{ width: largura, height: altura }}
            onError={() => { setQuebrou(atual); if (url && url !== atual) setEndereco(url); }} />
        : <Traco d={D.cabide} tam={icone} cor="rgba(58,42,34,.5)" traco={1.6} />}
    </View>
  );
}

/** Interruptor de 50 x 30. */
export function Chave({ ligada, onMudar, rotulo, testID }: { ligada: boolean; onMudar: (v: boolean) => void; rotulo: string; testID?: string }) {
  return (
    <Pressable onPress={() => onMudar(!ligada)} accessibilityRole="switch" accessibilityLabel={rotulo} accessibilityState={{ checked: ligada }} aria-checked={ligada}
      testID={testID} hitSlop={8}
      style={{ width: 50, height: 30, borderRadius: 15, borderWidth: 1, borderColor: ligada ? "transparent" : C.line2, backgroundColor: ligada ? "#7c3aed" : C.line, flexShrink: 0, justifyContent: "center" }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, marginLeft: 3, backgroundColor: ligada ? "#fff" : C.ink3, transform: [{ translateX: ligada ? 20 : 0 }] }} />
    </Pressable>
  );
}

export const estiloDoCampo: any = {
  minHeight: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: ESCURO ? "rgba(0,0,0,.28)" : "#ffffff",
  color: C.ink, fontWeight: "600", minWidth: 0,
};
/** Letra menor que 16 faz o iPhone dar zoom ao tocar no campo. */
export const letraDoCampo = (celular: boolean, tamanho: number) => (celular && ehToque() ? 16 : tamanho);
const ehToque = () => { try { return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches; } catch { return false; } };
export { TextInput, ehToque };
