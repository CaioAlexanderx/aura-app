// ============================================================
// AURA. — Dez produtos, no Estoque (30/12/2026)
//
// O cartão fica embaixo do título e, enquanto ele está na tela, a chave que o
// desliga fica no fim da lista. A chave é a mesma de Configurações.
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { marcosApi } from "@/services/marcosApi";
import { C, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Interruptor } from "@/components/screens/configuracoes/casca/pecas";
import { toast } from "@/components/Toast";
import { TEXTOS_MARCOS as T, convidaParaLoja, fraseDosDezProdutos } from "./regras";
import { CartaoDoMarco, ICONES_DO_MARCO, PilulaDoMarco } from "./CartaoDoMarco";
import { CHAVE_DOS_MARCOS } from "./ChaveDosMarcos";
import { useMarcos } from "./useMarcos";

/** Só os botões que levam a algum lugar para esta pessoa. */
export function BotoesDosDezProdutos({ loja, etiquetas, onAbrir }: { loja: boolean; etiquetas: boolean; onAbrir: (rota: string) => void }) {
  if (!loja && !etiquetas) return null;
  return (
    <>
      {loja ? <PilulaDoMarco d={ICONES_DO_MARCO.loja} onPress={() => onAbrir("/canal")} testID="marco-ver-loja">{T.verRascunho}</PilulaDoMarco> : null}
      {etiquetas ? <PilulaDoMarco d={ICONES_DO_MARCO.etiqueta} onPress={() => onAbrir("/estoque?aba=etiquetas")} testID="marco-etiquetas">{T.etiquetas}</PilulaDoMarco> : null}
    </>
  );
}

const DEZ = ["dez_produtos"] as const;

/** As duas pontas do Estoque: `cartao` embaixo do título, `chave` no fim da lista. */
export function useMarcoNoEstoque({ ligado, temDez, celular, temCanal }: { ligado: boolean; temDez: boolean; celular: boolean; temCanal: boolean }) {
  const router = useRouter();
  const cache = useQueryClient();
  const marco = useMarcos({ ligado: ligado && temDez, quais: DEZ, muda: "" });
  const [ligados, setLigados] = useState(true);
  if (!marco || marco.m.mostrar !== "dez_produtos") return { cartao: null, chave: null };
  const { loja, m } = marco;
  const convida = convidaParaLoja(m.dados, temCanal);
  const mudar = (v: boolean) => {
    setLigados(v);
    marcosApi.ligar(loja, v)
      .then(() => cache.invalidateQueries({ queryKey: [CHAVE_DOS_MARCOS] }))
      .catch(() => { setLigados(!v); toast.error("Não foi possível salvar. Tente de novo."); });
  };
  return {
    cartao: (
      <View style={{ marginBottom: 16 }}>
        <CartaoDoMarco celular={celular} testID="estoque-marco" titulo={T.dezProdutos} texto={fraseDosDezProdutos(convida, true)}>
          {BotoesDosDezProdutos({ loja: convida, etiquetas: true, onAbrir: (rota) => router.push(rota as any) })}
        </CartaoDoMarco>
      </View>
    ),
    chave: m.pode_mudar === false ? null : (
      <View testID="estoque-marco-chave" style={[superficie("dry", 18), { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 16, marginTop: 14 }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={tx(15, C.ink, "700")}>{T.chave}</Text>
          <Text style={tx(13, C.ink3)}>{T.ondeFica}</Text>
        </View>
        <Interruptor value={ligados} onValueChange={mudar} label={T.chave} testID="estoque-marco-interruptor" />
      </View>
    ),
  };
}
