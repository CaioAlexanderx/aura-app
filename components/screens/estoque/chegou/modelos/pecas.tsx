// ============================================================
// AURA. — Nota com cores e tamanhos: as peças pequenas (28/12/2026)
//
// Campo que confirma ao sair (ou no Enter; Esc volta ao que era), dinheiro
// com máscara, quantidade, botão, selo, opção e a folha de baixo do celular.
// Medidas do mockup aprovado em 28/12.
// ============================================================
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { View, Text, TextInput, Pressable, ScrollView } from "react-native";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";
import { maskCurrency } from "@/utils/masks";
import { C, EDITA, MARCA, MONO, SERIFA, WEB, t } from "./visualModelos";
import {
  dinheiroDoTexto, dinheiroNoCampo, limparQuantidade, quantidadeDoTexto, quantidadeNoCampo,
} from "./vistaModelos";

// ── Ícone com o traço do mockup ──────────────────────────────
const TRACOS = {
  check: "M20 6L9 17l-5-5",
  alert_circle: "M12 8v5 M12 17h.01 M12 22a10 10 0 100-20 10 10 0 000 20z",
  minus: "M5 12h14",
  x: "M18 6L6 18 M6 6l12 12",
  chevron_right: "M9 18l6-6-6-6",
  chevron_left: "M15 18l-6-6 6-6",
  chevron_down: "M6 9l6 6 6-6",
  marcador: "M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z",
  package: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16z M21 21l-4.35-4.35",
} as const;
export type NomeDoTraco = keyof typeof TRACOS;

export function Traco({ nome, tam = 16, cor = C.ink2, grosso = 2, estilo }: {
  nome: NomeDoTraco; tam?: number; cor?: string; grosso?: number; estilo?: any;
}) {
  if (!WEB) return <Icon name={(nome === "marcador" ? "tag" : nome) as any} size={tam} color={cor} />;
  return (
    <svg
      aria-hidden="true" viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke={cor} strokeWidth={grosso}
      strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", display: "block", ...(estilo || {}) }}
    >
      <path d={TRACOS[nome]} />
    </svg>
  );
}

// ── Campo que confirma ao sair ───────────────────────────────
type PropsDoCampo = {
  valor: string;
  /** Só é chamado quando o texto mudou. */
  ao: (texto: string) => void;
  rotulo: string;
  estilo?: any;
  placeholder?: string;
  limpar?: (texto: string) => string;
  numerico?: boolean;
  /** Campo "que se edita no lugar": sem moldura até passar o mouse ou focar. */
  noLugar?: boolean;
  /** Vazio não vale: volta ao que era (nome, cor, tamanho). */
  obrigatorio?: boolean;
  comErro?: boolean;
  autoFocus?: boolean;
  /** Sair do campo, tendo mudado ou não. */
  aoSair?: () => void;
  testID?: string;
};

export function Campo({ valor, ao, rotulo, estilo, placeholder, limpar, numerico, noLugar, obrigatorio, comErro, autoFocus, aoSair, testID }: PropsDoCampo) {
  // null = ninguém está digitando: mostra o que está na conferência.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const rasc = useRef<string | null>(null);
  const muda = useCallback((v: string | null) => { rasc.current = v; setRascunho(v); }, []);
  const confirmar = useCallback(() => {
    const v = rasc.current;
    if (v !== null) {
      muda(null);
      const limpo = v.trim();
      if (limpo !== valor.trim() && !(obrigatorio && !limpo)) ao(limpo);
    }
    aoSair?.();
  }, [ao, aoSair, muda, obrigatorio, valor]);
  return (
    <TextInput
      value={rascunho === null ? valor : rascunho}
      onChangeText={(x) => muda(limpar ? limpar(x) : x)}
      onBlur={confirmar}
      onKeyPress={(e: any) => {
        const ev = e && e.nativeEvent;
        if (ev && ev.key === "Escape" && rasc.current !== null) { muda(null); e.preventDefault?.(); }
      }}
      autoFocus={autoFocus}
      placeholder={placeholder}
      placeholderTextColor={C.ink3}
      inputMode={numerico ? ("numeric" as any) : undefined}
      autoComplete="off"
      accessibilityLabel={rotulo}
      testID={testID}
      {...((noLugar ? { dataSet: EDITA } : {}) as any)}
      {...((comErro ? { "aria-invalid": true } : {}) as any)}
      style={[
        noLugar
          ? { borderWidth: 1, borderColor: comErro ? C.red : "transparent", backgroundColor: comErro ? C.redD : "transparent" }
          : { borderWidth: 0, backgroundColor: "transparent" },
        { color: C.ink, minWidth: 0, paddingVertical: 0 },
        estilo,
      ] as any}
    />
  );
}

/** O que esta entrada não grava: o mesmo lugar e tamanho do campo, só para ler. */
export function SoLeitura({ texto, estilo, testID }: { texto: string; estilo?: any; testID?: string }) {
  const { height, ...resto } = Object.assign({}, ...[estilo].flat(3).filter(Boolean));
  return <Text testID={testID} style={[{ color: C.ink, minWidth: 0, overflowWrap: "anywhere" }, resto, height ? { lineHeight: height } : null] as any}>{texto}</Text>;
}

type PropsDoNumero = Omit<PropsDoCampo, "valor" | "ao" | "limpar" | "numerico"> & { valor: number | null };

/** Dinheiro com a máscara do app ("2350" vira "23,50"). */
export function CampoDinheiro({ valor, ao, estilo, placeholder = "0,00", ...p }: PropsDoNumero & { ao: (v: number | null) => void }) {
  return (
    <Campo
      {...p} numerico placeholder={placeholder} valor={dinheiroNoCampo(valor)} estilo={[MONO, estilo]}
      limpar={(x) => (x.replace(/\D/g, "").replace(/^0+/, "") ? maskCurrency(x.replace(/\D/g, "").slice(0, 9)) : "")}
      ao={(x) => ao(dinheiroDoTexto(x))}
    />
  );
}

/** `comZero`: mostra o 0 gravado e diz se o campo ficou vazio (vazio e 0 são respostas diferentes). */
export function CampoQuantidade({ valor, ao, estilo, placeholder = "0", comZero, ...p }: PropsDoNumero & { ao: (v: number, vazio: boolean) => void; comZero?: boolean }) {
  return (
    <Campo
      {...p} numerico placeholder={placeholder} valor={comZero && valor === 0 ? "0" : quantidadeNoCampo(valor)} estilo={[MONO, estilo]}
      limpar={limparQuantidade} ao={(x) => ao(quantidadeDoTexto(x), !x.trim())}
    />
  );
}

/** A moldura "Preço de venda R$ [ ]" / "[ ] peças". Tocar em qualquer lugar foca o campo. */
export function Moldura({ children, estilo, testID }: { children: ReactNode; estilo?: any; testID?: string }) {
  const ref = useRef<any>(null);
  return (
    <View
      ref={ref}
      testID={testID}
      style={[{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3 }, estilo] as any}
      {...(WEB ? ({
        onClick: (e: any) => {
          if (e.target && e.target.tagName === "INPUT") return;
          const i = ref.current && ref.current.querySelector && ref.current.querySelector("input");
          if (i) i.focus();
        },
      } as any) : {})}
    >
      {children}
    </View>
  );
}

// ── Botões ───────────────────────────────────────────────────
export function Botao({ texto, ao, altura = 38, tipo = "contorno", travado, estilo, estiloTexto, rotulo, testID, ligado, children }: {
  texto?: string;
  ao: () => void;
  altura?: number;
  /** contorno = linha; suave = violeta claro; cheio = fundo do cartão; destaque = borda violeta. */
  tipo?: "contorno" | "suave" | "cheio" | "destaque";
  travado?: boolean;
  estilo?: any;
  estiloTexto?: any;
  rotulo?: string;
  testID?: string;
  /** Botão que fica marcado (filtro). */
  ligado?: boolean;
  children?: ReactNode;
}) {
  const fundo = tipo === "suave" ? C.violetD : tipo === "contorno" ? "transparent" : C.bg3;
  return (
    <Pressable
      onPress={() => { if (!travado) ao(); }}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={travado ? { disabled: true } : undefined}
      {...((ligado === undefined ? {} : { "aria-pressed": ligado }) as any)}
      testID={testID}
      style={[
        {
          minHeight: altura, paddingHorizontal: 14, borderRadius: 10, alignItems: "center", justifyContent: "center", flexShrink: 0,
          borderWidth: tipo === "destaque" ? 1.5 : 1, borderColor: tipo === "destaque" ? C.violet : C.line2, backgroundColor: fundo,
          opacity: travado ? 0.45 : 1,
        },
        estilo,
      ] as any}
    >
      {children || <Text style={[t(13, tipo === "destaque" ? C.violet3 : C.ink, tipo === "destaque" ? "700" : "600"), estiloTexto]}>{texto}</Text>}
    </Pressable>
  );
}

/** Botão de texto violeta. */
export function Elo({ texto, ao, altura = 36, tam = 13, estilo, rotulo, testID, expandido }: {
  texto: string; ao: () => void; altura?: number; tam?: number; estilo?: any; rotulo?: string; testID?: string; expandido?: boolean;
}) {
  return (
    <Pressable
      onPress={ao} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID}
      {...((expandido === undefined ? {} : { "aria-expanded": expandido }) as any)}
      style={[{ minHeight: altura, justifyContent: "center" }, estilo] as any}
    >
      <Text style={t(tam, C.violet3, "600")}>{texto}</Text>
    </Pressable>
  );
}

/** Opção marcada ou não (tamanho, cor, papel do pedaço, modo da grade). */
export function Opcao({ texto, ligada, ao, estilo, tam = 13, testID }: {
  texto: string; ligada: boolean; ao: () => void; estilo?: any; tam?: number; testID?: string;
}) {
  return (
    <Pressable
      onPress={ao} accessibilityRole="button" testID={testID}
      {...({ "aria-pressed": ligada } as any)}
      style={[{
        minWidth: 40, height: 36, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1.5, alignItems: "center", justifyContent: "center",
        borderColor: ligada ? C.violet : C.line2, backgroundColor: ligada ? C.violet : C.bg3,
      }, estilo] as any}
    >
      <Text style={t(tam, ligada ? "#fff" : C.ink, "700")}>{texto}</Text>
    </Pressable>
  );
}

// ── Selo ─────────────────────────────────────────────────────
const TONS = {
  verde: [C.greenD, C.greenT],
  ambar: [C.amberD, C.amberT],
  vermelho: [C.redD, C.redT],
  apagado: [C.bg4, C.ink3],
  violeta: [C.violetD, C.violet3],
  neutro: [C.bg4, C.ink2],
} as const;

export function Selo({ texto, tom, icone, estilo, tam = 11.5, testID }: {
  texto: string; tom: keyof typeof TONS; icone?: NomeDoTraco; estilo?: any; tam?: number; testID?: string;
}) {
  const [fundo, cor] = TONS[tom];
  return (
    <View
      testID={testID}
      style={[{
        flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
        paddingVertical: 5, paddingHorizontal: 10, borderRadius: 99, backgroundColor: fundo,
      }, estilo] as any}
    >
      {icone ? <Traco nome={icone} tam={13} cor={cor} grosso={2.6} /> : null}
      <Text style={t(tam, cor, "700", { whiteSpace: "nowrap" })}>{texto}</Text>
    </View>
  );
}

/** "COMO A AURA LEU A NOTA" */
export function Olho({ children, estilo }: { children: ReactNode; estilo?: any }) {
  return <Text style={[t(11, C.ink3, "700", { letterSpacing: 0.6, textTransform: "uppercase" }), estilo]}>{children}</Text>;
}

/** A faixa do fornecedor, com o marcador. */
export function FaixaDoFornecedor({ texto, estreito, estilo }: { texto: string; estreito?: boolean; estilo?: any }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }, estilo] as any}>
      {estreito ? null : <Traco nome="marcador" tam={16} cor={C.violet3} />}
      <Text style={t(12.5, C.ink2, "400", { lineHeight: 18, flex: 1, minWidth: 0 })}>{texto}</Text>
    </View>
  );
}

/** Caixa de marcar com apoio embaixo. */
export function Marcador({ texto, apoio, ligado, ao, testID }: { texto: string; apoio?: string; ligado: boolean; ao: () => void; testID?: string }) {
  return (
    <Pressable onPress={ao} accessibilityRole="checkbox" accessibilityState={{ checked: ligado }} testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
      <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: ligado ? C.violet : C.line2, backgroundColor: ligado ? C.violet : "transparent", alignItems: "center", justifyContent: "center" }}>
        {ligado ? <Traco nome="check" tam={12} cor="#fff" grosso={3} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={t(12.5, C.ink2, "600")}>{texto}</Text>
        {apoio ? <Text style={t(12, C.ink3)}>{apoio}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Algo deu errado: em vermelho, no alto. */
export function Recado({ texto, testID }: { texto: string; testID?: string }) {
  return (
    <View accessibilityRole="alert" testID={testID} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.redD, borderWidth: 1, borderColor: C.red }}>
      <Traco nome="alert_circle" tam={16} cor={C.redT} grosso={2.4} estilo={{ marginTop: 1 }} />
      <Text style={t(13, C.redT, "600", { flex: 1, minWidth: 0, lineHeight: 19 })}>{texto}</Text>
    </View>
  );
}

// ── Folha de baixo (celular) ─────────────────────────────────
export function Folha({ titulo, onFechar, children, rodape }: { titulo: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  // A janela do "Chegou mercadoria" deixa o Esc para o diálogo de cima.
  useEffect(() => {
    if (!WEB || typeof window === "undefined") return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      fechar.current();
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, []);
  return (
    <WebPortal active>
      <View {...MARCA} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "flex-end", backgroundColor: C.folhaFundo } as any}>
        <Pressable onPress={onFechar} accessible={false} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as any} {...({ tabIndex: -1, "aria-hidden": true } as any)} />
        <View
          {...({ role: "dialog", "aria-modal": true } as any)}
          accessibilityLabel={titulo}
          testID="modelos-folha"
          style={{ width: "100%", maxHeight: "88%", borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: C.folha, borderTopWidth: 1, borderTopColor: C.line2 } as any}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 16, paddingBottom: 18, gap: 12 } as any}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: C.line2 }} />
            <Text style={[t(25, C.ink, "400", { lineHeight: 29 }), SERIFA]} accessibilityRole="header">{titulo}</Text>
            {children}
            {rodape}
          </ScrollView>
        </View>
      </View>
    </WebPortal>
  );
}
