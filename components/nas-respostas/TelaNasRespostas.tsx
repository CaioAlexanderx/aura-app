// ============================================================
// AURA. — Aparecer nas respostas do ChatGPT e do Gemini (30/12/2026)
// Mockup aprovado: F6-Catalogo-nas-respostas.
//
// Uma chave por loja. O que a loja mostra (peças, preço, disponibilidade,
// endereço) sai da própria loja online, no servidor. Sem loja publicada não há
// o que ligar; com a loja pausada a escolha fica guardada e a tela diz isso.
// ============================================================
import { useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { useNasRespostas } from "@/hooks/useNasRespostas";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { ListSkeleton } from "@/components/ListSkeleton";
import { C, animaRise, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { Interruptor } from "@/components/screens/configuracoes/casca/pecas";
import { SETA, Traco } from "@/components/painel-vidro/pecas";
import type { Tom } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { BotaoCheio, CartaoLuz, D, Fundo, IconeQuadrado, LinkVioleta, Risco, cartaoDeVidro } from "@/components/manda-foto/pecas";
import { ROTA_MEU_SITE, T } from "@/utils/nasRespostas";

const VITRINE = "M3 9l1.5-5h15L21 9 M4 9v11h16V9 M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0 M9 20v-6h6v6";
const ELO = "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71 M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71";
const GLOBO = "M12 22a10 10 0 100-20 10 10 0 000 20z M2 12h20 M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z";
const SEGUE = "M5 12h14 M13 6l6 6-6 6";
// O link da bio é outra tela, com módulo próprio: a linha só existe onde ela existe.
const MOD_BIO = "canal.link_da_bio";
const ROTA_BIO = "/canal/link-da-bio";

export function TelaNasRespostas() {
  const router = useRouter();
  const celular = useWindowDimensions().width <= LARGURA_CELULAR;
  const cid = useAuthStore((s) => s.company?.id);
  const comBio = useVisibleModules().has(MOD_BIO);
  const moda = useFrenteDeModa();
  const { lida, gravar } = useNasRespostas(cid);
  const [recado, setRecado] = useState<string | null>(null);
  const d = lida.data;
  const status = (lida.error as any)?.status;
  const ir = (rota: string) => router.push(rota as any);
  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/canal" as any));

  function mudar(ligada: boolean) {
    if (gravar.isPending) return;
    setRecado(null);
    gravar.mutate(ligada, {
      onSuccess: () => setRecado(ligada ? T.ligou : T.desligou),
      onError: (e: any) => setRecado(e?.data?.error || T.naoSalvou),
    });
  }

  return (
    <Fundo celular={celular}>
      <ScrollView testID="nas-respostas" style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingTop: celular ? 8 : 24, paddingHorizontal: 16, paddingBottom: 32, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
          <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" testID="nas-respostas-voltar"
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Traco d={D.volta} tam={18} cor={C.ink2} />
          </Pressable>
          <TituloCfg tamanho={36}>{T.titulo}</TituloCfg>
        </View>

        {!d ? (
          lida.isError ? (
            status === 404 || status === 403 ? (
              <Recado titulo={status === 403 ? T.semAcesso : T.aindaNao} testID="nas-respostas-indisponivel" />
            ) : (
              <Recado titulo={T.naoAbriu} botao={T.deNovo} onPress={() => { void lida.refetch(); }} testID="nas-respostas-erro" />
            )
          ) : <View testID="nas-respostas-carregando"><ListSkeleton rows={3} /></View>
        ) : (
          <>
            <View style={[cartaoDeVidro, { padding: 16, gap: 4 }, animaRise(0)]}>
              <Linha d={VITRINE} tom={d.publicada ? "bom" : "neutro"} titulo={T.loja} texto={d.publicada ? T.publicada(d.endereco) : T.naoPublicada} onPress={() => ir(ROTA_MEU_SITE)} testID="nas-respostas-loja" />
              {comBio && d.publicada ? (
                <><Risco /><Linha d={ELO} tom="acao" titulo={T.bio} onPress={() => ir(ROTA_BIO)} testID="nas-respostas-bio" /></>
              ) : null}
            </View>

            {d.publicada ? null : (
              <Recado titulo={T.semLoja} texto={T.semLojaFrase} botao={T.abrirMeuSite} onPress={() => ir(ROTA_MEU_SITE)} testID="nas-respostas-sem-loja" />
            )}

            {/* Fora do ar e ligada: dá para desligar. */}
            {d.publicada || d.ligada ? (
              <>
                <CartaoLuz dentro={16} testID="nas-respostas-cartao">
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <IconeQuadrado d={GLOBO} tom="acao" lado={44} raio={15} tam={20} />
                    <Text style={[estiloMeta(11), { flex: 1 }]}>{T.novo}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
                    <Text aria-hidden style={tx(14.5, C.ink, "700", { flex: 1, minWidth: 0, lineHeight: 20 })}>{T.chave}</Text>
                    <Interruptor value={d.ligada} onValueChange={mudar} label={T.chave} testID="nas-respostas-chave" />
                  </View>
                  <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{T.explica(moda, d.com_rua)}</Text>
                  {d.com_rua ? null : <LinkVioleta onPress={() => ir(ROTA_MEU_SITE)} testID="nas-respostas-por-rua">{T.porRua}</LinkVioleta>}
                  {d.pausada ? (
                    <View testID="nas-respostas-pausada">
                      <Risco />
                      <Text style={tx(14, C.ink, "600", { lineHeight: 20, marginTop: 12 })}>{T.pausada}</Text>
                      <LinkVioleta onPress={() => ir("/checkout")} testID="nas-respostas-pausada-abrir">{d.pausada === "atraso" ? T.pagar : T.assinar}</LinkVioleta>
                    </View>
                  ) : null}
                  {/* A região existe antes do texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
                  <View accessibilityLiveRegion="polite" style={recado ? null : { marginTop: -12 }}>
                    {recado ? <Text testID="nas-respostas-recado" style={tx(13.5, C.ink, "600", { lineHeight: 19 })}>{recado}</Text> : null}
                  </View>
                </CartaoLuz>
                <Text style={tx(13, C.ink3, "400", { lineHeight: 19, paddingHorizontal: 4 })}>{T.rodape}</Text>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Fundo>
  );
}

function Linha({ d, tom, titulo, texto, onPress, testID }: { d: string; tom: Tom; titulo: string; texto?: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={({ hovered, pressed }: any) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 14 }, (hovered || pressed) && { backgroundColor: C.sel }]}>
      <IconeQuadrado d={d} tom={tom} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>{titulo}</Text>
        {texto ? <Text style={[tx(12.5, C.ink3, "400", { lineHeight: 17 }), { overflowWrap: "anywhere" } as any]}>{texto}</Text> : null}
      </View>
      <Traco d={SETA} tam={18} cor={C.ink} />
    </Pressable>
  );
}

function Recado({ titulo, texto, botao, onPress, testID }: { titulo: string; texto?: string; botao?: string; onPress?: () => void; testID: string }) {
  return (
    <View testID={testID} style={[cartaoDeVidro, { padding: 16, gap: 12 }, animaRise(0.04)]}>
      <Text style={tx(16, C.ink, "700", { lineHeight: 22 })}>{titulo}</Text>
      {texto ? <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{texto}</Text> : null}
      {botao && onPress ? <BotaoCheio d={SEGUE} onPress={onPress} estica testID={testID + "-botao"}>{botao}</BotaoCheio> : null}
    </View>
  );
}
