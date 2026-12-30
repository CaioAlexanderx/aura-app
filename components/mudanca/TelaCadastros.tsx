// ============================================================
// AURA. — Produtos ou clientes da mudança: olhar, corrigir e trazer (30/12/2026)
//
// Fora do mockup: ele só tem o botão "Ver os produtos". A lista vem de 50 em 50
// (o arquivo pode ter milhares) e nada entra antes de tocar em "Trazer".
// ============================================================
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { reais } from "@/components/calendario-financeiro/regras";
import { BotaoCheio, Marca, PilulaComIcone, Risco, TelaComVolta, cartaoDeVidro, useTela } from "@/components/manda-foto/pecas";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { toast } from "@/components/Toast";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { mudancaApi, type ItemCadastro, type Mudanca, type Pagina, type RespostaDoItem, type TipoDeCadastro, type VerDaLista } from "@/services/mudancaApi";
import { PALAVRA, ROTA_MUDANCA, TEXTOS_MUDANCA as T, apoioDoItem, cadastros, caminhoDaRecusa, faltaDoItem, lerErro, milhar, naLoja, prontosPara, quantos, type ErroDaMudanca } from "@/utils/mudanca";
import { FolhaCadastro } from "./FolhaCadastro";
import { Aviso, CAIXA, Espera, PESSOAS, Parou, numeros } from "./pecas";
import { useDepoisDeMudar } from "./useMudanca";

/** O servidor traz até 6.000 linhas por vez. */
const VEZES_NO_MAXIMO = 30;

export function TelaCadastros({ companyId, mudanca, tipo }: { companyId: string; mudanca: Mudanca; tipo: TipoDeCadastro }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { celular } = useTela();
  const { semCusto } = useEstoqueConsulta();
  const visiveis = useVisibleModules();
  const mudou = useDepoisDeMudar(companyId);
  const c = cadastros(mudanca, tipo)!;
  const p = PALAVRA[tipo];
  const lote = mudanca.id;
  const [ver, setVer] = useState<VerDaLista>(c.faltam ? "faltam" : naLoja(c) ? "conferidos" : "pulados");
  const [aberto, setAberto] = useState<ItemCadastro | null>(null);
  const [trazendo, setTrazendo] = useState(false);
  const [erro, setErro] = useState<ErroDaMudanca | null>(null);
  const trava = useRef(false);

  const raiz = ["mudanca-itens", companyId, lote, tipo];
  const lista = useInfiniteQuery({
    queryKey: [...raiz, ver],
    queryFn: ({ pageParam }) => mudancaApi.itens(companyId, lote, tipo, { ver, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (u: Pagina<ItemCadastro>) => u.proximo_cursor,
    retry: false, staleTime: 0, refetchOnWindowFocus: false,
  });
  const itens = lista.data?.pages.flatMap((x) => x.itens) || [];

  /** Depois de corrigir: a linha troca de cara, ou sai da lista em que não cabe mais. */
  function guardar(r: RespostaDoItem<ItemCadastro>, fica: boolean) {
    qc.setQueryData<InfiniteData<Pagina<ItemCadastro>>>([...raiz, ver], (d) => d && ({
      ...d, pages: d.pages.map((x) => ({ ...x, itens: fica ? x.itens.map((i) => (i.id === r.item.id ? r.item : i)) : x.itens.filter((i) => i.id !== r.item.id) })),
    }));
    qc.removeQueries({ queryKey: raiz, type: "inactive" });
    setAberto(null);
    setErro(null);
    mudou();
  }
  const naFolha = async (acao: () => Promise<RespostaDoItem<ItemCadastro>>, fica: boolean): Promise<string | null> => {
    try { guardar(await acao(), fica); return null; } catch (x) {
      const e = lerErro(x);
      if (e.code !== "JA_ENTROU" && !e.fim) return e.texto;
      // Entrou por outro aparelho, ou a mudança acabou: a lista de agora já é outra.
      setAberto(null);
      setErro(e);
      mudou();
      lista.refetch();
      return null;
    }
  };

  async function trazer() {
    if (trava.current) return;
    trava.current = true;
    setTrazendo(true);
    setErro(null);
    let feitos = 0;
    try {
      let restava = Infinity;
      for (let i = 0; i < VEZES_NO_MAXIMO; i++) {
        const r = await mudancaApi.trazer(companyId, lote, tipo);
        feitos += tipo === "produto" ? r.produtos_criados : r.clientes_criados;
        const agora = cadastros(r.mudanca, tipo);
        mudou(r.mudanca);
        // Só o que tem erro fica; sem andar, para.
        const resta = agora ? agora.faltam - agora.incompletos - agora.com_erro : 0;
        if (resta <= 0 || resta >= restava) {
          toast.success(feitos ? quantos(feitos, p.um + " na loja.", p.varios + " na loja.") : "Já estava tudo na loja.");
          if (agora && !agora.faltam) setVer("conferidos");
          break;
        }
        restava = resta;
      }
    } catch (e) {
      setErro(lerErro(e, T.semRedeAoTrazer));
      mudou();
    }
    qc.invalidateQueries({ queryKey: raiz });
    trava.current = false;
    setTrazendo(false);
  }

  const titulo = tipo === "produto" ? "Produtos" : "Clientes";
  const voltar = () => router.replace(ROTA_MUDANCA as any);
  if (erro?.fim) return <Parou titulo={titulo} erro={erro} />;
  if (lista.isError && !lista.data) return <Parou titulo={titulo} erro={lerErro(lista.error)} onTentar={() => lista.refetch()} />;

  const prontos = prontosPara(c);
  const saida = erro ? caminhoDaRecusa(erro.code, visiveis.has("configuracoes")) : null;
  const abas = ([["faltam", "Para trazer", c.faltam], ["conferidos", "Na loja", naLoja(c)], ["pulados", "Fora", c.pulados]] as const).filter(([k, , n]) => n > 0 || k === ver);
  const abrirNaLoja = (i: ItemCadastro) => router.push((tipo === "produto" ? "/estoque?editar=" : "/clientes?cliente=") + i.registro_id as any);

  const rodape = c.faltam || erro ? (
    <View style={{ gap: 10 }}>
      {erro ? (
        <Aviso testID="cadastros-erro" texto={erro.texto}>
          {saida ? <PilulaComIcone onPress={() => router.push(saida.rota as any)} testID="cadastros-resolver">{saida.texto}</PilulaComIcone> : null}
        </Aviso>
      ) : null}
      {prontos ? <BotaoCheio estica d={tipo === "produto" ? CAIXA : PESSOAS} onPress={trazer} ocupado={trazendo} testID="cadastros-trazer">{trazendo ? "Trazendo" : "Trazer " + quantos(prontos, p.um, p.varios)}</BotaoCheio> : null}
      {c.incompletos ? <Text testID="cadastros-incompletos" style={tx(13.5, C.ink2, "400", { lineHeight: 19, textAlign: "center" })}>{textoDosIncompletos(tipo, c.incompletos, !!prontos)}</Text> : null}
    </View>
  ) : undefined;

  return (
    <TelaComVolta titulo={titulo} onVoltar={voltar} testID="tela-cadastros" largura={760} rodape={rodape}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {abas.map(([k, nome, n]) => {
          const on = k === ver;
          return (
            <Pressable key={k} onPress={() => { setErro(null); setVer(k); }} accessibilityRole="button" accessibilityState={{ selected: on }} testID={"cadastros-" + k}
              style={{ minHeight: 44, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, justifyContent: "center", borderColor: on ? C.selb : C.line2, backgroundColor: on ? C.sel : C.d2 }}>
              <Text style={tx(13.5, C.ink, on ? "700" : "600", numeros)}>{nome + " " + milhar(n)}</Text>
            </Pressable>
          );
        })}
      </View>
      {lista.isPending ? <Espera texto={"Buscando os " + p.varios} /> : !itens.length ? (
        <Text testID="cadastros-vazio" style={tx(15, C.ink2, "400", { lineHeight: 22, paddingVertical: 24 })}>{ver === "faltam" ? "Nada mais para trazer." : "Nada por aqui."}</Text>
      ) : (
        <View style={[cartaoDeVidro, { paddingHorizontal: 14, paddingVertical: 4 }]}>
          {itens.map((i, k) => (
            <View key={i.id}>
              {k ? <Risco /> : null}
              <LinhaDoItem item={i} celular={celular} onPress={i.situacao !== "conferido" ? () => setAberto(i) : i.registro_id ? () => abrirNaLoja(i) : undefined} />
            </View>
          ))}
        </View>
      )}
      {lista.hasNextPage ? (
        <View style={{ alignItems: "center" }}>
          <PilulaComIcone onPress={() => lista.fetchNextPage()} desligado={lista.isFetchingNextPage} testID="cadastros-mais">{lista.isFetchingNextPage ? "Buscando" : lista.isFetchNextPageError ? T.tentar : "Ver mais"}</PilulaComIcone>
        </View>
      ) : null}
      {aberto ? (
        <FolhaCadastro key={aberto.id} item={aberto} semCusto={semCusto} onFechar={() => setAberto(null)}
          onSalvar={(corpo) => naFolha(() => mudancaApi.corrigirItem(companyId, lote, tipo, aberto.id, corpo), ver === "faltam")}
          onPular={() => naFolha(() => mudancaApi.pularItem(companyId, lote, tipo, aberto.id), false)} />
      ) : null}
    </TelaComVolta>
  );
}

function textoDosIncompletos(tipo: TipoDeCadastro, n: number, haProntos: boolean): string {
  const oQue = tipo === "produto" ? "sem preço ou sem nome" : "sem nome";
  const quem = quantos(n, PALAVRA[tipo].um, PALAVRA[tipo].varios) + " " + oQue;
  return haProntos ? quem + (n === 1 ? " espera aqui." : " esperam aqui.") : quem + ". Toque para completar.";
}

function LinhaDoItem({ item, onPress, celular }: { item: ItemCadastro; onPress?: () => void; celular: boolean }) {
  const falta = item.situacao === "conferido" ? null : faltaDoItem(item);
  const preco = item.tipo === "produto" ? item.na_aura.preco : null;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" testID={"cadastro-item-" + item.linha}
      style={({ hovered, pressed }: any) => [{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingVertical: 8, borderRadius: 12 }, onPress && (hovered || pressed) && { backgroundColor: C.sel }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text numberOfLines={celular ? 2 : 1} style={tx(14.5, C.ink, "700", { lineHeight: 19 })}>{String(item.na_aura.nome || "Sem nome")}</Text>
        <Text numberOfLines={2} style={tx(13, C.ink3, "400", { lineHeight: 18, ...numeros })}>{apoioDoItem(item)}</Text>
        {falta ? <Marca tom="acao">{falta}</Marca> : null}
      </View>
      {typeof preco === "number" ? <Text style={tx(14.5, C.ink, "800", { letterSpacing: -0.29, ...numeros })}>{reais(preco)}</Text> : null}
    </Pressable>
  );
}
