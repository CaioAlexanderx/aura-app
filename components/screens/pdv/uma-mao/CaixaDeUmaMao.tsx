// ============================================================
// AURA. — Caixa de uma mão (31/12/2026, desenho aprovado F5)
//
// Outra forma de mostrar o Caixa no celular: a câmera, a peça lida, a forma de
// pagamento e dois botões, com o que se toca do meio da tela para baixo.
//
// Não há segunda venda aqui. O carrinho, a leitura, as perguntas (vencido,
// reservado, com clientes), o troco e o registro são os do usePdvState: esta
// tela só chama `handleScan`, `handleAddProduct`, `cartProps.onPay` e
// `cartProps.onFinalize`. As janelas de sempre (PdvModals) e a tela de venda
// concluída são montadas pelo pdv.tsx, como no Caixa de hoje.
//
// A câmera só fica ligada enquanto se procura uma etiqueta: lê uma vez e
// desliga (useLeitorDaCamera); com qualquer janela aberta ou a venda sendo
// registrada, desliga também.
// ============================================================
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, Text, View, Pressable, useWindowDimensions } from "react-native";
import { toast } from "@/components/Toast";
import { BotaoCheio, D, Trilho } from "@/components/artes/pecas";
import { useAlturaDaArea } from "@/components/artes/TelaAvisarClientes";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { numero } from "@/components/painel-vidro/pecas";
import { cartaoPrincipal } from "@/components/painel-vidro/tons";
import { C, ESTILO_PONTO, WEB, estiloTitulo, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { cameraDoCaixaDisponivel } from "@/components/screens/pdv/CameraDoCaixa";
import { LinhaSemCadastro } from "@/components/screens/pdv/VenderSemCadastro";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { PAY_METHODS, type usePdvState } from "@/hooks/usePdvState";
import { itemQueEntrou } from "@/utils/atalhosDoCaixa";
import {
  TEXTOS_DE_UMA_MAO as T, fotoDaPeca, partesDaPeca, precoDaLinha, problemaDaCamera, quantas,
  type FormaDeUmaMao, type Origem, type Problema,
} from "@/utils/caixaDeUmaMao";
import { reais } from "@/utils/vendaSemCadastro";
import { CameraEmbutida } from "./CameraEmbutida";
import { FolhaDaBusca } from "./FolhaDaBusca";
import { Folha, Foto, Grande, Medio, Recado, Texto48 } from "./pecas";

const MAIS = "M12 5v14 M5 12h14";
/** O segundo toque de um toque duplo não confirma nada. */
export const ESPERA_DO_TOQUE_MS = 350;

/** Rótulo, formas, "Mais uma peça" e os dois links, com os respiros. */
const ALTURA_DO_PAGAMENTO = 252;

/** Os ícones das formas são os do Caixa. */
const icone = (forma: string) => PAY_METHODS.find((m) => m.key === forma)?.icon;

type Janela = null | "cartao" | "pagar" | "pecas" | "valor" | "nome";
type St = ReturnType<typeof usePdvState>;

export function CaixaDeUmaMao({ st, itens, moda, onDesligar, onCompleto, antes, depois }: {
  st: St;
  /** As linhas do carrinho como a tela mostra (com "Aro 18" em joias). */
  itens: St["cartProps"]["items"];
  moda: boolean;
  onDesligar: () => void;
  onCompleto: () => void;
  /** Avisos do Caixa que vêm primeiro (assinatura, venda recuperada). */
  antes?: ReactNode;
  /** O que o Caixa mostra em cima e aqui fica embaixo (reservas, venda anterior). */
  depois?: ReactNode;
}) {
  useCfgBase();
  const { width, height } = useWindowDimensions();
  const { raiz, altura } = useAlturaDaArea();
  const cp = st.cartProps;
  const vazio = st.nadaNaVenda;
  const [temCamera] = useState(cameraDoCaixaDisponivel);
  const [lendo, setLendo] = useState(() => temCamera && vazio);
  const [problema, setProblema] = useState<Problema | null>(() => (temCamera ? null : "semCamera"));
  const [consultando, setConsultando] = useState(false);
  const [janela, setJanela] = useState<Janela>(null);
  const [forma, setForma] = useState<FormaDeUmaMao>("pix");
  const abertaEm = useRef(0);
  const formaDeAntes = useRef<string | null>(null);

  const { aoAbrirFolhaDeUmaMao } = st;
  useEffect(() => { aoAbrirFolhaDeUmaMao(janela !== null); }, [janela, aoAbrirFolhaDeUmaMao]);
  useEffect(() => () => aoAbrirFolhaDeUmaMao(false), [aoAbrirFolhaDeUmaMao]);
  function abrir(j: Janela) { abertaEm.current = Date.now(); setJanela(j); }

  // ── A última peça ─────────────────────────────────────────────
  // A leitura marca de onde veio; a peça entra depois (o tamanho e as perguntas
  // podem vir no meio). Leitor Bluetooth também passa por lastScannedCode.
  const origem = useRef<Origem>(null);
  const [ultima, setUltima] = useState<{ id: string; origem: Origem } | null>(null);
  const antesDaPeca = useRef(itens);
  useEffect(() => { if (st.lastScannedCode) origem.current = "etiqueta"; }, [st.lastScannedCode]);
  useEffect(() => {
    const entrou = itemQueEntrou(antesDaPeca.current, itens);
    antesDaPeca.current = itens;
    if (!entrou) return;
    setUltima({ id: entrou, origem: origem.current });
    origem.current = null;
    setProblema((p) => (temCamera ? null : p));
    setLendo(false);
  }, [itens, temCamera]);
  const peca = itens.find((i) => i.productId === ultima?.id) || itens[itens.length - 1] || null;
  const partes = peca ? partesDaPeca(peca, peca.productId === ultima?.id ? ultima.origem : null) : null;

  // ── Câmera ────────────────────────────────────────────────────
  const ocupado = !!st.isProcessing;
  const procurando = consultando || !!st.pendingProduct;
  const ligada = lendo && !janela && !st.janelaAberta && !ocupado && !consultando;
  function lerOutra() {
    if (!temCamera) { procurarPeloNome(); return; }
    setProblema(null);
    setLendo(true);
  }
  async function aoLerEtiqueta(code: string) {
    setLendo(false);
    setProblema(null);
    setConsultando(true);
    origem.current = "etiqueta";
    try {
      await st.handleScan(code, "leitor", (motivo) => setProblema(motivo === "rede" ? "rede" : "naoAchei"));
    } finally { setConsultando(false); }
  }

  // ── Busca pelo nome e valor digitado ──────────────────────────
  function procurarPeloNome() {
    st.setQuery(""); st.setCat("all"); st.setFamilia("all");
    abrir("nome");
  }
  function fecharBusca() { st.setQuery(""); setJanela(null); }
  function escolherAchado(p: any) {
    fecharBusca();
    origem.current = "nome";
    st.handleAddProduct(p, undefined, "busca");
  }
  /** Leitor de código com o cursor num campo da folha: fecha e segue como leitura. */
  function leituraNoCampo(code: string) { fecharBusca(); void aoLerEtiqueta(code); }

  // ── Pagamento ─────────────────────────────────────────────────
  // A escolha só marca a forma no carrinho. Quem registra é o Finalizar de
  // sempre, depois do toque em "Confirmar venda" (ou na janela do troco).
  const caixaFechado = st.caixaEnabled && !st.isAberto;
  const pendencias = st.requiredHints.filter((h) => h.label !== "Caixa fechado");
  const finalizar = useRef(cp.onFinalize);
  finalizar.current = cp.onFinalize;
  const [trocoEm, setTrocoEm] = useState(0);

  function podeCobrar(): boolean {
    if (vazio || ocupado) return false;
    if (caixaFechado) { st.openCaixaModal(); return false; }
    if (pendencias.length) { toast.error(T.falta(pendencias[0].label)); return false; }
    return true;
  }
  function escolherForma(f: FormaDeUmaMao | "cartao?") {
    if (!podeCobrar()) return;
    if (janela === null) formaDeAntes.current = cp.activePay;
    if (f === "cartao?") { abrir("cartao"); return; }
    setForma(f);
    cp.onPay(f);
    // Dinheiro com troco: a janela do troco do Caixa já mostra o total e pede a
    // confirmação. Abre depois do tempo de um toque duplo. Nada a receber (crédito
    // ou vale): a confirmação é a daqui.
    if (f === "dinheiro" && st.perguntaTroco && st.aPagar > 0.005) { setTrocoEm((n) => n + 1); return; }
    abrir("pagar");
  }
  const aCobrar = useRef({ pay: cp.activePay, aPagar: st.aPagar, livre: true });
  aCobrar.current = { pay: cp.activePay, aPagar: st.aPagar, livre: !ocupado && !st.janelaAberta && janela === null };
  useEffect(() => {
    if (!trocoEm) return;
    const t = setTimeout(() => {
      const a = aCobrar.current;
      if (a.pay !== "dinheiro" || !a.livre) return;
      if (a.aPagar > 0.005) finalizar.current();
      else abrir("pagar");
    }, ESPERA_DO_TOQUE_MS);
    return () => clearTimeout(t);
  }, [trocoEm]);
  const confirmado = useRef(false);
  useEffect(() => { if (janela === "pagar") confirmado.current = false; }, [janela]);
  function confirmar() {
    if (confirmado.current || ocupado || cp.activePay !== forma || Date.now() - abertaEm.current < ESPERA_DO_TOQUE_MS) return;
    confirmado.current = true;
    setJanela(null);
    finalizar.current();
  }
  function desistirDoPagamento() {
    if (formaDeAntes.current && formaDeAntes.current !== cp.activePay) cp.onPay(formaDeAntes.current as any);
    setJanela(null);
  }

  // ── O número grande ───────────────────────────────────────────
  // É sempre o que se vai cobrar, o mesmo da folha "Receber no Pix" (aPagar). Com
  // uma peça só e nada mudando a conta, isso é o preço dela. Com um preço para
  // dinheiro e outro para cartão, são dois números.
  const cobrar = Math.max(0, st.aPagar);
  const porForma = st.aPagarPorForma && Math.abs(st.aPagarPorForma.dinheiro - st.aPagarPorForma.cartao) > 0.005 ? st.aPagarPorForma : null;
  const contagem = itens.length ? quantas(itens, moda) : "";
  const varias = itens.length > 1 || (!!peca && peca.qty !== 1);
  // O que muda a conta. Com dois preços o valor do desconto depende da forma: só o nome.
  const mudancas = (comValor: boolean) => [
    cp.discountAmount > 0.005 ? (comValor ? T.desconto(cp.discountAmount) : T.comDesconto) : null,
    cp.frete && cp.frete.amount > 0 ? T.frete(cp.frete.amount) : null,
    cp.vales ? T.vale(cp.vales.total) : null,
    st.creditoUsado > 0.005 ? (comValor ? T.creditoUsado(st.creditoUsado) : T.comCredito) : null,
    st.valeUsado > 0.005 ? (comValor ? T.valeUsado(st.valeUsado) : T.comVale) : null,
  ].filter(Boolean);
  const quem = st.selectedCustomerName ? T.cliente(st.selectedCustomerName) : null;
  const naConta = mudancas(!porForma);
  const extras = [naConta.length && peca && !varias ? T.preco(precoDaLinha(peca)) : null, ...naConta, quem].filter(Boolean).join(" · ");
  const foto = peca ? fotoDaPeca(peca.productId, st.products, st.company?.id) : null;
  const grande = porForma ? (
    <View testID="uma-mao-dois-precos" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 22, rowGap: 4 }}>
      {([[T.dinheiroOuPix, porForma.dinheiro], [T.cartao, porForma.cartao]] as const).map(([nome, valor]) => (
        <View key={nome}>
          <Text style={tx(13.5, C.ink2, "600", { lineHeight: 18 })}>{nome}</Text>
          <Text style={numero(23, 29)}>{reais(valor)}</Text>
        </View>
      ))}
    </View>
  ) : <Text testID="uma-mao-grande" style={numero(varias ? 32 : 28, varias ? 38 : 34)}>{reais(cobrar)}</Text>;
  const verETirar = <Texto48 onPress={() => abrir("pecas")} desligado={ocupado} aDireita testID="uma-mao-ver">{T.ver}</Texto48>;
  // O pagamento fica preso embaixo, sempre ao alcance do polegar; com o celular
  // deitado não cabe e ele rola junto. A câmera cede o espaço que faltar.
  const area = altura || Math.round(height * 0.82);
  const presoEmbaixo = area >= 440;
  const temPendencia = pendencias.length > 0 && !vazio;
  const recados = (caixaFechado ? 1 : 0) + (problema ? 1 : 0) + (temPendencia ? 1 : 0);
  const sobra = area - ALTURA_DO_PAGAMENTO - 84 - (peca ? 170 + (extras ? 22 : 0) + (porForma ? 22 : 0) : problema ? 0 : 58) - recados * 112;
  const alturaDaCamera = Math.max(ligada ? 150 : 80, Math.min(Math.round(area * 0.34), 270, sobra));
  const sc = st.semCadastro;

  const pagamento = (
    <View testID="uma-mao-pagamento" style={{ gap: 10, paddingTop: 10, paddingHorizontal: presoEmbaixo ? 16 : 0, zIndex: 1 }}>
      {temPendencia ? <Recado texto={T.falta(pendencias[0].label)} testID="uma-mao-pendencia"><Texto48 onPress={onCompleto} testID="uma-mao-pendencia-completo">{T.completo}</Texto48></Recado> : null}
      <Text style={tx(14, C.ink2, "700", { lineHeight: 19 })} accessibilityLiveRegion="polite" testID="uma-mao-rotulo-pagamento">{ocupado ? T.registrando : T.forma}</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Grande alto={74} onPress={() => escolherForma("pix")} desligado={vazio || ocupado} icone={icone("pix")} testID="uma-mao-pix">{T.pix}</Grande>
        <Grande alto={74} onPress={() => escolherForma("cartao?")} desligado={vazio || ocupado} icone={icone("cartao")} testID="uma-mao-cartao">{T.cartao}</Grande>
        <Grande alto={74} onPress={() => escolherForma("dinheiro")} desligado={vazio || ocupado} icone={icone("dinheiro")} testID="uma-mao-dinheiro">{T.dinheiro}</Grande>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Medio d={MAIS} onPress={lerOutra} desligado={ligada || procurando || ocupado} testID="uma-mao-mais">{vazio && temCamera ? T.ler : T.mais(moda)}</Medio>
        {sc ? <Medio onPress={() => abrir("valor")} desligado={ocupado} testID="uma-mao-digitar">{T.digitar}</Medio> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 }}>
        <Texto48 onPress={procurarPeloNome} desligado={ocupado} testID="uma-mao-procurar">{T.procurar}</Texto48>
        <Texto48 onPress={onCompleto} desligado={ocupado} testID="uma-mao-completo">{T.completo}</Texto48>
      </View>
    </View>
  );

  return (
    <View ref={raiz} testID="caixa-de-uma-mao" style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular />
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, position: "relative", zIndex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: 10, gap: 12 }}>
        {antes}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 48 }}>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(width < 380 ? 25 : 28), { flexShrink: 1 }]}>{T.titulo}<Text style={ESTILO_PONTO}>.</Text></Text>
          <Pressable onPress={onDesligar} accessibilityRole="switch" accessibilityState={{ checked: true }} aria-checked accessibilityLabel={T.titulo} testID="chave-uma-mao" style={{ minHeight: 48, minWidth: 50, justifyContent: "center", flexShrink: 0 }}>
            <Trilho ligada />
          </Pressable>
        </View>
        {caixaFechado ? <Recado texto={T.caixaFechado} testID="uma-mao-caixa-fechado"><Texto48 onPress={st.openCaixaModal} testID="uma-mao-abrir-caixa">{T.abrirCaixa}</Texto48></Recado> : null}

        {temCamera ? <CameraEmbutida ligada={ligada} procurando={procurando} altura={alturaDaCamera} onLeitura={(c) => { void aoLerEtiqueta(c); }} onErro={(e) => { setLendo(false); setProblema(problemaDaCamera(e)); }} onLigar={lerOutra} /> : null}
        {problema ? (
          <Recado texto={T.problema[problema]} testID="uma-mao-problema">
            <Texto48 onPress={procurarPeloNome} testID="uma-mao-problema-procurar">{T.procurar}</Texto48>
            {problema === "semCamera" ? null : <Texto48 onPress={lerOutra} testID="uma-mao-tentar">{T.tentar}</Texto48>}
          </Recado>
        ) : null}

        {problema && vazio ? null : <View testID="uma-mao-peca" accessibilityLiveRegion="polite" style={[cartaoPrincipal(24), { paddingHorizontal: 16, paddingVertical: 14, gap: 4 }]}>
          {peca && partes && varias ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: -8 }}>
                <Text testID="uma-mao-total" style={tx(15, C.ink2, "700", { lineHeight: 21, flexShrink: 1 })}>{T.totalDe(contagem)}</Text>
                {verETirar}
              </View>
              <View style={{ marginTop: -8 }}>{grande}</View>
              {extras ? <Text testID="uma-mao-extras" style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{extras}</Text> : null}
              <View testID="uma-mao-ultima" style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
                <Foto url={foto} tam={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={tx(14.5, C.ink, "700", { lineHeight: 19 })}>{partes.nome}</Text>
                  <Text style={tx(13.5, C.ink2, "500", { lineHeight: 18 })}>{[partes.detalhe, precoDaLinha(peca)].filter(Boolean).join(" · ")}</Text>
                </View>
              </View>
            </>
          ) : peca && partes ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <Foto url={foto} tam={72} />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text numberOfLines={2} style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 })}>{partes.nome}</Text>
                  {partes.detalhe ? <Text style={tx(14, C.ink2, "500", { lineHeight: 20 })}>{partes.detalhe}</Text> : null}
                  {porForma ? null : grande}
                </View>
              </View>
              {porForma ? <View style={{ marginTop: 4 }}>{grande}</View> : null}
              {extras ? <Text testID="uma-mao-extras" style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{extras}</Text> : null}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: C.line, marginBottom: -8 }}>
                <Text testID="uma-mao-total" style={tx(15, C.ink, "700", { lineHeight: 21, flexShrink: 1 })}>{contagem}</Text>
                {verETirar}
              </View>
            </>
          ) : vazio ? <Text style={tx(15, C.ink2, "500", { lineHeight: 22 })}>{T.vazio(moda)}</Text> : (
            // Só vale-presente na venda: não há peça para mostrar.
            <>
              <Text testID="uma-mao-total" style={tx(15, C.ink2, "700", { lineHeight: 21 })}>{T.total}</Text>
              {grande}
              <Text testID="uma-mao-extras" style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{extras}</Text>
            </>
          )}
        </View>}

        {presoEmbaixo ? null : pagamento}
        {depois}
      </ScrollView>
      {presoEmbaixo ? pagamento : null}

      {janela === "cartao" ? (
        <Folha titulo={T.debitoOuCredito} onFechar={desistirDoPagamento} testID="uma-mao-folha-cartao">
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Grande onPress={() => escolherForma("debito")} testID="uma-mao-debito">{T.debito}</Grande>
            <Grande onPress={() => escolherForma("cartao")} testID="uma-mao-credito">{T.credito}</Grande>
          </View>
          <Pilula onPress={desistirDoPagamento} testID="uma-mao-cartao-voltar" estilo={{ minHeight: 50 }}>{T.voltar}</Pilula>
        </Folha>
      ) : null}
      {janela === "pagar" ? (
        <Folha titulo={T.receber[forma]} onFechar={desistirDoPagamento} testID="uma-mao-folha-pagar">
          <View style={{ gap: 4 }}>
            <Text testID="uma-mao-a-receber" style={numero(38, 46)}>{reais(cobrar)}</Text>
            <Text style={tx(14.5, C.ink2, "500", { lineHeight: 21 })}>{[contagem, ...mudancas(true), quem].filter(Boolean).join(" · ")}</Text>
          </View>
          <BotaoCheio d={D.certo} onPress={confirmar} desligado={ocupado || cp.activePay !== forma} testID="uma-mao-confirmar">{T.confirmar}</BotaoCheio>
          <Pilula onPress={desistirDoPagamento} testID="uma-mao-pagar-voltar" estilo={{ minHeight: 50 }}>{T.voltar}</Pilula>
        </Folha>
      ) : null}
      {janela === "pecas" ? (
        <Folha titulo={T.naVenda} onFechar={() => setJanela(null)} testID="uma-mao-folha-pecas">
          <ScrollView style={{ maxHeight: Math.round(height * 0.5), flexShrink: 1 }}>
            {itens.map((i, n) => {
              const p = partesDaPeca(i);
              const deUma = Number.isInteger(i.qty) && i.qty > 1;
              return (
                <View key={i.productId} testID={"uma-mao-linha-" + i.productId} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 6, borderTopWidth: n ? 1 : 0, borderTopColor: C.line }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={2} style={tx(15.5, C.ink, "700", { lineHeight: 20 })}>{p.nome}</Text>
                    <Text style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{[p.detalhe, precoDaLinha(i)].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <Texto48 onPress={() => (deUma ? cp.onDec(i.productId) : cp.onRemove(i.productId))} aDireita rotulo={T.tirarRotulo(i.name)} testID={"uma-mao-tirar-" + i.productId}>{deUma ? T.tirarUma(moda) : T.tirar}</Texto48>
                </View>
              );
            })}
            {itens.length ? null : <Text style={tx(15, C.ink2, "500", { lineHeight: 22 })}>{T.vazio(moda)}</Text>}
          </ScrollView>
          {itens.length ? (
            <View style={{ gap: 2 }}>
              <Text testID="uma-mao-pecas-total" style={tx(porForma ? 15 : 17, C.ink, "800", { lineHeight: 23 })}>{contagem + " · " + (porForma ? T.doisPrecos(porForma.dinheiro, porForma.cartao) : reais(cobrar))}</Text>
              {naConta.length ? <Text style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{naConta.join(" · ")}</Text> : null}
            </View>
          ) : null}
          <Pilula onPress={() => setJanela(null)} testID="uma-mao-pecas-voltar" estilo={{ minHeight: 50 }}>{T.voltar}</Pilula>
        </Folha>
      ) : null}
      {janela === "valor" && sc ? (
        <Folha titulo={T.digitar} onFechar={() => setJanela(null)} testID="uma-mao-folha-valor">
          <LinhaSemCadastro celular solta onAdicionar={(v) => { setJanela(null); origem.current = "valor"; sc.adicionar(v); }} onFechar={() => setJanela(null)} onScan={leituraNoCampo} />
        </Folha>
      ) : null}
      {janela === "nome" ? (
        <FolhaDaBusca moda={moda} busca={st.query} onBusca={st.setQuery} achados={st.paginated} total={st.filteredTotal}
          semEstoqueEscondidos={st.outOfStockCount > 0 && !st.showOutOfStock} onMostrarSemEstoque={() => st.setShowOutOfStock(true)}
          onEscolher={escolherAchado} onLeitura={leituraNoCampo} onFechar={fecharBusca} />
      ) : null}
    </View>
  );
}
