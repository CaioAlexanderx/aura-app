// ============================================================
// AURA. — Guardar um vendido como produto, com nome, preço e quantidade
// (30/12/2026). Fora do mockup: ele só diz "Nome e preço você acerta depois".
// Abre ao tocar na linha, e sempre quando a venda não tem nome (a Aura não
// inventa). Vendido mais de uma vez: dá para tirar alguma venda da lista.
// ============================================================
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { C, WEB, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import { BotaoCobrar } from "@/components/screens/pdv/VenderSemCadastro";
import { encaminharLeitura } from "@/hooks/useGlobalBarcodeScanner";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import type { GrupoVendido } from "@/services/semCadastroApi";
import { NOME_MAX, nomeDigitado, reais, valorDaVenda } from "@/utils/vendaSemCadastro";
import { TEXTOS_VENDIDOS as T, quandoFoi } from "@/utils/vendidosSemCadastro";
import { LinkCentral } from "./pecas";
import type { Guardar } from "./useGuardarVendido";

const CAMPO: any = {
  minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld, paddingHorizontal: 14,
  ...tx(16, C.ink, "600", { lineHeight: undefined }), ...(WEB ? { outlineStyle: "none" } : {}),
};

function Campo({ rotulo, valor, escrever, erro, testID, ...resto }: { rotulo: string; valor: string; escrever: (v: string) => void; erro?: string | null; testID: string } & Record<string, any>) {
  const [foco, setFoco] = useState(false);
  // Um bipe com o cursor aqui não vira texto no campo.
  const ligar = useLeitorNoCampo({ escrever, onLeitura: encaminharLeitura });
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <TextInput
        ref={ligar} testID={testID} value={valor} onChangeText={escrever} accessibilityLabel={rotulo} autoComplete="off"
        onFocus={() => setFoco(true)} onBlur={() => setFoco(false)} placeholderTextColor={C.ink3}
        style={[CAMPO, foco && { borderColor: C.ring }, !!erro && { borderColor: C.erro }]} {...resto}
      />
      {erro ? <Text testID={testID + "-erro"} style={tx(13, C.erro, "600")}>{erro}</Text> : null}
    </View>
  );
}

export function FolhaGuardar({ grupo, onGuardar, onFechar }: {
  grupo: GrupoVendido;
  /** Devolve o que o servidor recusou, ou null quando guardou. */
  onGuardar: (g: Guardar) => Promise<string | null>;
  onFechar: () => void;
}) {
  useCfgBase();
  const [nome, setNome] = useState(grupo.nome || "");
  const [preco, setPreco] = useState(reais(grupo.preco).slice(3));
  const [quantidade, setQuantidade] = useState("");
  const [fora, setFora] = useState<Record<string, boolean>>({});
  const [falta, setFalta] = useState<{ campo: "nome" | "preco" | "vendas" | "geral"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const dentro = grupo.vendas.filter((v) => !fora[v.item_id]);

  async function guardar() {
    if (guardando) return;
    const n = nomeDigitado(nome);
    const p = valorDaVenda(preco);
    if (!n) { setFalta({ campo: "nome", texto: T.faltaNome }); return; }
    if (p === null) { setFalta({ campo: "preco", texto: T.faltaPreco }); return; }
    if (!dentro.length) { setFalta({ campo: "vendas", texto: T.escolhaUma }); return; }
    setFalta(null);
    setGuardando(true);
    const erro = await onGuardar({ itens: dentro.map((v) => v.item_id), nome: n, preco: p, quantidade: Number(quantidade) || 0 });
    if (erro) { setFalta({ campo: "geral", texto: erro }); setGuardando(false); }
  }

  return (
    <ResponsiveSheet visible onClose={onFechar} onBackdropPress={() => {}} maxWidth={480} dataSet={{ cfgRoot: "" }} sheetStyle={[superficie("solid", 24), { padding: 0 }] as any}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 20, gap: 14 }} testID="folha-guardar">
        <Text accessibilityRole="header" style={tx(19, C.ink, "800", { letterSpacing: -0.38 })}>{T.folhaTitulo}</Text>
        <Campo rotulo={T.campoNome} valor={nome} escrever={(v: string) => { setFalta(null); setNome(v); }} testID="guardar-nome" maxLength={NOME_MAX}
          autoFocus={!grupo.nome} erro={falta?.campo === "nome" ? falta.texto : null} onSubmitEditing={guardar} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Campo rotulo={T.campoPreco} valor={preco} escrever={(v: string) => { setFalta(null); setPreco(v.replace(/[^\d.,]/g, "").slice(0, 14)); }} testID="guardar-preco"
              keyboardType="decimal-pad" inputMode="decimal" selectTextOnFocus erro={falta?.campo === "preco" ? falta.texto : null} onSubmitEditing={guardar} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Campo rotulo={T.campoQuantidade} valor={quantidade} escrever={(v: string) => setQuantidade(v.replace(/\D/g, "").slice(0, 6))} testID="guardar-quantidade"
              keyboardType="number-pad" inputMode="numeric" placeholder="0" onSubmitEditing={guardar} />
          </View>
        </View>
        {grupo.vendas.length > 1 ? (
          <View style={{ gap: 4 }}>
            <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{T.quais}</Text>
            {grupo.vendas.map((v) => {
              const marcada = !fora[v.item_id];
              return (
                <Pressable key={v.item_id} testID={"guardar-venda-" + v.item_id} accessibilityRole="checkbox" accessibilityState={{ checked: marcada }}
                  accessibilityLabel={quandoFoi([v.em])} onPress={() => { setFalta(null); setFora((f) => ({ ...f, [v.item_id]: marcada })); }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: "center", justifyContent: "center", borderColor: marcada ? C.acc2 : C.line2, backgroundColor: marcada ? C.acc2 : "transparent" }}>
                    {marcada ? <Traco d="M20 6L9 17l-5-5" tam={13} cor="#fff" traco={3} /> : null}
                  </View>
                  <Text style={tx(14, C.ink)}>{quandoFoi([v.em])}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {falta && (falta.campo === "vendas" || falta.campo === "geral") ? <Text testID="guardar-erro" accessibilityLiveRegion="polite" style={tx(13, C.erro, "600")}>{falta.texto}</Text> : null}
        <BotaoCobrar cheio onPress={guardar} disabled={guardando} testID="guardar-confirmar">{T.guardarNoEstoque}</BotaoCobrar>
        <LinkCentral onPress={onFechar} testID="guardar-agora-nao">{T.agoraNao}</LinkCentral>
      </ScrollView>
    </ResponsiveSheet>
  );
}
