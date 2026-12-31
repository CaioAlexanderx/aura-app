// ============================================================
// AURA. — Mandar a foto do caderno de fiado (30/12/2026). Mockup aprovado:
// F3-Foto-do-caderno, com fiado no lugar dos produtos.
//
// O envio é o do Manda foto (câmera, galeria, uma foto por vez, tentar de
// novo), numa fila própria. O código para mandar do celular não aparece aqui:
// ele abre um envio de produtos.
// ============================================================
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { AndamentoDoEnvio, EscolherFotos } from "@/components/manda-foto/Envio";
import { useFilaDeFotos } from "@/components/manda-foto/filaDeFotos";
import { BotaoCheio, CartaoLuz, D as ICONES, IconeQuadrado, Marca, PilulaComIcone } from "@/components/manda-foto/pecas";
import { Recado } from "@/components/manda-foto/TelaMandarFoto";
import { Cartao, Traco } from "@/components/painel-vidro/pecas";
import { SETA_DESCE } from "@/components/painel-vidro/tons";
import { C, ESTILO_PONTO, WEB, animaRise, estiloMeta, estiloTitulo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { cadernoApi, type LoteDoCaderno, type SituacaoDoCaderno } from "@/services/cadernoApi";
import { lendo, paraConferir, textoFicaPronto, textoLinhas, textoRecebemosCaderno } from "@/utils/caderno";
import { prazoEmPalavras } from "@/utils/mandaFoto";
import { rotaDeConferirCaderno } from "../links";
import { TelaDeFiado } from "../pecas";
import { FolhaDoCaderno, RiscoLeve } from "./pecas";
import { chaveDoCaderno, useCaderno } from "./useCaderno";

/** Enquanto a equipe lê: a tela muda sozinha quando fica pronto. */
const OLHA_O_LOTE_MS = 60_000;

/** A resposta de cada foto já traz o lote: a tela mostra sem perguntar de novo. */
export function comLote(antes: SituacaoDoCaderno | undefined, lote: LoteDoCaderno | undefined): SituacaoDoCaderno | undefined {
  if (!antes || !lote?.id) return antes;
  return { ...antes, lotes: [lote, ...antes.lotes.filter((l) => l.id !== lote.id)] };
}

const EXEMPLO = [["Joana", "60,00", "10/02"], ["Dona Cida", "45,00", "10/02"], ["Marcos", "120,00", "15/02"]];

export function TelaMandarCaderno({ companyId }: { companyId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useCaderno(companyId, true, OLHA_O_LOTE_MS);
  const { fila, retrato } = useFilaDeFotos("caderno:" + companyId, (foto) => cadernoApi.enviarFoto(companyId, foto), (r: any) => {
    qc.setQueryData<SituacaoDoCaderno>(chaveDoCaderno(companyId), (antes) => comLote(antes, r?.lote));
  });
  const lotes = data?.lotes || [];
  const prontos = lotes.filter(paraConferir);
  const naFila = lotes.filter(lendo);
  const fotos = naFila.reduce((s, l) => s + l.fotos, 0);
  const prazo = prazoEmPalavras(data?.prazo_se_mandar_agora);
  // Crediário desligado ou servidor antigo: tentar de novo não resolve.
  const semCaminho = !!error && [403, 404].includes((error as any).status);

  let corpo: any;
  if (isLoading) corpo = <ListSkeleton rows={3} />;
  else if (!data && !semCaminho) corpo = isError ? (
    <Recado titulo="Não deu para abrir agora." apoio="Confira a internet e tente de novo.">
      <PilulaComIcone d={ICONES.denovo} onPress={() => { refetch(); }} testID="caderno-recarregar">Tentar de novo</PilulaComIcone>
    </Recado>
  ) : null;
  else if (!data?.ligado && !lotes.length && !retrato.fotos.length) corpo = (
    <Recado titulo="Não dá para mandar a foto do caderno agora." apoio="Você pode anotar cada fiado à mão.">
      <PilulaComIcone onPress={() => router.replace("/crediario/anotar" as any)} testID="caderno-ir-anotar">Anotar um fiado</PilulaComIcone>
    </Recado>
  );
  else corpo = (
    <>
      <View style={[{ gap: 10 }, animaRise(0)]}>
        <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(36), { lineHeight: 38 }]}>
          Manda a foto do seu caderno<Text style={ESTILO_PONTO}>.</Text>
        </Text>
        <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>A gente lê quem deve, quanto e quando vence. Você confere antes de salvar.</Text>
        {data?.ligado && !naFila.length && prazo ? <Marca tom="neutro" d={ICONES.relogio}>{"pronto até " + prazo}</Marca> : null}
      </View>

      {prontos.map((l) => (
        <CartaoLuz key={l.id} forte testID="caderno-pronto">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconeQuadrado d={ICONES.nota} tom="acao" lado={44} raio={15} tam={21} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23 })}>Seu caderno foi lido</Text>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoLinhas(l.linhas)}</Text>
            </View>
          </View>
          <BotaoCheio d={ICONES.certo} estica onPress={() => router.push(rotaDeConferirCaderno(l.id) as any)} testID="caderno-conferir">Conferir</BotaoCheio>
        </CartaoLuz>
      ))}
      {fotos > 0 ? (
        <CartaoLuz testID="caderno-recebemos">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconeQuadrado d={ICONES.certo} tom="bom" lado={44} raio={15} tam={21} />
            <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23 })}>{textoRecebemosCaderno(fotos)}</Text>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoFicaPronto(naFila[0])}</Text>
            </View>
          </View>
        </CartaoLuz>
      ) : null}
      <AndamentoDoEnvio fila={fila} retrato={retrato} />

      {!lotes.length && !retrato.fotos.length ? <Exemplo /> : null}

      {data?.ligado || retrato.fotos.length ? (
        <>
          <EscolherFotos fila={fila} mais={fotos > 0} discreto={prontos.length > 0} />
          <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>Uma foto de cada página, com luz e sem sombra. A foto só é vista por quem tem acesso ao Crediário e pela equipe da Aura que lê o caderno.</Text>
        </>
      ) : null}
    </>
  );
  return <TelaDeFiado testID="tela-mandar-caderno" gap={16} topo={<Text style={tx(16, C.ink, "700")}>Fiado</Text>}>{() => corpo}</TelaDeFiado>;
}

/** O antes e o depois, com nomes inventados. */
function Exemplo() {
  return (
    <View testID="caderno-exemplo" style={{ gap: 10 }}>
      <Text style={estiloMeta(11)}>No caderno</Text>
      <FolhaDoCaderno linhas={["Joana 60 - dia 10", "D. Cida 45 - dia 10", "Marcos 120 - dia 15"]} />
      <View style={{ alignItems: "center" }}><Traco d={SETA_DESCE} tam={22} cor={C.ink3} /></View>
      <Text style={estiloMeta(11)}>Na Aura, para você conferir</Text>
      <Cartao nivel="principal" celular gap={0} style={{ paddingVertical: 6, paddingHorizontal: 16 }}>
        {EXEMPLO.map(([quem, quanto, vence], i) => (
          <View key={quem}>
            {i ? <RiscoLeve /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Text style={tx(14.5, C.ink, "700", { flex: 1, minWidth: 0 })}>{quem}</Text>
              <Text style={tx(14.5, C.ink, "700")}>{"R$ " + quanto}</Text>
              <Text style={tx(13, C.ink3, "400", { width: 78, textAlign: "right" })}>{"vence " + vence}</Text>
            </View>
          </View>
        ))}
      </Cartao>
    </View>
  );
}
