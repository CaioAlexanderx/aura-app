// "Prefiro escrever por aqui": abre uma conversa com a equipe (30/12/2026).
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { C, SANS, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM } from "@/components/painel-vidro/tons";
import { BotaoCheio, TelaComVolta, TextInput, cartaoDeVidro, estiloDoCampo, letraDoCampo, useTela } from "@/components/manda-foto/pecas";
import { DESENHO } from "@/components/entrada-chatgpt/pecas";
import { ASSUNTOS_DA_AJUDA, DOMINIO_DA_AJUDA, TEXTOS_AJUDA as T, type AssuntoDaAjuda } from "@/constants/ajuda";
import { ajudaApi } from "@/services/ajudaApi";
import { chaveDasConversas } from "./AjudaInicio";

export function AjudaEscrever({ companyId, onVoltar, onEnviada }: { companyId: string; onVoltar: () => void; onEnviada: (id: string) => void }) {
  const qc = useQueryClient();
  const { celular } = useTela();
  const [tipo, setTipo] = useState<AssuntoDaAjuda>("suporte");
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const campoAssunto = useRef<any>(null);
  const campoMensagem = useRef<any>(null);
  const enviar = useMutation({
    mutationFn: () => ajudaApi.criar(companyId, {
      subject: assunto.trim(), message: mensagem.trim(), category: tipo,
      metadata: tipo === "dominio" ? { domain_type: "custom", plan_price: "R$80/ano" } : {},
    }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: chaveDasConversas(companyId) }); onEnviada(r.ticket.id); },
    onError: () => setAviso(T.naoFoi),
  });
  function tocar() {
    if (!assunto.trim()) { setAviso(T.faltaAssunto); campoAssunto.current?.focus?.(); return; }
    if (!mensagem.trim()) { setAviso(T.faltaMensagem); campoMensagem.current?.focus?.(); return; }
    setAviso(null);
    enviar.mutate();
  }
  const letra = letraDoCampo(celular, 15);
  const rotulo = tx(13, C.ink2, "700", { lineHeight: 18 });
  return (
    <TelaComVolta titulo={T.novaBarra} onVoltar={onVoltar} largura={560} testID="tela-ajuda-escrever">
      <View style={[cartaoDeVidro, { padding: 16, gap: 14 }]}>
        <View accessibilityRole="radiogroup" accessibilityLabel={T.assunto} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ASSUNTOS_DA_AJUDA.map((a) => {
            const este = a.key === tipo;
            return (
              <Pressable key={a.key} onPress={() => setTipo(a.key)} accessibilityRole="radio" accessibilityState={{ checked: este }} aria-checked={este} testID={"ajuda-tipo-" + a.key}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: este ? C.selb : C.line2, backgroundColor: este ? C.sel : C.d2 }}>
                <Text style={tx(13.5, este ? C.acc : C.ink, "600")}>{a.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {tipo === "dominio" ? <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{DOMINIO_DA_AJUDA}</Text> : null}
        <View style={{ gap: 6 }}>
          <Text style={rotulo}>{T.assunto}</Text>
          <TextInput ref={campoAssunto} value={assunto} onChangeText={setAssunto} accessibilityLabel={T.assunto} maxLength={200} testID="ajuda-assunto" style={[estiloDoCampo, { fontFamily: SANS, fontSize: letra }]} />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={rotulo}>{T.mensagem}</Text>
          <TextInput ref={campoMensagem} value={mensagem} onChangeText={setMensagem} accessibilityLabel={T.mensagem} multiline testID="ajuda-mensagem"
            style={[estiloDoCampo, { fontFamily: SANS, minHeight: 140, paddingVertical: 12, fontSize: letra, lineHeight: 22, fontWeight: "500", textAlignVertical: "top" }]} />
        </View>
        {aviso ? <Text accessibilityRole="alert" {...(WEB ? ({ "aria-live": "assertive" } as any) : null)} style={tx(13.5, TOM.atenc.texto, "600", { lineHeight: 19 })}>{aviso}</Text> : null}
      </View>
      <BotaoCheio d={DESENHO.segue} estica onPress={tocar} ocupado={enviar.isPending} testID="ajuda-enviar">{T.enviar}</BotaoCheio>
    </TelaComVolta>
  );
}
