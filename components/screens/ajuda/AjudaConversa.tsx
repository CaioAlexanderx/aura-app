// Uma conversa com a equipe, dentro da Ajuda (30/12/2026).
import { useState } from "react";
import { Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { C, SANS, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM } from "@/components/painel-vidro/tons";
import { BotaoCheio, D, PilulaComIcone, TelaComVolta, TextInput, cartaoDeVidro, estiloDoCampo, letraDoCampo, useTela } from "@/components/manda-foto/pecas";
import { Recado } from "@/components/manda-foto/TelaMandarFoto";
import { DESENHO } from "@/components/entrada-chatgpt/pecas";
import { ESTADO_DA_CONVERSA, TEXTOS_AJUDA as T } from "@/constants/ajuda";
import { ajudaApi } from "@/services/ajudaApi";
import { chaveDasConversas } from "./AjudaInicio";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function AjudaConversa({ companyId, id, onVoltar }: { companyId: string; id: string; onVoltar: () => void }) {
  const qc = useQueryClient();
  const { celular } = useTela();
  const [texto, setTexto] = useState("");
  const chave = ["support-ticket", companyId, id];
  const { data, isLoading, refetch } = useQuery({ queryKey: chave, queryFn: () => ajudaApi.abrir(companyId, id), staleTime: 10_000 });
  const responder = useMutation({
    mutationFn: (m: string) => ajudaApi.responder(companyId, id, m),
    onSuccess: () => { setTexto(""); qc.invalidateQueries({ queryKey: chave }); qc.invalidateQueries({ queryKey: chaveDasConversas(companyId) }); },
  });
  const ticket = data?.ticket;
  const mensagens = data?.messages || [];
  const daAura = mensagens.some((m) => m.sender_role !== "client");
  const letra = letraDoCampo(celular, 15);
  return (
    <TelaComVolta titulo={ticket?.subject || T.barra} onVoltar={onVoltar} largura={640} testID="tela-ajuda-conversa">
      {isLoading ? <ListSkeleton rows={3} /> : !data ? (
        <Recado titulo={T.naoAbriu} apoio={T.confira}><PilulaComIcone d={D.denovo} onPress={() => { refetch(); }}>{T.denovo}</PilulaComIcone></Recado>
      ) : (
        <>
          {ticket ? <Text style={tx(13, C.ink2, "600")}>{ESTADO_DA_CONVERSA[ticket.status] || ESTADO_DA_CONVERSA.aberto}</Text> : null}
          {mensagens.map((m) => {
            const minha = m.sender_role === "client";
            return (
              <View key={m.id} style={{ maxWidth: "84%", alignSelf: minha ? "flex-end" : "flex-start", padding: 12, gap: 4, borderRadius: 18, borderWidth: 1, borderColor: minha ? TOM.acao.linha : C.line2, backgroundColor: minha ? TOM.acao.fundo : C.d1 }}>
                {minha ? null : <Text style={tx(13, C.acc, "700")}>{T.aura}</Text>}
                <Text selectable style={tx(15, C.ink, "400", { lineHeight: 22 })}>{m.message}</Text>
                <Text style={tx(12, C.ink3, "400", { alignSelf: "flex-end" })}>{quando(m.created_at)}</Text>
              </View>
            );
          })}
          {daAura || ticket?.status === "fechado" ? null : <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{T.aguarde}</Text>}
          {ticket?.status === "fechado" ? <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{T.encerrada}</Text> : (
            <View style={[cartaoDeVidro, { padding: 16, gap: 12 }]}>
              <TextInput value={texto} onChangeText={setTexto} accessibilityLabel={T.responder} placeholder={T.responder} multiline testID="ajuda-resposta"
                style={[estiloDoCampo, { fontFamily: SANS, minHeight: 84, paddingVertical: 12, fontSize: letra, lineHeight: 22, fontWeight: "500", textAlignVertical: "top" }]} />
              {responder.isError ? <Text accessibilityRole="alert" style={tx(13.5, TOM.atenc.texto, "600", { lineHeight: 19 })}>{T.naoFoi}</Text> : null}
              <BotaoCheio d={DESENHO.segue} onPress={() => responder.mutate(texto.trim())} desligado={!texto.trim()} ocupado={responder.isPending} testID="ajuda-responder">{T.enviar}</BotaoCheio>
            </View>
          )}
        </>
      )}
    </TelaComVolta>
  );
}
