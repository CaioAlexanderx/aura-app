// ============================================================
// AURA. — Mudança: as peças das telas (30/12/2026)
//
// As do Manda foto e do Painel no Vidro; aqui só o que falta: o quadro com
// linhas, o recado que chama pela luz e o campo das folhas.
// ============================================================
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { encaminharLeitura } from "@/hooks/useGlobalBarcodeScanner";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { CartaoLuz, Fundo, Marca, PilulaComIcone, TelaComVolta, cartaoDeVidro, useTela } from "@/components/manda-foto/pecas";
import { ROTA_MUDANCA, TEXTOS_MUDANCA as T, type ErroDaMudanca, type Linha } from "@/utils/mudanca";

export const SETA_VAI = "M5 12h14 M13 6l6 6-6 6";
export const CAIXA = "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12";
export const PESSOAS = "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2 M9 11a4 4 0 100-8 4 4 0 000 8z M23 21v-2a4 4 0 00-3-3.87 M16 3.13a4 4 0 010 7.75";

export const numeros = WEB ? { fontVariant: ["tabular-nums"] } : {};

/** "No seu arquivo" e "Na Aura": as mesmas linhas, para comparar olhando. */
export function Quadro({ tom, etiqueta, nome, linhas, children, testID, estica }: {
  tom: "neutro" | "acao"; etiqueta: string; nome: string; linhas: Linha[]; children?: ReactNode; testID: string; estica?: boolean;
}) {
  return (
    <View testID={testID} style={[cartaoDeVidro, { padding: 14, gap: 6 }, estica && { flex: 1, minWidth: 0 }]}>
      <Marca tom={tom}>{etiqueta}</Marca>
      <Text style={tx(16, C.ink, "800", { lineHeight: 21 })}>{nome || "Sem nome"}</Text>
      {children}
      {linhas.map((l, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
          <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 0 })}>{l.rotulo}</Text>
          <Text style={tx(14, C.ink, "800", { flexShrink: 1, textAlign: "right", letterSpacing: -0.28, ...numeros })}>{l.valor}</Text>
        </View>
      ))}
    </View>
  );
}

/** O que impediu, com as palavras do servidor. Chama pela luz, nunca por cor de alerta. */
export function Aviso({ titulo, texto, lista, children, testID = "mudanca-aviso" }: { titulo?: string; texto?: string; lista?: string[]; children?: ReactNode; testID?: string }) {
  return (
    <CartaoLuz testID={testID} dentro={14} style={{ gap: 8 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        {titulo ? <Text style={tx(15, C.ink, "800", { lineHeight: 20 })}>{titulo}</Text> : null}
        {texto ? <Text style={tx(14, C.ink, titulo ? "400" : "600", { lineHeight: 20 })}>{texto}</Text> : null}
        {(lista || []).map((p, i) => <Text key={i} style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{p}</Text>)}
      </View>
      {children}
    </CartaoLuz>
  );
}

export function Espera({ texto = "Abrindo a sua importação" }: { texto?: string }) {
  return (
    <View testID="mudanca-espera" style={{ alignItems: "center", gap: 12, paddingVertical: 64 }}>
      <ActivityIndicator color={C.acc} />
      <Text style={tx(14, C.ink3)}>{texto}</Text>
    </View>
  );
}

/** A tela que não tem como continuar: diz por quê e aponta a saída. */
export function Parou({ titulo = "Conferir a importação", erro, onTentar }: { titulo?: string; erro: Pick<ErroDaMudanca, "texto" | "fim" | "code">; onTentar?: () => void }) {
  const router = useRouter();
  const outra = erro.code === "NAO_ENCONTRADO";
  return (
    <TelaComVolta titulo={titulo} onVoltar={() => router.replace("/" as any)} testID="mudanca-parou">
      <View style={[cartaoDeVidro, { padding: 18, gap: 14 }]}>
        <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 24 })}>{erro.texto}</Text>
        {onTentar && !erro.fim ? <PilulaComIcone onPress={onTentar} testID="mudanca-tentar">{T.tentar}</PilulaComIcone> : (
          <PilulaComIcone onPress={() => router.replace((outra ? ROTA_MUDANCA : "/") as any)} testID="mudanca-sair">{outra ? "Ver a importação" : T.irAoPainel}</PilulaComIcone>
        )}
      </View>
    </TelaComVolta>
  );
}

/** Só o fundo e a espera, enquanto não se sabe se há mudança. */
export function TelaEsperando() {
  const { celular } = useTela();
  return <Fundo celular={celular}><Espera /></Fundo>;
}

const CAMPO: any = {
  minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld, paddingHorizontal: 14, minWidth: 0,
  ...tx(16, C.ink, "600", { lineHeight: undefined }), ...(WEB ? { outlineStyle: "none" } : {}),
};

/** Um campo das folhas. Um bipe com o cursor aqui não vira texto, a não ser no código de barras. */
export function Campo({ rotulo, valor, escrever, erro, testID, linhas, doBipe, ...resto }: {
  rotulo: string; valor: string; escrever: (v: string) => void; erro?: boolean; testID: string; linhas?: number; doBipe?: boolean;
} & Record<string, any>) {
  const [foco, setFoco] = useState(false);
  const ligar = useLeitorNoCampo({ escrever, onLeitura: doBipe ? escrever : encaminharLeitura });
  return (
    <View style={{ gap: 6, minWidth: 0 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <TextInput ref={ligar} testID={testID} value={valor} onChangeText={escrever} accessibilityLabel={rotulo} autoComplete="off"
        onFocus={() => setFoco(true)} onBlur={() => setFoco(false)} placeholderTextColor={C.ink3}
        multiline={!!linhas} numberOfLines={linhas}
        style={[CAMPO, !!linhas && { paddingVertical: 12, minHeight: 26 * linhas + 24 }, foco && { borderColor: C.ring }, !!erro && { borderColor: C.ring, borderWidth: 2 }]} {...resto} />
    </View>
  );
}

/** Uma opção que ocupa a linha inteira. */
export function LinhaDeEscolha({ titulo, apoio, onPress, desligado, testID }: { titulo: string; apoio?: string; onPress: () => void; desligado?: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" testID={testID}
      style={({ hovered, pressed }: any) => [{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: (hovered || pressed) && !desligado ? C.sel : C.d2, opacity: desligado ? 0.55 : 1 }]}>
      <Text style={tx(14.5, C.ink, "700", { flexGrow: 1, flexShrink: 1, minWidth: 0, lineHeight: 20 })}>{titulo}</Text>
      {apoio ? <Text style={tx(13.5, C.ink2, "400", numeros)}>{apoio}</Text> : null}
    </Pressable>
  );
}
