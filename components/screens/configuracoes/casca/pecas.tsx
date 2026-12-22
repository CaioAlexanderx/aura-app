// ============================================================
// Configurações: peças do desenho novo (PR B, 29/11/2026)
//
// O bloco sólido, a linha de ajuste, o interruptor, o "Salvo", os links e o
// campo com unidade, tudo com os tokens C do cfgVisual (os do cfg.css do
// quadro aprovado, nos dois temas). Só aparência e foco: nada daqui decide
// regra nem grava. Quem grava é o bloco que usa a peça (pelo estado único da
// casca, casca/pdv.tsx).
//
// Foco (?foco=): agora cada LINHA leva o marcador data-tour do ajuste dela
// ("configuracoes.<id>"), não o bloco inteiro. O Bloco de hoje (Sua loja,
// E-mails, Plano e conta) segue marcando o bloco até o PR C.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, Linking } from "react-native";
import { tourTarget } from "@/utils/tourTarget";
import { C, WEB, ANIMA, alvo as alvoDeToque, superficie, tx } from "./cfgVisual";
import { ajustePorId, alvoDoAjuste } from "./ajustes";
import { prefixoDoBloco } from "./Bloco";
import { IconeCfg, LinkDeRota } from "./cfgUi";
import { useCascaSeHouver } from "./cascaContext";
import type { PrimitivaDeIcone } from "./grupos";

const SETA: PrimitivaDeIcone[] = [{ t: "path", d: "M9 6l6 6-6 6" }];

export function useCelular(): boolean {
  const c = useCascaSeHouver();
  return !!c && c.modo === "celular";
}

// ── Bloco sólido (.blk .solid / .dry) ────────────────────────────────
type BlocoProps = {
  /** Âncora do índice "Nesta página" e do foco: nativeID cfg-<id>. */
  id: string;
  titulo?: string;
  sub?: string;
  /** Do lado direito do cabeçalho (a etiqueta de alcance). */
  direita?: React.ReactNode;
  /**
   * Igual a `direita` no desenho (canto de cima, à direita), mas vem DEPOIS do conteúdo na árvore: o leitor de tela
   * e o texto da página leem o título e logo a frase do bloco, e só então a etiqueta. No celular desce para o fim do bloco.
   */
  direitaNoFim?: React.ReactNode;
  /** .dry: placa seca (Cupons). */
  seco?: boolean;
  /** pdv_settings ainda não chegou: o bloco mostra "Carregando configurações..." no lugar das linhas. */
  carregando?: boolean;
  children?: React.ReactNode;
};

export function BlocoSolido({ id, titulo, sub, direita, direitaNoFim, seco, carregando, children }: BlocoProps) {
  const cel = useCelular();
  return (
    <View
      nativeID={prefixoDoBloco + id}
      testID={"cfg-bloco-" + id}
      style={[superficie(seco ? "dry" : "solid", 26), { flexDirection: "column", minWidth: 0 }, WEB ? ({ scrollMarginTop: 76 } as any) : null]}
    >
      {titulo ? (
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", paddingTop: cel ? 16 : 20, paddingHorizontal: cel ? 16 : 24, paddingBottom: cel ? 8 : 10 }}>
          {/* Sem lugar para o título e a etiqueta lado a lado, a etiqueta desce: o título nunca quebra no meio da palavra. */}
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: sub ? 220 : "auto", minWidth: 0 }}>
            <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={tx(cel ? 17 : 19, C.ink, "700", { letterSpacing: -0.285 })}>{titulo}</Text>
            {sub ? <Text style={tx(13.5, C.ink3, "400", { marginTop: 2, lineHeight: 19 })}>{sub}</Text> : null}
          </View>
          {direita || null}
        </View>
      ) : null}
      {carregando ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 18, paddingHorizontal: cel ? 16 : 24, borderTopWidth: titulo ? 1 : 0, borderTopColor: C.line }}>
          <ActivityIndicator color={C.acc} size="small" />
          <Text style={tx(13, C.ink3)}>Carregando configurações...</Text>
        </View>
      ) : children}
      {direitaNoFim ? (
        <View style={cel || !WEB ? { padding: 16, paddingTop: 0, alignItems: "flex-start" } : ({ position: "absolute", top: 20, right: 24 } as any)}>{direitaNoFim}</View>
      ) : null}
    </View>
  );
}

// ── Linha de ajuste (.line) ──────────────────────────────────────────
type LinhaProps = {
  /** Id do ajuste na tabela (ajustes.ts): a linha leva o marcador de foco dele. */
  ajuste?: string;
  titulo: string;
  texto?: React.ReactNode;
  /** .extra: campos e links embaixo do texto. */
  extra?: React.ReactNode;
  /** O "Salvo" da linha. */
  salvo?: React.ReactNode;
  /** Do lado direito (interruptor, link, pílula). */
  direita?: React.ReactNode;
  /** No celular, o interruptor fica na altura do título, não no meio da linha. */
  direitaNoTitulo?: boolean;
  /** Primeira linha do bloco sem cabeçalho: sem a linha de cima. */
  semBorda?: boolean;
  altura?: number;
  testID?: string;
  children?: React.ReactNode;
};

export function LinhaAjuste({ ajuste, titulo, texto, extra, salvo, direita, direitaNoTitulo, semBorda, altura, testID, children }: LinhaProps) {
  const cel = useCelular();
  const def = ajuste ? ajustePorId(ajuste) : null;
  return (
    <View
      testID={testID}
      {...(def ? tourTarget(alvoDoAjuste(def)) : {})}
      style={{
        flexDirection: "row", alignItems: "center", gap: cel ? 12 : 18, paddingVertical: cel ? 12 : 14, paddingHorizontal: cel ? 16 : 24,
        borderTopWidth: semBorda ? 0 : 1, borderTopColor: C.line, minHeight: altura || (cel ? 60 : 68), minWidth: 0,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={tx(cel ? 15 : 15.5, C.ink, "700")}>{titulo}</Text>
        {texto ? <Text style={tx(cel ? 13 : 13.5, C.ink2, "400", { maxWidth: 560, lineHeight: 19 })}>{texto}</Text> : null}
        {extra ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 8 }}>{extra}</View> : null}
        {children}
        {salvo || null}
      </View>
      {direita ? <View style={{ flexShrink: 0, ...(cel && direitaNoTitulo ? { alignSelf: "flex-start", marginTop: Math.round((20 - (WEB ? alvoDeToque(30) : 30)) / 2) } as any : null) }}>{direita}</View> : null}
    </View>
  );
}

// ── Interruptor (.sw): 52x30, role switch ────────────────────────────
type InterruptorProps = {
  value: boolean;
  /** Mesmo nome do Switch do React Native: quem usa e quem testa chamam do mesmo jeito. */
  onValueChange: (v: boolean) => void;
  label: string;
  testID?: string;
};

/**
 * No web é um <button role="switch">: Tab chega nele e Espaço e Enter ligam e desligam
 * (o navegador cuida). Nunca fica `disabled` durante um save: a fila de gravação já garante
 * a ordem, e travar o botão tira o foco do teclado. No toque, o alvo tem 44 de altura.
 */
export function Interruptor({ value, onValueChange, label, testID }: InterruptorProps) {
  const ligado = value === true;
  const trilha: any = {
    position: "absolute", left: 0, width: 52, height: 30, borderRadius: 999, boxSizing: "border-box",
    backgroundColor: ligado ? C.swon : C.sw, border: "1px solid " + (ligado ? C.selb : C.swb),
  };
  const bola: any = {
    position: "absolute", top: 3, left: ligado ? 25 : 3, width: 22, height: 22, borderRadius: "50%",
    backgroundColor: ligado ? "#ffffff" : C.knob, boxShadow: "0 1px 3px rgba(0,0,0,.25)",
    transition: ANIMA ? "left .15s ease" : undefined,
  };
  if (WEB) {
    const B: any = "button";
    const alturaDoAlvo = alvoDeToque(30);
    return (
      <B
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-label={label}
        data-testid={testID}
        onClick={() => onValueChange(!ligado)}
        style={{ position: "relative", flex: "none", display: "block", width: 52, height: alturaDoAlvo, padding: 0, margin: 0, border: 0, background: "transparent", cursor: "pointer" }}
      >
        <span style={{ ...trilha, top: Math.round((alturaDoAlvo - 30) / 2) }}>
          <span style={bola} />
        </span>
      </B>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: ligado }}
      hitSlop={{ top: 7, bottom: 7 }}
      onPress={() => onValueChange(!ligado)}
      style={{ width: 52, height: 30 }}
    >
      <View style={{ position: "absolute", left: 0, top: 0, width: 52, height: 30, borderRadius: 999, borderWidth: 1, backgroundColor: ligado ? C.swon : C.sw, borderColor: ligado ? C.selb : C.swb }}>
        <View style={{ position: "absolute", top: 3, left: ligado ? 25 : 3, width: 22, height: 22, borderRadius: 11, backgroundColor: ligado ? "#ffffff" : C.knob }} />
      </View>
    </Pressable>
  );
}

// ── "Salvo" (.ok) ────────────────────────────────────────────────────
export const SALVO_VISIVEL_MS = 2000;

/**
 * "Salvo" verde ao lado da linha por 2 s. Aparece só depois da Promise de `salvar` voltar true:
 * em false nada aparece (o toast de erro e a volta do valor são os de sempre). A região é
 * aria-live polite e existe antes do texto, para o leitor de tela anunciar quando ele entrar.
 */
export function Salvo({ visivel, texto = "Salvo", testID }: { visivel: boolean; texto?: string; testID?: string }) {
  return (
    <View
      testID={testID}
      {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" })}
      style={{ marginTop: visivel ? 6 : 0, alignSelf: "flex-start" }}
    >
      {visivel ? <Text style={tx(12.5, C.ok, "600")}>{texto}</Text> : null}
    </View>
  );
}

/** Controla o "Salvo" de várias linhas: `marcar(chave, promessa)` e `salvo(chave)`. */
export function useSalvos() {
  const [vis, setVis] = useState<Record<string, boolean>>({});
  const timers = useRef<Record<string, any>>({});
  useEffect(() => () => { Object.keys(timers.current).forEach((k) => clearTimeout(timers.current[k])); }, []);
  const marcar = useCallback((chave: string, promessa: Promise<boolean> | void): Promise<boolean> => {
    return Promise.resolve(promessa).then((ok) => {
      if (ok !== true) return ok === undefined;
      setVis((v) => ({ ...v, [chave]: true }));
      clearTimeout(timers.current[chave]);
      timers.current[chave] = setTimeout(() => setVis((v) => ({ ...v, [chave]: false })), SALVO_VISIVEL_MS);
      return true;
    });
  }, []);
  const salvo = useCallback((chave: string) => !!vis[chave], [vis]);
  return { marcar, salvo };
}

// ── Links ────────────────────────────────────────────────────────────
type LinkProps = { href?: string; onPress?: () => void; children?: React.ReactNode; testID?: string; label?: string; aoAbrir?: () => void };

/** .lnk: link violeta com a seta. Com `href` é um <a> no web (abre em outra aba com Ctrl); sem, é um botão-link. */
export function LinkSeta({ href, onPress, children, testID, label, aoAbrir }: LinkProps) {
  const miolo = (
    <>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
      <IconeCfg prim={SETA} size={14} cor={C.acc} espessura={2.2} />
    </>
  );
  const caixa = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, minHeight: alvoDeToque(32), paddingHorizontal: 2 };
  if (href) {
    return <LinkDeRota href={href} testID={testID} label={label} aoAbrir={aoAbrir} estiloWeb={{ alignSelf: "flex-start" }} style={caixa}>{miolo}</LinkDeRota>;
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} testID={testID} style={caixa}>{miolo}</Pressable>
  );
}

/** .pill.sm: pílula-link (Abrir os cupons, Abrir as etiquetas). */
export function PilulaLink({ href, onPress, children, testID, label, aoAbrir }: LinkProps) {
  const estilo = ({ hovered }: any = {}) => ({
    minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: C.line2,
    backgroundColor: hovered ? C.sel : C.d2, alignItems: "center" as const, justifyContent: "center" as const, flexDirection: "row" as const,
  });
  const texto = <Text style={tx(13, C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>;
  if (href) {
    return <LinkDeRota href={href} testID={testID} label={label} aoAbrir={aoAbrir} estiloWeb={{ alignSelf: "flex-start" }} style={estilo}>{texto}</LinkDeRota>;
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} testID={testID} style={({ hovered }: any) => estilo({ hovered })}>{texto}</Pressable>
  );
}

// ── Campo com unidade (.fld .unit) ───────────────────────────────────
type CampoProps = {
  value: string;
  onChangeText: (t: string) => void;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  unidade: "%" | "dias";
  label: string;
  testID?: string;
  /** Largura fixa (nas linhas). Sem ela o campo ocupa a coluna. */
  largura?: number;
  placeholder?: string;
  decimal?: boolean;
};

export function CampoUnidade({ value, onChangeText, onBlur, onSubmitEditing, unidade, label, testID, largura, placeholder = "0", decimal = true }: CampoProps) {
  return (
    <View style={{ position: "relative", width: largura, alignSelf: largura ? "flex-start" : "stretch", minWidth: 0 }}>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        onSubmitEditing={onSubmitEditing}
        returnKeyType="done"
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        placeholder={placeholder}
        placeholderTextColor={C.ink3}
        style={[{
          minHeight: alvoDeToque(48), paddingLeft: 14, paddingRight: 40, borderRadius: 14, borderWidth: 1, borderColor: C.fldb,
          backgroundColor: C.fld, color: C.ink, fontSize: 15,
        } as any, WEB ? ({ fontFamily: tx(15).fontFamily, width: "100%", boxSizing: "border-box" } as any) : null]}
      />
      <Text style={tx(15, C.ink3, "600", { position: "absolute", right: 14, top: 14, pointerEvents: "none" })}>{unidade}</Text>
    </View>
  );
}

/** Rótulo de um campo (.fld label). */
export function RotuloDoCampo({ children }: { children?: React.ReactNode }) {
  return <Text style={tx(13.5, C.ink, "700")}>{children}</Text>;
}

// ── Linha livre: o contêiner de uma linha com conteúdo próprio ────────
/** Uma linha (.line) cujo miolo é de outro componente (a escolha do aparelho, o desenho da etiqueta). Leva o marcador de foco. */
export function LinhaLivre({ ajuste, children, semBorda, testID }: { ajuste?: string; children?: React.ReactNode; semBorda?: boolean; testID?: string }) {
  const cel = useCelular();
  const def = ajuste ? ajustePorId(ajuste) : null;
  return (
    <View
      testID={testID}
      {...(def ? tourTarget(alvoDoAjuste(def)) : {})}
      style={{ paddingVertical: cel ? 12 : 14, paddingHorizontal: cel ? 16 : 24, borderTopWidth: semBorda ? 0 : 1, borderTopColor: C.line, minWidth: 0 }}
    >
      {children}
    </View>
  );
}

// ── Cartão de função (.fn): a grade de Funções da loja ───────────────
type CartaoProps = {
  /** Id do ajuste na tabela (marcador de foco do cartão). */
  ajuste?: string;
  icone: PrimitivaDeIcone[];
  titulo: string;
  texto: string;
  ligado: boolean;
  /** Sem ele, o cartão não tem interruptor (a pessoa só lê e usa os links). */
  onValueChange?: (v: boolean) => void;
  /** testID do interruptor (o cartão leva "cartao-" + ele). */
  idDoInterruptor?: string;
  /** Rodapé (.foot): links e avisos. */
  rodape?: React.ReactNode;
  salvo?: React.ReactNode;
  /** Conteúdo do cartão abaixo do rodapé (a edição do texto do comprovante, os termos da garantia). */
  children?: React.ReactNode;
};

export function CartaoDaFuncao({ ajuste, icone, titulo, texto, ligado, onValueChange, idDoInterruptor, rodape, salvo, children }: CartaoProps) {
  const def = ajuste ? ajustePorId(ajuste) : null;
  return (
    <View
      testID={idDoInterruptor ? "cartao-" + idDoInterruptor : undefined}
      {...(def ? tourTarget(alvoDoAjuste(def)) : {})}
      style={[superficie("solid", 26), { padding: 22, gap: 12, minHeight: 212, minWidth: 0, flexGrow: 1, opacity: ligado || !onValueChange ? 1 : 0.86 }]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: C.chip, alignItems: "center", justifyContent: "center" }}>
          <IconeCfg prim={icone} size={22} cor={C.chipt} espessura={1.8} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" {...({ "aria-level": 3 } as any)} style={tx(18, C.ink, "700", { letterSpacing: -0.18 })}>{titulo}</Text>
          <Text style={tx(14, C.ink2, "400", { marginTop: 2, lineHeight: 20 })}>{texto}</Text>
          {salvo || null}
        </View>
        {onValueChange ? <Interruptor value={ligado} onValueChange={onValueChange} label={titulo} testID={idDoInterruptor} /> : null}
      </View>
      {children}
      {rodape ? (
        <View style={{ marginTop: "auto", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 10, rowGap: 2, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, minHeight: 56 } as any}>
          {rodape}
        </View>
      ) : null}
    </View>
  );
}

/** Texto miúdo do rodapé do cartão. */
export function TextoMiudo({ children, testID }: { children?: React.ReactNode; testID?: string }) {
  return <Text testID={testID} style={tx(13, C.ink3, "400", { flexShrink: 1, lineHeight: 18 })}>{children}</Text>;
}

// ── PR C (29/11/2026): peças de Sua loja, E-mails e avisos e Plano e conta ──

/** O invólucro de um campo ou linha que leva o marcador de foco do ajuste (?foco=<id>). */
export function Marcado({ ajuste, children, style }: { ajuste: string; children?: React.ReactNode; style?: any }) {
  const def = ajustePorId(ajuste);
  return <View {...(def ? tourTarget(alvoDoAjuste(def)) : {})} style={[{ minWidth: 0 }, style]}>{children}</View>;
}

/** .fgrid: grade de campos. No web é uma grade de verdade; fora dele, uma coluna. */
export function GradeDeCampos({ colunas, modelo, children, testID }: { colunas: number; /** Larguras próprias no desktop (gridTemplateColumns). */ modelo?: string; children?: React.ReactNode; testID?: string }) {
  const cel = useCelular();
  const n = cel ? 1 : colunas;
  const cel24 = cel ? 16 : 24;
  return (
    <View
      testID={testID}
      style={[
        { paddingHorizontal: cel24, paddingTop: 18, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line, gap: 16 },
        WEB ? ({ display: "grid", gridTemplateColumns: !cel && modelo ? modelo : "repeat(" + n + ",minmax(0,1fr))", gap: "16px 18px" } as any) : null,
      ]}
    >
      {children}
    </View>
  );
}

/** .ro: valor que só se lê, em caixa tracejada (CNPJ, regime, nome de acesso). */
export function CampoSoLeitura({ rotulo, valor, testID }: { rotulo: string; valor: string; testID?: string }) {
  return (
    <View testID={testID} style={{ gap: 2, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: C.line2, minWidth: 0 }}>
      <Text style={tx(12.5, C.ink3)}>{rotulo}</Text>
      <Text style={tx(15, C.ink, "700")}>{valor || "—"}</Text>
    </View>
  );
}

/** .lnk sem seta: "Falar com a gente", "Gerenciar". Com `href` externo abre em outra aba; com `onPress` é um botão-link. */
export function LinkSimples({ href, externo, onPress, children, testID, label }: { href?: string; externo?: boolean; onPress?: () => void; children?: React.ReactNode; testID?: string; label?: string }) {
  const caixa = { minHeight: alvoDeToque(32), paddingHorizontal: 2, justifyContent: "center" as const };
  const texto = <Text style={tx(14, C.acc, "600")}>{children}</Text>;
  if (href) {
    return (
      <LinkDeRota
        href={href} externo={externo} testID={testID} label={label}
        dados={externo ? { target: "_blank", rel: "noopener noreferrer" } : undefined}
        aoAbrir={externo ? () => { try { Linking.openURL(href); } catch { /* sem como abrir */ } } : undefined}
        estiloWeb={{ alignSelf: "flex-start" }} style={caixa}
      >{texto}</LinkDeRota>
    );
  }
  return <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} testID={testID} style={caixa}>{texto}</Pressable>;
}

/** .pill.sm de escolha (radio ou botão ligado): o chip dos e-mails, do tema e do relatório. */
export function PilulaEscolha({ ligada, onPress, children, testID, papel = "radio", label }: { ligada: boolean; onPress: () => void; children?: React.ReactNode; testID?: string; papel?: "radio" | "checkbox" | "button"; label?: string }) {
  const comEstado: any = papel === "button"
    ? { accessibilityState: { pressed: ligada }, ...(WEB ? { "aria-pressed": ligada } : null) }
    : { accessibilityState: { checked: ligada, selected: ligada }, ...(WEB ? { "aria-checked": ligada } : null) };
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole={papel as any}
      accessibilityLabel={label}
      {...comEstado}
      style={({ hovered }: any) => ({
        minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1,
        borderColor: ligada ? C.selb : C.line2, backgroundColor: ligada ? C.sel : hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center", flexDirection: "row",
      })}
    >
      <Text style={tx(13, C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

/** "Tudo aqui salva sozinho." no pé das páginas com campos, no celular. */
export function PeSalvaSozinho() {
  const cel = useCelular();
  if (!cel) return null;
  return <Text testID="cfg-salva-sozinho" style={tx(12.5, C.ink3, "400", { textAlign: "center", paddingVertical: 4 })}>Tudo aqui salva sozinho.</Text>;
}
