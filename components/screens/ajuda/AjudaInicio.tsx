// A primeira tela da Ajuda (1.7): quem responde, o que a Aura faz e como chamar.
import { Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { D, IconeQuadrado, LinkVioleta, Marca, Risco, TelaComVolta, cartaoDeVidro, useTela } from "@/components/manda-foto/pecas";
import { BotaoCheioLink, DESENHO } from "@/components/entrada-chatgpt/pecas";
import { ESTADO_DA_CONVERSA, TEXTOS_AJUDA as T, primeiroNome } from "@/constants/ajuda";
import { waAura } from "@/constants/suporteAura";
import { ajudaApi } from "@/services/ajudaApi";
import { useAuthStore } from "@/stores/auth";

const FAZEMOS = [[D.camera, T.cadastrar], [D.etiqueta, T.etiquetas], [DESENHO.pessoas, T.clientes]] as const;

export const chaveDasConversas = (companyId: string | null) => ["support-tickets", companyId];

export function AjudaInicio({ companyId, onVoltar, onEscrever, onConversa }: { companyId: string | null; onVoltar: () => void; onEscrever: () => void; onConversa: (id: string) => void }) {
  const { celular } = useTela();
  const nome = primeiroNome(useAuthStore((s) => s.user?.name));
  const { data } = useQuery({ queryKey: chaveDasConversas(companyId), queryFn: () => ajudaApi.lista(companyId!), enabled: !!companyId, staleTime: 15_000 });
  const conversas = data?.tickets || [];
  const chamar = (
    <>
      <BotaoCheioLink d={DESENHO.conversa} href={waAura()} testID="ajuda-whatsapp">{T.whatsapp}</BotaoCheioLink>
      <View style={{ alignSelf: "center" }}><LinkVioleta onPress={onEscrever} testID="ajuda-escrever">{T.escrever}</LinkVioleta></View>
    </>
  );
  return (
    <TelaComVolta titulo={T.barra} onVoltar={onVoltar} rodape={celular ? chamar : undefined} largura={560} testID="tela-ajuda">
      <View style={[{ marginBottom: 4 }, animaRise(0)]}><TituloCfg tamanho={celular ? 38 : 50}>{T.oi(nome)}</TituloCfg></View>
      <View style={[cartaoDeVidro, { padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }, animaRise(0.04)]}>
        <View {...(WEB ? ({ "aria-hidden": true } as any) : null)}
          style={{ width: 56, height: 56, borderRadius: 28, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "#7c3aed", ...(WEB ? ({ backgroundImage: "linear-gradient(135deg,#8b5cf6,#7c3aed)" } as any) : {}) }}>
          <Text style={tx(22, "#fff", "800")}>C</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={tx(17, C.ink, "800", { lineHeight: 22 })}>{T.quem}</Text>
          <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{T.prazo}</Text>
        </View>
      </View>
      <View style={[cartaoDeVidro, { padding: 16, gap: 4 }, animaRise(0.08)]}>
        <Meta tamanho={11} style={{ marginBottom: 4 }}>{T.faz}</Meta>
        {FAZEMOS.map(([d, texto], i) => (
          <View key={texto} style={{ gap: 4 }}>
            {i ? <Risco /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
              <IconeQuadrado d={d} tom="acao" />
              <Text style={tx(14.5, C.ink, "600", { lineHeight: 20, flex: 1, minWidth: 0 })}>{texto}</Text>
            </View>
          </View>
        ))}
      </View>
      {conversas.length ? (
        <View testID="ajuda-conversas" style={[cartaoDeVidro, { padding: 16, gap: 4 }]}>
          <Meta tamanho={11} style={{ marginBottom: 4 }}>{T.conversas}</Meta>
          {conversas.map((c, i) => (
            <View key={c.id} style={{ gap: 4 }}>
              {i ? <Risco /> : null}
              <Pressable onPress={() => onConversa(c.id)} accessibilityRole="button" testID={"ajuda-conversa-" + c.id}
                style={({ hovered }: any) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 10 }, hovered && { backgroundColor: C.sel }]}>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text style={tx(14.5, C.ink, "600", { lineHeight: 20 })}>{c.subject}</Text>
                  <Text style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{ESTADO_DA_CONVERSA[c.status] || ESTADO_DA_CONVERSA.aberto}</Text>
                </View>
                {(c.new_replies || 0) > 0 ? <Marca tom="acao">{T.respostaNova(c.new_replies!)}</Marca> : null}
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {celular ? null : <View style={{ gap: 8, paddingTop: 4 }}>{chamar}</View>}
    </TelaComVolta>
  );
}
