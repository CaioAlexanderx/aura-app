// ============================================================
// Configurações: o campo que salva sozinho (PR C, 29/11/2026)
//
// O .fld do quadro (rótulo, campo, dica) com o estado do useCampoQueSalva:
//   - à direita do rótulo: "✓ Salvo  Desfazer" (verde e link), "Salvando…" se
//     demorar mais de 400 ms ou "Voltou ao anterior";
//   - embaixo: erro, aviso de vazio, "Tentando de novo…" ou a dica.
//
// Acessibilidade: rótulo ligado ao campo (<label for>), aria-invalid e
// aria-describedby; a região do "Salvo" e a da mensagem estão SEMPRE montadas
// (aria-live polite), para o leitor anunciar quando o texto entrar. A ordem no
// DOM é rótulo, campo e só então a ação "Desfazer": o Tab chega nela logo
// depois do campo; ela fica à direita do rótulo por posição absoluta, sem
// tabIndex positivo.
// ============================================================
import React from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import type { CampoQueSalva } from "@/hooks/useCampoQueSalva";
import { C, SANS, WEB, alvo as alvoDeToque, tx } from "./cfgVisual";

type Props = {
  campo: CampoQueSalva;
  /** id do campo na página (htmlFor e aria-describedby). Único na tela. */
  id: string;
  rotulo: string;
  hint?: string;
  placeholder?: string;
  teclado?: "default" | "email-address" | "phone-pad" | "decimal-pad" | "number-pad";
  multilinha?: boolean;
  /** Enter grava, também em campo de várias linhas (o texto ao lado do QR). */
  enterSalva?: boolean;
  /** "%" ou "dias": a unidade fica dentro do campo, à direita. */
  unidade?: string;
  /** Largura fixa (campos curtos nas linhas). */
  largura?: number;
  /** testID do campo (o TextInput). O "Salvo" e o "Desfazer" levam <id>-estado e <id>-desfazer. */
  idTeste?: string;
  maxLength?: number;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  /** Nota fixa embaixo do campo, depois da dica (contador, exemplo). */
  nota?: React.ReactNode;
};

const CSS_ROTULO: any = { fontFamily: SANS, fontSize: 13.5, fontWeight: 650, color: C.ink, lineHeight: "18px", margin: 0, display: "block" };
const CSS_ACAO: any = {
  fontFamily: SANS, fontSize: 12.5, fontWeight: 600, color: C.acc, background: "none", border: 0, padding: "0 2px", marginLeft: 6,
  cursor: "pointer", lineHeight: "18px",
};

/**
 * "✓ Salvo  Desfazer", "Salvando…" ou "Voltou ao anterior": a região viva (aria-live polite), sempre montada.
 * Vem DEPOIS do campo no DOM, para o Tab chegar no Desfazer logo depois dele. `solto` a deixa em linha
 * (campos pequenos, como o prazo do vale-troca); sem ele fica no canto de cima, à direita do rótulo.
 */
export function EstadoDoCampo({ campo, idTeste, solto }: { campo: CampoQueSalva; idTeste?: string; solto?: boolean }) {
  const desfazer = WEB ? (() => {
    const B: any = "button";
    // Pelo teclado (detail 0), o foco volta ao campo: o botão some e, sem isto, o foco cairia no topo da página.
    const aoDesfazer = (e: any) => {
      campo.desfazer();
      if (!idTeste || !e || e.detail !== 0 || typeof document === "undefined") return;
      const el: any = document.querySelector('[data-testid="' + idTeste + '"]');
      if (el && typeof el.focus === "function") el.focus();
    };
    return <B type="button" data-testid={idTeste ? idTeste + "-desfazer" : undefined} onClick={aoDesfazer} onFocus={campo.aoFocarDesfazer} onBlur={campo.aoDesfocarDesfazer} style={{ ...CSS_ACAO, minHeight: alvoDeToque(24) }}>Desfazer</B>;
  })() : (
    <Pressable testID={idTeste ? idTeste + "-desfazer" : undefined} accessibilityRole="button" onPress={campo.desfazer} style={{ minHeight: alvoDeToque(24), justifyContent: "center", paddingHorizontal: 2, marginLeft: 6 }}>
      <Text style={tx(12.5, C.acc, "600")}>Desfazer</Text>
    </Pressable>
  );
  return (
    <View
      testID={idTeste ? idTeste + "-estado" : undefined}
      {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" })}
      style={(solto ? { flexDirection: "row", alignItems: "center", minHeight: 24 } : { position: "absolute", top: 0, right: 0, flexDirection: "row", alignItems: "center", maxWidth: "70%" }) as any}
    >
      {campo.salvoVisivel ? (
        <>
          <Text style={tx(12.5, C.ok, "600")}>{"✓ Salvo"}</Text>
          {desfazer}
        </>
      ) : campo.voltouVisivel ? (
        <Text style={tx(12.5, C.ink3, "400")}>Voltou ao anterior</Text>
      ) : campo.salvandoVisivel ? (
        <Text style={tx(12.5, C.ink3, "400")}>Salvando…</Text>
      ) : null}
    </View>
  );
}

export function CampoSalva({
  campo, id, rotulo, hint, placeholder, teclado = "default", multilinha, enterSalva, unidade, largura, idTeste, maxLength, autoCapitalize = "none", nota,
}: Props) {
  const { fase } = campo;
  const idMsg = id + "-msg";
  const idHint = id + "-hint";
  const comErro = fase === "erro" || fase === "recusado";
  const aviso = fase === "vazio" || fase === "tentando";
  const mensagem = campo.mensagem;
  const mudou = campo.salvoVisivel;
  const hintVisivel = !!hint && !mensagem;
  const descritoPor = [mensagem ? idMsg : null, hintVisivel ? idHint : null].filter(Boolean).join(" ") || undefined;

  const borda = comErro ? C.erro : mudou ? C.selb : C.fldb;
  const estiloCampo: any = [
    {
      minHeight: alvoDeToque(48), paddingHorizontal: 14, paddingRight: unidade ? 44 : 14, borderRadius: 14, borderWidth: 1, borderColor: borda,
      backgroundColor: C.fld, color: C.ink, fontSize: 15, fontFamily: SANS,
    },
    multilinha ? { minHeight: 76, paddingTop: 12, paddingBottom: 12, textAlignVertical: "top", lineHeight: 22 } : null,
    WEB ? ({ width: "100%", boxSizing: "border-box", ...(mudou && !comErro ? { boxShadow: "0 0 0 3px " + C.sel } : null) } as any) : null,
  ];

  const aoTeclar = (e: any) => {
    const k = e && e.nativeEvent && e.nativeEvent.key;
    if (k === "Enter" && enterSalva) {
      try { e.preventDefault && e.preventDefault(); } catch { /* ok */ }
      campo.aoEnviar();
    }
  };

  const rotuloVisivel = WEB ? (() => {
    const L: any = "label";
    return <L htmlFor={id} style={CSS_ROTULO}>{rotulo}</L>;
  })() : <Text style={tx(13.5, C.ink, "700")}>{rotulo}</Text>;

  return (
    <View style={{ gap: 6, minWidth: 0, position: "relative", width: largura, alignSelf: largura ? "flex-start" : "stretch" }}>
      {rotuloVisivel}
      <View style={{ position: "relative", minWidth: 0 }}>
        <TextInput
          testID={idTeste}
          nativeID={id}
          accessibilityLabel={WEB ? undefined : rotulo}
          value={campo.valor}
          onChangeText={campo.aoDigitar}
          onFocus={campo.aoEntrar}
          onBlur={campo.aoSair}
          onSubmitEditing={multilinha ? undefined : campo.aoEnviar}
          onKeyPress={multilinha ? aoTeclar : undefined}
          returnKeyType={multilinha ? "default" : "done"}
          multiline={!!multilinha}
          numberOfLines={multilinha ? 2 : 1}
          keyboardType={teclado}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          maxLength={maxLength}
          placeholder={placeholder}
          placeholderTextColor={C.ink3}
          style={estiloCampo}
          {...({ "aria-invalid": comErro || undefined, "aria-describedby": descritoPor } as any)}
        />
        {unidade ? <Text style={tx(15, C.ink3, "600", { position: "absolute", right: 14, top: 14, pointerEvents: "none" })}>{unidade}</Text> : null}
      </View>

      {/* O "Salvo": região sempre montada, depois do campo no DOM e à direita do rótulo na tela. */}
      <EstadoDoCampo campo={campo} idTeste={idTeste} />

      {/* Erro, aviso, "tentando de novo" ou a dica. A região da mensagem também está sempre montada. */}
      <View
        {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" })}
        style={{ gap: 4 }}
      >
        {mensagem ? (
          <Text nativeID={idMsg} testID={idTeste ? idTeste + "-mensagem" : undefined} style={tx(12.5, comErro ? C.erro : aviso ? C.warn : C.ink3, "600", { lineHeight: 17 })}>{mensagem}</Text>
        ) : null}
      </View>
      {hintVisivel ? <Text nativeID={idHint} style={tx(12.5, C.ink3, "400", { lineHeight: 17, marginTop: -6 })}>{hint}</Text> : null}
      {nota || null}
    </View>
  );
}
