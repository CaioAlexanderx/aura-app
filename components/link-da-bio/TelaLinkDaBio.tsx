// ============================================================
// AURA. — Usar como link da bio (30/12/2026)
// Mockup aprovado: F4-Link-da-bio.
//
// O endereço só aparece com a loja publicada. O que falta (WhatsApp, a loja
// sem receber pedidos) é dito aqui, com o caminho para resolver.
// ============================================================
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Clipboard, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { ListSkeleton } from "@/components/ListSkeleton";
import { linhaDaLojaOnline } from "@/components/billing/LinhaDaLojaOnline";
import { C, ESTILO_PONTO, MONO, WEB, animaRise, estiloMeta, estiloTitulo, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Cartao, Traco } from "@/components/painel-vidro/pecas";
import { Feixe, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { TOM } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { copyToClipboard } from "@/utils/clipboard";
import { ROTA_MEU_SITE, enderecoCurto, fraseDaOrdem, situacaoDaBio } from "@/utils/linkDaBio";

const D = {
  volta: "M19 12H5 M11 18l-6-6 6-6",
  copiar: "M20 9h-9a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-9a2 2 0 00-2-2z M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1",
  certo: "M20 6L9 17l-5-5",
  segue: "M5 12h14 M13 6l6 6-6 6",
  balao: "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z",
  cabide: "M12 7a2 2 0 112-2c0 1.2-2 1.6-2 3.2 M12 8.2L3.5 14.5a1.5 1.5 0 00.9 2.7h15.2a1.5 1.5 0 00.9-2.7z",
} as const;

const PASSOS = ["Abra o seu perfil e toque em Editar perfil.", "Toque em Links e em Adicionar link externo.", "Cole o endereço e salve."];
const FOTOS = [["#efe6d8", "#d6c4a9"], ["#cfe0f2", "#98b6d8"], ["#ecd2b4", "#c4935d"]];

/** O AppShell cresce com o conteúdo: sem uma altura, o fundo pararia onde o texto acaba. */
function useAlturaDaArea() {
  const raiz = useRef<any>(null);
  const [altura, setAltura] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!WEB || typeof ResizeObserver === "undefined") return undefined;
    let area: HTMLElement | null = raiz.current?.parentElement || null;
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    if (!area || area === document.body) return undefined;
    const medir = () => setAltura(area!.clientHeight || undefined);
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(area);
    return () => olho.disconnect();
  }, []);
  return { raiz, altura };
}

export function TelaLinkDaBio() {
  useCfgBase();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const cid = useAuthStore((s) => s.company?.id);
  const { raiz, altura } = useAlturaDaArea();
  const { settings } = usePdvSettings();
  const moda = useFrenteDeModa();
  // Mesma queryKey do useDigitalChannel: divide o cache com o Canal Digital.
  const q = useQuery<any>({
    queryKey: ["digitalChannel", cid],
    queryFn: () => request<any>(`/companies/${cid}/digital-channel`),
    enabled: !!cid,
    staleTime: 60_000,
  });
  const { endereco, comWhatsapp, pausa } = situacaoDaBio(q.data);
  const ir = (rota: string) => router.push(rota as any);
  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/canal" as any));

  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="link-da-bio" style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingTop: 8, paddingHorizontal: 16, paddingBottom: 32, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 }}>
          <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" testID="bio-voltar"
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center" }}>
            <Traco d={D.volta} tam={18} cor={C.ink2} />
          </Pressable>
          <Text style={tx(16, C.ink, "700")}>Canal Digital</Text>
        </View>
        <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(32), { lineHeight: 35 }]}>
          Usar como link da bio<Text style={ESTILO_PONTO}>.</Text>
        </Text>

        {!q.data ? (
          q.isError ? (
            <Recado celular={celular} titulo="Não deu para abrir os dados da loja agora." botao="Tentar de novo" onPress={() => { void q.refetch(); }} testID="bio-erro" />
          ) : <ListSkeleton rows={3} />
        ) : !endereco ? (
          <Recado celular={celular} titulo="Sua loja online ainda não está publicada." texto="Publique em Meu Site. Depois, o endereço para a bio aparece aqui."
            botao="Abrir Meu Site" onPress={() => ir(ROTA_MEU_SITE)} testID="bio-sem-loja" />
        ) : (
          <>
            <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>Coloque o endereço da sua loja online na bio do Instagram.</Text>
            {pausa ? (
              <AvisoLuz testID="bio-pausada" direita={<LinkDoAviso onPress={() => ir("/checkout")} testID="bio-pausada-abrir">{pausa === "atraso" ? "Pagar a mensalidade" : "Assinar agora"}</LinkDoAviso>}>
                {linhaDaLojaOnline(q.data) || ""}
              </AvisoLuz>
            ) : null}
            {comWhatsapp ? null : (
              <AvisoLuz testID="bio-sem-whatsapp" direita={<LinkDoAviso onPress={() => ir(ROTA_MEU_SITE)} testID="bio-por-whatsapp">Preencher o WhatsApp</LinkDoAviso>}>
                Falta o WhatsApp da loja. Com ele, quem abre vê o botão “Chamar no WhatsApp” no topo.
              </AvisoLuz>
            )}
            <Endereco celular={celular} endereco={endereco} />
            <Cartao nivel="principal" celular={celular} gap={4} entra={0.06}>
              <Text style={estiloMeta(11)}>Para colar no Instagram</Text>
              {PASSOS.map((p, i) => (
                <View key={p} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
                  <View aria-hidden style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: TOM.acao.fundo }}>
                    <Text style={tx(14, TOM.acao.texto, "800")}>{i + 1}</Text>
                  </View>
                  <Text style={tx(14.5, C.ink, "400", { flex: 1, minWidth: 0, lineHeight: 20 })}>{p}</Text>
                </View>
              ))}
            </Cartao>
            <ComoAparece comWhatsapp={comWhatsapp} frase={fraseDaOrdem(settings, moda)} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Recado({ celular, titulo, texto, botao, onPress, testID }: { celular: boolean; titulo: string; texto?: string; botao: string; onPress: () => void; testID: string }) {
  return (
    <Cartao nivel="principal" celular={celular} gap={12} testID={testID} entra={0}>
      <Text style={tx(16, C.ink, "700", { lineHeight: 22 })}>{titulo}</Text>
      {texto ? <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{texto}</Text> : null}
      <BotaoCheio d={D.segue} onPress={onPress} testID={testID + "-botao"}>{botao}</BotaoCheio>
    </Cartao>
  );
}

function Endereco({ celular, endereco }: { celular: boolean; endereco: string }) {
  const campo = useRef<any>(null);
  const [estado, setEstado] = useState<"" | "copiado" | "falhou">("");
  const curto = enderecoCurto(endereco);
  useEffect(() => {
    if (estado !== "copiado") return undefined;
    const id = setTimeout(() => setEstado(""), 3000);
    return () => clearTimeout(id);
  }, [estado]);

  async function copiar() {
    let deu = false;
    if (WEB) deu = await copyToClipboard(endereco);
    else { Clipboard.setString(endereco); deu = true; }
    setEstado(deu ? "copiado" : "falhou");
    // Navegador que não deixa copiar: o endereço já fica marcado.
    if (!deu && WEB && campo.current) try { window.getSelection()?.selectAllChildren(campo.current); } catch { /* segue: dá para marcar com o dedo */ }
  }

  return (
    <Cartao nivel="principal" celular={celular} gap={12} entra={0}>
      <View style={{ minHeight: 48, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: C.fld, borderWidth: 1, borderColor: C.line2, justifyContent: "center" }}>
        <Text ref={campo} selectable testID="bio-endereco" style={[tx(13.5, C.ink, "400", { fontFamily: MONO, lineHeight: 20 }), WEB ? ({ overflowWrap: "anywhere", userSelect: "all" } as any) : null]}>{curto}</Text>
      </View>
      <View>
        <BotaoCheio d={estado === "copiado" ? D.certo : D.copiar} onPress={() => { void copiar(); }} testID="bio-copiar">{estado === "copiado" ? "Copiado" : "Copiar"}</BotaoCheio>
        <View accessibilityLiveRegion="polite">
          {estado === "falhou" ? <Text testID="bio-nao-copiou" style={tx(13.5, C.ink2, "400", { lineHeight: 19, marginTop: 14 })}>Não deu para copiar por aqui. Selecione o endereço acima e copie.</Text> : null}
        </View>
      </View>
      <Pilula onPress={() => { void Linking.openURL(endereco); }} role="button" testID="bio-abrir">Abrir a loja</Pilula>
    </Cartao>
  );
}

function BotaoCheio({ children, d, onPress, testID }: { children: string; d: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 54, paddingLeft: 22, paddingRight: 9, borderRadius: 999, backgroundColor: "#7c3aed" },
        WEB ? ({ backgroundImage: GRAD_BTN, cursor: "pointer", boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)" } as any) : null]}>
      <Text style={tx(16, "#fff", "700")}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

/** O aviso do Vidro: a luz violeta do contorno chama, sem cor de alerta. */
function AvisoLuz({ children, direita, testID }: { children: string; direita: ReactNode; testID: string }) {
  return (
    <View testID={testID} {...marca("luz")} style={[estiloDaLuz, { position: "relative", flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 2, paddingHorizontal: 16, paddingVertical: 10 }]}>
      <Feixe raio={16} />
      <Text style={tx(14, C.ink, "400", { lineHeight: 20, flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, paddingVertical: 4 })}>{children}</Text>
      {direita}
    </View>
  );
}

/** O link do aviso, com 44 de alvo. */
function LinkDoAviso({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={tx(14, C.acc, "700", { lineHeight: 18, textDecorationLine: "underline" })}>{children}</Text>
    </Pressable>
  );
}

/** A amostra do topo da loja. É desenho: nada aqui se toca. */
function ComoAparece({ comWhatsapp, frase }: { comWhatsapp: boolean; frase: string | null }) {
  return (
    <View style={[superficie("dry", 20), { padding: 14, gap: 10 }, animaRise(0.12)]}>
      <Text style={estiloMeta(11)}>Como aparece para quem abre</Text>
      {comWhatsapp ? (
        <View testID="bio-amostra-whatsapp" style={{ minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Traco d={D.balao} tam={16} cor={C.ink} />
          <Text style={tx(13.5, C.ink, "600")}>Chamar no WhatsApp</Text>
        </View>
      ) : null}
      <View aria-hidden style={{ flexDirection: "row", gap: 8 }}>
        {FOTOS.map(([a, b]) => (
          <View key={a} style={[{ flex: 1, height: 74, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: b }, WEB ? ({ backgroundImage: `linear-gradient(160deg,${a},${b})` } as any) : null]}>
            <Traco d={D.cabide} tam={20} cor="rgba(58,42,34,.6)" traco={1.6} />
          </View>
        ))}
      </View>
      {frase ? <Text testID="bio-ordem" style={tx(12.5, C.ink3, "400", { lineHeight: 18 })}>{frase}</Text> : null}
    </View>
  );
}
