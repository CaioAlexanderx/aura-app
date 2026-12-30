// ============================================================
// AURA. — Mandar foto (30/12/2026)
//
// Câmera ou galeria, várias de uma vez. No computador, o código abre a mesma
// coisa no celular e esta tela se atualiza sozinha quando as fotos chegam.
// ============================================================
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { mandaFotoApi, type LoteMandaFoto, type SituacaoMandaFoto } from "@/services/mandaFotoApi";
import type { OrigemMandaFoto } from "@/utils/abrirMandaFoto";
import { emMontagem, lotesAbertos, prazoEmPalavras, textoFicamProntos, textoRecebemos } from "@/utils/mandaFoto";
import { CodigoDoCelular } from "./CodigoDoCelular";
import { AndamentoDoEnvio, EscolherFotos } from "./Envio";
import { useFilaDeFotos } from "./filaDeFotos";
import { CartaoLuz, D, IconeQuadrado, Marca, PilulaComIcone, TelaComVolta, cartaoDeVidro, ehToque, useTela } from "./pecas";
import { OLHA_O_CELULAR_MS, OLHA_O_LOTE_MS, chaveMandaFoto, useMandaFoto } from "./useMandaFoto";
import { VoltaCombinada } from "@/components/volta/VoltaCombinada";
import { useOfertaDaVolta } from "@/components/volta/useVolta";

const VOLTA: Record<OrigemMandaFoto, string> = { painel: "/", estoque: "/estoque", ajuda: "/suporte", chatgpt: "/" };

/** A resposta de cada foto já traz o lote: a tela mostra sem perguntar de novo. */
export function comLote(antes: SituacaoMandaFoto | undefined, lote: LoteMandaFoto): SituacaoMandaFoto | undefined {
  if (!antes || !lote?.id) return antes;
  const outros = lotesAbertos(antes).filter((l) => l.id !== lote.id);
  return { ...antes, lote, lotes: [lote, ...outros] };
}

export function TelaMandarFoto({ companyId, origem }: { companyId: string; origem: OrigemMandaFoto | null }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { largura, celular } = useTela();
  const comCodigo = largura > 900 && !ehToque();
  const { data, isLoading, isError, refetch } = useMandaFoto(companyId, true, comCodigo ? OLHA_O_CELULAR_MS : OLHA_O_LOTE_MS);
  const { fila, retrato } = useFilaDeFotos("loja:" + companyId, (foto) => mandaFotoApi.enviarFoto(companyId, foto), (lote) => {
    qc.setQueryData<SituacaoMandaFoto>(chaveMandaFoto(companyId), (antes) => comLote(antes, lote as LoteMandaFoto));
  });
  const lote = lotesAbertos(data).find(emMontagem) || null;
  const prazo = prazoEmPalavras(data?.prazo_se_mandar_agora);
  const recebemos = !!lote && lote.fotos > 0;
  // Fotos novas do celular: quem usa leitor de tela também fica sabendo.
  const [chegaram, setChegaram] = useState("");
  const antes = useRef<number | null>(null);
  const total = lote?.fotos ?? 0;
  useEffect(() => {
    if (!data) return;
    if (antes.current !== null && total > antes.current && !retrato.enviando) setChegaram(lote ? textoRecebemos(lote) : "");
    antes.current = total;
  }, [data, total, retrato.enviando, lote]);

  const voltar = () => { if (router.canGoBack?.()) router.back(); else router.replace((VOLTA[origem || "estoque"] || "/estoque") as any); };
  const sair = () => router.replace((origem === "painel" ? "/" : "/estoque") as any);
  // Volta combinada: a pergunta vem na saída, uma vez por pessoa.
  const ofereceVolta = useOfertaDaVolta(recebemos && !retrato.enviando);
  const [volta, setVolta] = useState(false);

  let corpo;
  if (isLoading) corpo = <ListSkeleton rows={3} />;
  else if (!data) corpo = isError ? (
    <Recado titulo="Não deu para abrir agora." apoio="Confira a internet e tente de novo."><PilulaComIcone d={D.denovo} onPress={() => { refetch(); }} testID="manda-foto-recarregar">Tentar de novo</PilulaComIcone></Recado>
  ) : null;
  else if (!data.ligado && !retrato.fotos.length) corpo = (
    <Recado titulo="Não dá para mandar fotos agora." apoio="Tente daqui a pouco, ou cadastre pela nota, pela planilha, pela lista ou à mão."><PilulaComIcone onPress={() => router.replace("/estoque" as any)} testID="manda-foto-ir-estoque">Ir para o Estoque</PilulaComIcone></Recado>
  );
  else corpo = (
    <>
      <View style={[{ gap: 10, marginBottom: 4 }, animaRise(0)]}>
        <TituloCfg tamanho={celular ? 32 : 44}>Mandar foto</TituloCfg>
        <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>Das peças ou do seu caderno. A gente cadastra os produtos e você confere.</Text>
        {!recebemos && prazo ? <Marca tom="neutro" d={D.relogio}>{"pronto até " + prazo}</Marca> : null}
      </View>
      {recebemos ? (
        <CartaoLuz testID="manda-foto-recebemos">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23 })}>{textoRecebemos(lote!)}</Text>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoFicamProntos(lote!)}</Text>
            </View>
          </View>
          {!retrato.enviando ? <PilulaComIcone onPress={() => { if (ofereceVolta) setVolta(true); else sair(); }} testID="manda-foto-pronto">{origem === "painel" ? "Voltar ao Painel" : "Voltar ao Estoque"}</PilulaComIcone> : null}
        </CartaoLuz>
      ) : null}
      <AndamentoDoEnvio fila={fila} retrato={retrato} />
      {comCodigo ? (
        <View style={[cartaoDeVidro, { padding: 28, flexDirection: "row", alignItems: "center", gap: 32 }]}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 14 }}>
            <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>Se as fotos estão neste computador, escolha quantas quiser de uma vez.</Text>
            <EscolherFotos fila={fila} camera={false} mais={recebemos} />
          </View>
          <CodigoDoCelular companyId={companyId} />
        </View>
      ) : <EscolherFotos fila={fila} mais={recebemos} />}
      <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{retrato.enviando ? "Pode sair desta tela: o envio continua enquanto a Aura estiver aberta." : "Pode escolher várias de uma vez. No caderno, uma foto de cada página, com luz e sem sombra."}</Text>
      <Text accessibilityLiveRegion="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 }}>{chegaram}</Text>
    </>
  );
  return <TelaComVolta titulo="Estoque" onVoltar={voltar} largura={comCodigo ? 860 : 640} testID="tela-mandar-foto">{corpo}{volta ? <VoltaCombinada momento="fotos" onFechar={sair} /> : null}</TelaComVolta>;
}

export function Recado({ titulo, apoio, children }: { titulo: string; apoio?: string; children?: ReactNode }) {
  return (
    <View testID="manda-foto-recado" style={[cartaoDeVidro, { padding: 18, gap: 12 }]}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23 })}>{titulo}</Text>
        {apoio ? <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{apoio}</Text> : null}
      </View>
      {children}
    </View>
  );
}
