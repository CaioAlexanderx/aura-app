// ============================================================
// AURA. — Quem tem fiado vencendo no dia (30/12/2026). Mockup aprovado:
// F5-Amanha-vencem.
//
// Abre pelo "Precisa de você" do Painel, já no dia certo. A mensagem é da
// pessoa escolhida e dá para editar; "Lembrar" abre o WhatsApp da loja com ela.
// A Aura não envia nada.
// ============================================================
import { useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueries } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { request } from "@/services/api";
import { creditApi, type FiadoDoDia } from "@/services/creditApi";
import { useAbrirNaLoja } from "@/hooks/useAbrirNaLoja";
import { chaveDosModelos } from "@/hooks/useModelosDeMensagem";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { useAuthStore } from "@/stores/auth";
import { C, SANS, WEB, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { CabecaDoCartao, Cartao, IconeNoTom, Selo, Traco } from "@/components/painel-vidro/pecas";
import { TOM, segundoNivel } from "@/components/painel-vidro/tons";
import { DIAS_CURTOS, NOMES_DOS_MESES, diaDaSemana, plural, reais } from "@/components/calendario-financeiro/regras";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { chavePixDoQr } from "@/utils/crediarioCarne";
import { chavePixDaMensagem } from "@/utils/crediarioMensagem";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { openWhatsApp } from "@/utils/whatsapp";
import { D, LinkDeFiado, TelaDeFiado } from "./pecas";
import { SELO_DO_DIA, mensagemDoLembrete, modeloDaLoja, quando, tituloDoDia } from "./regras";
import { useVencem } from "./useVencem";

const chaveDe = (f: FiadoDoDia) => f.company_id + ":" + f.customer_id;

/** "Ter, 9 de fev". */
const diaCurto = (iso: string) => DIAS_CURTOS[diaDaSemana(iso)] + ", " + Number(iso.slice(8, 10)) + " de " + NOMES_DOS_MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3);

/** O modelo que cada loja salvou e a chave Pix dela (só se o modelo pede). */
function useMensagens(lojas: string[], q: ReturnType<typeof quando> | null) {
  const modelos = useQueries({
    queries: lojas.map((id) => ({ queryKey: chaveDosModelos(id), queryFn: () => creditApi.listMessageTemplates(id), staleTime: 60_000, retry: 1 })),
  });
  const deCada = lojas.map((_, i) => (q ? modeloDaLoja(modelos[i].data?.templates, q) : null));
  const pedePix = (i: number) => !!deCada[i]?.body.includes("{pix}");
  const canais = useQueries({
    queries: lojas.map((id, i) => ({ queryKey: ["digitalChannel", id], queryFn: () => request<any>(`/companies/${id}/digital-channel`), staleTime: 60_000, retry: 1, enabled: pedePix(i) })),
  });
  const reguas = useQueries({
    queries: lojas.map((id, i) => ({ queryKey: ["credit-rules", id], queryFn: () => creditApi.getCollectionRules(id), staleTime: 5 * 60_000, retry: 1, enabled: pedePix(i) })),
  });
  return (loja: string) => {
    const i = lojas.indexOf(loja);
    return {
      modelo: deCada[i] || null,
      pix: pedePix(i) ? chavePixDaMensagem(chavePixDoQr(canais[i]), (reguas[i].data as any)?.pix_key) : null,
      // Enquanto o modelo da loja não chega, não dá para saber qual texto vale.
      pronta: !modelos[i]?.isPending && (!pedePix(i) || (!canais[i].isPending && !reguas[i].isPending)),
    };
  };
}

export function VencemNoDia({ dia, loja }: { dia: string; loja: string | null }) {
  const router = useRouter();
  const { m } = useValoresOcultos();
  const { abrir: abrirNaLoja } = useAbrirNaLoja();
  const empresa = useAuthStore((s) => s.company);
  const { data, isError, refetch, todas } = useVencem({ dia, ligado: true });
  const [escolha, setEscolha] = useState<string | null>(null);
  const [editadas, setEditadas] = useState<Record<string, string>>({});

  const lista = (data?.clientes || []).filter((f) => !todas || !loja || f.company_id === loja);
  const lojas = lista.map((f) => f.company_id).filter((id, i, a) => a.indexOf(id) === i);
  const q = data ? quando(data.dia, data.hoje) : null;
  const daLoja = useMensagens(lojas, q);
  const texto = (f: FiadoDoDia) => {
    const { modelo, pix } = daLoja(f.company_id);
    return editadas[chaveDe(f)] ?? mensagemDoLembrete(f, data!.hoje, modelo, pix);
  };
  const atual = lista.find((f) => chaveDe(f) === escolha) || lista[0] || null;

  // Sem esperar nada: o navegador só abre a janela no mesmo instante do toque.
  function lembrar(f: FiadoDoDia) {
    setEscolha(chaveDe(f));
    const msg = texto(f).trim();
    if (!msg) { toast.error("A mensagem está vazia. Escreva algo antes de abrir o WhatsApp."); return; }
    if (openWhatsApp(f.telefone, msg)) return;
    const url = "https://wa.me/?text=" + encodeURIComponent(msg);
    if (WEB) window.open(url, "_blank", "noopener"); else Linking.openURL(url).catch(() => {});
    toast.info("Sem telefone no cadastro. Escolha a conversa no WhatsApp.");
  }

  function conferir(f: FiadoDoDia) {
    const rota = "/crediario?cliente=" + encodeURIComponent(f.customer_id);
    if (todas || f.company_id !== empresa?.id) void abrirNaLoja(f.company_id, rota, rota);
    else router.push(rota as any);
  }

  const nomeDaLoja = todas ? (loja && lista[0]?.loja) || (lojas.length === 1 ? lista[0]?.loja : plural(lojas.length, "loja", "lojas")) : nomeDaLojaDe(empresa);
  const topo = data ? <Text numberOfLines={1} testID="vencem-meta" style={estiloMeta(11)}>{diaCurto(data.hoje) + (nomeDaLoja && (!todas || lista.length) ? " · " + nomeDaLoja : "")}</Text> : null;

  return (
    <TelaDeFiado testID="vencem-no-dia" gap={14} topo={topo}>
      {(celular) => !data ? (
        isError ? (
          <Cartao nivel="principal" celular={celular} gap={4}>
            <Text style={tx(15, C.ink, "700", { lineHeight: 21 })}>Não deu para buscar os vencimentos agora.</Text>
            <LinkDeFiado testID="vencem-de-novo" onPress={() => { void refetch(); }}>Tentar de novo</LinkDeFiado>
          </Cartao>
        ) : null
      ) : (
        <>
          <Cartao nivel="principal" celular={celular} gap={6} entra={0}>
            <CabecaDoCartao celular={celular} mb={4}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <IconeNoTom d={D.agenda} tom="atenc" lado={32} raio={11} tam={16} />
                <Text style={tx(15, C.ink, "800", { flex: 1, minWidth: 0 })}>Fiado</Text>
                {lista.length ? <Selo tom={q === "passou" ? "ruim" : "atenc"} style={{ alignSelf: "center" }}>{SELO_DO_DIA[q!]}</Selo> : null}
              </View>
            </CabecaDoCartao>
            <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} testID="vencem-titulo"
              style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 })}>{tituloDoDia(lista.length, data.dia, data.hoje)}</Text>
            {lista.length ? <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>Mande o lembrete pelo seu WhatsApp.</Text>
              : <LinkDeFiado testID="vencem-ir-crediario" onPress={() => router.push("/crediario" as any)}>Ver o Crediário</LinkDeFiado>}
            {lista.map((f, i) => (
              <View key={chaveDe(f)} testID={"vencem-" + f.customer_id}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Pressable onPress={() => setEscolha(chaveDe(f))} accessibilityRole="button" accessibilityLabel={"Ver a mensagem de " + f.nome} testID={"vencem-ver-" + f.customer_id}
                    style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={[{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: TOM.acao.fundo, borderWidth: 1, borderColor: atual === f && lista.length > 1 ? C.selb : "transparent" }]}>
                      <Text style={tx(15, TOM.acao.texto, "800")}>{(Array.from(f.nome.trim())[0] || "?").toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <Text style={tx(14.5, C.ink, "700", { lineHeight: 19 })} numberOfLines={2}>{f.nome}</Text>
                      <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>
                        {m(reais(f.valor)) + " · dia " + Number(f.vencimento.slice(8, 10)) + (f.parcelas > 1 ? " · " + f.parcelas + "\u00a0parcelas" : "") + (todas && !loja && f.loja ? " · " + f.loja : "")}
                      </Text>
                    </View>
                  </Pressable>
                  {f.confira ? (
                    <Pressable onPress={() => conferir(f)} accessibilityRole="button" accessibilityLabel={"Conferir " + f.nome + " no Crediário"} testID={"vencem-confira-" + f.customer_id}
                      style={{ marginLeft: 52, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
                      <Selo tom="atenc" peq>confira no Crediário</Selo>
                    </Pressable>
                  ) : null}
                </View>
                <Pilula onPress={() => lembrar(f)} disabled={!daLoja(f.company_id).pronta} label={"Lembrar " + f.nome} testID={"vencem-lembrar-" + f.customer_id}>
                  <Traco d={D.conversa} tam={16} cor={C.ink} />
                  <Text style={tx(13.5, C.ink, "600")}>Lembrar</Text>
                </Pilula>
              </View>
            ))}
          </Cartao>

          {atual && daLoja(atual.company_id).pronta ? (
            <Cartao nivel="principal" celular={celular} gap={10} entra={0.06}>
              <Text style={estiloMeta(11)}>Mensagem pronta, dá para editar</Text>
              <TextInput testID="vencem-mensagem" accessibilityLabel={"Mensagem para " + atual.nome} multiline value={texto(atual)}
                onChangeText={(t) => setEditadas((e) => ({ ...e, [chaveDe(atual)]: t }))}
                style={[segundoNivel(18), {
                  borderTopLeftRadius: 6, paddingVertical: 12, paddingHorizontal: 14, fontFamily: SANS, fontSize: 14.5, lineHeight: 21, color: C.ink, minHeight: 88,
                }, WEB ? ({ fieldSizing: "content", resize: "none" } as any) : null]} />
            </Cartao>
          ) : null}
        </>
      )}
    </TelaDeFiado>
  );
}
