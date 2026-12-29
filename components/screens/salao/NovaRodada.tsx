// ============================================================
// AURA. — Salão (fase 1, 16/12/2026): o garçom no celular (tela 4)
//
// Visual aprovado: index.html da pasta adegas-bares-16-12, tela 4. Mesa e
// pessoas no topo, "Nova rodada", busca, os produtos em duas colunas (tocar
// soma um; o "−" tira), a rodada em montagem com o total e "Enviar
// pedido". Sem "Preparando/Entregue" (estado de preparo é da fase 2).
//
// Duas entradas (rota /salao/rodada):
//   · ?comanda=N           — rodada nova numa comanda aberta;
//   · ?numero=N&mesa=…&m=7&pessoas=4&nome=…  — a primeira rodada abre a
//     comanda N na mesa (sem mesa = balcão). Antes do primeiro envio o app
//     confere que o número não está aberto: senão a rodada cairia na comanda
//     de outra pessoa.
// Quem garante é o servidor (revisão de 16/12): a rodada nova vai com
// `abrir: true` (409 COMANDA_JA_ABERTA se o número já abriu) e a rodada numa
// comanda aberta vai com o `comanda_id` que a tela mostra (409 COMANDA_MUDOU
// se ela fechou ou virou outra). Nos dois casos o app não reenvia.
// Preço: o mesmo do Caixa (De/Por vale o "Por"), via produtosDaRodada.
// Cada envio leva uma Idempotency-Key, nascida na primeira tentativa e a
// mesma nas novas tentativas do MESMO envio (padrão do addItems do Caixa):
// o servidor não cria rodada de novo. Deu certo, ou a rodada mudou: chave nova.
// Produto com variação fica de fora (escolher a variação é do Caixa).
// 17/12/2026 (fase 2, Bar e cozinha): cada produto escolhido ganha um campo
// de observação opcional ("1 sem açúcar", até 80 caracteres), que vai como
// `obs` no item e aparece no cartão do bar/cozinha e no papel. Tirar o
// produto da rodada apaga a observação dele.
// 29/12/2026 (QA 21/12, qa-ad-03): no celular a página inteira rola (a casca
// do app não limita a altura da tela), e o total e o botão iam para o fim
// dos produtos. O rodapé fica preso ao pé da área que rola (sticky), logo
// acima da barra de baixo.
// 29/12/2026 (qa-ad-06, desenho da Nina): categorias numa faixa que rola de
// lado e, em "Tudo", produtos agrupados por elas; ordem fixa (tocar soma um e
// o cartão fica onde está) e cartões do mesmo tamanho. A observação saiu do
// cartão: mora na folha "Esta rodada", aberta pelo rodapé.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, View, Text, StyleSheet, Pressable, TextInput, Platform, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { WebPortal } from "@/components/WebPortal";
import { useAuthStore } from "@/stores/auth";
import { useProducts } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { chaveDasComandas } from "@/components/screens/pdv/ComandaModals";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import { comandaApi } from "@/services/comandaApi";
import { salaoApi, chaveDoSalao, chaveDaComandaNoSalao, type ExtrasDaRodada } from "@/services/salaoApi";
import { numeroDaComanda, nomeDaComanda, rotuloDaComanda, MAX_OBS_DO_ITEM } from "@/utils/comanda";
import {
  mudarNaRodada, itensDaRodada, resumoDaRodada, filtrarProdutosDaRodada, textoDeItens, reais, produtosDaRodada, agruparPorCategoria,
  rotuloDaMesa, textoDePessoas, quantidadeDePessoas, type RodadaEmMontagem, type ProdutoDaRodada, type ObsDaRodada,
} from "@/utils/salao";

/** Parâmetros da rota /salao/rodada. */
export type ParamsDaRodada = { comanda?: string; numero?: string; mesa?: string; m?: string; pessoas?: string; nome?: string };

/** De quantos em quantos a grade se completa ao rolar (catálogo grande não
 *  desenha tudo de uma vez). */
export const PRODUTOS_POR_VEZ = 60;

/** Até aqui a casca do app é a do celular (app/(tabs)/_layout.tsx). */
const LARGURA_DO_CELULAR = 768;

/** O que a rota diz sobre a comanda: a que já existe ou a que vai nascer. */
export function lerParamsDaRodada(p: ParamsDaRodada): {
  existente: number | null;
  nova: { numero: number; mesaId: string | null; mesaNumero: number | null; pessoas: number | null; nome: string } | null;
} {
  const existente = numeroDaComanda(p.comanda);
  if (existente) return { existente, nova: null };
  const numero = numeroDaComanda(p.numero);
  if (!numero) return { existente: null, nova: null };
  const mesaId = p.mesa ? String(p.mesa) : null;
  const mesaNumero = mesaId ? (parseInt(String(p.m || ""), 10) || null) : null;
  return {
    existente: null,
    nova: { numero, mesaId, mesaNumero, pessoas: mesaId ? quantidadeDePessoas(p.pessoas) : null, nome: nomeDaComanda(p.nome) },
  };
}

/** 409 COMANDA_JA_ABERTA (e a conferência antes do envio). */
export function textoDaComandaJaAberta(numero: number): string {
  return "A comanda " + numero + " já está aberta. Volte e escolha outro número.";
}

/** 409 COMANDA_MUDOU: a comanda da tela fechou ou virou outra. */
export function textoDaComandaQueMudou(numero: number): string {
  return "A comanda " + numero + " fechou ou mudou. Volte ao salão e confira.";
}

export function NovaRodada(props: { params: ParamsDaRodada }) {
  const { company, isDemo } = useAuthStore();
  const companyId = company?.id || "";
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const alvo = useMemo(function () { return lerParamsDaRodada(props.params); }, [props.params.comanda, props.params.numero, props.params.mesa, props.params.m, props.params.pessoas, props.params.nome]);
  const numero = alvo.existente || (alvo.nova ? alvo.nova.numero : 0);

  // Comanda já aberta: o topo mostra a mesa e as pessoas dela.
  const q = useQuery({
    queryKey: chaveDaComandaNoSalao(companyId, numero),
    queryFn: () => comandaApi.get(companyId, numero),
    enabled: !!companyId && !!alvo.existente && !isDemo,
    staleTime: 0,
  });
  const existente = q.data?.comanda || null;
  // A comanda foi cobrada (ou cancelada) enquanto o garçom escolhia: lançar
  // abriria outra com o mesmo número, sem mesa.
  const erroDaComanda: any = q.error;
  const fechada = !!alvo.existente && !!erroDaComanda && (erroDaComanda.status === 404 || erroDaComanda?.data?.code === "COMANDA_NOT_FOUND");

  const { products, isLoading: carregandoProdutos } = useProducts();
  const produtos: ProdutoDaRodada[] = useMemo(function () { return produtosDaRodada(products as any[]); }, [products]);

  const [busca, setBusca] = useState("");
  const [rodada, setRodada] = useState<RodadaEmMontagem>({});
  const [obs, setObs] = useState<ObsDaRodada>({});
  function mudar(id: string, d: number) {
    const nova = mudarNaRodada(rodada, id, d);
    setRodada(nova);
    // Saiu da rodada: a observação vai junto.
    if (!nova[id] && obs[id] != null) {
      const o = { ...obs };
      delete o[id];
      setObs(o);
    }
    if (!nova[id]) setObsAberta(null);
    if (Object.keys(nova).length === 0) setFolha(false);
  }
  // A folha "Esta rodada" e o campo de observação aberto nela.
  const [folha, setFolha] = useState(false);
  const [obsAberta, setObsAberta] = useState<string | null>(null);
  function fecharFolha() { setFolha(false); setObsAberta(null); }
  const [enviando, setEnviando] = useState(false);
  // 409 COMANDA_MUDOU: a comanda desta tela fechou ou virou outra. Daqui
  // não se lança mais nada; o garçom volta ao salão.
  const [mudou, setMudou] = useState(false);
  // A chave do envio em curso, o que ela cobre e se o número já foi conferido.
  const envioRef = useRef<{ chave: string; conteudo: string; conferido: boolean } | null>(null);

  // As categorias da loja que têm produto, na ordem do cadastro. A escolhida
  // que sumiu do catálogo volta para "Tudo".
  const { flattened } = useCategories();
  const grupos = useMemo(function () {
    return agruparPorCategoria(produtos, flattened.map(function (f) { return f.category.name; }));
  }, [produtos, flattened]);
  const [categoria, setCategoria] = useState<string | null>(null);
  const escolhida = grupos.find(function (g) { return g.nome === categoria; }) || null;
  const [limite, setLimite] = useState(PRODUTOS_POR_VEZ);
  const { blocos, temMais } = useMemo(function () {
    let resta = limite;
    let mais = false;
    const lista = (escolhida ? [escolhida] : grupos).map(function (g) {
      const achados = filtrarProdutosDaRodada(g.produtos, busca);
      const cabem = achados.slice(0, Math.max(0, resta));
      resta -= cabem.length;
      if (cabem.length < achados.length) mais = true;
      return { nome: g.nome, produtos: cabem };
    }).filter(function (g) { return g.produtos.length > 0; });
    return { blocos: lista, temMais: mais };
  }, [grupos, escolhida, busca, limite]);
  // O fim da grade chegou perto da tela: mais produtos.
  const fimRef = useRef<any>(null);
  useEffect(function () {
    if (!temMais) return;
    if (typeof IntersectionObserver === "undefined" || !fimRef.current) { setLimite(Infinity); return; }
    const o = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) setLimite(function (n) { return n + PRODUTOS_POR_VEZ; });
    }, { rootMargin: "600px" });
    o.observe(fimRef.current);
    return function () { o.disconnect(); };
  }, [temMais, limite]);
  const resumo = resumoDaRodada(rodada, produtos);

  // ── Topo ──
  let topo = "";
  if (alvo.nova) {
    topo = alvo.nova.mesaNumero
      ? rotuloDaMesa(alvo.nova.mesaNumero) + (alvo.nova.pessoas ? " · " + textoDePessoas(alvo.nova.pessoas) : "")
      : "Comanda " + rotuloDaComanda(alvo.nova.numero, alvo.nova.nome);
  } else if (existente) {
    topo = existente.mesa
      ? rotuloDaMesa(existente.mesa.numero) + (Number(existente.pessoas) > 0 ? " · " + textoDePessoas(existente.pessoas) : "")
      : "Comanda " + rotuloDaComanda(existente.number, existente.name);
  } else if (alvo.existente) {
    topo = "Comanda " + alvo.existente;
  }
  const rotuloDoAviso = alvo.nova && alvo.nova.mesaNumero
    ? rotuloDaMesa(alvo.nova.mesaNumero)
    : existente && existente.mesa ? rotuloDaMesa(existente.mesa.numero) : "Comanda " + numero;

  function voltar() { router.replace("/salao" as any); }

  async function enviar() {
    if (!companyId || enviando || !numero) return;
    if (isDemo) { toast.info("O Salão não funciona na conta de demonstração."); return; }
    if (mudou) { toast.error(textoDaComandaQueMudou(numero)); return; }
    if (fechada) { toast.error("A comanda " + numero + " não está mais aberta."); return; }
    // Rodada numa comanda aberta só sai com o id dela na mão (o servidor
    // confere que ainda é a mesma).
    if (alvo.existente && !existente) return;
    const itens = itensDaRodada(rodada, produtos, obs);
    if (itens.length === 0) return;
    const extras: ExtrasDaRodada = alvo.nova
      ? { mesa_id: alvo.nova.mesaId, pessoas: alvo.nova.pessoas, name: alvo.nova.nome || null, abrir: true }
      : { comanda_id: existente ? existente.id : null };
    const conteudo = JSON.stringify([numero, itens, extras]);
    if (!envioRef.current || envioRef.current.conteudo !== conteudo) {
      envioRef.current = { chave: novaChaveDaVenda(), conteudo: conteudo, conferido: false };
    }
    const envio = envioRef.current;
    setEnviando(true);
    try {
      // A comanda nova não pode cair numa que já está aberta com esse número.
      // Só na primeira tentativa deste envio: na repetição, a comanda aberta
      // pode ser justamente a que a tentativa anterior abriu.
      if (alvo.nova && !envio.conferido) {
        let jaAberta = false;
        try { await comandaApi.get(companyId, numero); jaAberta = true; } catch (e: any) {
          if (!(e?.status === 404 || e?.data?.code === "COMANDA_NOT_FOUND")) throw e;
        }
        if (jaAberta) {
          envioRef.current = null;
          toast.error(textoDaComandaJaAberta(numero));
          return;
        }
        envio.conferido = true;
      }
      const r = await salaoApi.lancarRodada(companyId, numero, itens, extras, envio.chave);
      envioRef.current = null;
      toast.success((r.repeated ? "Esta rodada já tinha entrado · " : "Rodada enviada · ") + rotuloDoAviso);
      setRodada({});
      setObs({});
      qc.invalidateQueries({ queryKey: chaveDoSalao(companyId) });
      qc.invalidateQueries({ queryKey: chaveDaComandaNoSalao(companyId, numero) });
      qc.invalidateQueries({ queryKey: chaveDasComandas(companyId) });
      voltar();
    } catch (e: any) {
      const code = e?.data?.code;
      // A chave já lançou OUTRO envio: o próximo toque é um envio novo.
      if (code === "IDEMPOTENCY_KEY_REUSED") envioRef.current = null;
      if (code === "COMANDA_MUDOU") {
        // Não reenvia: a rodada fica na tela e o garçom confere no salão.
        envioRef.current = null;
        setMudou(true);
        qc.invalidateQueries({ queryKey: chaveDoSalao(companyId) });
        toast.error(textoDaComandaQueMudou(numero));
        return;
      }
      if (code === "COMANDA_JA_ABERTA") {
        envioRef.current = null;
        toast.error(textoDaComandaJaAberta(numero));
        return;
      }
      toast.error(code === "COMANDA_DISABLED"
        ? "As comandas estão desligadas nas configurações do Caixa."
        : textoDoErro(e, "Não deu para enviar a rodada. Tente de novo."));
    } finally {
      setEnviando(false);
    }
  }

  if (!numero) {
    return (
      <View style={s.tela}>
        <View style={[s.in, { justifyContent: "center", alignItems: "center", gap: 14 }]}>
          <Text style={s.txt}>Escolha a mesa no salão para lançar a rodada.</Text>
          <Pressable onPress={voltar} style={s.bGh}><Text style={s.bGhTxt}>Voltar ao salão</Text></Pressable>
        </View>
      </View>
    );
  }

  // Comanda aberta ainda carregando (sem o id dela) ou que mudou: não envia.
  const bloqueada = mudou || (!!alvo.existente && !existente);
  const celular = Platform.OS === "web" && width <= LARGURA_DO_CELULAR;
  const colunas = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  // O mesmo resumo com o mesmo botão no rodapé da lista e no pé da folha.
  const vazia = resumo.unidades === 0;
  function resumoEBotao(naFolha: boolean) {
    const apagado = enviando || vazia || bloqueada;
    return (
      <>
        <View style={s.peLinha}>
          <Text style={s.peTxt} testID={naFolha ? "folha-resumo" : "rodada-resumo"}>
            {vazia ? "Nenhum item ainda" : textoDeItens(resumo.unidades) + " · "}
            {!vazia && <Text style={s.peTotal}>{reais(resumo.total)}</Text>}
          </Text>
          {!naFolha && !vazia && (
            <Pressable onPress={function () { setFolha(true); }} style={s.link} testID="rodada-ver" accessibilityRole="button">
              <Text style={s.linkTxt}>Ver a rodada</Text>
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={enviar}
          disabled={apagado}
          style={[s.go, apagado && { opacity: 0.5 }]}
          testID={naFolha ? "folha-enviar" : "rodada-enviar"}
          accessibilityRole="button"
        >
          {enviando ? <ActivityIndicator color="#fff" /> : <Text style={s.goTxt}>Enviar pedido</Text>}
        </Pressable>
      </>
    );
  }
  const folhaDaRodada = (
    <View style={[s.veu, !celular && s.veuLado]}>
      <Pressable style={StyleSheet.absoluteFill as any} onPress={fecharFolha} accessibilityLabel="Fechar" testID="folha-veu" />
      <View style={celular ? s.folha : s.lado} testID="folha-da-rodada" accessibilityRole={"dialog" as any} accessibilityLabel="Esta rodada">
        {celular && <View style={s.pega} />}
        <View style={s.folhaTopo}>
          <Text style={s.folhaTitulo}>Esta rodada</Text>
          <Pressable onPress={fecharFolha} style={s.link} testID="folha-fechar" accessibilityRole="button">
            <Text style={s.linkTxt}>Fechar</Text>
          </Pressable>
        </View>
        <ScrollView style={celular ? s.folhaLista : { flex: 1 }} keyboardShouldPersistTaps="handled">
          {produtos.filter(function (p) { return (rodada[p.id] || 0) > 0; }).map(function (p) {
            const comCampo = !!obs[p.id] || obsAberta === p.id;
            return (
              <View key={p.id} style={s.fi} testID={"folha-item-" + p.id}>
                <View style={s.fiLinha}>
                  <Text style={s.fiNome} numberOfLines={2}>{p.name}</Text>
                  <View style={s.pm}>
                    <Pressable onPress={function () { mudar(p.id, -1); }} style={s.pmBtn} testID={"folha-menos-" + p.id} accessibilityRole="button" accessibilityLabel={"Tirar um " + p.name}>
                      <Icon name="minus" size={14} color={Colors.ink2} />
                    </Pressable>
                    <Text style={s.pmQtd} testID={"folha-qtd-" + p.id}>{rodada[p.id]}</Text>
                    <Pressable onPress={function () { mudar(p.id, 1); }} style={s.pmBtn} testID={"folha-mais-" + p.id} accessibilityRole="button" accessibilityLabel={"Mais um " + p.name}>
                      <Icon name="plus" size={14} color={Colors.ink2} />
                    </Pressable>
                  </View>
                </View>
                {comCampo ? (
                  <TextInput
                    value={obs[p.id] || ""}
                    onChangeText={function (t) { setObsAberta(p.id); setObs({ ...obs, [p.id]: t.slice(0, MAX_OBS_DO_ITEM) }); }}
                    autoFocus={obsAberta === p.id}
                    maxLength={MAX_OBS_DO_ITEM}
                    placeholder="Observação"
                    placeholderTextColor={Colors.ink3}
                    style={s.obs}
                    testID={"rodada-obs-" + p.id}
                    accessibilityLabel={"Observação de " + p.name}
                  />
                ) : (
                  <Pressable onPress={function () { setObsAberta(p.id); }} style={s.link} testID={"folha-por-obs-" + p.id} accessibilityRole="button" accessibilityLabel={"Pôr observação em " + p.name}>
                    <Text style={s.linkTxt}>Pôr observação</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
        <View style={s.folhaPe}>{resumoEBotao(true)}</View>
      </View>
    </View>
  );
  const largura = "calc(" + (100 / colunas) + "% - " + ((10 * (colunas - 1)) / colunas) + "px)";

  return (
    <View style={s.tela} testID="tela-nova-rodada">
      <View style={[s.in, celular && s.inCelular]}>
        <View style={s.topo}>
          <Pressable onPress={voltar} hitSlop={10} style={s.voltar} accessibilityLabel="Voltar ao salão" testID="rodada-voltar">
            <Icon name="chevron_left" size={20} color={Colors.ink2} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.hd} numberOfLines={1} testID="rodada-topo">{fechada ? "Comanda " + numero + " · não está mais aberta" : topo}</Text>
            <Text style={s.titulo}>Nova rodada<Text style={{ color: Colors.violet2 }}>.</Text></Text>
          </View>
        </View>
        <View style={s.busca}>
          <Icon name="search" size={15} color={Colors.ink3} />
          <TextInput
            value={busca}
            onChangeText={function (t) { setBusca(t); setCategoria(null); setLimite(PRODUTOS_POR_VEZ); }}
            placeholder="Buscar produto"
            placeholderTextColor={Colors.ink3}
            style={s.buscaInput}
            testID="rodada-busca"
          />
        </View>
        {grupos.length > 1 && (
          <ScrollView horizontal={celular} showsHorizontalScrollIndicator={false} style={s.faixa} contentContainerStyle={[s.faixaIn, !celular && s.faixaQuebra]} keyboardShouldPersistTaps="handled" testID="rodada-categorias">
            {[null as string | null].concat(grupos.map(function (g) { return g.nome; })).map(function (nome) {
              const on = nome === (escolhida ? escolhida.nome : null);
              return (
                <Pressable
                  key={nome === null ? "tudo" : "c-" + nome}
                  onPress={function () { setCategoria(nome); setBusca(""); setLimite(PRODUTOS_POR_VEZ); }}
                  style={s.chipToque}
                  testID={nome === null ? "rodada-cat-tudo" : "rodada-cat-" + nome}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <View style={[s.chip, on && s.chipOn]}>
                    <Text style={[s.chipTxt, on && { color: "#fff" }]} numberOfLines={1}>{nome === null ? "Tudo" : nome}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        <ScrollView style={{ flex: 1, marginTop: 8 }} keyboardShouldPersistTaps="handled">
          {carregandoProdutos && produtos.length === 0 ? (
            <ActivityIndicator color={Colors.violet3} style={{ marginTop: 30 }} />
          ) : blocos.length === 0 ? (
            <Text style={[s.txt, { marginTop: 20 }]}>{busca.trim() ? "Nenhum produto com “" + busca.trim() + "”." : "Nenhum produto cadastrado."}</Text>
          ) : blocos.map(function (g) {
            return (
              <View key={g.nome} style={s.bloco}>
                {!escolhida && grupos.length > 1 && (
                  <View style={s.divisor}>
                    <Text style={s.divisorTxt} testID={"rodada-grupo-" + g.nome}>{g.nome}</Text>
                    <View style={s.regua} />
                  </View>
                )}
                <View style={s.grade}>
                  {g.produtos.map(function (p) {
                    const q2 = rodada[p.id] || 0;
                    return (
                      <View key={p.id} style={[s.pd, { width: largura as any }, q2 > 0 && s.pdSel]}>
                        <Pressable
                          onPress={function () { mudar(p.id, 1); }}
                          style={s.pdToque}
                          testID={"rodada-produto-" + p.id}
                          accessibilityRole="button"
                          accessibilityLabel={"Mais um " + p.name + (q2 > 0 ? ", " + q2 + " na rodada" : "")}
                        >
                          <Text style={s.pdNome} numberOfLines={2}>{p.name}</Text>
                          <Text style={s.pdPreco}>{reais(p.price)}</Text>
                        </Pressable>
                        {q2 > 0 && (
                          <View style={s.pdQtd}>
                            <Pressable
                              onPress={function () { mudar(p.id, -1); }}
                              style={s.menos}
                              testID={"rodada-menos-" + p.id}
                              accessibilityRole="button"
                              accessibilityLabel={"Tirar um " + p.name}
                            >
                              <View style={s.menosIn}><Icon name="minus" size={14} color={Colors.ink} /></View>
                            </Pressable>
                            <View style={s.bolha}><Text style={s.bolhaTxt} testID={"rodada-qtd-" + p.id}>{q2}</Text></View>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })}
          {temMais && <View ref={fimRef} style={{ height: 1 }} />}
        </ScrollView>
        <View style={[s.pe, celular && s.peFixo]} testID="rodada-pe">
          {resumoEBotao(false)}
        </View>
      </View>
      {folha && (Platform.OS === "web"
        ? <WebPortal active>{folhaDaRodada}</WebPortal>
        : <Modal visible transparent animationType="fade" onRequestClose={fecharFolha}>{folhaDaRodada}</Modal>)}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1 },
  in: { flex: 1, width: "100%" as any, maxWidth: 820, alignSelf: "center", paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18 },
  topo: { flexDirection: "row", alignItems: "center", gap: 8 },
  voltar: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginLeft: -8 },
  hd: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: Colors.ink3 },
  titulo: { fontSize: 28, fontWeight: "800", letterSpacing: -1, color: Colors.ink, marginTop: 4 },
  txt: { fontSize: 14, color: Colors.ink2, textAlign: "center" },
  busca: {
    marginTop: 14, height: 46, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2,
    flexDirection: "row", alignItems: "center", paddingHorizontal: 18, gap: 8,
  },
  buscaInput: {
    flex: 1, minWidth: 0, height: 44, fontSize: 15, color: Colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  // Faixa de categorias: 40 px de altura, 44 de toque.
  faixa: { flexGrow: 0, flexShrink: 0, marginTop: 10, marginHorizontal: -18 },
  faixaIn: { flexDirection: "row", gap: 8, paddingHorizontal: 18 },
  // No computador a faixa quebra a linha em vez de cortar na borda.
  faixaQuebra: { flexWrap: "wrap", rowGap: 4 },
  chipToque: { height: 44, justifyContent: "center" },
  chip: {
    height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center",
  },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipTxt: { fontSize: 13, fontWeight: "600", color: Colors.ink2 },
  bloco: { marginBottom: 14 },
  divisor: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4, marginBottom: 8 },
  divisorTxt: { fontSize: 12, fontWeight: "700", color: Colors.ink3 },
  regua: { flex: 1, height: 1, backgroundColor: Colors.border },
  grade: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  // Todos do mesmo tamanho: o nome sempre reserva as 2 linhas.
  pd: { height: 104, borderRadius: 16, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, position: "relative" },
  pdSel: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  pdToque: { flex: 1, padding: 12, justifyContent: "space-between" },
  pdNome: { fontSize: 13.5, lineHeight: 18, height: 36, fontWeight: "600", color: Colors.ink },
  pdPreco: { fontSize: 14, fontWeight: "700", color: Colors.amber },
  pdQtd: { position: "absolute", right: 8, bottom: 3, height: 44, flexDirection: "row", alignItems: "center" },
  menos: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  menosIn: {
    width: 32, height: 32, borderRadius: 11, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2,
    alignItems: "center", justifyContent: "center",
  },
  bolha: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  bolhaTxt: { color: "#fff", fontSize: 13, fontWeight: "700" },
  // A folha "Esta rodada": de baixo no celular, ao lado no computador.
  veu: { flex: 1, height: "100%" as any, justifyContent: "flex-end", backgroundColor: "rgba(8,5,22,0.45)" },
  veuLado: { alignItems: "flex-end" },
  folha: {
    width: "100%" as any, maxHeight: "88%" as any, backgroundColor: Colors.bg2, borderTopWidth: 1, borderTopColor: Colors.border2,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 10,
  },
  lado: { width: 420, maxWidth: "100%" as any, height: "100%" as any, backgroundColor: Colors.bg2, borderLeftWidth: 1, borderLeftColor: Colors.border2, paddingHorizontal: 24, paddingTop: 18 },
  pega: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border2, alignSelf: "center", marginBottom: 4 },
  folhaTopo: { flexDirection: "row", alignItems: "center" },
  folhaTitulo: { flex: 1, fontSize: 16, fontWeight: "700", color: Colors.ink },
  folhaLista: { flexGrow: 0, flexShrink: 1 },
  folhaPe: { paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: Colors.border },
  fi: { paddingVertical: 6 },
  fiLinha: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  fiNome: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: "600", color: Colors.ink },
  pm: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: Colors.border2, borderRadius: 12 },
  pmBtn: { width: 44, height: 42, alignItems: "center", justifyContent: "center" },
  pmQtd: { minWidth: 24, textAlign: "center", fontSize: 14, fontWeight: "700", color: Colors.ink },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  linkTxt: { fontSize: 14, fontWeight: "600", color: Colors.violet3 },
  // 16 px: com menos, o celular dá zoom na tela ao focar.
  obs: {
    marginTop: 4, height: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg3, paddingHorizontal: 12, fontSize: 16, color: Colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  pe: { paddingTop: 8 },
  // Celular: poucos produtos também deixam o rodapé embaixo (minHeight).
  inCelular: { minHeight: "calc(100vh - 116px)" as any, paddingBottom: 0 },
  peFixo: {
    position: "sticky" as any, bottom: 0, zIndex: 5, marginHorizontal: -18, marginTop: 12, paddingTop: 4, paddingHorizontal: 18, paddingBottom: 12,
    backgroundColor: Colors.bg2, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  peLinha: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  peTxt: { flex: 1, minWidth: 0, fontSize: 14, color: Colors.ink2 },
  peTotal: { fontWeight: "700", color: Colors.ink },
  go: { height: 52, borderRadius: 999, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  goTxt: { color: "#fff", fontSize: 16, fontWeight: "700" },
  bGh: { height: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  bGhTxt: { color: Colors.ink, fontWeight: "700", fontSize: 15 },
});
