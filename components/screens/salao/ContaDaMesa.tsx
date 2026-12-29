// ============================================================
// AURA. — Salão (fase 1, 16/12/2026): a conta da mesa (tela 2)
//
// Visual aprovado: index.html da pasta adegas-bares-16-12, tela 2. Gaveta à
// direita no computador, folha de baixo no celular.
//   · rodadas com a hora (cada lançamento é uma rodada, migration 512);
//   · Consumo; "Serviço 10% · opcional, só sobre o consumo" com "Tirar"
//     (fixo em 10%, nunca sobre o couvert); "Couvert artístico" com
//     "Ajustar" (mudar um couvert que já existia pede o motivo); Total; Por
//     pessoa;
//   · "Imprimir conta" (o cupom de conferência de sempre, com o couvert),
//     "Dividir" e "Cobrar no Caixa": a cobrança é a do Caixa, pelo fluxo que
//     já existe (/pdv?comanda=N&taxa=10|0, &modo=dividir);
//   · mesa com várias comandas: uma aba por comanda e "Juntar" (rota juntar)
//     antes de cobrar a mesa inteira;
//   · "Mudar": trocar de mesa (ou ir para o balcão) e o número de pessoas.
// 17/12/2026 (fase 2, Bar e cozinha): cada rodada ganha o selo do preparo
// ("Preparando", "Pronto", "Entregue", pelos itens que vão para o bar ou a
// cozinha) e cada item mostra a observação. Backend sem a fase 2: sem selo.
// A conta se atualiza a cada 15 s.
// 29/12/2026 (qa-ad-05, desenho da Nina): tocar no item abre, logo abaixo, as
// ações dele: marcar ou desfazer a entrega (só o que vai para o bar ou a
// cozinha) e cancelar com motivo, na caixa que o Caixa já usa. Um item aberto
// por vez. O cancelado fica riscado no fim da rodada, fora da conta.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { Modal, View, Text, StyleSheet, Pressable, TextInput, Platform, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { WebPortal } from "@/components/WebPortal";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { CaixaDoMotivo, imprimirOConsumo, chaveDasComandas } from "@/components/screens/pdv/ComandaModals";
import { TOM } from "@/components/painel-vidro/tons";
import { comandaApi } from "@/services/comandaApi";
import { preparoApi } from "@/services/preparoApi";
import { salaoApi, chaveDaComandaNoSalao } from "@/services/salaoApi";
import {
  htmlDoConsumo, rotuloDaComanda, TAXA_DE_SERVICO_PCT, valorDigitado, valorNoCampo,
  motivoDoCancelamento, MAX_MOTIVO_DO_CANCELAMENTO, couvertPago, servicoVemMarcado, textoDoCancelado, type Comanda, type ItemDaComanda,
} from "@/utils/comanda";
import {
  contaDaComanda, rodadasDaComanda, reais, rotuloDaMesa, numeroDaMesa, textoDePessoas, horaCurta, textoDoCouvert,
  type MesaDoSalao, type ComandaNoSalao,
} from "@/utils/salao";
import { estadoDaRodada, textoDoEstadoDaRodada, textoDoPreparoDoItem, obsDoItem, ATUALIZA_PREPARO_MS } from "@/utils/preparo";

export type AlvoDaConta = { mesa: MesaDoSalao } | { comanda: ComandaNoSalao };

type Props = {
  companyId: string;
  loja: string;
  alvo: AlvoDaConta;
  /** Todas as mesas (para "Mudar"). */
  mesas: MesaDoSalao[];
  onClose: () => void;
  /** O salão mudou (couvert, juntar, mudar de mesa): recarrega. */
  onMudou: () => void;
};

/** Abaixo disto a conta vira folha de baixo (celular). */
const LARGURA_DA_GAVETA = 768;

/** A rota do Caixa que cobra esta comanda pelo fluxo de sempre. */
export function rotaDeCobrar(numero: number, comServico: boolean, dividir?: boolean): string {
  return "/pdv?comanda=" + numero + "&taxa=" + (comServico ? TAXA_DE_SERVICO_PCT : 0) + (dividir ? "&modo=dividir" : "");
}

/** O motivo do 409 do juntar em português. */
export function erroDoJuntar(e: any, origem: number): string {
  const code = e?.data?.code;
  if (code === "COUVERT_DIFERENTE") return "As comandas têm couvert de valor diferente. Ajuste o couvert antes de juntar.";
  if (code === "COMANDA_PARCIAL") return "A comanda " + origem + " já teve parte cobrada e não pode ser juntada.";
  return textoDoErro(e, "Não deu para juntar a comanda " + origem + ".");
}

type Painel = "couvert" | "mudar" | "juntar" | null;

export function ContaDaMesa(props: Props) {
  const { companyId, loja, alvo, mesas, onClose, onMudou } = props;
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const gaveta = width >= LARGURA_DA_GAVETA;

  const daMesa = "mesa" in alvo ? alvo.mesa : null;
  const lista = useMemo(function () {
    const cs = daMesa ? (daMesa.comandas || []) : [(alvo as { comanda: ComandaNoSalao }).comanda];
    return cs.slice().sort(function (a, b) { return a.number - b.number; });
  }, [alvo]);
  const [sel, setSel] = useState<number>(lista[0] ? lista[0].number : 0);
  useEffect(function () {
    if (lista.length > 0 && !lista.some(function (c) { return c.number === sel; })) setSel(lista[0].number);
  }, [lista]);

  const q = useQuery({
    queryKey: chaveDaComandaNoSalao(companyId, sel),
    queryFn: () => comandaApi.get(companyId, sel),
    enabled: !!companyId && sel > 0,
    staleTime: 0,
    refetchInterval: ATUALIZA_PREPARO_MS,
  });
  const c: Comanda | null = q.data?.comanda || null;

  // A mesa nasce com os 10%, o balcão não (a regra é uma só: servicoVemMarcado).
  // null = quem cobra ainda não mexeu.
  const [servicoEscolhido, setServicoEscolhido] = useState<boolean | null>(null);
  const comServico = servicoEscolhido ?? (!!daMesa || servicoVemMarcado(c));
  const [painel, setPainel] = useState<Painel>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O item aberto (um por vez) e a caixa do motivo dele.
  const [itemAberto, setItemAberto] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [motivoItem, setMotivoItem] = useState("");
  // Couvert
  const [valor, setValor] = useState("");
  const [pessoasCv, setPessoasCv] = useState(1);
  const [motivo, setMotivo] = useState("");
  // Mudar
  const [destino, setDestino] = useState<string | null>(null);
  const [pessoasM, setPessoasM] = useState(1);
  // O número de pessoas que o painel "Mudar" mostrou ao abrir. Só vai no
  // PATCH se o garçom mexeu nele (comanda sem pessoas abre com 1 na tela).
  const [pessoasNaAbertura, setPessoasNaAbertura] = useState(1);

  useEffect(function () { setPainel(null); setErro(null); tocarItem(null); }, [sel]);

  // Esc fecha (computador).
  useEffect(function () {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    function tecla(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", tecla);
    return function () { window.removeEventListener("keydown", tecla); };
  }, [onClose]);

  const conta = c ? contaDaComanda(c, comServico) : null;
  const rodadas = c ? rodadasDaComanda(c.items, c.cancelled_items) : [];
  // Couvert já cobrado numa venda (`couvert.pago`): fica fora do total e da
  // divisão (contaDaComanda já dá 0) e não se ajusta mais.
  const cvPago = !!c && couvertPago(c.couvert);
  const temCouvert = !!c && !cvPago && !!c.couvert && (Number(c.couvert.unit) || 0) > 0;
  const podeCobrar = !!conta && (conta.consumo > 0 || conta.couvert > 0);

  function atualizou(nova?: Comanda) {
    if (nova) qc.setQueryData(chaveDaComandaNoSalao(companyId, nova.number), { comanda: nova });
    else qc.invalidateQueries({ queryKey: chaveDaComandaNoSalao(companyId, sel) });
    qc.invalidateQueries({ queryKey: chaveDasComandas(companyId) });
    onMudou();
  }

  // ── Ações do item ──
  function tocarItem(id: string | null) {
    setItemAberto(id); setCancelando(false); setMotivoItem("");
  }
  function noItem(p: Promise<unknown>, aviso: string, falhou: string) {
    setOcupado(true);
    p.then(function (r: any) { tocarItem(null); atualizou(r?.comanda); toast.success(aviso); })
      // O item pode ter mudado em outro aparelho: a conta é lida de novo.
      .catch(function (e: any) { toast.error(textoDoErro(e, falhou)); atualizou(); })
      .finally(function () { setOcupado(false); qc.invalidateQueries({ queryKey: ["preparo", companyId] }); });
  }
  function entrega(it: ItemDaComanda, entregue: boolean) {
    if (!c || ocupado || !it.preparo) return;
    const alvo = { comanda_id: c.id, rodada: Number(it.rodada), setor: it.preparo.setor, item_id: it.id };
    if (entregue) noItem(preparoApi.entregueItem(companyId, alvo), "Item entregue.", "Não deu para marcar a entrega.");
    else noItem(preparoApi.desfazerItem(companyId, alvo), "Entrega desfeita.", "Não deu para desfazer a entrega.");
  }
  function cancelarItem(it: ItemDaComanda) {
    const m = motivoDoCancelamento(motivoItem);
    if (!c || ocupado || !m) return;
    noItem(comandaApi.removeItem(companyId, c.number, it.id, m), "Item cancelado.", "Não deu para cancelar o item.");
  }

  // ── Couvert ──
  function abrirCouvert() {
    if (!c) return;
    setValor(temCouvert && c.couvert ? valorNoCampo(Number(c.couvert.unit)) : "");
    setPessoasCv(Math.max(1, Number(c.couvert?.pessoas) || Number(c.pessoas) || 1));
    setMotivo(""); setErro(null); setPainel("couvert");
  }
  function salvarCouvert(tirar: boolean) {
    if (!c || ocupado) return;
    const unit = tirar ? 0 : valorDigitado(valor);
    if (!tirar && !(unit && unit > 0)) { setErro("Digite o valor por pessoa."); return; }
    const m = motivoDoCancelamento(motivo);
    if (temCouvert && !m) { setErro("Diga o motivo do ajuste."); return; }
    setOcupado(true); setErro(null);
    salaoApi.couvert(companyId, c.number, { unit: unit || 0, pessoas: pessoasCv, ...(m ? { motivo: m } : {}) })
      .then(function (r) { setPainel(null); atualizou(r.comanda); toast.success(tirar ? "Couvert tirado" : "Couvert salvo"); })
      .catch(function (e: any) {
        const code = e?.data?.code;
        if (code === "COUVERT_JA_COBRADO") {
          // Alguém cobrou o couvert enquanto a conta estava aberta: a frase
          // é a do servidor e a conta recarrega (passa a mostrar "Couvert pago").
          setPainel(null);
          atualizou();
          toast.error(String(e?.data?.error || "").trim() || "O couvert desta comanda já foi cobrado.");
          return;
        }
        setErro(code === "COUVERT_SEM_MOTIVO" ? "Diga o motivo do ajuste." : textoDoErro(e, "Não deu para salvar o couvert."));
      })
      .finally(function () { setOcupado(false); });
  }

  // ── Mudar de mesa / pessoas ──
  const livres = mesas.filter(function (m) { return (m.comandas || []).length === 0; });
  function abrirMudar() {
    if (!c) return;
    setDestino(c.mesa ? c.mesa.id : (daMesa ? daMesa.id : null));
    const iniciais = Math.max(1, Number(c.pessoas) || 1);
    setPessoasM(iniciais);
    setPessoasNaAbertura(iniciais);
    setErro(null); setPainel("mudar");
  }
  function salvarMudar() {
    if (!c || ocupado) return;
    const atual = c.mesa ? c.mesa.id : (daMesa ? daMesa.id : null);
    const dados: { mesa_id?: string | null; pessoas?: number } = {};
    if (destino !== atual) dados.mesa_id = destino;
    // Revisão da fase 3: o PATCH leva só o que o garçom mudou. Comparar com
    // c.pessoas mandava `pessoas: 1` na troca de mesa de comanda sem pessoas
    // (juntadas), o que derrubava o couvert dela.
    if (pessoasM !== pessoasNaAbertura) dados.pessoas = pessoasM;
    if (Object.keys(dados).length === 0) { setPainel(null); return; }
    setOcupado(true); setErro(null);
    salaoApi.mudarComanda(companyId, c.number, dados)
      .then(function (r) {
        setPainel(null);
        if ("mesa_id" in dados) {
          const m = mesas.find(function (x) { return x.id === destino; });
          toast.success("Comanda " + c.number + (m ? " agora na " + rotuloDaMesa(m.numero) : " agora no balcão"));
          // A mesa daqui pode ter ficado vazia: a conta fecha e o salão mostra onde ela está.
          if (daMesa && lista.length === 1) onClose();
        }
        atualizou(r.comanda);
      })
      .catch(function (e: any) { setErro(textoDoErro(e, "Não deu para mudar a comanda.")); })
      .finally(function () { setOcupado(false); });
  }

  // ── Juntar ──
  const outras = lista.filter(function (x) { return x.number !== sel; });
  async function juntar() {
    if (ocupado || outras.length === 0) return;
    setOcupado(true); setErro(null);
    let ultima: Comanda | undefined;
    for (const o of outras) {
      try {
        const r = await salaoApi.juntar(companyId, o.number, sel);
        ultima = r.comanda;
      } catch (e: any) {
        setErro(erroDoJuntar(e, o.number));
        setOcupado(false);
        atualizou(ultima);
        return;
      }
    }
    setOcupado(false); setPainel(null);
    toast.success("Comandas juntadas na " + sel);
    atualizou(ultima);
  }

  // ── Rodapé ──
  function imprimir() {
    if (!c) return;
    imprimirOConsumo(htmlDoConsumo({ comanda: c, loja: loja, taxaPct: comServico ? TAXA_DE_SERVICO_PCT : 0 }));
  }
  function irParaOCaixa(dividir: boolean) {
    if (!c || !podeCobrar) return;
    onClose();
    router.push(rotaDeCobrar(c.number, comServico, dividir) as any);
  }

  // ── Cabeçalho ──
  const pessoasDoTitulo = daMesa ? (Number(daMesa.pessoas) || Number(c?.pessoas) || 0) : (Number(c?.pessoas) || 0);
  const titulo = daMesa
    ? rotuloDaMesa(daMesa.numero) + (pessoasDoTitulo > 0 ? " · " + textoDePessoas(pessoasDoTitulo) : "")
    : "Comanda " + rotuloDaComanda(lista[0] ? lista[0].number : sel, lista[0] ? lista[0].name : null);
  const desde = c ? horaCurta(c.opened_at) : (lista[0] ? horaCurta(lista[0].opened_at) : "");

  const cabecalho = (
    <View style={[s.dh, !gaveta && s.dhSheet]}>
      <View style={s.dhTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {!!desde && <Text style={s.hd}>Aberta às {desde}</Text>}
          <Text style={s.dhTitulo} testID="conta-titulo" numberOfLines={1}>{titulo}</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={s.x} accessibilityLabel="Fechar a conta" testID="conta-fechar">
          <Icon name="x" size={16} color={Colors.ink3} />
        </Pressable>
      </View>
      <View style={s.dhAcoes}>
        <Pressable onPress={function () { onClose(); router.push(("/salao/rodada?comanda=" + sel) as any); }} style={[s.bMini, s.bMiniGo]} testID="conta-nova-rodada" accessibilityRole="button">
          <Icon name="plus" size={13} color="#fff" />
          <Text style={[s.bMiniTxt, { color: "#fff" }]}>Nova rodada</Text>
        </Pressable>
        <Pressable onPress={painel === "mudar" ? function () { setPainel(null); } : abrirMudar} style={s.bMini} testID="conta-mudar" accessibilityRole="button">
          <Text style={s.bMiniTxt}>Mudar mesa ou pessoas</Text>
        </Pressable>
      </View>
      {lista.length > 1 && (
        <View style={s.abas} testID="conta-abas">
          {lista.map(function (x) {
            const on = x.number === sel;
            return (
              <Pressable key={x.id} onPress={function () { setSel(x.number); }} style={[s.aba, on && s.abaOn]} testID={"conta-aba-" + x.number} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[s.abaTxt, on && { color: "#fff" }]} numberOfLines={1}>{"Comanda " + rotuloDaComanda(x.number, x.name)}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={function () { setErro(null); setPainel(painel === "juntar" ? null : "juntar"); }} style={s.bMini} testID="conta-juntar" accessibilityRole="button">
            <Text style={s.bMiniTxt}>Juntar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  let corpo: React.ReactNode;
  if (q.isLoading && !c) {
    corpo = <View style={s.vazio}><ActivityIndicator color={Colors.violet3} /></View>;
  } else if (!c) {
    corpo = (
      <View style={s.vazio} testID="conta-erro">
        <Text style={s.vazioTxt}>Não deu para abrir a comanda {sel}.</Text>
        <Pressable onPress={function () { q.refetch(); }} style={[s.bMini, { marginTop: 12 }]}><Text style={s.bMiniTxt}>Tentar de novo</Text></Pressable>
      </View>
    );
  } else {
    corpo = (
      <>
        {painel === "juntar" && (
          <View style={[s.box, s.boxAviso]} testID="conta-juntar-confirma">
            <Text style={s.txt}>
              {"Juntar " + (outras.length === 1 ? "a comanda " + outras[0].number : "as comandas " + outras.map(function (o) { return o.number; }).join(", ")) +
                " na " + sel + "? Os itens passam para a " + sel + " e " + (outras.length === 1 ? "a outra fecha" : "as outras fecham") + "."}
            </Text>
            <View style={s.linhaBtns}>
              <Pressable onPress={function () { setPainel(null); }} style={s.bMini}><Text style={s.bMiniTxt}>Voltar</Text></Pressable>
              <Pressable onPress={juntar} disabled={ocupado} style={[s.bMini, s.bMiniGo]} testID="conta-juntar-ok"><Text style={[s.bMiniTxt, { color: "#fff" }]}>Juntar</Text></Pressable>
            </View>
          </View>
        )}

        {painel === "mudar" && (
          <View style={s.box} testID="conta-mudar-painel">
            <Text style={s.hd}>Mesa</Text>
            <View style={s.chips}>
              {mesas.filter(function (m) { return m.id === destino || livres.some(function (l) { return l.id === m.id; }) || (c.mesa && c.mesa.id === m.id) || (daMesa && daMesa.id === m.id); })
                .sort(function (a, b) { return a.numero - b.numero; })
                .map(function (m) {
                  const on = destino === m.id;
                  return (
                    <Pressable key={m.id} onPress={function () { setDestino(m.id); }} style={[s.chip, on && s.chipOn]} testID={"conta-mudar-mesa-" + m.numero}>
                      <Text style={[s.chipTxt, on && { color: "#fff" }]}>{numeroDaMesa(m.numero)}</Text>
                    </Pressable>
                  );
                })}
              <Pressable onPress={function () { setDestino(null); }} style={[s.chip, destino === null && s.chipOn]} testID="conta-mudar-balcao">
                <Text style={[s.chipTxt, destino === null && { color: "#fff" }]}>Balcão</Text>
              </Pressable>
            </View>
            <Text style={[s.hd, { marginTop: 10 }]}>Pessoas</Text>
            <Passo valor={pessoasM} onChange={setPessoasM} rotulo="pessoa" />
            <View style={s.linhaBtns}>
              <Pressable onPress={function () { setPainel(null); }} style={s.bMini}><Text style={s.bMiniTxt}>Cancelar</Text></Pressable>
              <Pressable onPress={salvarMudar} disabled={ocupado} style={[s.bMini, s.bMiniGo]} testID="conta-mudar-salvar"><Text style={[s.bMiniTxt, { color: "#fff" }]}>Salvar</Text></Pressable>
            </View>
          </View>
        )}

        {c.parcial === true && (
          <Text style={s.nota} testID="conta-parcial">Parte desta comanda já foi cobrada ({reais(Number(c.paid_subtotal) || 0)}). Aqui está o que falta.</Text>
        )}

        {rodadas.length === 0 && <Text style={s.nota}>Nenhum item lançado ainda.</Text>}
        {rodadas.map(function (r, idx) {
          const estado = estadoDaRodada(r.itens);
          const rid = r.rodada == null ? "antes" : String(r.rodada);
          return (
            <View key={String(r.rodada) + "-" + idx} style={s.box} testID={"conta-rodada-" + rid}>
              <View style={s.row}>
                <Text style={[s.hd, { flex: 1 }]}>{r.rodada == null ? "Itens" : "Rodada " + r.rodada + (r.hora ? " · " + r.hora : "")}</Text>
                {estado && (
                  <View style={[s.selo, estado === "preparando" ? s.seloWt : s.seloOk]} testID={"conta-rodada-estado-" + rid}>
                    <Text style={[s.seloTxt, { color: estado === "preparando" ? Colors.amber : Colors.green }]}>{textoDoEstadoDaRodada(estado)}</Text>
                  </View>
                )}
              </View>
              {r.itens.map(function (it) {
                const obs = obsDoItem(it.obs);
                const preparo = textoDoPreparoDoItem(it.preparo);
                const entregue = it.preparo?.status === "entregue";
                const aberto = itemAberto === it.id;
                const nome = String(it.quantity).replace(".", ",") + "× " + it.name;
                // Só com o servidor que marca a entrega de um item (ele manda `entregue_em`).
                const daParaMarcar = !!it.preparo && it.preparo.entregue_em !== undefined && it.rodada != null;
                return (
                  <View key={it.id}>
                    <Pressable
                      onPress={function () { tocarItem(aberto ? null : it.id); }}
                      style={[s.item, aberto && s.itemAberto]}
                      testID={"conta-item-" + it.id}
                      accessibilityRole="button"
                      accessibilityLabel={"Ações de " + nome}
                      accessibilityState={{ expanded: aberto }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.itemTxt} numberOfLines={2}>{nome}</Text>
                        {(!!preparo || !!obs) && (
                          <Text style={s.itemSub}>
                            {!!preparo && <Text style={entregue && { color: TOM.bom.texto }} testID={"conta-item-preparo-" + it.id}>{preparo}</Text>}
                            {!!preparo && !!obs && " · "}
                            {!!obs && <Text testID={"conta-item-obs-" + it.id}>{obs}</Text>}
                          </Text>
                        )}
                      </View>
                      <Text style={s.rowVal}>{reais(it.total)}</Text>
                      <View style={[s.itemMais, !aberto && s.itemPontos]}>
                        <Icon name={aberto ? "chevron_up" : "more_vertical"} size={18} color={aberto ? Colors.violet3 : Colors.ink3} />
                      </View>
                    </Pressable>
                    {aberto && !cancelando && (
                      <View style={s.itemAcoes} testID={"conta-item-acoes-" + it.id}>
                        {daParaMarcar && (
                          <Pressable
                            onPress={function () { entrega(it, !entregue); }}
                            disabled={ocupado}
                            style={[s.itemBtn, { flexGrow: 1 }, !entregue && { backgroundColor: TOM.bom.fundo, borderColor: TOM.bom.linha }, ocupado && s.off]}
                            testID={entregue ? "conta-item-desfazer" : "conta-item-entregue"}
                            accessibilityRole="button"
                          >
                            <Text style={[s.itemBtnTxt, !entregue && { color: TOM.bom.texto }]}>{entregue ? "Desfazer entregue" : "Marcar como entregue"}</Text>
                          </Pressable>
                        )}
                        <Pressable
                          onPress={function () { setMotivoItem(""); setCancelando(true); }}
                          disabled={ocupado}
                          style={[s.itemBtn, !daParaMarcar && { flexGrow: 1 }, { backgroundColor: TOM.ruim.fundo, borderColor: TOM.ruim.linha }, ocupado && s.off]}
                          testID="conta-item-cancelar"
                          accessibilityRole="button"
                        >
                          <Text style={[s.itemBtnTxt, { color: TOM.ruim.texto }]}>Cancelar item</Text>
                        </Pressable>
                      </View>
                    )}
                    {aberto && cancelando && (
                      <CaixaDoMotivo
                        testID="conta-motivo"
                        titulo="Por que cancelar este item?"
                        acao="Cancelar item"
                        voltar="Voltar"
                        tom={TOM.ruim}
                        motivo={motivoItem}
                        onMotivo={setMotivoItem}
                        onConfirmar={function () { cancelarItem(it); }}
                        onVoltar={function () { setCancelando(false); setMotivoItem(""); }}
                        ocupado={ocupado}
                      />
                    )}
                  </View>
                );
              })}
              {r.cancelados.map(function (it) {
                return (
                  <View key={it.id} style={s.item} testID={"conta-cancelado-" + it.id}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.itemTxt, s.riscado]} numberOfLines={2}>{String(it.quantity).replace(".", ",")}× {it.name}</Text>
                      <Text style={s.itemSub}>{textoDoCancelado(it)}</Text>
                    </View>
                    <Text style={[s.rowVal, s.riscado]}>{reais(it.total)}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}

        {conta && (
          <View style={s.box} testID="conta-totais">
            <View style={s.row}>
              <Text style={s.totLbl}>Consumo</Text>
              <Text style={s.rowVal} testID="conta-consumo">{reais(conta.consumo)}</Text>
            </View>
            <View style={s.row}>
              <Text style={s.totLbl}>Serviço {TAXA_DE_SERVICO_PCT}% · opcional, só sobre o consumo</Text>
              <Pressable onPress={function () { setServicoEscolhido(!comServico); }} style={s.tg} testID="conta-servico" accessibilityRole="button">
                <Text style={s.tgTxt}>{comServico ? "Tirar" : daMesa ? "Pôr de volta" : "Pôr"}</Text>
              </Pressable>
              <Text style={s.rowVal} testID="conta-servico-valor">{comServico ? reais(conta.servico) : "—"}</Text>
            </View>
            {cvPago ? (
              <View style={s.row} testID="conta-couvert-pago">
                <Text style={[s.totLbl, { color: Colors.ink3 }]}>Couvert pago</Text>
              </View>
            ) : (
            <View style={s.row}>
              <Text style={s.totLbl}>Couvert artístico{temCouvert && c.couvert ? <> · <Text style={s.junto}>{textoDoCouvert(c.couvert)}</Text></> : null}</Text>
              <Pressable onPress={painel === "couvert" ? function () { setPainel(null); } : abrirCouvert} style={s.tg} testID="conta-couvert" accessibilityRole="button">
                <Text style={s.tgTxt}>{temCouvert ? "Ajustar" : "Lançar"}</Text>
              </Pressable>
              <Text style={s.rowVal} testID="conta-couvert-valor">{temCouvert ? reais(conta.couvert) : "—"}</Text>
            </View>
            )}
            {painel === "couvert" && !cvPago && (
              <View style={s.cvBox} testID="conta-couvert-painel">
                <View style={s.cvLinha}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.hd}>Valor por pessoa</Text>
                    <TextInput value={valor} onChangeText={setValor} placeholder="15,00" placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" style={s.input} testID="conta-couvert-unit" />
                  </View>
                  <View>
                    <Text style={s.hd}>Pessoas</Text>
                    <Passo valor={pessoasCv} onChange={setPessoasCv} rotulo="pessoa" />
                  </View>
                </View>
                {temCouvert && (
                  <>
                    <Text style={[s.hd, { marginTop: 8 }]}>Motivo do ajuste</Text>
                    <TextInput
                      value={motivo}
                      onChangeText={function (t) { setMotivo(t.slice(0, MAX_MOTIVO_DO_CANCELAMENTO)); }}
                      placeholder="Ex.: chegaram depois do show"
                      placeholderTextColor={Colors.ink3}
                      style={s.input}
                      testID="conta-couvert-motivo"
                    />
                  </>
                )}
                <View style={s.linhaBtns}>
                  {temCouvert && (
                    <Pressable onPress={function () { salvarCouvert(true); }} disabled={ocupado} style={s.bMini} testID="conta-couvert-tirar"><Text style={s.bMiniTxt}>Tirar o couvert</Text></Pressable>
                  )}
                  <Pressable onPress={function () { setPainel(null); }} style={s.bMini}><Text style={s.bMiniTxt}>Cancelar</Text></Pressable>
                  <Pressable onPress={function () { salvarCouvert(false); }} disabled={ocupado} style={[s.bMini, s.bMiniGo]} testID="conta-couvert-salvar"><Text style={[s.bMiniTxt, { color: "#fff" }]}>Salvar</Text></Pressable>
                </View>
              </View>
            )}
            <View style={[s.row, s.rowTotal]}>
              <Text style={s.totalLbl}>Total</Text>
              <Text style={s.totalVal} testID="conta-total">{reais(conta.total)}</Text>
            </View>
            {conta.porPessoa != null && (
              <View style={s.row}>
                <Text style={s.totLbl}>Por pessoa</Text>
                <Text style={s.rowVal} testID="conta-por-pessoa">{reais(conta.porPessoa)}</Text>
              </View>
            )}
          </View>
        )}
        {!!erro && <Text style={s.erro} testID="conta-erro-msg">{erro}</Text>}
      </>
    );
  }

  const rodape = (
    <View style={[s.df, !gaveta && s.dfSheet]}>
      <Pressable onPress={imprimir} disabled={!c} style={[s.btn, s.btnGh]} testID="conta-imprimir" accessibilityRole="button">
        <Text style={s.btnGhTxt}>Imprimir conta</Text>
      </Pressable>
      <Pressable onPress={function () { irParaOCaixa(true); }} disabled={!podeCobrar} style={[s.btn, s.btnGh, !podeCobrar && s.off]} testID="conta-dividir" accessibilityRole="button">
        <Text style={s.btnGhTxt}>Dividir</Text>
      </Pressable>
      <Pressable onPress={function () { irParaOCaixa(false); }} disabled={!podeCobrar} style={[s.btn, s.btnGo, !podeCobrar && s.off]} testID="conta-cobrar" accessibilityRole="button">
        <Text style={s.btnGoTxt}>Cobrar no Caixa</Text>
      </Pressable>
    </View>
  );

  const tela = (
    <View style={s.overlay} testID="conta-da-mesa">
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Fechar a conta" />
      <View style={gaveta ? s.drawer : s.sheet} accessibilityRole={"dialog" as any} accessibilityLabel={titulo}>
        {!gaveta && <View style={s.grab} />}
        {cabecalho}
        <ScrollView style={gaveta ? { flex: 1 } : s.scrollFolha} contentContainerStyle={[s.db, !gaveta && s.dbSheet]} keyboardShouldPersistTaps="handled">
          {corpo}
        </ScrollView>
        {rodape}
      </View>
    </View>
  );

  if (Platform.OS === "web") return <WebPortal active>{tela}</WebPortal>;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>{tela}</Modal>;
}

function Passo(props: { valor: number; onChange: (n: number) => void; rotulo: string }) {
  return (
    <View style={s.passo}>
      <Pressable onPress={function () { props.onChange(Math.max(1, props.valor - 1)); }} style={s.passoBtn} accessibilityLabel={"Menos uma " + props.rotulo}>
        <Icon name="minus" size={14} color={Colors.ink} />
      </Pressable>
      <Text style={s.passoNum}>{props.valor}</Text>
      <Pressable onPress={function () { props.onChange(Math.min(99, props.valor + 1)); }} style={s.passoBtn} accessibilityLabel={"Mais uma " + props.rotulo}>
        <Icon name="plus" size={14} color={Colors.ink} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: {
    position: (Platform.OS === "web" ? "fixed" : "absolute") as any,
    top: 0, left: 0, right: 0, bottom: 0,
    flexDirection: "row", justifyContent: "flex-end", alignItems: "flex-end",
  },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  drawer: {
    width: 540, maxWidth: "100%" as any, height: "100%" as any,
    backgroundColor: Colors.bg2, borderLeftWidth: 1, borderLeftColor: Colors.border2,
    display: "flex" as any, flexDirection: "column",
  },
  sheet: {
    width: "100%" as any, maxHeight: "94%" as any,
    backgroundColor: Colors.bg2, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderTopWidth: 1, borderTopColor: Colors.border2,
    display: "flex" as any, flexDirection: "column", overflow: "hidden" as any,
  },
  scrollFolha: { flexGrow: 0, flexShrink: 1 },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border2, alignSelf: "center", marginTop: 8 },
  dh: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 10 },
  dhSheet: { paddingHorizontal: 16, paddingTop: 12 },
  dhTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dhTitulo: { fontSize: 27, fontWeight: "800", letterSpacing: -0.9, color: Colors.ink, marginTop: 4 },
  dhAcoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hd: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: Colors.ink3 },
  x: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  abas: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  aba: { height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, justifyContent: "center", maxWidth: 220 },
  abaOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  abaTxt: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  db: { paddingHorizontal: 24, paddingVertical: 14, gap: 10 },
  dbSheet: { paddingHorizontal: 16 },
  box: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, gap: 4 },
  boxAviso: { borderColor: Colors.amber },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 30 },
  rowVal: { fontSize: 14, fontWeight: "700", color: Colors.ink, marginLeft: "auto" as any, flexShrink: 0 },
  junto: { whiteSpace: "nowrap" } as any,
  totLbl: { flexShrink: 1, fontSize: 14, color: Colors.ink2 },
  selo: { height: 22, paddingHorizontal: 9, borderRadius: 999, borderWidth: 1.5, justifyContent: "center" },
  seloOk: { borderColor: Colors.green },
  seloWt: { borderColor: Colors.amber },
  seloTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase" },
  // O item da rodada: a linha inteira é o toque (44 px ou mais).
  item: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingVertical: 4 },
  itemAberto: { backgroundColor: Colors.violetD, borderRadius: 12, marginHorizontal: -8, paddingHorizontal: 8 },
  itemTxt: { fontSize: 14, fontWeight: "500", color: Colors.ink },
  itemSub: { fontSize: 12.5, color: Colors.ink3, marginTop: 1 },
  itemMais: { width: 28, height: 32, alignItems: "center", justifyContent: "center" },
  itemPontos: { transform: [{ rotate: "90deg" }] },
  itemAcoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8, paddingBottom: 6 },
  itemBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  itemBtnTxt: { fontSize: 13.5, fontWeight: "600", color: Colors.ink },
  riscado: { textDecorationLine: "line-through", color: Colors.ink3 },
  tg: { height: 30, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, justifyContent: "center" },
  tgTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase", color: Colors.ink2 },
  rowTotal: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 6, paddingTop: 8 },
  totalLbl: { fontSize: 16, fontWeight: "800", color: Colors.ink },
  totalVal: { fontSize: 28, fontWeight: "800", letterSpacing: -0.6, color: Colors.amber, marginLeft: "auto" as any },
  cvBox: { marginVertical: 6, padding: 12, borderRadius: 12, backgroundColor: Colors.bg, borderWidth: 1, borderColor: Colors.border2, gap: 6 },
  cvLinha: { flexDirection: "row", gap: 12, alignItems: "flex-end", flexWrap: "wrap" },
  input: {
    height: 42, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2, paddingHorizontal: 12, fontSize: 15, color: Colors.ink, marginTop: 6,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  passo: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  passoBtn: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  passoNum: { minWidth: 28, textAlign: "center", fontSize: 18, fontWeight: "800", color: Colors.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  chip: { minWidth: 48, height: 42, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipTxt: { fontSize: 15, fontWeight: "800", color: Colors.ink },
  linhaBtns: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 10 },
  bMini: { height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  bMiniGo: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  bMiniTxt: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  txt: { fontSize: 14, color: Colors.ink, lineHeight: 20 },
  nota: { fontSize: 13, color: Colors.ink3, lineHeight: 19 },
  erro: { fontSize: 13, color: Colors.red },
  vazio: { alignItems: "center", paddingVertical: 50 },
  vazioTxt: { fontSize: 14, color: Colors.ink3 },
  df: { flexDirection: "row", gap: 10, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 18, borderTopWidth: 1, borderTopColor: Colors.border },
  dfSheet: { paddingHorizontal: 16, flexWrap: "wrap" },
  btn: { height: 44, paddingHorizontal: 18, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  btnGh: { borderWidth: 1.5, borderColor: Colors.border2 },
  btnGhTxt: { color: Colors.ink, fontWeight: "700", fontSize: 15 },
  btnGo: { flex: 1, minWidth: 150, backgroundColor: Colors.violet },
  btnGoTxt: { color: "#fff", fontWeight: "700", fontSize: 15 },
  off: { opacity: 0.5 },
});
