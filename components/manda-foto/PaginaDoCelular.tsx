// ============================================================
// AURA. — A página que o código do computador abre no celular (30/12/2026)
//
// Sem login: o endereço vale 24 horas e só recebe foto para aquela loja.
// Mostra só o nome da loja.
// ============================================================
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useLgpdConsentInset } from "@/components/LGPDConsent";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { mandaFotoApi } from "@/services/mandaFotoApi";
import { textoRecebemos } from "@/utils/mandaFoto";
import { AndamentoDoEnvio, EscolherFotos } from "./Envio";
import { useFilaDeFotos } from "./filaDeFotos";
import { CartaoLuz, D, Fundo, IconeQuadrado, PilulaComIcone, useTela } from "./pecas";
import { Recado } from "./TelaMandarFoto";

export function PaginaDoCelular({ token }: { token: string }) {
  const { celular } = useTela();
  const embaixo = useLgpdConsentInset();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["manda-foto-publica", token], queryFn: () => mandaFotoApi.publicaAbrir(token), enabled: !!token, retry: false, staleTime: Infinity, refetchOnWindowFocus: false,
  });
  // A fila esquece as fotos de uma leva quando começa outra; o total fica aqui.
  const [enviadas, setEnviadas] = useState(0);
  const { fila, retrato } = useFilaDeFotos("link:" + token, (foto) => mandaFotoApi.publicaEnviarFoto(token, foto), () => setEnviadas((n) => n + 1));
  const total = Math.max(enviadas, retrato.foram);
  const status = (error as any)?.status;
  const vencido = !token || status === 404 || status === 410;

  let corpo;
  if (isLoading) corpo = <ListSkeleton rows={3} />;
  else if (vencido) corpo = <Recado titulo="Este código não vale mais." apoio="Abra Mandar foto no computador e aponte a câmera para o código novo." />;
  else if (!data) corpo = (
    <Recado titulo="Não deu para abrir agora." apoio="Confira a internet e tente de novo."><PilulaComIcone d={D.denovo} onPress={() => { refetch(); }} testID="manda-foto-recarregar">Tentar de novo</PilulaComIcone></Recado>
  );
  else if (!data.ligado && !retrato.fotos.length) corpo = <Recado titulo="O envio de fotos está parado agora." apoio="Volte ao computador: dá para cadastrar pela nota, pela planilha ou à mão." />;
  else corpo = (
    <>
      <View style={[{ gap: 10 }, animaRise(0)]}>
        <Meta tamanho={11} testID="manda-foto-loja">{data.loja}</Meta>
        <TituloCfg tamanho={celular ? 36 : 44}>Mandar foto</TituloCfg>
        <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>Das peças ou do seu caderno. A gente cadastra os produtos e você confere.</Text>
      </View>
      {total > 0 && !retrato.enviando ? (
        <CartaoLuz testID="manda-foto-recebemos">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23 })}>{textoRecebemos({ origem: "foto", fotos: total })}</Text>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>Já aparecem no computador. Pode mandar mais ou fechar esta página.</Text>
            </View>
          </View>
        </CartaoLuz>
      ) : null}
      <AndamentoDoEnvio fila={fila} retrato={retrato} />
      <EscolherFotos fila={fila} camera mais={total > 0} />
      <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{retrato.enviando ? "Deixe esta página aberta até terminar." : "Pode escolher várias de uma vez. No caderno, uma foto de cada página, com luz e sem sombra."}</Text>
    </>
  );
  return (
    <Fundo celular={celular}>
      <ScrollView testID="pagina-manda-foto" style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: 560, alignSelf: "center", padding: 16, paddingTop: 28, paddingBottom: 32 + embaixo, gap: 16 }}>
        {corpo}
      </ScrollView>
    </Fundo>
  );
}
