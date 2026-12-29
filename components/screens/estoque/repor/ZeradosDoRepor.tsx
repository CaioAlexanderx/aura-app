// ============================================================
// AURA. — Repor estoque: a aba "Zerado" (28/12/2026)
//
// Com mínimo, já está no pedido. Sem mínimo, "Definir mínimo" grava o
// sugerido na hora e abre o campo ali mesmo: a linha fica no lugar enquanto o
// painel está aberto, para dar tempo de mudar ou tirar.
// ============================================================
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { reporApi, type ItemZerado, type ListaDoRepor } from "@/services/reporApi";
import { REPOR_KEY } from "@/hooks/useRepor";
import { fmtQty, isFractionalUnit } from "@/utils/matconUnits";
import { C, MONO, t } from "../chegou/modelos/visualModelos";
import { Campo, Moldura, Recado } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import { comUnidade, diaMes, emOrdemDeGrade, lerQuantidade, nomeCompleto } from "./reporRegras";
import { BotaoLinha } from "./pecasRepor";
import { ConviteDoMinimo } from "./ConviteDoMinimo";

/** Com mais que isto, aparece a busca. */
export const ZERADOS_SEM_BUSCA = 12;

type Props = {
  companyId: string;
  grupo: boolean;
  lojaAberta: string | null;
  lista: ListaDoRepor;
  podeEditar: boolean;
  aoVerNoPedido: () => void;
  aoMudarMinimo: () => Promise<unknown>;
};

export function ZeradosDoRepor({ companyId, grupo, lojaAberta, lista, podeEditar, aoVerNoPedido, aoMudarMinimo }: Props) {
  const qc = useQueryClient();
  const [digitado, setDigitado] = useState("");
  const [busca, setBusca] = useState("");
  const [mais, setMais] = useState(false);
  /** O que foi definido com o painel aberto: chave → mínimo e a linha como era. */
  const [definidos, setDefinidos] = useState<Record<string, { minimo: number; item: ItemZerado }>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<{ chave: string; texto: string } | null>(null);

  useEffect(() => {
    const x = setTimeout(() => setBusca(digitado.trim()), 350);
    return () => clearTimeout(x);
  }, [digitado]);

  // A primeira página veio com a lista; daqui em diante, só se pedir.
  const primeira = busca ? 1 : 2;
  const paginas = useInfiniteQuery({
    queryKey: [REPOR_KEY, companyId, grupo ? "grupo" : "loja", "zerados", busca],
    queryFn: ({ pageParam }) => reporApi.lista(companyId, { grupo, busca, pagina: pageParam as number }),
    initialPageParam: primeira,
    getNextPageParam: (r: ListaDoRepor) => (r.zerados.tem_mais ? r.zerados.pagina + 1 : undefined),
    enabled: !!busca || mais,
    staleTime: 30000,
    retry: 0,
  });
  const extras = ((paginas.data && paginas.data.pages) || []).flatMap((r) => emOrdemDeGrade(r.zerados.itens));
  const vistos = new Set<string>();
  const itens = [...(busca ? [] : emOrdemDeGrade(lista.zerados.itens)), ...extras].filter((i) => !vistos.has(i.chave) && !!vistos.add(i.chave));
  const temMais = paginas.data ? !!paginas.hasNextPage : !busca && lista.zerados.tem_mais;
  const buscando = !!busca && paginas.isLoading;

  const lojaDe = (i: ItemZerado) => lojaAberta || i.loja.company_id;
  async function gravar(i: ItemZerado, minimo: number | null) {
    const um = (n: number | null) => reporApi.definirMinimo(lojaDe(i), [{ product_id: i.product_id, variant_id: i.variant_id, minimo: n }]);
    setOcupado(i.chave); setErro(null);
    try {
      await um(minimo);
      if (minimo === null) {
        await aoMudarMinimo();
        // Tamanho que estava "sem mínimo" num produto que tem: tirar o dele
        // faria valer o do produto. 0 é "este tamanho não tem mínimo".
        const nova = qc.getQueriesData<any>({ queryKey: [REPOR_KEY, companyId] }).map(([, d]) => d).find((d) => d && d.zerados && Array.isArray(d.zerados.itens));
        const agora = nova && nova.zerados.itens.find((z: ItemZerado) => z.chave === i.chave);
        if (i.variant_id && agora && agora.tem_minimo) await um(0);
        setDefinidos((d) => { const n = { ...d }; delete n[i.chave]; return n; });
      } else {
        setDefinidos((d) => ({ ...d, [i.chave]: { minimo, item: d[i.chave] ? d[i.chave].item : i } }));
      }
      await aoMudarMinimo();
    } catch (e: any) {
      setErro({ chave: i.chave, texto: (e && e.status < 500 && e.data && e.data.error) || TR.minimoNaoSalvou });
    } finally {
      setOcupado(null);
    }
  }

  const comBusca = lista.totais.zerado > ZERADOS_SEM_BUSCA || !!digitado;
  return (
    <>
      <ConviteDoMinimo companyId={lojaAberta || companyId} visivel={Object.keys(definidos).length > 0} texto={TR.primeiroTextoProduto} />
      {comBusca ? (
        <TextInput
          value={digitado} onChangeText={setDigitado} placeholder={TR.buscarZerado} placeholderTextColor={C.ink3} accessibilityLabel={TR.buscarZerado}
          autoComplete="off" testID="repor-busca-zerado"
          style={{ height: 44, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, color: C.ink, fontSize: 14 }}
        />
      ) : null}
      {buscando ? <ActivityIndicator color={C.violet} /> : null}
      {!itens.length && !buscando ? <Text style={t(13, C.ink3, "400", { textAlign: "center", paddingVertical: 24 })}>{busca ? TR.nadaNaBusca : TR.semZerado}</Text> : null}
      {itens.map((i) => {
        const def = definidos[i.chave];
        const comMinimo = i.tem_minimo && !def;
        const desde = diaMes(i.zerado_desde);
        const fracionado = isFractionalUnit(i.unidade);
        return (
          <View key={i.chave} testID={"repor-zerado-" + i.chave} style={{ borderRadius: 16, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 2 } as any}>
                <Text style={t(14, C.ink, "600")}>{i.nome}</Text>
                <Text style={t(12.5, C.ink2)}>{(grupo ? i.loja.nome + " · " : "") + (i.variacao || TR.semCorETamanho)}</Text>
                <Text style={t(12, def ? C.greenT : comMinimo ? C.redT : C.ink3, "700")}>
                  {def ? TR.minimoDefinido : comMinimo ? TR.acabouJaPedido(comUnidade(Number(i.minimo) || 0, i.unidade)) : desde ? TR.zeradoDesde(desde) : TR.zeradoSemData}
                </Text>
              </View>
              {def && podeEditar ? (
                <Moldura estilo={{ height: 44, gap: 8, borderRadius: 11, flexShrink: 0 }}>
                  <Text style={t(12.5, C.ink3, "600")}>{TR.minimo}</Text>
                  <Campo
                    rotulo={TR.minimoDe(nomeCompleto(i))} valor={fmtQty(def.minimo)} numerico={!fracionado} obrigatorio testID={"repor-minimo-" + i.chave}
                    limpar={(x) => (fracionado ? x.replace(/[^\d.,]/g, "").slice(0, 7) : x.replace(/\D/g, "").slice(0, 4))}
                    ao={(x) => { const n = lerQuantidade(x, fracionado); if (n > 0) gravar(i, n); }}
                    estilo={[{ width: fracionado ? 56 : 40, height: 42, textAlign: "center", fontSize: 15 }, MONO]}
                  />
                  {i.unidade ? <Text style={t(12.5, C.ink3, "600")}>{i.unidade}</Text> : null}
                </Moldura>
              ) : null}
              {comMinimo ? (
                <BotaoLinha texto={TR.verNoPedido} ao={aoVerNoPedido} tam={13} fundo={C.violetD} testID={"repor-ver-no-pedido-" + i.chave} />
              ) : podeEditar ? (
                <BotaoLinha
                  texto={def ? TR.tirarMinimo : TR.definirMinimo} ocupado={ocupado === i.chave} tam={13} fundo={C.violetD}
                  ao={() => gravar(i, def ? null : Number(i.minimo_sugerido) || 2)} testID={"repor-definir-" + i.chave}
                />
              ) : null}
            </View>
            {erro && erro.chave === i.chave ? <Recado texto={erro.texto} /> : null}
          </View>
        );
      })}
      {temMais ? (
        <BotaoLinha
          texto={paginas.isFetching ? TR.carregando : TR.mostrarMais} ocupado={paginas.isFetching} testID="repor-mais-zerados"
          ao={() => { if (!busca && !mais) setMais(true); else paginas.fetchNextPage(); }}
        />
      ) : null}
    </>
  );
}
