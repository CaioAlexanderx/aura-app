// ============================================================
// AURA. — "Sua conta está pronta" (1.5) e o pedido copiado (1.6), 30/12/2026
//
// Chegada de quem criou a conta vindo do ChatGPT. Dois caminhos: mandar foto
// ou levar o pedido pronto para o ChatGPT e voltar com a lista. Copiar
// acontece no toque; se o aparelho não deixar, o texto fica à mão.
// ============================================================
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BotaoCheio, CartaoLuz, D, Fundo, IconeQuadrado, LinkVioleta, PilulaComIcone, cartaoDeVidro, useTela } from "@/components/manda-foto/pecas";
import { ROTA_COLAR_LISTA, PEDIDO_AO_CHATGPT, TEXTOS_ENTRADA as T } from "@/constants/entradaChatgpt";
import { authApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { abrirMandaFoto } from "@/utils/abrirMandaFoto";
import { copyToClipboard } from "@/utils/clipboard";
import { linkParaOMeuWhatsapp } from "@/utils/entradaChatgpt";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { numeroDoMe } from "@/utils/whatsappDoCadastro";
import { FolhaDoPedido } from "./FolhaDoPedido";
import { DESENHO, LinkParaFora } from "./pecas";

export function TelaEntradaChatgpt() {
  const router = useRouter();
  const { celular } = useTela();
  const company = useAuthStore((s) => s.company);
  const emTeste = useAuthStore((s) => s.trialActive) === true;
  // O número do cadastro só vem para quem é dono; sem ele, o WhatsApp pergunta para quem mandar.
  const { data: numero } = useQuery({
    queryKey: ["whatsapp-do-cadastro", company?.id],
    queryFn: async () => { try { return numeroDoMe(await authApi.meSession()); } catch { return null; } },
    enabled: !!company?.id,
    staleTime: Infinity,
    retry: false,
  });
  const [pedido, setPedido] = useState<null | { copiou: boolean }>(null);
  const loja = nomeDaLojaDe(company as any);
  const colar = () => { setPedido(null); router.push(ROTA_COLAR_LISTA as any); };

  return (
    <Fundo celular={celular}>
      <ScrollView testID="tela-entrada-chatgpt" style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center", paddingTop: 28, paddingHorizontal: 16, paddingBottom: 24, gap: 14, justifyContent: celular ? "flex-start" : "center" }}>
        <View style={[{ gap: 14 }, animaRise(0)]}>
          <Meta tamanho={11}>{(loja ? loja + " · " : "") + T.contaCriada}</Meta>
          <TituloCfg tamanho={celular ? 38 : 50}>{T.titulo}</TituloCfg>
          {emTeste ? <Text style={tx(15.5, C.ink2, "400", { lineHeight: 22.5 })}>{T.teste}</Text> : null}
        </View>

        <CartaoLuz forte testID="entrada-mandar-foto">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <IconeQuadrado d={D.camera} tom="acao" lado={44} raio={15} tam={21} />
            <Meta tamanho={11}>{T.comecar}</Meta>
          </View>
          <Text style={tx(15.5, C.ink, "400", { lineHeight: 22.5 })}>{T.foto}</Text>
          <BotaoCheio d={D.camera} estica onPress={() => abrirMandaFoto(router, { origem: "chatgpt" })} testID="entrada-botao-foto">{T.mandarFoto}</BotaoCheio>
        </CartaoLuz>

        <View testID="entrada-chatgpt" style={[cartaoDeVidro, { padding: 16, gap: 12 }, animaRise(0.06)]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <IconeQuadrado d={DESENHO.livro} tom="neutro" />
            <Text style={tx(15, C.ink, "700", { lineHeight: 21, flex: 1, minWidth: 0 })}>{T.chatgpt}</Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <PilulaComIcone d={DESENHO.copiar} testID="entrada-copiar"
              onPress={() => { copyToClipboard(PEDIDO_AO_CHATGPT).then((copiou) => setPedido({ copiou })); }}>{T.copiar}</PilulaComIcone>
            <PilulaComIcone d={DESENHO.livro} onPress={colar} testID="entrada-colar">{T.colar}</PilulaComIcone>
          </View>
        </View>

        <View style={{ gap: 2 }}>
          <LinkParaFora d={DESENHO.conversa} href={linkParaOMeuWhatsapp(numero)} testID="entrada-whatsapp">{T.whatsapp}</LinkParaFora>
          <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{T.rodape}</Text>
        </View>
        <View style={{ marginTop: celular ? "auto" : 0 }}>
          <LinkVioleta onPress={() => router.replace("/(tabs)" as any)} testID="entrada-painel">{T.painel}</LinkVioleta>
        </View>
      </ScrollView>
      {pedido ? <FolhaDoPedido copiou={pedido.copiou} onFechar={() => setPedido(null)} onAbriuChatgpt={colar} /> : null}
    </Fundo>
  );
}
