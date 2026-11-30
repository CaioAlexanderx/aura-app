// ============================================================
// Hub — "Orçamentos de Ana" na conversa FECHADA (E10). Só aparece se houver
// orçamento em aberto. No computador começa recolhido (uma linha): a conversa
// continua com espaço. Com vídeo: vai pelo WhatsApp do celular (abre o
// orçamento, caminho de sempre). Texto: "Usar este texto" preenche o campo da
// conversa fechada; não marca como enviado (a Aura não vê o envio).
// ============================================================
import { useState } from "react";
import { View, Pressable, ScrollView } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { fmt } from "@/constants/helpers";
import { hubApi, type HubQuote } from "@/services/hubApi";
import { FOCO, K, Meta, Tx, superficie, web } from "../conversasUi";
import { useRotaDoOrcamento } from "./useRotaDoOrcamento";
import { juntar, nomeDoOrcamento, situacao } from "./regras";

const AVISO_VIDEO = "Este vídeo vai pelo WhatsApp do celular.";

function Acao({ testID, onPress, children }: { testID: string; onPress: () => void; children: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} {...FOCO} hitSlop={{ top: 4, bottom: 4 }}
      style={[{ minHeight: 40, justifyContent: "center", paddingHorizontal: 8, borderRadius: 10 }, web({ cursor: "pointer" })]}>
      <Tx style={{ fontSize: 13.5, fontWeight: "700", color: K.acc, lineHeight: 18 }}>{children}</Tx>
    </Pressable>
  );
}

export function OrcamentosDaFechada({ companyId, convId, nome, celular, onUsarTexto }: {
  companyId: string; convId: string; nome: string; celular: boolean; onUsarTexto: (texto: string) => void;
}) {
  const rota = useRotaDoOrcamento();
  const [aberto, setAberto] = useState(celular);
  const { data } = useQuery({
    queryKey: ["hub-orcamentos", companyId, convId],
    queryFn: () => hubApi.orcamentos(companyId, convId),
    retry: false,
  });
  // Servidor antigo não manda o texto: o bloco não aparece.
  const lista = (data?.quotes || []).filter((q) => q.texto != null);
  if (!lista.length) return null;
  const aviso = (q: HubQuote) => (q.envio === "video" ? AVISO_VIDEO : q.envio === "abrir" ? q.aviso : situacao(q));
  const titulo = nome === "o cliente" ? "Orçamentos do contato" : `Orçamentos de ${nome}`;
  return (
    <View testID="hub-fechada-orcamentos" style={[superficie.seca(18), { paddingTop: celular ? 8 : 4, paddingBottom: 4, paddingHorizontal: 12, gap: 2 }]}>
      {celular ? <Meta>{titulo}</Meta> : (
        <Pressable testID="hub-fechada-orc-abrir-lista" accessibilityRole="button" accessibilityState={{ expanded: aberto }} {...({ "aria-expanded": aberto } as any)} onPress={() => setAberto((v) => !v)} {...FOCO}
          style={[{ minHeight: 36, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 10 }, web({ cursor: "pointer" })]}>
          <Tx style={{ fontSize: 13.5, fontWeight: "700", lineHeight: 18 }}>{`${titulo} · ${lista.length}`}</Tx>
          <Tx style={{ fontSize: 13.5, fontWeight: "700", color: K.acc, lineHeight: 18 }}>{aberto ? "Esconder" : "Ver"}</Tx>
        </Pressable>
      )}
      {aberto && <ScrollView style={{ maxHeight: celular ? 180 : 104 }}>
        {lista.map((q) => (
          <View key={q.id} testID={`hub-fechada-orc-${q.id}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Tx numberOfLines={celular ? 2 : 1} style={{ fontSize: 14, lineHeight: 19 }}>
                <Tx style={{ fontSize: 14, fontWeight: "700", lineHeight: 19 }}>{fmt(Number(q.total))}</Tx>{` · ${nomeDoOrcamento(q)}`}
              </Tx>
              <Tx numberOfLines={2} style={{ fontSize: 12.5, color: q.envio === "abrir" ? K.warn : K.ink2, lineHeight: 17 }}>{aviso(q)}</Tx>
            </View>
            {q.envio === "texto"
              ? <Acao testID={`hub-fechada-orc-texto-${q.id}`} onPress={() => onUsarTexto(juntar(q.texto, "", q.fecho))}>Usar este texto</Acao>
              : rota ? <Acao testID={`hub-fechada-orc-abrir-${q.id}`} onPress={() => router.push(rota(q.id) as any)}>Abrir o orçamento</Acao> : null}
          </View>
        ))}
      </ScrollView>}
    </View>
  );
}
