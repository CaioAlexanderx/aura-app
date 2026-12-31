// ============================================================
// AURA. — Avisar clientes: o que está acabando e o que voltou (30/12/2026)
// Mockup aprovado: F4-Grade-no-fim.
//
// A lista é a sugestão do dia, montada no servidor (só peça que se vende). A
// arte sai com a loja do produto. Quem posta é a pessoa.
// ============================================================
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Image, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { C, ESTILO_PONTO, WEB, animaRise, estiloMeta, estiloTitulo, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Cartao, Selo, Traco } from "@/components/painel-vidro/pecas";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { useAuthStore } from "@/stores/auth";
import { CHAVE_DAS_SUGESTOES, useSugestoesDeArte } from "@/hooks/useArtes";
import { artesApi, type SugestaoDeArte } from "@/services/artesApi";
import { enderecoDaFoto } from "@/utils/arte/imagens";
import { guardarPreferencias, lerPreferencias } from "@/utils/arte/preferencias";
import { tituloDasSugestoes } from "@/utils/arte/sugestoes";
import { FolhaDaArte } from "./FolhaDaArte";
import { MiniArte } from "./MiniArte";
import { BotaoRedondo, Chave, D, Fileira, Link } from "./pecas";

/**
 * O AppShell põe a tela dentro de uma área que rola e cresce com o conteúdo:
 * sem uma altura, o fundo pararia onde o texto acaba. Aqui a tela mede a área.
 */
export function useAlturaDaArea() {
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

export function TelaAvisarClientes() {
  useCfgBase();
  const router = useRouter();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const { data, isLoading, isError, refetch, loja, todas } = useSugestoesDeArte();
  const [aberta, setAberta] = useState<SugestaoDeArte | null>(null);
  const [mudando, setMudando] = useState(false);
  const { availableCompanies } = useAuthStore();
  // Em "Todas as lojas" as chaves valem para todas: ligada se alguma estiver.
  const lojas = todas ? (availableCompanies || []).map((l) => String(l.id)) : [loja];
  const [, reler] = useState(0);
  const aoGuardar = lojas.some((l) => lerPreferencias(l).aoGuardar);
  const moda = useFrenteDeModa();
  const T = moda ? TEXTOS_DA_MODA : TEXTOS_DAS_OUTRAS;

  const itens = data?.itens || [];
  const grade = itens.filter((i) => i.motivo === "grade");
  const voltou = itens.filter((i) => i.motivo === "voltou");
  const minis = [grade[0], voltou[0], ...grade.slice(1), ...voltou.slice(1)].filter(Boolean).slice(0, 2);

  async function querer(ativo: boolean) {
    if (mudando) return;
    setMudando(true);
    try {
      await artesApi.querSugestoes(loja, ativo, todas);
      await qc.invalidateQueries({ queryKey: [CHAVE_DAS_SUGESTOES] });
    } catch (e: any) {
      toast.error(e?.message || "Não deu para guardar. Tente de novo.");
    } finally {
      setMudando(false);
    }
  }
  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/" as any));

  const { raiz, altura } = useAlturaDaArea();
  const falhou = !data && (isError || !isLoading);
  const titulo = falhou ? "Não deu para abrir as sugestões. Tente de novo" : !data ? ""
    : !data.ativo ? "As sugestões estão desligadas"
      : itens.length ? tituloDasSugestoes(itens, moda) : T.nada;
  const linha = (i: SugestaoDeArte) => <LinhaDaPeca key={i.chave} item={i} comLoja={todas} onAbrir={() => setAberta(i)} />;

  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="avisar-clientes" style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingTop: 8, paddingHorizontal: 16, paddingBottom: 32, gap: 14 }}>
        <Fileira style={{ gap: 10, minHeight: 52 }}>
          <BotaoRedondo d={D.volta} rotulo="Voltar" onPress={voltar} testID="avisar-voltar" />
          <Text style={tx(16, C.ink, "700")}>Avisar clientes</Text>
        </Fileira>
        {titulo ? (
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(28), { lineHeight: 31 }]}>
            {titulo}<Text style={ESTILO_PONTO}>.</Text>
          </Text>
        ) : null}
        {falhou ? <Link onPress={() => { void refetch(); }} testID="avisar-de-novo">Tentar de novo</Link> : null}
        {data?.ativo && !itens.length ? (
          <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{T.quando}</Text>
        ) : null}

        {grade.length ? <Cartao nivel="principal" celular={celular} gap={0} entra={0}>{grade.map(linha)}</Cartao> : null}
        {voltou.length ? (
          <Cartao nivel="principal" celular={celular} gap={0} entra={0.06}>
            <Text style={[estiloMeta(12), { marginBottom: 4 }]}>Voltou</Text>
            {voltou.map(linha)}
          </Cartao>
        ) : null}
        {minis.length ? (
          <View style={[{ flexDirection: "row", gap: 12 }, animaRise(0.12)]}>
            {minis.map((i) => <MiniArte key={i.chave} item={i} onPress={() => setAberta(i)} />)}
          </View>
        ) : null}

        {data ? (
          <View style={{ marginTop: 4 }}>
            {itens.length ? <Text style={tx(13, C.ink3, "400", { lineHeight: 19 })}>No máximo uma sugestão por dia. Quem posta é você.</Text> : null}
            <LinhaDaChave texto={T.oferecer}>
              <Chave ligada={aoGuardar} rotulo={T.oferecer} testID="avisar-ao-guardar"
                onMudar={(v) => { lojas.forEach((l) => guardarPreferencias(l, { aoGuardar: v })); reler((n) => n + 1); }} />
            </LinhaDaChave>
            <LinhaDaChave texto={T.sugerir} risco>
              <Chave ligada={data.ativo} rotulo={T.sugerir} desligada={mudando || !data.pode_mudar} testID="avisar-ligar" onMudar={(v) => { void querer(v); }} />
            </LinhaDaChave>
          </View>
        ) : null}
      </ScrollView>
      {aberta ? (
        <FolhaDaArte visivel aoFechar={() => setAberta(null)} loja={aberta.loja.company_id} titulo={aberta.marca} apoio="A arte para postar já está pronta."
          arte={{ tipo: "produto", nome: aberta.nome, foto: aberta.imagem, tamanhos: aberta.tamanhos, preco: aberta.preco, precoDe: aberta.preco_de, selo: aberta.selo, produtoId: aberta.product_id }} />
      ) : null}
    </View>
  );
}

// Fora da frente de moda, "produto" no lugar de "peça".
const TEXTOS_DA_MODA = {
  nada: "Nenhuma peça para avisar hoje",
  quando: "Quando um tamanho acabar ou voltar, a peça aparece aqui no dia seguinte.",
  oferecer: "Oferecer a arte depois de guardar uma peça",
  sugerir: "Sugerir peças nos últimos tamanhos ou que voltaram",
};
const TEXTOS_DAS_OUTRAS: typeof TEXTOS_DA_MODA = {
  nada: "Nenhum produto para avisar hoje",
  quando: "Quando um tamanho acabar ou voltar, o produto aparece aqui no dia seguinte.",
  oferecer: "Oferecer a arte depois de guardar um produto",
  sugerir: "Sugerir produtos nos últimos tamanhos ou que voltaram",
};

function LinhaDaChave({ texto, risco, children }: { texto: string; risco?: boolean; children: ReactNode }) {
  return (
    <Fileira style={{ minHeight: 52, justifyContent: "space-between", borderTopWidth: risco ? 1 : 0, borderTopColor: C.line }}>
      <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 0, lineHeight: 19 })}>{texto}</Text>
      {children}
    </Fileira>
  );
}

function LinhaDaPeca({ item, comLoja, onAbrir }: { item: SugestaoDeArte; comLoja: boolean; onAbrir: () => void }) {
  const [quebrou, setQuebrou] = useState(false);
  const foto = quebrou ? null : enderecoDaFoto(item.imagem);
  return (
    <Fileira style={{ minHeight: 68, paddingVertical: 8 }}>
      <View style={[{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", flexShrink: 0, alignItems: "center", justifyContent: "center" }, WEB ? ({ backgroundImage: "linear-gradient(160deg,#efe6d8,#d6c4a9)" } as any) : { backgroundColor: "#d6c4a9" }]}>
        {foto ? <Image source={{ uri: foto }} accessibilityLabel="" resizeMode="cover" onError={() => setQuebrou(true)} style={{ width: 52, height: 52 }} />
          : <Traco d={D.cabide} tam={22} cor="rgba(58,42,34,.6)" traco={1.6} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={tx(14.5, C.ink, "700", { lineHeight: 19 })} numberOfLines={2}>{item.nome}</Text>
        {comLoja ? <Text style={tx(12.5, C.ink3, "400")} numberOfLines={1}>{item.loja.nome}</Text> : null}
        <Selo tom={item.motivo === "voltou" ? "bom" : "atenc"}>{item.marca}</Selo>
      </View>
      <Pilula peq={false} onPress={onAbrir} label={`Fazer a arte: ${item.nome}`} testID={`fazer-arte-${item.product_id}`}>Fazer a arte</Pilula>
    </Fileira>
  );
}
