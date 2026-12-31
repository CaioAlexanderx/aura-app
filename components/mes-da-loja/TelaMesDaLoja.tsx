// ============================================================
// AURA. — O mês da loja (30/12/2026)
// Mockup aprovado: F6-O-mes-da-loja.
//
// O mês que acabou de fechar: a hora mais cheia, a novidade e as mais vendidas,
// e as artes para postar. Mês sem o que mostrar (menos de dez vendas, servidor
// antigo, acesso sem a análise de vendas) volta para o Painel.
// ============================================================
import { useState } from "react";
import { Image, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Redirect } from "expo-router";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, ESTILO_PONTO, WEB, animaRise, estiloTitulo, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { sobe } from "@/components/painel-vidro/movimento";
import { Cartao, Traco } from "@/components/painel-vidro/pecas";
import { ICONE, cheia } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { PilulaDoMarco } from "@/components/marcos/CartaoDoMarco";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { FolhaDaArte } from "@/components/artes/FolhaDaArte";
import { MiniDaArte } from "@/components/artes/MiniArte";
import { useAlturaDaArea } from "@/components/artes/TelaAvisarClientes";
import { BotaoCheio, D, Fileira, Link } from "@/components/artes/pecas";
import { useMesDaLoja } from "@/hooks/useMesDaLoja";
import type { MesDaLoja } from "@/services/mesDaLojaApi";
import { useAuthStore } from "@/stores/auth";
import { enderecoDaFoto } from "@/utils/arte/imagens";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { TEXTOS_DO_MES as T, arteDaHora, artesDoMes, barrasDaHora, fraseDaHoraCheia, mesAnterior, metaDoMes, nomeDoMes, nomesDasMaisVendidas, semReais, tituloDaLista, type ArteDoMes } from "./regras";

const CARTAO = 300;
const VAO = 12;
/** Quanto a sombra do cartão desce: sem esta folga, a fileira a corta em linha reta. */
const SOMBRA = 88;

export function TelaMesDaLoja() {
  useCfgBase();
  const celular = useWindowDimensions().width <= LARGURA_CELULAR;
  const { company, isDemo } = useAuthStore();
  // O dia em que a tela abriu: virar a noite com ela aberta não troca o mês.
  const [hoje] = useState(() => hojeEmSaoPaulo(new Date()));
  const mes = mesAnterior(hoje);
  const { data, error, isLoading, refetch } = useMesDaLoja(mes);
  const { raiz, altura } = useAlturaDaArea();

  const status = (error as any)?.status;
  if (isDemo || data?.mostrar === false || status === 404 || status === 403) return <Redirect href={"/" as any} />;
  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="mes-da-loja" style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={{ width: "100%", maxWidth: 1040, alignSelf: "center", paddingTop: celular ? 16 : 28, paddingBottom: 32, gap: 16 }}>
        <View style={{ paddingHorizontal: 16, gap: 8 }}>
          <Meta>{metaDoMes(hoje, nomeDaLojaDe(company))}</Meta>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={estiloTitulo(38)}>
            {data || isLoading ? `Seu ${nomeDoMes(mes)}` : T.falhou}<Text style={ESTILO_PONTO}>.</Text>
          </Text>
          {error || (!data && !isLoading) ? <Link onPress={() => { void refetch(); }} testID="mes-de-novo">{T.tentar}</Link> : null}
        </View>
        {data?.mostrar ? <OMes m={data} celular={celular} loja={String(company?.id || "")} /> : isLoading ? <View style={{ paddingHorizontal: 16 }}><ListSkeleton rows={4} /></View> : null}
      </ScrollView>
    </View>
  );
}

function OMes({ m, celular, loja }: { m: MesDaLoja; celular: boolean; loja: string }) {
  const [aberta, setAberta] = useState<ArteDoMes | null>(null);
  const [vez, setVez] = useState(0);
  const artes = artesDoMes(m);
  const nomes = nomesDasMaisVendidas(m);
  const novidade = m.novidade ? semReais(m.novidade.nome) : "";
  const cartoes = [
    m.hora_cheia ? <HoraCheia key="hora" m={m} celular={celular} onVerArte={() => setAberta(arteDaHora(m))} /> : null,
    m.novidade && novidade ? <Novidade key="novidade" nome={novidade} imagem={m.novidade.imagem} celular={celular} /> : null,
    nomes.length ? <MaisVendidas key="lista" nomes={nomes} celular={celular} /> : null,
  ].filter(Boolean);
  return (
    <>
      {!cartoes.length ? null : celular ? (
        <View style={{ gap: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={CARTAO + VAO} decelerationRate="fast" scrollEventThrottle={32} testID="mes-cartoes" style={{ marginBottom: 4 - SOMBRA }}
            onScroll={(e) => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              const noFim = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
              setVez(noFim ? cartoes.length - 1 : Math.round(contentOffset.x / (CARTAO + VAO)));
            }}
            contentContainerStyle={{ gap: VAO, paddingTop: 4, paddingBottom: SOMBRA, paddingHorizontal: 16 }}>{cartoes}</ScrollView>
          {cartoes.length > 1 ? (
            <View {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
              {cartoes.map((_, i) => <View key={i} style={{ width: i === vez ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === vez ? C.acc2 : C.line2 }} />)}
            </View>
          ) : null}
        </View>
      ) : <View style={{ flexDirection: "row", gap: 16, paddingHorizontal: 16 }}>{cartoes}</View>}

      <View style={[{ paddingHorizontal: 16, gap: 12 }, animaRise(0.16)]}>
        <Meta>{T.paraPostar}</Meta>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: celular ? 9 : 16 }}>
          {artes.map((a, i) => (
            <MiniDaArte key={i} loja={loja} arte={a} onPress={() => setAberta(a)} testID={`mes-arte-${i}`}
              estilo={celular ? { flexBasis: 90, maxWidth: 160, borderRadius: 12 } : { flexGrow: 0, flexBasis: 220 }} />
          ))}
        </View>
        <View style={{ marginTop: 4, width: "100%", maxWidth: celular ? undefined : 360 }}>
          <BotaoCheio d={D.postar} onPress={() => setAberta(artes[0])} testID="mes-postar">{T.postar}</BotaoCheio>
        </View>
      </View>
      {aberta ? (
        <FolhaDaArte visivel aoFechar={() => setAberta(null)} loja={loja} arte={aberta} titulo={`Seu ${nomeDoMes(m.mes)}`} apoio={T.artePronta}
          outras={artes.filter((a) => a !== aberta && JSON.stringify(a) !== JSON.stringify(aberta))} tituloDasOutras={T.outras} nota={T.nunca} />
      ) : null}
    </>
  );
}

const larguraDoCartao = (celular: boolean) => (celular ? { width: CARTAO } : { flex: 1, flexBasis: 0 });

function HoraCheia({ m, celular, onVerArte }: { m: MesDaLoja; celular: boolean; onVerArte: () => void }) {
  const barras = barrasDaHora(m);
  const muitas = barras.length > 10;
  return (
    <Cartao nivel="principal" celular={celular} gap={12} entra={0} testID="mes-hora" style={[{ padding: 18, borderRadius: 24 }, larguraDoCartao(celular)]}>
      <Meta>{T.hora}</Meta>
      <Text style={tx(30, C.ink, "800", { lineHeight: 34, letterSpacing: -1.05 })}>{fraseDaHoraCheia(m)}</Text>
      <View {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", height: 110, gap: muitas ? 3 : 7 }}>
          {barras.map((b, i) => (
            <View key={b.hora} testID={b.cheia ? "mes-barra-cheia" : undefined}
              style={[{ flex: 1, height: Math.max(3, Math.round(110 * b.altura)), borderTopLeftRadius: 4, borderTopRightRadius: 4 }, b.cheia ? cheia("bom") : { backgroundColor: C.line2 }, sobe(0.1 + i * 0.03)]} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: muitas ? 3 : 7 }}>
          {barras.map((b) => (
            <View key={b.hora} style={{ flex: 1, minWidth: 0, alignItems: "center", overflow: "visible" }}>
              <Text numberOfLines={1} style={tx(10.5, b.cheia ? C.ink : C.ink3, b.cheia ? "700" : "400", WEB ? { whiteSpace: "nowrap", overflow: "visible" } : undefined)}>{b.rotulo}</Text>
            </View>
          ))}
        </View>
      </View>
      <Fileira><PilulaDoMarco d={ICONE.certo} onPress={onVerArte} testID="mes-guardar">{T.verArte}</PilulaDoMarco></Fileira>
    </Cartao>
  );
}

function Novidade({ nome, imagem, celular }: { nome: string; imagem: string | null; celular: boolean }) {
  const [quebrou, setQuebrou] = useState(false);
  const foto = quebrou ? null : enderecoDaFoto(imagem);
  const altura = celular ? 140 : 168;
  return (
    <Cartao nivel="principal" celular={celular} gap={12} entra={0.06} testID="mes-novidade" style={[{ padding: 18, borderRadius: 24 }, larguraDoCartao(celular)]}>
      <Meta>{T.novidade}</Meta>
      <View style={[{ width: "100%", height: altura, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" }, WEB ? ({ backgroundImage: "linear-gradient(160deg,#efe6d8,#d6c4a9)" } as any) : { backgroundColor: "#d6c4a9" }]}>
        {foto ? <Image source={{ uri: foto }} accessibilityLabel="" resizeMode="cover" onError={() => setQuebrou(true)} style={{ width: "100%", height: altura }} />
          : <View testID="mes-caixa"><Traco d={ICONE.caixa} tam={44} cor="rgba(58,42,34,.6)" traco={1.4} /></View>}
      </View>
      <Text style={tx(17, C.ink, "800", { lineHeight: 22 })} numberOfLines={2}>{nome}</Text>
    </Cartao>
  );
}

function MaisVendidas({ nomes, celular }: { nomes: string[]; celular: boolean }) {
  return (
    <Cartao nivel="principal" celular={celular} gap={8} entra={0.12} testID="mes-lista" style={[{ padding: 18, borderRadius: 24 }, larguraDoCartao(celular)]}>
      <Meta>{tituloDaLista(nomes.length)}</Meta>
      {nomes.map((n, i) => (
        <Fileira key={i} style={{ minHeight: 38, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
          <Text style={tx(14.5, C.acc, "800", { width: 14 })}>{i + 1}</Text>
          <Text style={tx(14.5, C.ink, "600", { flex: 1, minWidth: 0 })} numberOfLines={1}>{n}</Text>
        </Fileira>
      ))}
    </Cartao>
  );
}
