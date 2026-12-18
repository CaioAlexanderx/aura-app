// ============================================================
// Decants: abrir um frasco (Perfumaria, fase 3, 18/12/2026)
//
// A lojista escolhe a apresentação e de qual lote sai o frasco (GET
// /decants/lotes, só leitura). Lote vencido aparece marcado e não abre (o
// servidor também recusa: FRASCO_VENCIDO). Frasco do "sem lote" pede o lote
// e a validade impressos na embalagem: o decant herda os dois.
//
// "Abrir como tester": o frasco sai da apresentação de venda e entra no
// tester (Não vende), com o lembrete da etiqueta "Venda Proibida".
// ============================================================
import React, { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useLotesDoFrasco } from "@/hooks/useDecants";
import { dataBr, lerMl, lerValidade } from "@/utils/decants";
import { mensagemDoErro } from "@/utils/kits";
import { C, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Botao, Entrada, Rotulo } from "@/components/screens/kits/pecas";
import { BuscaDoFrasco, type Escolha } from "./BuscaDoFrasco";

const SEM_LOTE = "sem-lote";

export function AbrirFrasco({ companyId, gravando, aoAbrir, aoAbrirTester, aoVoltar }: {
  companyId: string; gravando: boolean;
  aoAbrir: (corpo: { product_id: string; variant_id: string | null; ml_total: number; perda_ml: number; lote_id?: string | null; lote?: string; validade?: string }) => Promise<unknown>;
  aoAbrirTester: (corpo: { product_id: string; variant_id: string; tester_variant_id: string }) => Promise<{ lembrete: string }>;
  aoVoltar: () => void;
}) {
  const [frasco, setFrasco] = useState<Escolha | null>(null);
  const [loteEscolhido, setLoteEscolhido] = useState<string | null>(null);
  const [mlTexto, setMlTexto] = useState("");
  const [perdaTexto, setPerdaTexto] = useState("0");
  const [loteTexto, setLoteTexto] = useState("");
  const [validadeTexto, setValidadeTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [lembrete, setLembrete] = useState<string | null>(null);
  const lotes = useLotesDoFrasco(companyId, frasco ? frasco.product_id : null, frasco ? frasco.variant_id : null);

  async function abrir() {
    setErro(null);
    if (!frasco) { setErro("Escolha o frasco de origem."); return; }
    const mlTotal = lerMl(mlTexto);
    const perda = perdaTexto.trim() ? Number(perdaTexto.replace(",", ".")) : 0;
    if (mlTotal == null) { setErro("Informe os ml do frasco."); return; }
    if (!Number.isFinite(perda) || perda < 0 || perda >= mlTotal) { setErro("A perda precisa ser menor que o frasco."); return; }
    if (!loteEscolhido) { setErro("Escolha de qual lote sai o frasco."); return; }
    const corpo: any = { product_id: frasco.product_id, variant_id: frasco.variant_id, ml_total: mlTotal, perda_ml: perda };
    if (loteEscolhido === SEM_LOTE) {
      const validade = lerValidade(validadeTexto);
      if (!loteTexto.trim() || !validade) { setErro("Informe o lote e a validade da embalagem. O decant leva os dois."); return; }
      corpo.lote = loteTexto.trim();
      corpo.validade = validade;
    } else {
      corpo.lote_id = loteEscolhido;
    }
    try {
      await aoAbrir(corpo);
      aoVoltar();
    } catch (e) {
      setErro(mensagemDoErro(e, "Não deu para abrir o frasco agora."));
    }
  }

  async function abrirComoTester() {
    setErro(null);
    if (!frasco || !frasco.variant_id || !frasco.testers.length) return;
    try {
      const r = await aoAbrirTester({ product_id: frasco.product_id, variant_id: frasco.variant_id, tester_variant_id: frasco.testers[0].id });
      setLembrete(r && r.lembrete ? r.lembrete : null);
    } catch (e) {
      setErro(mensagemDoErro(e, "Não deu para abrir o tester agora."));
    }
  }

  const dados = lotes.data;
  return (
    <View testID="decants-abrir" style={[superficie("solid", 20), { padding: 18, gap: 14, marginTop: 12 }]}>
      <Text accessibilityRole="header" style={tx(18, C.ink, "700")}>Abrir frasco</Text>
      {frasco ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text testID="decants-abrir-frasco" style={tx(15, C.ink, "700", { flex: 1 })}>{frasco.nome}</Text>
          <Botao pequeno onPress={() => { setFrasco(null); setLoteEscolhido(null); setLembrete(null); }} testID="decants-abrir-trocar">Trocar</Botao>
        </View>
      ) : (
        <BuscaDoFrasco companyId={companyId} prefixo="decants-abrir-busca" placeholder="Buscar o perfume" aoEscolher={(e) => { setFrasco(e); setLoteEscolhido(null); setLembrete(null); }} />
      )}

      {frasco ? (
        lotes.isLoading ? <ActivityIndicator color={C.acc} /> : dados ? (
          <View style={{ gap: 6 }}>
            <Rotulo>De qual lote sai</Rotulo>
            {dados.lotes.map((l) => (
              <Pressable
                key={l.id}
                testID={"decants-lote-" + l.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: loteEscolhido === l.id, disabled: l.vencido }}
                onPress={l.vencido ? undefined : () => setLoteEscolhido(l.id)}
                style={{ minHeight: alvo(40), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: loteEscolhido === l.id ? C.acc : C.line, opacity: l.vencido ? 0.6 : 1 }}
              >
                <Text style={tx(14, C.ink, "600", { flex: 1 })}>Lote {l.lote} · validade {dataBr(l.validade)} · {l.quantidade} un</Text>
                {l.vencido ? <Text style={tx(13, C.erro, "700")}>Vencido</Text> : null}
              </Pressable>
            ))}
            {dados.sem_lote > 0 ? (
              <Pressable
                testID="decants-lote-sem-lote"
                accessibilityRole="radio"
                accessibilityState={{ checked: loteEscolhido === SEM_LOTE }}
                onPress={() => setLoteEscolhido(SEM_LOTE)}
                style={{ minHeight: alvo(40), flexDirection: "row", alignItems: "center", paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: loteEscolhido === SEM_LOTE ? C.acc : C.line }}
              >
                <Text style={tx(14, C.ink, "600")}>Sem lote lançado · {dados.sem_lote} un</Text>
              </Pressable>
            ) : null}
            {!dados.lotes.length && dados.sem_lote <= 0 ? <Text style={tx(13, C.ink3, "400")}>Não há frasco desta apresentação no estoque.</Text> : null}
            {loteEscolhido === SEM_LOTE ? (
              <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
                  <Rotulo>Lote da embalagem</Rotulo>
                  <Entrada testID="decants-abrir-lote" label="Lote da embalagem" value={loteTexto} onChangeText={setLoteTexto} maximo={60} />
                </View>
                <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
                  <Rotulo>Validade</Rotulo>
                  <Entrada testID="decants-abrir-validade" label="Validade" placeholder="DD/MM/AAAA" value={validadeTexto} onChangeText={setValidadeTexto} maximo={10} />
                </View>
              </View>
            ) : null}
          </View>
        ) : null
      ) : null}

      <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
        <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
          <Rotulo>ml do frasco</Rotulo>
          <Entrada testID="decants-abrir-ml" label="ml do frasco" placeholder="100" teclado="decimal-pad" value={mlTexto} onChangeText={setMlTexto} />
        </View>
        <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
          <Rotulo>Perda (ml)</Rotulo>
          <Entrada testID="decants-abrir-perda" label="Perda em ml" placeholder="0" teclado="decimal-pad" value={perdaTexto} onChangeText={setPerdaTexto} />
        </View>
      </View>
      {erro ? <Text testID="decants-abrir-erro" style={tx(13, C.erro, "600")}>{erro}</Text> : null}
      {lembrete ? <Text testID="decants-tester-lembrete" style={tx(14, C.ink, "700")}>{lembrete}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
        <Botao primario desligado={gravando} onPress={() => { void abrir(); }} testID="decants-abrir-salvar">Abrir para fracionar</Botao>
        {frasco && frasco.variant_id && frasco.testers.length ? (
          <Botao desligado={gravando} onPress={() => { void abrirComoTester(); }} testID="decants-abrir-tester">Abrir como tester</Botao>
        ) : null}
        <Botao onPress={aoVoltar} testID="decants-abrir-cancelar">Fechar</Botao>
      </View>
    </View>
  );
}
