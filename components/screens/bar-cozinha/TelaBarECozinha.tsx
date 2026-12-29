// ============================================================
// AURA. — Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026): a tela 3
//
// Visual aprovado: index.html da pasta adegas-bares-16-12, tela 3 ("Bar e
// cozinha, numa TV ou tablet"). Feita para ficar aberta numa TV ou tablet:
//   · topo: "Bar e cozinha", "Toque no cartão para marcar pronto" e o relógio;
//   · colunas "Bar · N", "Cozinha · N" (N = cartões novos) e "Para o garçom
//     levar". Cartão = comanda + rodada + setor: a mesa (ou "Balcão N"), os
//     minutos, os itens com quantidade e observação e o "Pronto". Novo há
//     mais de 10 min no bar / 20 na cozinha: "Atrasado", em vermelho;
//   · tocar no cartão novo marca pronto; tocar no cartão de "Para o garçom
//     levar" marca entregue. Depois de marcar, "Desfazer" por alguns segundos;
//   · filtro por setor (uma TV só do bar ou só da cozinha), lembrado neste
//     aparelho;
//   · a consulta falhou depois de a tela já ter carregado: o quadro fica,
//     com a faixa "Sem atualizar desde 21:05. Tentando de novo…" (a hora da
//     última carga boa), que some na próxima carga que der certo.
// 18/12/2026 (revisão): a impressão por setor saiu desta fase (fica para
// janeiro); esta tela não imprime nem marca cartão como impresso.
//
// Tudo sai do GET /preparo da loja ativa, a cada 15 s (multi-CNPJ: rota por
// company_id; no consolidado a porta pede a loja antes). Backend sem a fase
// 2 (404/503): um aviso curto, sem quebrar. Sem hover-reveal: toda ação
// fica à vista (regra 7, vale no toque).
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { preparoApi, chaveDoPreparo, preparoIndisponivel, type AlvoDoCartao } from "@/services/preparoApi";
import {
  ATUALIZA_PREPARO_MS, DESFAZER_MS, quadroDoPreparo, atrasoDaResposta, desvioDoRelogio, comMarca,
  rotuloDoCartao, textoDoItem, obsDoItem, itemCancelado, TEXTO_CANCELADO, TEXTO_ENTREGUE,
  tempoDoCartao, linhaDoPronto, relogio, lerPreferencias, gravarPreferencias,
  type Cartao, type CartaoNaTela, type FiltroDeSetor, type PreferenciasDoAparelho,
  type RespostaDoPreparo, type MarcaDoPreparo,
} from "@/utils/preparo";

type UltimaMarca = { cartao: Cartao; marca: "pronto" | "entregue"; id: number };

const FILTROS: { v: FiltroDeSetor; l: string }[] = [
  { v: "todos", l: "Todos" },
  { v: "bar", l: "Bar" },
  { v: "cozinha", l: "Cozinha" },
];

function alvoDe(c: Cartao): AlvoDoCartao {
  return { comanda_id: c.comanda_id, rodada: c.rodada, setor: c.setor };
}

export function TelaBarECozinha() {
  const { company, isDemo } = useAuthStore();
  const companyId = company?.id || "";
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const estreita = width < 700;

  // Filtro: lembrado neste aparelho, por loja.
  const [pref, setPref] = useState<PreferenciasDoAparelho>(function () { return lerPreferencias(companyId); });
  useEffect(function () { setPref(lerPreferencias(companyId)); }, [companyId]);
  function mudarPref(p: PreferenciasDoAparelho) {
    setPref(p);
    gravarPreferencias(companyId, p);
  }
  const filtro = pref.filtro;

  // Sempre todos os setores: o filtro é da tela (trocar não espera a rede).
  // Cada resposta leva a hora em que chegou (`carregado_em`): é a hora da
  // faixa "Sem atualizar desde…" — a marca otimista não a muda.
  const chave = chaveDoPreparo(companyId, "todos");
  const q = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const r = await preparoApi.listar(companyId, "todos");
      return { ...r, carregado_em: Date.now() } as RespostaDoPreparo;
    },
    enabled: !!companyId && !isDemo,
    staleTime: 0,
    refetchInterval: ATUALIZA_PREPARO_MS,
    // Wi-Fi caiu: com o navegador offline o react-query pausaria a consulta
    // sem erro e a faixa "Sem atualizar" nunca apareceria. "always" tenta
    // assim mesmo, falha e a faixa avisa.
    networkMode: "always",
    retry: function (n: number, e: any) { return !preparoIndisponivel(e) && n < 1; },
  });
  const dados = q.data as RespostaDoPreparo | undefined;

  // O relógio anda sozinho; os minutos seguem o relógio do servidor.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(function () {
    const t = setInterval(function () { setAgora(Date.now()); }, 10000);
    return function () { clearInterval(t); };
  }, []);
  const [desvio, setDesvio] = useState(0);
  useEffect(function () {
    setAgora(Date.now());
    setDesvio(desvioDoRelogio(dados?.agora, Date.now()));
  }, [dados?.agora]);

  const atraso = atrasoDaResposta(dados);
  const quadro = useMemo(function () {
    return quadroDoPreparo(dados?.cartoes, filtro, agora + desvio, atraso);
  }, [dados, filtro, agora, desvio, atraso.bar, atraso.cozinha]);

  // ── Marcar ──
  const emCurso = useRef<Set<string>>(new Set());
  const [ultima, setUltima] = useState<UltimaMarca | null>(null);
  useEffect(function () {
    if (!ultima) return;
    const t = setTimeout(function () { setUltima(function (u) { return u && u.id === ultima.id ? null : u; }); }, DESFAZER_MS);
    return function () { clearTimeout(t); };
  }, [ultima]);

  function aplicar(c: Cartao, marca: MarcaDoPreparo) {
    qc.setQueryData(chave, function (old: RespostaDoPreparo | undefined) { return comMarca(old, c.chave, marca); });
  }
  function recarregar() {
    qc.invalidateQueries({ queryKey: chave });
  }

  async function marcar(c: CartaoNaTela, marca: "pronto" | "entregue") {
    if (!companyId || emCurso.current.has(c.chave)) return;
    emCurso.current.add(c.chave);
    aplicar(c, marca);
    setUltima({ cartao: c, marca: marca, id: Date.now() });
    try {
      if (marca === "pronto") await preparoApi.pronto(companyId, alvoDe(c));
      else await preparoApi.entregue(companyId, alvoDe(c));
    } catch (e: any) {
      setUltima(null);
      toast.error(marca === "pronto"
        ? "Não deu para marcar " + rotuloDoCartao(c) + " como pronto. Tente de novo."
        : "Não deu para marcar " + rotuloDoCartao(c) + " como entregue. Tente de novo.");
    } finally {
      emCurso.current.delete(c.chave);
      recarregar();
    }
  }

  async function desfazer() {
    const u = ultima;
    if (!u || !companyId || emCurso.current.has(u.cartao.chave)) return;
    setUltima(null);
    emCurso.current.add(u.cartao.chave);
    try {
      if (u.marca === "pronto") {
        // Pronto por engano: o cartão volta para a coluna do setor.
        aplicar(u.cartao, "desfazer");
        await preparoApi.desfazer(companyId, alvoDe(u.cartao));
      } else {
        // Entregue por engano: volta para "Para o garçom levar" (desfazer
        // zera o preparo; marcar pronto de novo deixa como estava).
        aplicar(u.cartao, "pronto");
        await preparoApi.desfazer(companyId, alvoDe(u.cartao));
        await preparoApi.pronto(companyId, alvoDe(u.cartao));
      }
    } catch (e: any) {
      toast.error("Não deu para desfazer. Tente de novo.");
    } finally {
      emCurso.current.delete(u.cartao.chave);
      recarregar();
    }
  }

  // ── Topo ──
  const topo = (
    <View style={[s.kh, estreita && s.khEstreita]}>
      <Text style={s.titulo} accessibilityRole="header">Bar e cozinha<Text style={s.ponto}>.</Text></Text>
      {!estreita && (
        <View style={s.tg}><Text style={s.tgTxt}>Toque no cartão para marcar pronto</Text></View>
      )}
      <View style={{ flex: 1 }} />
      <Text style={s.relogio} testID="preparo-relogio">{relogio(agora + desvio)}</Text>
    </View>
  );

  const controles = (
    <View style={[s.controles, estreita && s.controlesEstreita]}>
      <View style={s.grupo} accessibilityRole={"radiogroup" as any}>
        {FILTROS.map(function (f) {
          const on = filtro === f.v;
          return (
            <Pressable
              key={f.v}
              onPress={function () { mudarPref({ ...pref, filtro: f.v }); }}
              style={[s.seg, on && s.segOn]}
              testID={"preparo-filtro-" + f.v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.segTxt, on && s.segTxtOn]}>{f.l}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // A consulta falhou com o quadro já na tela: o quadro fica, com o aviso.
  const cargaBoa = dados ? (Number(dados.carregado_em) || q.dataUpdatedAt || 0) : 0;
  const semAtualizar = q.isError && !!dados && !isDemo ? (
    <View style={s.semAtualizar} testID="preparo-sem-atualizar" accessibilityRole={"alert" as any}>
      <Text style={s.semAtualizarTxt}>
        {(cargaBoa ? "Sem atualizar desde " + relogio(cargaBoa + desvio) + "." : "Sem atualizar.") + " Tentando de novo…"}
      </Text>
    </View>
  ) : null;

  let corpo: React.ReactNode;
  if (isDemo) {
    corpo = <Aviso texto="A tela do bar e da cozinha não funciona na conta de demonstração." />;
  } else if (q.isLoading && !dados) {
    corpo = <View style={s.vazio}><ActivityIndicator color={Colors.violet3} /></View>;
  } else if (q.isError && !dados) {
    corpo = preparoIndisponivel(q.error)
      ? <Aviso testID="preparo-indisponivel" texto="A tela do bar e da cozinha ainda não está disponível nesta loja. As comandas seguem no Salão e no Caixa." />
      : <Aviso testID="preparo-erro" texto="Não deu para carregar os pedidos." botao="Tentar de novo" onPress={function () { q.refetch(); }} />;
  } else {
    const colunas: { chave: string; titulo: string; lista: CartaoNaTela[]; levar: boolean }[] = [];
    if (filtro !== "cozinha") colunas.push({ chave: "bar", titulo: "Bar · " + quadro.contagem.bar, lista: quadro.bar, levar: false });
    if (filtro !== "bar") colunas.push({ chave: "cozinha", titulo: "Cozinha · " + quadro.contagem.cozinha, lista: quadro.cozinha, levar: false });
    colunas.push({ chave: "levar", titulo: "Para o garçom levar", lista: quadro.levar, levar: true });
    const vazio = quadro.bar.length + quadro.cozinha.length + quadro.levar.length === 0;
    corpo = (
      <>
        <View style={[s.cols, estreita && s.colsEstreita]}>
          {colunas.map(function (col) {
            return (
              <View key={col.chave} style={[s.col, estreita && s.colEstreita]} testID={"preparo-coluna-" + col.chave}>
                <Text style={s.colTtl} testID={"preparo-titulo-" + col.chave}>{col.titulo}</Text>
                {col.lista.length === 0 && <Text style={s.colVazia}>Nenhum pedido</Text>}
                {col.lista.map(function (c) {
                  if (c.status === "cancelado") return <CartaoCancelado key={c.chave} c={c} />;
                  return col.levar
                    ? <CartaoPronto key={c.chave} c={c} onPress={function () { marcar(c, "entregue"); }} />
                    : <CartaoNovo key={c.chave} c={c} onPress={function () { marcar(c, "pronto"); }} />;
                })}
              </View>
            );
          })}
        </View>
        {vazio && (
          <Text style={s.dica} testID="preparo-dica">
            Os pedidos chegam aqui pela categoria do produto: escolha Bar ou Cozinha em Estoque › Organizar categorias.
          </Text>
        )}
      </>
    );
  }

  return (
    <View style={s.tela} testID="tela-bar-cozinha">
      <ScrollView contentContainerStyle={[s.conteudo, estreita && s.conteudoEstreito]}>
        {topo}
        {controles}
        {semAtualizar}
        {corpo}
      </ScrollView>
      {!!ultima && (
        <View style={s.desfazerLugar} pointerEvents="box-none">
          <View style={s.desfazer} testID="preparo-desfazer-faixa">
            <Text style={s.desfazerTxt} testID="preparo-desfazer-texto">{rotuloDoCartao(ultima.cartao) + " · " + (ultima.marca === "pronto" ? "pronto" : "entregue")}</Text>
            <Pressable onPress={desfazer} style={s.desfazerBtn} testID="preparo-desfazer" accessibilityRole="button">
              <Text style={s.desfazerBtnTxt}>Desfazer</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

function Itens(props: { c: CartaoNaTela }) {
  return (
    <>
      {props.c.itens.map(function (it) {
        const cancelado = itemCancelado(it);
        if (cancelado || it.entregue === true) {
          // Cancelado ou já entregue pela conta da mesa: riscado e apagado,
          // com a palavra ao lado, sem a observação em destaque (não é para
          // fazer).
          const marca = cancelado ? "cancelado" : "entregue";
          return (
            <View
              key={it.item_id + ":" + marca}
              style={s.itemLinha}
              testID={"preparo-item-" + marca + "-" + it.item_id}
              accessible
              accessibilityLabel={textoDoItem(it) + (cancelado ? ", item cancelado" : ", item já entregue")}
            >
              <Text style={[s.item, s.itemCancelado]}>{textoDoItem(it)}</Text>
              <Text style={[s.itemCanceladoTxt, !cancelado && { color: Colors.green }]}>{cancelado ? TEXTO_CANCELADO : TEXTO_ENTREGUE}</Text>
            </View>
          );
        }
        const obs = obsDoItem(it.obs);
        return (
          <View key={it.item_id}>
            <Text style={s.item}>{textoDoItem(it)}</Text>
            {!!obs && <Text style={s.obs}>{obs}</Text>}
          </View>
        );
      })}
    </>
  );
}

function CartaoNovo(props: { c: CartaoNaTela; onPress: () => void }) {
  const { c } = props;
  const rotulo = rotuloDoCartao(c);
  return (
    <Pressable
      onPress={props.onPress}
      style={[s.tk, c.atrasadoAgora && s.tkAtrasado]}
      testID={"preparo-cartao-" + c.chave}
      accessibilityRole="button"
      accessibilityLabel={"Marcar pronto: " + rotulo + (c.atrasadoAgora ? ", atrasado" : "") + ", " + tempoDoCartao(c.min)}
    >
      <View style={s.tkTopo}>
        <Text style={s.tkRot} numberOfLines={1}>{rotulo}</Text>
        {c.atrasadoAgora && <View style={s.tgLt} testID={"preparo-atrasado-" + c.chave}><Text style={s.tgLtTxt}>Atrasado</Text></View>}
        <Text style={[s.tkTempo, c.atrasadoAgora && s.tkTempoAtrasado]} testID={"preparo-tempo-" + c.chave}>{tempoDoCartao(c.min)}</Text>
      </View>
      <Itens c={c} />
      <View style={s.done}><Text style={s.doneTxt}>Pronto</Text></View>
    </Pressable>
  );
}

/** Cartão em que todos os itens foram cancelados: fica na coluna do setor
 *  (some sozinho em 10 min), sem "Pronto" e sem toque. */
function CartaoCancelado(props: { c: CartaoNaTela }) {
  const { c } = props;
  const rotulo = rotuloDoCartao(c);
  return (
    <View
      style={[s.tk, s.tkCancelado]}
      testID={"preparo-cancelado-" + c.chave}
      accessible
      accessibilityLabel={rotulo + ": pedido cancelado"}
    >
      <View style={s.tkTopo}>
        <Text style={s.tkRot} numberOfLines={1}>{rotulo}</Text>
        <View style={s.tgLt}><Text style={s.tgLtTxt}>{TEXTO_CANCELADO}</Text></View>
      </View>
      <Itens c={c} />
    </View>
  );
}

function CartaoPronto(props: { c: CartaoNaTela; onPress: () => void }) {
  const { c } = props;
  const rotulo = rotuloDoCartao(c);
  return (
    <Pressable
      onPress={props.onPress}
      style={s.tk}
      testID={"preparo-levar-" + c.chave}
      accessibilityRole="button"
      accessibilityLabel={"Marcar entregue: " + rotulo}
    >
      <View style={s.tkTopo}>
        <Text style={s.tkRot} numberOfLines={1}>{rotulo}</Text>
        <View style={s.tgOk}><Text style={s.tgOkTxt}>Pronto</Text></View>
      </View>
      <Itens c={c} />
      <Text style={s.linhaPronto}>{linhaDoPronto(c, c.min)}</Text>
    </Pressable>
  );
}

function Aviso(props: { texto: string; botao?: string; onPress?: () => void; testID?: string }) {
  return (
    <View style={s.aviso} testID={props.testID}>
      <Text style={s.avisoTxt}>{props.texto}</Text>
      {!!props.botao && (
        <Pressable onPress={props.onPress} style={[s.btnGh, { marginTop: 14 }]} accessibilityRole="button">
          <Text style={s.btnGhTxt}>{props.botao}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1 },
  conteudo: { paddingHorizontal: 14, paddingBottom: 90, width: "100%" as any },
  conteudoEstreito: { paddingHorizontal: 10 },
  kh: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 76, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: Colors.border, flexWrap: "wrap" },
  khEstreita: { minHeight: 60, gap: 10 },
  titulo: { fontSize: 24, fontWeight: "800", letterSpacing: -0.7, color: Colors.ink },
  ponto: { color: Colors.violet2 },
  tg: { height: 26, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, justifyContent: "center" },
  tgTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: Colors.ink2 },
  relogio: { fontSize: 36, fontWeight: "800", color: Colors.ink, fontVariant: ["tabular-nums"] as any },
  controles: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, paddingHorizontal: 10, paddingTop: 12 },
  controlesEstreita: { gap: 10 },
  grupo: { flexDirection: "row", gap: 6 },
  seg: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, justifyContent: "center" },
  semAtualizar: { marginTop: 12, marginHorizontal: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12, backgroundColor: Colors.amberD, borderWidth: 1, borderColor: Colors.amber, alignSelf: "flex-start" },
  semAtualizarTxt: { fontSize: 14, fontWeight: "600", color: Colors.amber },
  segOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  segTxt: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  segTxtOn: { color: "#fff" },
  cols: { flexDirection: "row", gap: 14, paddingTop: 14, alignItems: "flex-start" },
  colsEstreita: { flexDirection: "column", alignItems: "stretch" },
  col: { flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, padding: 12, gap: 12, minHeight: 200 },
  colEstreita: { minHeight: 0 },
  colTtl: { fontSize: 17, fontWeight: "800", letterSpacing: 1.2, textTransform: "uppercase", color: Colors.violet3, paddingHorizontal: 4, paddingVertical: 2 },
  colVazia: { fontSize: 14, color: Colors.ink3, paddingHorizontal: 4 },
  tk: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: Colors.bg4, borderWidth: 1.5, borderColor: Colors.border2 },
  tkAtrasado: { borderWidth: 3, borderColor: Colors.red },
  tkTopo: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  tkRot: { flexShrink: 1, fontSize: 19, fontWeight: "800", color: Colors.ink },
  tkTempo: { marginLeft: "auto" as any, fontSize: 27, fontWeight: "800", color: Colors.amber, fontVariant: ["tabular-nums"] as any },
  tkTempoAtrasado: { color: Colors.red },
  tgLt: { height: 22, paddingHorizontal: 9, borderRadius: 999, backgroundColor: Colors.red, justifyContent: "center" },
  tgLtTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: "#2a0610" },
  tgOk: { height: 22, paddingHorizontal: 9, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.green, justifyContent: "center" },
  tgOkTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: Colors.green },
  item: { fontSize: 20, fontWeight: "600", color: Colors.ink, marginTop: 7 },
  itemLinha: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 10 },
  itemCancelado: { color: Colors.ink3, textDecorationLine: "line-through" },
  itemCanceladoTxt: { fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: Colors.red },
  tkCancelado: { opacity: 0.85 },
  obs: { fontSize: 15, fontWeight: "700", color: Colors.amber },
  done: { marginTop: 11, height: 46, borderRadius: 12, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  doneTxt: { fontSize: 18, fontWeight: "800", color: "#fff" },
  linhaPronto: { fontSize: 15, fontWeight: "700", color: Colors.ink2, marginTop: 4 },
  dica: { fontSize: 13, color: Colors.ink3, marginTop: 14, paddingHorizontal: 10, lineHeight: 19 },
  desfazerLugar: { position: "absolute", left: 0, right: 0, bottom: 18, alignItems: "center", paddingHorizontal: 12 },
  desfazer: {
    width: "100%" as any, maxWidth: 520, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, paddingLeft: 18, paddingRight: 10,
    borderRadius: 999, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2,
  },
  desfazerTxt: { flex: 1, fontSize: 15, fontWeight: "700", color: Colors.ink },
  desfazerBtn: { height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  desfazerBtnTxt: { color: "#fff", fontWeight: "800", fontSize: 15 },
  vazio: { alignItems: "center", paddingVertical: 60 },
  aviso: { marginTop: 18, marginHorizontal: 10, padding: 22, borderRadius: 18, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, alignItems: "flex-start" },
  avisoTxt: { fontSize: 15, color: Colors.ink2, lineHeight: 22 },
  btnGh: { height: 44, paddingHorizontal: 20, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  btnGhTxt: { color: Colors.ink, fontWeight: "700", fontSize: 15 },
});
