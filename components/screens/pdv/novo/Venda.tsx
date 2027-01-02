// Caixa novo: o cartão da venda. As regras são as de CartPanel (regrasDoCarrinho),
// os itens são as mesmas linhas, com outra folha de estilo.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type LegacyRef } from "react";
import { TESTID_DO_SELETOR } from "@/hooks/useCursorNaBusca";
import { Pressable, ScrollView, Text, View } from "react-native";
import { C, WEB, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SECAO, TOM, cartaoPrincipal } from "@/components/painel-vidro/tons";
import { marca } from "@/components/painel-vidro/movimento";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { Cantos } from "@/components/casca/pecas";
import { Icon } from "@/components/Icon";
import { readMatconSettings } from "@/constants/matcon";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { contarProdutosDoCarrinho } from "@/utils/contarProdutosDoCarrinho";
import { METODO_VALE } from "@/utils/valePresente";
import { ActPerson } from "../ActionToolbar";
import { CartItem, CartoesDoRodape, LinhaDoVale, SplitRow, regrasDoCarrinho, type PropsDoCarrinho } from "../CartPanel";
import { GuardarMenu } from "../GuardarMenu";
import { nomeDoPagamento, rotuloDoLadoDinheiro } from "../rotulosDoCaixa";
import { TEXTOS_DA_TELA_FINAL as TF } from "../textosDaTelaFinal";
import { fmt, fmtCurrency } from "../types";
import { Receber, type PropsDoReceber } from "./Receber";
import { useProdutoQueEntra, useTotalQueConta } from "./movimento";
import { CalmaDaVenda, useRolagemDaVenda } from "./rolagem";
import { AjustesDaVenda, type AjustesHandle, type CupomDaVenda } from "./AjustesDaVenda";
import { Foto } from "./Foto";
import { tamanhoDoTotal } from "./tamanhoDoTotal";
import { Aviso, BotaoCheio, FaixaNaVenda, Tecla, useSegundoClique } from "./pecas";
import { linhaDaVenda, linhaDaVendaNoToque, entra, peca, semQuebra, vidro } from "./visual";

export type PropsDaVenda = {
  cart: PropsDoCarrinho;
  cabecaRef: any;
  ajustesRef: LegacyRef<AjustesHandle>;
  /** Os seletores de hoje (ActPerson): só o botão tem outro desenho. */
  cliente: any; vendedora: any;
  cupom: CupomDaVenda;
  /** Reserva, venda recuperada, condicional, indicação. */
  avisos: React.ReactNode;
  /** Há uma venda recuperada, com o aviso ainda à vista. */
  recuperada: boolean;
  caixaFechado: boolean;
  onAbrirCaixa: () => void;
  /** Os produtos da loja: de onde vem a foto de cada item. */
  produtos: { id: string; image_url?: string | null }[];
  /** O passo Receber, no lugar das formas e dos botões. null = fora dele. */
  receber?: (PropsDoReceber & { passoRef: any }) | null;
  estreito: boolean; baixo: boolean;
  /** A venda mora na folha do celular: sem cartão em volta, e nesta largura. */
  folha?: { largura: number; aberta: boolean } | null;
  toque?: boolean;
  /** Celular deitado: a venda inteira rola, para o Finalizar não ficar fora da tela. */
  tudoRola?: boolean;
  /** O teclado da tela está aberto: só fica o que cabe acima dele. */
  teclado?: boolean;
  /** Alguém chamou algo que mora aqui (cliente, vendedora, desconto): a folha sobe. */
  onChamou?: () => void;
};

function Pessoa({ b, nome, falta, icone, tecla, aoAbrir }: { b: any; nome: string; falta: string; icone: string; tecla: "cliente" | "vendedora"; aoAbrir: (qual: string, aberto: boolean) => void }) {
  const tem = !!b.valor;
  useLayoutEffect(() => { aoAbrir(tecla, b.aberto); }, [b.aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Pressable onPress={b.onPress} accessibilityRole="button" accessibilityLabel={b.a11y} aria-disabled={b.disabled} aria-expanded={b.aberto} testID={"caixa-novo-" + tecla}
      {...(b.pendente ? marca("luz") : peca("aperta"))}
      style={{
        position: "relative", minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: tem || b.aberto ? C.selb : C.line2, backgroundColor: tem ? C.sel : C.d2, ...(tem ? null : vidro),
        flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: tem ? 7 : 14, paddingRight: 9, ...(WEB ? { cursor: b.disabled ? "default" : "pointer" } : null),
      } as any}>
      {tem ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip, flexShrink: 0 }}>
          <Text style={tx(13, C.chipt, "700")}>{String(b.valor).trim()[0]?.toUpperCase()}</Text>
        </View>
      ) : b.pendente ? null : <Icon name={icone as any} size={16} color={C.ink3} />}
      <Text style={[tx(13.5, C.ink, "600"), { flex: 1, minWidth: 0 }]} numberOfLines={1}>{tem ? b.valor : b.pendente ? falta : nome}</Text>
      {/* "Cliente obrigatório" ocupa a pílula toda; a tecla continua valendo. */}
      {b.pendente && falta.length > 14 ? null : <Tecla acao={tecla} />}
    </Pressable>
  );
}

/** O registro comum acaba antes disto: o aviso empurraria os itens só para piscar. */
export const DEMOROU_MS = 1000;
function useDemorou(ocupado: boolean): boolean {
  const [passou, setPassou] = useState(false);
  useEffect(() => {
    if (!ocupado) return;
    const t = setTimeout(() => setPassou(true), DEMOROU_MS);
    return () => { clearTimeout(t); setPassou(false); };
  }, [ocupado]);
  return ocupado && passou;
}

const ESCONDIDO: any = { display: "none" };
const NA_FOLHA: any = { flex: 1, minHeight: 0 };
const CABECA_DA_FOLHA: any = { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, flexShrink: 0, paddingTop: 4, zIndex: 2 };
/** Com a folha fechada, o produto que entra vai para o total no pé da tela. */
const NO_RESUMO = () => document.querySelector('[data-testid="caixa-novo-ver-venda"]');
const ITEM: any = { position: "relative" };

export function Venda({ cart, cabecaRef, ajustesRef, cliente, vendedora, cupom, avisos, recuperada, caixaFechado, onAbrirCaixa, produtos, receber, estreito, baixo, folha, toque, teclado, tudoRola, onChamou }: PropsDaVenda) {
  const { settings } = usePdvSettings();
  const matcon = useMemo(() => readMatconSettings(settings), [settings]);
  const r = regrasDoCarrinho(cart, !!matcon.matcon_enabled);
  const { items, vales, comanda, condicional, isProcessing } = cart;
  const temItens = items.length > 0;
  const tem = temItens || r.temVales;
  const limpar = useSegundoClique(cart.onClear);
  const lados = estreito ? 16 : 20;
  const n = contarProdutosDoCarrinho(items);
  // Cliente e vendedora já chamam no próprio botão, e o caixa fechado no botão cheio.
  const faltas = r.hints.filter((h) => !(h.label === "Cliente obrigatório" && !cliente.disabled) && h.label !== "Vendedora obrigatória" && h.label !== "Caixa fechado");
  const grande = fmt(cart.total);
  const formas = cart.payMethods.filter((m) => !(r.temVales && m.key === "crediario"));
  // Loja sem foto nenhuma: a linha fica sem miniatura, como o cartão fica sem quadro.
  const fotos = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of produtos) if (p.image_url) m.set(p.id, p.image_url);
    return m;
  }, [produtos]);
  // Com o seletor aberto por cima, o destaque do item sairia dos lados dele.
  const [seletor, setSeletor] = useState<string | null>(null);
  const chamou = useRef(onChamou);
  chamou.current = onChamou;
  const aoAbrir = useCallback((qual: string, aberto: boolean) => { if (aberto) chamou.current?.(); setSeletor((a) => (aberto ? qual : a === qual ? null : a)); }, []);
  const raiz = useRef<any>(null);
  const demorou = useDemorou(!!isProcessing);
  const { calma, chegou } = useRolagemDaVenda(raiz, { itens: items, escolhido: cart.itemEscolhido || null, mudando: !!cart.mudandoQuantidade, armada: cart.remocaoArmada || null, recuperada });
  useProdutoQueEntra(raiz, items, chegou, folha && !folha.aberta ? NO_RESUMO : undefined);
  const visual = toque ? linhaDaVendaNoToque() : linhaDaVenda();
  const trazer = (alvo: string) => { if (WEB) raiz.current?.querySelector?.(alvo)?.scrollIntoView?.({ block: "nearest" }); };
  // Tela baixa: tudo rola junto, e o que abre rola até ficar inteiro. Nas outras, o escolhido continua à vista.
  const mostrar = (campo: boolean) => {
    if (!campo) return;
    onChamou?.();
    if (baixo) trazer('[data-cx="campo"]');
    else if (cart.itemEscolhido) trazer('[data-testid="carrinho-item-escolhido"]');
  };
  const partes = r.splitOn && !cart.todaNoVale ? (cart.splitPayments || []).length : 0;
  // Na folha as partes sempre rolam com os itens: o campo do valor não muda de lugar quando o teclado abre.
  const partesNoCorpo = baixo || !!folha;
  useEffect(() => { if (partesNoCorpo && partes && !chegou) trazer('[data-testid="dividido-partes"]>*:last-child'); }, [partesNoCorpo, partes]);
  const larguraDaJanela = folha ? folha.largura - lados * 2 : (estreito ? 372 : 408) - 2 - lados * 2 + (estreito ? -16 : -24);
  // O teclado abriu: o campo em uso volta a ficar à vista, já com a altura nova.
  useEffect(() => {
    if (!teclado || !WEB) return;
    const t = setTimeout(() => { const el: any = document.activeElement; if (raiz.current?.contains?.(el)) el.scrollIntoView?.({ block: "center" }); }, 60);
    return () => clearTimeout(t);
  }, [teclado]);
  // Chamado por tecla com a folha embaixo: o campo pediu o cursor quando ainda estava escondido. Com ela em cima, ele ganha.
  const subiu = !!folha?.aberta;
  useLayoutEffect(() => {
    if (!WEB || !subiu || toque || raiz.current?.contains?.(document.activeElement)) return;
    (seletor ? raiz.current?.querySelector?.(`[data-testid="${TESTID_DO_SELETOR}"] input`) : raiz.current?.querySelector?.('[data-cx="campo"] input'))?.focus?.();
  }, [subiu]);
  const semPessoas = !!teclado && !seletor;
  const naComanda = comanda && !comanda.charging && temItens ? (
    <Pilula peq testID="cta-adicionar-comanda" onPress={comanda.onAdd} extra={peca("aperta")} estilo={{ minHeight: 42 }}>{T.adicionarAComanda}</Pilula>
  ) : null;
  const linhaDeAvisos = { paddingHorizontal: lados };
  const ajustes = <AjustesDaVenda ref={ajustesRef} cart={cart} cupom={cupom} temItens={temItens} soVales={r.soVales} lados={lados} recebendo={!!receber} onAbrir={mostrar} />;
  const corpoDoTotal = tamanhoDoTotal(grande, estreito, baixo);

  return (
    <View testID="caixa-novo-venda" {...(WEB ? ({ role: "complementary", "aria-label": T.venda } as any) : null)} ref={raiz} {...peca((folha ? "" : receber ? "cartao recebendo" : "cartao") + (tudoRola ? " tudo-rola" : ""))} style={folha ? NA_FOLHA : [cartaoPrincipal(28), { flex: 1, minHeight: 0 }]}>
      <View ref={cabecaRef} {...(folha ? peca("arrasta") : null)} style={folha ? [CABECA_DA_FOLHA, { paddingHorizontal: lados }] : {
        flexDirection: "row", alignItems: "center", gap: 10, minHeight: baixo ? 50 : 60, paddingHorizontal: lados, flexShrink: 0,
        backgroundColor: SECAO.cabeca, borderBottomWidth: 1, borderBottomColor: SECAO.cabecaLinha, borderTopLeftRadius: 27, borderTopRightRadius: 27,
      }}>
        <Text style={tx(18, C.ink, "800", { letterSpacing: -0.36 })}>{T.venda}</Text>
        <Text style={[tx(13, C.ink3), { flex: 1 }]} testID="carrinho-produtos" numberOfLines={1}>{temItens ? T.itens(n) : ""}</Text>
        {condicional ? (
          <Pressable onPress={condicional.onSair} testID="cond-sair-carrinho" accessibilityRole="button" style={{ minHeight: 36, justifyContent: "center" }}>
            <Text style={tx(13, C.acc, "600")}>{condicional.textoSair}</Text>
          </Pressable>
        ) : tem ? (
          <Pressable onPress={limpar.apertar} testID="caixa-novo-limpar" accessibilityRole="button" style={{ minHeight: 36, justifyContent: "center" }}>
            <Text style={tx(13, limpar.armado ? TOM.ruim.texto : C.acc, "600", semQuebra)}>{limpar.armado ? T.limparMesmo : T.limpar}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={[{ flexDirection: "row", gap: 8, paddingHorizontal: lados, paddingTop: folha ? 4 : baixo ? 10 : 14, paddingBottom: 4, zIndex: 50, flexShrink: 0 }, semPessoas ? ESCONDIDO : null]}>
        <ActPerson {...cliente} largura={larguraDaJanela} botao={(b) => <Pessoa b={b} nome={T.cliente} falta="Cliente obrigatório" icone="user" tecla="cliente" aoAbrir={aoAbrir} />} />
        <ActPerson {...vendedora} lado="right" largura={larguraDaJanela} botao={(b) => <Pessoa b={b} nome={T.vendedora} falta={T.quemVendeu} icone="tag" tecla="vendedora" aoAbrir={aoAbrir} />} />
      </View>

      <ScrollView {...peca("rola esmaece")} testID="caixa-novo-corpo" style={{ flex: 1, minHeight: 60 }} contentContainerStyle={{ flexGrow: 1, paddingTop: 8, paddingBottom: 4 }}>
        {/* O lugar único do que precisa ser visto antes dos itens. */}
        <View style={linhaDeAvisos} {...peca("avisos")} testID="caixa-novo-avisos">
          <CalmaDaVenda.Provider value={calma}>
          {demorou ? (
            <View style={{ paddingTop: 10 }}>
              <Aviso testID="carrinho-finalizando" icone="clock" tom="acao" titulo={TF.avisoFinalizandoTitulo} texto={TF.avisoFinalizando}>
                {cart.proximaVenda && cart.proximaVenda.length > 0 ? (
                  <Text testID="carrinho-guardado" style={[tx(12.5, TOM.bom.texto, "600", { lineHeight: 17 }), { marginTop: 4 }]}>
                    {TF.guardado(cart.proximaVenda.map((i) => (i.qty > 1 ? `${i.name} (${String(i.qty).replace(".", ",")})` : i.name)).join(", "))}
                  </Text>
                ) : null}
              </Aviso>
            </View>
          ) : null}
          {faltas.map((h) => (
            <View key={h.label} style={{ paddingTop: 10 }}>
              <Aviso icone="alert" tom="atenc" titulo={h.label} direita={h.onPress ? (
                <Pressable onPress={h.onPress} accessibilityRole="button" accessibilityLabel={h.label + " — tocar para resolver"} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="chevron_right" size={16} color={C.acc} />
                </Pressable>
              ) : null} />
            </View>
          ))}
          {avisos}
          <FaixaNaVenda><CartoesDoRodape comanda={comanda} matconLigado={!!matcon.matcon_enabled} editingQuote={cart.editingQuote} savedQuote={cart.savedQuote} onGenerateQuote={cart.onGenerateQuote} /></FaixaNaVenda>
          <FaixaNaVenda>{cart.avisoNotas ? <Aviso testID="carrinho-aviso-notas" icone="receipt" tom="acao" titulo={cart.avisoNotas} /> : null}</FaixaNaVenda>
          <FaixaNaVenda>{cart.creditoSlot}</FaixaNaVenda>
          <FaixaNaVenda>{cart.warrantySlot}</FaixaNaVenda>
          </CalmaDaVenda.Provider>
        </View>

        <View style={{ paddingHorizontal: lados, flexGrow: 1 }} {...peca("linha")}>
          {r.temVales ? vales!.linhas.map((x) => (
            <LinhaDoVale key={x.id} visual={visual} detalhe={x.detalhe} valor={x.valor} onRemove={() => vales!.onRemove(x.id)} onChange={(valor) => vales!.onChange(x.id, valor)} onScan={cart.onScan} travada={!!isProcessing} />
          )) : null}
          {tem ? null : (
            <View style={{ flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 24 }} testID="caixa-novo-vazia">
              <Text style={tx(24, C.ink, "800", { letterSpacing: -0.9 })}>{T.vazia}<Text style={{ color: C.acc2 }}>.</Text></Text>
              <Text style={tx(14, C.ink3, "400", { textAlign: "center" })}>{toque ? T.comeceNoCelular : T.comece}</Text>
            </View>
          )}
          {items.map((it) => (
            <View key={it.productId} {...(WEB ? ({ dataSet: { item: it.productId } } as any) : null)} style={ITEM}>
            <CartItem
              visual={visual}
              miniatura={fotos.size ? <Foto uri={fotos.get(it.productBaseId)} nome={it.name} raio={12} letra={20} testID="carrinho-miniatura" /> : undefined}
              estreito
              item={it}
              onInc={() => cart.onInc(it.productId)}
              onDec={() => cart.onDec(it.productId)}
              onRemove={() => cart.onRemove(it.productId)}
              armadaPorTecla={!!cart.remocaoArmada && cart.remocaoArmada === it.productId}
              escolhido={!seletor && !!cart.itemEscolhido && cart.itemEscolhido === it.productId}
              mudando={!!cart.mudandoQuantidade && cart.itemEscolhido === it.productId}
              onQtySet={(qty) => cart.onSetQty?.(it.productId, qty)}
              onPriceChange={cart.onPriceChange ? (price) => cart.onPriceChange!(it.productId, price) : undefined}
              onScan={cart.onScan}
              matconEnabled={matcon.matcon_enabled}
              roundToPackage={matcon.matcon_round_to_package}
              defaultWastePct={matcon.matcon_default_waste_pct}
              lotsEnabled={matcon.matcon_lots_enabled}
              onLotAllocations={cart.onLotAllocations}
              travado={!!condicional}
              saindo={!!cart.linhaSaindo && cart.linhaSaindo === it.productId}
            />
            </View>
          ))}
        </View>
        {baixo ? ajustes : null}
        {partesNoCorpo && partes ? <View style={{ paddingHorizontal: lados, paddingTop: 4 }}><PartesDoDividido cart={cart} toque={toque} /></View> : null}
        {baixo && naComanda ? <View style={{ paddingHorizontal: lados, paddingTop: 4 }}>{naComanda}</View> : null}
      </ScrollView>

      {/* Fora da tela baixa os ajustes ficam sempre à vista, embaixo dos itens. */}
      {baixo ? null : <ScrollView {...peca("rola")} style={{ flexGrow: 0, flexShrink: 1, minHeight: tem && !receber ? 44 : 0 }}>{ajustes}</ScrollView>}

      <View style={{ flexShrink: 0 }}>

        <View {...(folha ? peca("pe-da-folha") : null)} style={{ gap: baixo ? 10 : 14, paddingTop: 8, paddingHorizontal: lados, paddingBottom: estreito || baixo ? 16 : 20 }}>
          {/* Prontos e escondidos com a venda vazia: o primeiro item só mostra (não monta) o pé. */}
          <View style={tem ? null : ESCONDIDO}>
            <View {...peca("total")} testID="caixa-novo-total" style={{ position: "relative", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 9, paddingHorizontal: 14, paddingBottom: 5 }}>
              {WEB ? <Cantos /> : null}
              <Text style={estiloMeta(12)}>{T.total}</Text>
              <Total valor={cart.total} quieto={chegou} estilo={tx(corpoDoTotal, C.ink, "800", { letterSpacing: -0.045 * corpoDoTotal, lineHeight: baixo ? 40 : 51, ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : null) })} />
            </View>
            {cart.pricePair ? (
              <View testID="carrinho-par-precos" style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                {([["cash", rotuloDoLadoDinheiro(cart.activePay, r.splitOn), cart.pricePair.cash], ["card", "Cartão", cart.pricePair.card]] as const).map(([k, rotulo, valor]) => (
                  <View key={k} style={{ flex: 1, minWidth: 0, borderRadius: 14, borderWidth: 1, borderColor: cart.pricePair!.active === k ? C.selb : C.line, backgroundColor: cart.pricePair!.active === k ? C.sel : "transparent", paddingVertical: 5, paddingHorizontal: 10 }}>
                    <Text style={tx(12, C.ink3)} numberOfLines={2} testID={k === "cash" ? "carrinho-par-dinheiro" : "carrinho-par-cartao"}>{rotulo}</Text>
                    <Text style={tx(13.5, C.ink, "700")} numberOfLines={1}>{fmtCurrency(valor)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {receber ? <Receber {...semRef(receber)} ref={receber.passoRef} parte={Math.abs(receber.total - cart.total) > 0.005} baixo={baixo} estreito={estreito} /> : <>
          <View style={tem && !(teclado && !r.splitOn) ? null : ESCONDIDO}><Pagamento cart={cart} formas={formas} splitOn={r.splitOn} podeDividir={r.splitAvailable} semPartes={partesNoCorpo} toque={toque} /></View>

          {baixo || teclado ? null : naComanda}

          <View style={{ flexDirection: "row", gap: estreito ? 8 : 10 }}>
            <BotaoDoMeio cart={cart} r={r} estreito={estreito} temItens={temItens} />
            {caixaFechado ? (
              <BotaoCheio texto={T.abrirCaixa} onPress={onAbrirCaixa} estreito={estreito} testID="caixa-novo-abrir" />
            ) : (
              <BotaoCheio testID="caixa-novo-finalizar" acao="finalizar" onPress={cart.onFinalize} desligado={r.finalizeHardBlocked} inativo={r.finalizeInactive} ocupado={!!isProcessing} estreito={estreito}
                texto={isProcessing ? TF.botaoFinalizando : condicional ? condicional.textoDoBotao : T.finalizar} />
            )}
          </View>
          </>}
        </View>
      </View>
    </View>
  );
}

const semRef = ({ passoRef: _, ...resto }: PropsDoReceber & { passoRef: any }): PropsDoReceber => resto;

/** O total. Na tela ele conta até o valor novo; o leitor de tela só encontra o final. */
function Total({ valor, quieto, estilo }: { valor: number; quieto: boolean; estilo: any }) {
  const ref = useRef<any>(null);
  const texto = (n: number) => "R$ " + fmt(n);
  useTotalQueConta(ref, valor, texto, quieto);
  return (
    <>
      <Text ref={ref} numberOfLines={1} aria-hidden {...peca("valor", "total")} style={estilo}>{texto(valor)}</Text>
      {WEB ? <Text style={SO_PARA_LER} testID="caixa-novo-total-final">{texto(valor)}</Text> : null}
    </>
  );
}
const SO_PARA_LER: any = { position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" };

/** Orçamento, Condicional e Pedido, com o nome que a loja já vê. */
function BotaoDoMeio({ cart, r, estreito, temItens }: { cart: PropsDoCarrinho; r: ReturnType<typeof regrasDoCarrinho>; estreito: boolean; temItens: boolean }) {
  if (cart.condicional || !temItens) return null;
  const pilula: any = { minHeight: 52, paddingHorizontal: estreito ? 14 : 16, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, flexShrink: 0 };
  const editando = r.quoteSaveMode && !!cart.editingQuote;
  if (r.menuNoRodape && !editando) {
    return (
      <GuardarMenu onPedido={cart.pedido ? cart.pedido.onNovoPedido : null} onCondicional={cart.condicionalMenu ? cart.condicionalMenu.onAbrir : null} onOrcamento={r.acaoDoOrcamento}
        disabled={!!cart.isProcessing} busy={r.quoteSaveMode && !!cart.savingQuote} style={pilula} textStyle={tx(14, C.ink, "600", semQuebra)} />
    );
  }
  if (!r.acaoDoOrcamento) return null;
  return (
    <Pilula testID={r.quoteSaveMode ? "cta-salvar-orcamento" : "cta-orcamento"} onPress={r.acaoDoOrcamento} disabled={r.quoteSaveMode ? !!cart.savingQuote : !!cart.isProcessing} extra={peca("aperta")} estilo={pilula}>
      {editando ? T.salvarOrcamento : T.orcamento}
    </Pilula>
  );
}

/** Cada parte do pagamento dividido: a forma e o valor. */
function PartesDoDividido({ cart, toque }: { cart: PropsDoCarrinho; toque?: boolean }) {
  return (
    <View testID="dividido-partes" style={{ gap: 10 }}>
      {(cart.splitPayments || []).map((entry, idx) => (
        <SplitRow key={idx} visual={toque ? linhaDaVendaNoToque() : linhaDaVenda()} entry={entry} methods={cart.payMethods} onChangeMethod={(method) => cart.onUpdateSplitPayment?.(idx, { method })}
          onChangeValue={(value) => cart.onUpdateSplitPayment?.(idx, { value })} onRemove={() => cart.onRemoveSplitPayment?.(idx)} canRemove={(cart.splitPayments?.length || 0) > 1} />
      ))}
    </View>
  );
}

/** As formas e o Dividir, num lugar só. */
function Pagamento({ cart, formas, splitOn, podeDividir, semPartes, toque }: { cart: PropsDoCarrinho; formas: PropsDoCarrinho["payMethods"]; splitOn: boolean; podeDividir: boolean; /** As partes do dividido estão junto dos itens. */ semPartes: boolean; toque?: boolean }) {
  const cel: any = { minHeight: toque ? 44 : 42, paddingHorizontal: 4, minWidth: 0 };
  const grade: any = WEB ? { display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 } : { flexDirection: "row", flexWrap: "wrap", gap: 8 };
  // Dividir ocupa o que sobrar na linha dele.
  const sobra = 3 - (formas.length % 3);
  const nome = (t: string) => <Text style={tx(13.5, C.ink, "600", semQuebra)} numberOfLines={1}>{t}</Text>;
  if (cart.todaNoVale) return <View style={grade}><Pilula on estilo={cel} testID="pagamento-vale" extra={{ "aria-pressed": true }}>{nome(nomeDoPagamento(METODO_VALE))}</Pilula></View>;
  if (!splitOn) {
    return (
      <View style={grade} testID="caixa-novo-formas">
        {formas.map((m) => (
          <Pilula key={m.key} on={cart.activePay === m.key} onPress={() => cart.onPay(m.key)} testID={"pagamento-" + m.key} extra={{ "aria-pressed": cart.activePay === m.key, ...peca("aperta", m.key) }} estilo={cel}>{nome(m.label)}</Pilula>
        ))}
        {podeDividir ? <Pilula onPress={cart.onToggleSplit} testID="pagamento-dividir" extra={peca("aperta", "dividir")} estilo={[cel, WEB ? { gridColumn: `span ${sobra}` } : null]}>{nome(T.dividir)}</Pilula> : null}
      </View>
    );
  }
  const certo = !!cart.splitIsBalanced, falta = cart.splitRemaining || 0;
  const tom = certo ? TOM.bom : TOM.atenc;
  return (
    <View style={[entra, { gap: 8 }]} testID="caixa-novo-dividido">
      {semPartes ? null : <ScrollView {...peca("rola")} style={{ maxHeight: 190, flexGrow: 0 }}><PartesDoDividido cart={cart} toque={toque} /></ScrollView>}
      {cart.splitNote && !certo ? <Text testID="carrinho-dividido-conta" style={tx(12.5, C.ink2, "400", { lineHeight: 17 })}>{cart.splitNote}</Text> : null}
      <Text testID="carrinho-dividido-estado" style={[tx(12.5, tom.texto, "600", { lineHeight: 17 }), { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: tom.linha, backgroundColor: tom.fundo, overflow: "hidden" }]}>
        {cart.splitStatusText || (certo ? "Pronto · soma fecha com o total" : falta > 0 ? `Faltam ${fmtCurrency(falta)}` : `Sobrando ${fmtCurrency(Math.abs(falta))}`)}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pilula peq onPress={cart.onAddSplitPayment} testID="dividido-adicionar" extra={peca("aperta")} estilo={{ flex: 1, paddingHorizontal: 6 }}>{T.adicionarPagamento}</Pilula>
        <Pilula peq onPress={cart.onToggleSplit} testID="dividido-cancelar" extra={peca("aperta")} estilo={{ flex: 1, paddingHorizontal: 6 }}>{T.cancelarDivisao}</Pilula>
      </View>
    </View>
  );
}
