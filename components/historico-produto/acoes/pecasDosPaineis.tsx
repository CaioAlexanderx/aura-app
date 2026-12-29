// O que os painéis "Dizer o que houve", "Registrar saída" e "Contar agora" têm
// em comum. Abrem dentro do cartão da conta, como no mockup, e não por cima.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BotaoSolido, Pilula } from "@/components/screens/vendas/vendasVidro";
import { numero } from "@/components/painel-vidro/pecas";
import { parseQtyInput } from "@/utils/matconUnits";
import { MAX_OBSERVACAO, type Motivo } from "../regras/acoes";
import { contaPorPeca, num } from "../regras/textos";
import { AVISO, mini, sub } from "../pecas";

const web = (p: any): any => (WEB ? p : null);

/** A moldura. Ao abrir, a tela vai até ela e o foco entra no título; Esc cancela. */
export function Painel({ rotulo, titulo, texto, testID, travado, onFechar, children }: {
  rotulo: string; titulo: string; texto?: string; testID: string; travado: boolean; onFechar: () => void; children: ReactNode;
}) {
  const topo = useRef<any>(null);
  useEffect(() => {
    if (!WEB || !topo.current) return;
    try { topo.current.focus?.({ preventScroll: true }); topo.current.scrollIntoView?.({ block: "center" }); } catch { /* sem rolagem */ }
  }, []);
  return (
    <View testID={testID} accessibilityLabel={rotulo} style={[superficie("dry", 20), { padding: 18, gap: 14 }, animaRise(0)]}
      {...web({ role: "group", onKeyDown: (e: any) => { if (e.key === "Escape" && !travado) { e.stopPropagation?.(); onFechar(); } } })}>
      <View style={{ gap: 4 }}>
        <Text ref={topo} accessibilityRole="header" {...web({ "aria-level": 3, tabIndex: -1 })} style={[tx(17, C.ink, "800", { lineHeight: 22, letterSpacing: -0.34 }), web({ outlineStyle: "none" })]}>{titulo}</Text>
        {texto ? <Text style={sub()}>{texto}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function Rotulo({ children }: { children: string }) {
  return <Text style={mini(C.ink3, "600")}>{children}</Text>;
}

export function Motivos({ lista, escolhido, onEscolher, travado }: { lista: Motivo[]; escolhido: string | null; onEscolher: (chave: string) => void; travado: boolean }) {
  return (
    <View accessibilityLabel="Motivo" {...web({ role: "group" })} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {lista.map((m) => (
        <Pilula key={m.chave} on={escolhido === m.chave} disabled={travado} onPress={() => onEscolher(m.chave)} testID={"motivo-" + m.chave} extra={web({ "aria-pressed": escolhido === m.chave })}>{m.texto}</Pilula>
      ))}
    </View>
  );
}

export function Observacao({ valor, onMudar, travado }: { valor: string; onMudar: (t: string) => void; travado: boolean }) {
  return (
    <TextInput value={valor} onChangeText={onMudar} editable={!travado} maxLength={MAX_OBSERVACAO} testID="acao-observacao"
      accessibilityLabel="Observação, se quiser" placeholder="Observação, se quiser" placeholderTextColor={C.ink3}
      style={[tx(14, C.ink), { minHeight: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 }]} />
  );
}

function Passo({ sinal, aria, onPress, travado, testID }: { sinal: string; aria: string; onPress: () => void; travado: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={travado} accessibilityRole="button" accessibilityLabel={aria} accessibilityState={{ disabled: travado }} testID={testID}
      style={{ width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", opacity: travado ? 0.45 : 1 }}>
      <Text style={tx(20, C.ink, "600", { lineHeight: 24 })}>{sinal}</Text>
    </Pressable>
  );
}

/** − número +, com o número também digitável: contar 47 peças de uma em uma não dá. */
export function Quantidade({ valor, min, max, onMudar, aria, menos, mais, unidade, travado, testID, tamanho = 18 }: {
  valor: number; min: number; max?: number; onMudar: (n: number) => void; aria: string; menos: string; mais: string; unidade?: string | null; travado: boolean; testID: string; tamanho?: number;
}) {
  // Enquanto digita, vale o texto; ao sair, o número que ficou.
  const [texto, setTexto] = useState<string | null>(null);
  function digitar(t: string) {
    const limpo = contaPorPeca(unidade) ? t.replace(/\D/g, "") : t.replace(/[^\d.,]/g, "");
    setTexto(limpo);
    const n = /^0+([.,]0*)?$/.test(limpo) ? 0 : parseQtyInput(limpo);
    if (n === null || n < min) return;
    if (max != null && n > max) setTexto(null);
    onMudar(max != null ? Math.min(n, max) : n);
  }
  const passo = (d: number) => { setTexto(null); onMudar(max != null ? Math.min(valor + d, max) : valor + d); };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Passo sinal="−" aria={menos} travado={travado || valor - 1 < min} onPress={() => passo(-1)} testID={testID + "-menos"} />
      <TextInput value={texto ?? num(valor)} onChangeText={digitar} onBlur={() => setTexto(null)} editable={!travado} selectTextOnFocus
        inputMode={contaPorPeca(unidade) ? "numeric" : "decimal"} accessibilityLabel={aria} testID={testID}
        style={[numero(tamanho, 24), { width: contaPorPeca(unidade) ? 44 : 64, height: 44, padding: 0, textAlign: "center", borderRadius: 10, borderWidth: 1, borderColor: "transparent" }]} />
      <Passo sinal="+" aria={mais} travado={travado || (max != null && valor >= max)} onPress={() => passo(1)} testID={testID + "-mais"} />
    </View>
  );
}

/** O que o servidor respondeu quando não deu. O que a pessoa preencheu continua na tela. */
export function ErroDaAcao({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <View testID="acao-erro" accessibilityRole="alert" style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: AVISO.borda, backgroundColor: AVISO.fundo }}>
      <Text style={tx(14, AVISO.cor, "600", { lineHeight: 20 })}>{children}</Text>
    </View>
  );
}

export function BotoesDoPainel({ texto, pode, gravando, onGuardar, onCancelar }: { texto: string; pode: boolean; gravando: boolean; onGuardar: () => void; onCancelar: () => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      <BotaoSolido seta onPress={onGuardar} disabled={!pode || gravando} testID="acao-guardar">{gravando ? "Guardando…" : texto}</BotaoSolido>
      <Pressable onPress={onCancelar} disabled={gravando} accessibilityRole="button" testID="acao-cancelar" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
        <Text style={tx(13.5, Colors.violet3, "600")}>Cancelar</Text>
      </Pressable>
    </View>
  );
}
