// ============================================================
// AURA. — A arte pronta, com Postar, Baixar e a legenda (30/12/2026)
// Mockup aprovado: F4-Chegou-novidade.
//
// Folha de baixo no celular, diálogo no computador. Serve às três artes:
//   <FolhaDaArte visivel aoFechar={...} loja={idDaLoja} titulo="Peça guardada"
//     apoio="A arte para postar já está pronta." arte={{ tipo: "produto", ... }} />
// Quem chama não monta a loja: a folha busca nome, logotipo, cor e endereço.
// Quem posta é a pessoa: a Aura nunca publica sozinha.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { ResponsiveSheet, SHEET_NARROW_BP } from "@/components/ResponsiveSheet";
import { toast } from "@/components/Toast";
import { C, ESCURO, WEB, estiloMeta, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { useLojaDaArte } from "@/hooks/useArtes";
import { useLinkDeReservaAbre } from "@/hooks/useReservas";
import { useAuthStore } from "@/stores/auth";
import { copyText, copyToClipboard } from "@/utils/clipboard";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { legendaDaPeca, linkDaReserva } from "@/utils/arte/legenda";
import { baixarArte, postarArte } from "@/utils/arte/postar";
import { guardarPreferencias, lerPreferencias, podeTrocarQuemAssina, quemAssina, type PreferenciasDaArte } from "@/utils/arte/preferencias";
import type { Arte, ArteDeFrase, ArteDeLista, ArteDeProduto, FormatoDaArte } from "@/utils/arte/tipos";
import { BotaoCheio, BotaoRedondo, Chave, D, Fileira, Link } from "./pecas";
import { MiniDaArte } from "./MiniArte";
import { useArte } from "./useArte";

export type ArteSemLoja = Omit<ArteDeProduto, "loja"> | Omit<ArteDeLista, "loja"> | Omit<ArteDeFrase, "loja">;

type Props = {
  visivel: boolean;
  aoFechar: () => void;
  /** A loja do produto: é ela que assina. */
  loja: string;
  arte: ArteSemLoja;
  titulo: string;
  apoio?: string;
  /** Legenda pronta. Sem ela, a da peça; frase e lista ficam sem "Copiar a legenda". */
  legenda?: string;
  /** Outras artes que a pessoa pode pôr no lugar da que abriu, em miniatura. */
  outras?: ArteSemLoja[];
  tituloDasOutras?: string;
  /** Uma linha acima de "Postar". */
  nota?: string;
  /** Chamado quando a pessoa compartilhou ou baixou. */
  aoPostar?: () => void;
};

const FORMATOS: { id: FormatoDaArte; nome: string }[] = [{ id: "stories", nome: "Stories" }, { id: "quadrada", nome: "Quadrada" }];

export function FolhaDaArte(p: Props) {
  return (
    <ResponsiveSheet visible={p.visivel} onClose={p.aoFechar} maxWidth={460}
      sheetStyle={{ backgroundColor: ESCURO ? "#120c2b" : "#ffffff", borderColor: C.gb, borderTopLeftRadius: 24, borderTopRightRadius: 24 }} dataSet={{ cfgRoot: "1" }}>
      {p.visivel ? <Miolo {...p} /> : null}
    </ResponsiveSheet>
  );
}

function Miolo({ aoFechar, loja: lojaDoProduto, arte: principal, titulo, apoio, legenda, outras, tituloDasOutras, nota, aoPostar }: Props) {
  useCfgBase();
  const celular = useWindowDimensions().width < SHEET_NARROW_BP;
  const { availableCompanies } = useAuthStore();
  const [qual, setQual] = useState(0);
  const artes = [principal, ...(outras || [])];
  const arte = artes[qual] || principal;
  const [lojaEscolhida, setLojaId] = useState(lojaDoProduto);
  const trocavel = podeTrocarQuemAssina(arte);
  const lojaId = trocavel ? lojaEscolhida : lojaDoProduto;
  const { loja, pronta: lojaPronta } = useLojaDaArte(lojaId);
  const [prefs, setPrefs] = useState<PreferenciasDaArte>(() => lerPreferencias(lojaDoProduto));
  const [trocando, setTrocando] = useState(false);
  const [postando, setPostando] = useState(false);
  useEffect(() => { setPrefs(lerPreferencias(lojaId)); }, [lojaId]);

  const ehPeca = arte.tipo === "produto";
  const temPreco = arte.tipo === "produto" && arte.preco != null && arte.preco > 0;
  const completa = useMemo<Arte | null>(() => {
    if (!loja || !lojaPronta) return null;
    const assina = quemAssina(arte, loja, prefs);
    if (arte.tipo !== "produto") return { ...arte, loja: assina } as Arte;
    return { ...arte, loja: assina, ...(prefs.preco ? {} : { preco: null, precoDe: null }) };
  }, [arte, JSON.stringify(loja), lojaPronta, prefs]); // eslint-disable-line react-hooks/exhaustive-deps
  const { pronta, url, falhou, denovo } = useArte(completa, prefs.formato);

  const mudar = (m: Partial<PreferenciasDaArte>) => setPrefs(guardarPreferencias(lojaId, m));
  // Quero essa: o link é da loja do produto. Assinada por outra loja, a legenda fica como era.
  const produtoId = arte.tipo === "produto" && lojaId === lojaDoProduto && loja?.link ? arte.produtoId : undefined;
  // Sem resposta ainda, com erro ou link que não abre: o endereço da loja, como sempre foi.
  const abre = useLinkDeReservaAbre(lojaDoProduto, produtoId);
  const reserva = produtoId && loja?.link && abre ? linkDaReserva(loja.link, produtoId) : null;
  const textoDaLegenda = legenda || (completa && completa.tipo === "produto" ? legendaDaPeca(completa, reserva) : "");
  const nomeDaArte = arte.tipo === "produto" ? arte.nome : arte.tipo === "frase" ? arte.frase : arte.titulo;
  const nomeNaArte = loja ? quemAssina(arte, loja, prefs).nome : "";
  const lojas = availableCompanies || [];

  async function postar() {
    if (!pronta || postando) return;
    setPostando(true);
    // Primeiro a cópia, ainda dentro do toque: depois que o compartilhar abre, o
    // aparelho recusa. Recusou, segue calado: "Copiar a legenda" continua ali.
    if (textoDaLegenda) copyToClipboard(textoDaLegenda).then((ok) => { if (ok) toast.success("Legenda copiada"); }, () => {});
    try {
      const r = await postarArte(pronta);
      if (r === "baixou") toast.success("Imagem baixada");
      if (r !== "desistiu") aoPostar?.();
    } finally {
      setPostando(false);
    }
  }
  function baixar() {
    if (!pronta) return;
    baixarArte(pronta);
    toast.success("Imagem baixada");
    aoPostar?.();
  }

  const stories = prefs.formato === "stories";
  return (
    <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: celular ? 10 : 18, paddingHorizontal: 18, paddingBottom: 18, gap: 10 }}
      testID="folha-da-arte" {...(WEB ? ({ role: "dialog", "aria-label": "A arte está pronta" } as any) : null)}>
      <Fileira>
        <IconeNoTom d={D.certo} tom="bom" lado={40} raio={14} tam={18} traco={2.6} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 })}>{titulo}</Text>
          {apoio ? <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{apoio}</Text> : null}
        </View>
        <BotaoRedondo d={D.fechar} rotulo="Fechar" onPress={aoFechar} testID="arte-fechar" />
      </Fileira>

      <View style={{ flexDirection: "row", gap: 14, alignItems: "center", marginTop: 4 }}>
        <View style={[{ width: stories ? 108 : 140, height: stories ? 192 : 140, borderRadius: 12, overflow: "hidden", flexShrink: 0, backgroundColor: C.line }, WEB ? ({ boxShadow: "0 8px 22px rgba(0,0,0,.3)" } as any) : null]}>
          {url && !falhou ? (
            <Image source={{ uri: url }} accessibilityLabel={`Arte pronta: ${nomeDaArte}`} resizeMode="contain" testID="arte-previa"
              style={{ width: "100%", height: "100%", opacity: pronta ? 1 : 0.55 }} />
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <Text style={tx(16, C.ink, "800", { lineHeight: 21 })} numberOfLines={3}>{nomeDaArte}</Text>
          {arte.tipo === "produto" && arte.tamanhos?.length ? (
            <Text style={tx(13.5, C.ink2, "400", { letterSpacing: 1.08, lineHeight: 19 })}>{arte.tamanhos.join(" · ")}</Text>
          ) : null}
          <View accessibilityLabel="Formato" {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {FORMATOS.map((f) => (
              <Pilula key={f.id} on={prefs.formato === f.id} onPress={() => mudar({ formato: f.id })} testID={`arte-formato-${f.id}`}
                extra={WEB ? { "aria-pressed": prefs.formato === f.id } : undefined}>{f.nome}</Pilula>
            ))}
          </View>
        </View>
      </View>

      {falhou || pronta?.fotoFalhou ? (
        <Fileira style={{ justifyContent: "space-between", flexWrap: "wrap", columnGap: 12, rowGap: 0 }}>
          <Text testID="arte-aviso" accessibilityLiveRegion="polite" style={tx(13.5, C.ink2, "400", { lineHeight: 19, flexShrink: 1 })}>
            {falhou ? "Não deu para montar a arte. Tente de novo." : "A foto não abriu. A arte saiu só com o texto."}
          </Text>
          <Link peq onPress={denovo} testID="arte-de-novo">Tentar de novo</Link>
        </Fileira>
      ) : null}

      {artes.length > 1 ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Text style={estiloMeta(12)}>{tituloDasOutras}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {artes.map((a, i) => (i === qual ? null : (
              <MiniDaArte key={i} loja={lojaId} arte={a} onPress={() => setQual(i)} testID={`arte-outra-${i}`} estilo={{ flexBasis: 90, maxWidth: 120, borderRadius: 12 }} />
            )))}
          </View>
        </View>
      ) : null}

      <View>
        {ehPeca && temPreco ? (
          <Fileira style={{ minHeight: 48, justifyContent: "space-between" }}>
            <Text style={tx(14.5, C.ink, "600")}>Mostrar preço</Text>
            <Chave ligada={prefs.preco} onMudar={(v) => mudar({ preco: v })} rotulo="Mostrar preço" testID="arte-preco" />
          </Fileira>
        ) : null}
        <Fileira style={{ minHeight: 48, justifyContent: "space-between", borderTopWidth: ehPeca && temPreco ? 1 : 0, borderTopColor: C.line }}>
          <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 0, lineHeight: 19 })}>Assina como <Text style={{ color: C.ink, fontWeight: "700" }}>{nomeNaArte}</Text></Text>
          {trocavel ? <Link peq rotulo={trocando ? "Fechar a troca de nome" : "Trocar quem assina"} onPress={() => setTrocando((v) => !v)} testID="arte-trocar">{trocando ? "pronto" : "trocar"}</Link> : null}
        </Fileira>
        {trocavel && trocando ? (
          <View style={{ gap: 10, paddingBottom: 6 }}>
            {lojas.length > 1 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {lojas.map((l) => (
                  <Pilula key={l.id} on={String(l.id) === lojaId} onPress={() => setLojaId(String(l.id))} testID={`arte-loja-${l.id}`}
                    extra={WEB ? { "aria-pressed": String(l.id) === lojaId } : undefined}>{nomeDaLojaDe(l)}</Pilula>
                ))}
              </View>
            ) : null}
            <Campo rotulo="Nome na arte" valor={prefs.assina} vazio={loja?.nome || ""} onMudar={(v) => mudar({ assina: v })} testID="arte-assina" />
            <Campo rotulo="Endereço ou WhatsApp" valor={prefs.contato ?? loja?.contato ?? ""} vazio="Se ficar vazio, não aparece na arte." onMudar={(v) => mudar({ contato: v })} testID="arte-contato" />
          </View>
        ) : null}
      </View>

      {nota ? <Text style={tx(13, C.ink3, "400", { lineHeight: 18, textAlign: "center" })}>{nota}</Text> : null}
      <BotaoCheio d={D.postar} onPress={postar} desligado={!pronta || postando} testID="arte-postar">Postar</BotaoCheio>
      <Fileira style={{ justifyContent: "center", flexWrap: "wrap", columnGap: 22, rowGap: 0 }}>
        <Link d={D.baixar} onPress={baixar} desligado={!pronta} testID="arte-baixar">Baixar a imagem</Link>
        {textoDaLegenda ? <Link d={D.copiar} onPress={() => copyText(textoDaLegenda, "Legenda copiada")} testID="arte-legenda">Copiar a legenda</Link> : null}
      </Fileira>
    </ScrollView>
  );
}

function Campo({ rotulo, valor, vazio, onMudar, testID }: { rotulo: string; valor: string; vazio: string; onMudar: (v: string) => void; testID: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={tx(12.5, C.ink2, "600")}>{rotulo}</Text>
      <TextInput value={valor} onChangeText={onMudar} placeholder={vazio} placeholderTextColor={C.ink3} accessibilityLabel={rotulo} maxLength={60} testID={testID}
        style={[tx(16, C.ink, "600"), { minHeight: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: ESCURO ? "rgba(0,0,0,.28)" : "#ffffff" }]} />
    </View>
  );
}
