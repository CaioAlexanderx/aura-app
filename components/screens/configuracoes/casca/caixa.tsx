// ============================================================
// Configurações › Caixa e vendas: os blocos (PR B, 29/11/2026)
//
// O miolo "Políticas do Caixa" do antigo PdvSettingsCard no desenho novo
// (quadros Caixa e Celular Caixa): Em toda venda, No fechamento, Restaurante
// (só a frente Food), Caixa por turno, Cartão e Cupons. Nenhum comportamento
// mudou: cada interruptor grava o mesmo campo, na hora, pelo estado único da
// casca (casca/pdv.tsx), e a mesma fila. O que muda é lugar, nome e desenho.
//
// Gravação das alíquotas e do "cobro mais no cartão": os mesmos hooks da
// CardFeeSection e da CardPriceSection (useTaxaDaMaquininha e
// usePrecoNoCartao), com a mesma pausa de 700 ms, blur, Enter e desmontagem.
// ============================================================
import React, { useMemo } from "react";
import { View, Text, Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { companiesApi, type PdvSettings } from "@/services/api";
import { lerVendaSemEstoque } from "@/utils/vendaSemEstoque";
import { lerValeTrocaLigado, lerPrazoDoValeEmDias, TEXTO_DO_VALE_TROCA } from "@/utils/valeTroca";
import { lerValePresenteLigado, lerValidadeEmMeses } from "@/utils/valePresente";
import { TEXTO_DO_VALE_DESLIGADO } from "@/utils/valePresentePapel";
import { parsePercent, formatPercent } from "@/utils/parsePercent";
import { fmtPct } from "@/utils/precoNoCartao";
import { useCampoQueSalva, type CampoQueSalva, type Resultado } from "@/hooks/useCampoQueSalva";
import { ValeTrocaPrazoCampo, type PaletaDoPrazo } from "@/components/screens/configuracoes/ValeTrocaPrazoCampo";
import { ValePresenteValidadeCampo } from "@/components/screens/configuracoes/ValePresenteValidadeCampo";
import { LinhaDoPrazoDasReservas } from "@/components/reservas/LinhaDoPrazoDasReservas";
import { type PctKey } from "@/components/screens/configuracoes/useTaxaDaMaquininha";
import { TEXTOS_DO_PRECO_NO_CARTAO, usePrecoNoCartao } from "@/components/screens/configuracoes/usePrecoNoCartao";
import { C, tx } from "./cfgVisual";
import { usePdvDaCasca } from "./pdv";
import { useCascaSeHouver } from "./cascaContext";
import { CampoSalva } from "./CampoSalva";
import { BlocoSolido, Interruptor, LinhaAjuste, LinhaLivre, LinkSeta, PilulaLink, Salvo, useSalvos } from "./pecas";

/** O estado único da casca + o "Salvo" por campo. `gravar` devolve a Promise<boolean> de `salvar`. */
function useBlocoDoPdv() {
  const { display, salvar, salvarDetalhado, isLoading } = usePdvDaCasca();
  const { marcar, salvo } = useSalvos();
  const gravar = (chave: keyof PdvSettings, valor: boolean | number | string | null) => marcar(String(chave), salvar(chave, valor));
  return { display, isLoading, gravar, salvo, salvarDetalhado };
}

// Cores do campo de prazo do vale-troca no desenho novo.
const PALETA_DO_PRAZO_NOVA: Partial<PaletaDoPrazo> = {
  ink: C.ink, ink3: C.ink3, borda: C.line2, fundo: C.d2, ligadoBorda: C.selb, ligadoFundo: C.sel, ligadoTexto: C.ink, erro: C.warn,
};

// ── Em toda venda ────────────────────────────────────────────────────
export function BlocoEmTodaVenda() {
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  return (
    <BlocoSolido id="venda" titulo="Em toda venda" sub="O que o Caixa pede antes de finalizar." carregando={isLoading}>
      <LinhaAjuste
        ajuste="identificar-a-cliente"
        titulo="Identificar a cliente"
        texto="Não deixa finalizar a venda sem escolher a cliente."
        salvo={<Salvo visivel={salvo("require_customer")} />}
        direita={<Interruptor value={display.require_customer === true} onValueChange={(v) => { gravar("require_customer", v); }} label="Identificar a cliente" testID="toggle-identificar-cliente" />}
      />
      <LinhaAjuste
        ajuste="identificar-a-vendedora"
        titulo="Identificar a vendedora"
        texto="Não deixa finalizar a venda sem dizer quem vendeu."
        salvo={<Salvo visivel={salvo("require_seller")} />}
        direita={<Interruptor value={display.require_seller === true} onValueChange={(v) => { gravar("require_seller", v); }} label="Identificar a vendedora" testID="toggle-identificar-vendedora" />}
      />
    </BlocoSolido>
  );
}

// ── No fechamento ────────────────────────────────────────────────────
export function BlocoNoFechamento() {
  const { company } = useAuthStore() as any;
  const { display, isLoading, gravar, salvo, salvarDetalhado } = useBlocoDoPdv();
  // 13/10/2026: vale-troca no cupom (padrão ligado), de pdv_settings.
  const valeTrocaLigado = lerValeTrocaLigado(company?.id, display);
  const troco = display.cash_tender_modal_enabled !== false;
  const semEstoque = lerVendaSemEstoque(display);
  const valePresente = lerValePresenteLigado(display);
  return (
    <BlocoSolido id="fechamento" titulo="No fechamento" sub="Troco, estoque e troca." carregando={isLoading}>
      <LinhaAjuste
        ajuste="calculadora-de-troco"
        titulo="Calculadora de troco"
        texto="Na venda em dinheiro, abre a conta do troco, também quando só uma parte da venda é paga em dinheiro."
        salvo={<Salvo visivel={salvo("cash_tender_modal_enabled")} />}
        direita={<Interruptor value={troco} onValueChange={(v) => { gravar("cash_tender_modal_enabled", v); }} label="Calculadora de troco" testID="toggle-calculadora-de-troco" />}
      />
      <LinhaAjuste
        ajuste="vender-sem-estoque"
        titulo="Vender sem estoque"
        texto="Deixa vender produto com o estoque zerado. O estoque não fica negativo: continua em zero até você lançar a quantidade."
        salvo={<Salvo visivel={salvo("allow_sale_without_stock")} />}
        direita={<Interruptor value={semEstoque} onValueChange={(v) => { gravar("allow_sale_without_stock", v); }} label="Vender sem estoque" testID="toggle-vender-sem-estoque" />}
      />
      {/* 13/10/2026: Vale-troca no cupom (QR). 12/11/2026: vale o ano todo e,
          ligado, a loja escolhe o prazo em dias (impresso no cupom). */}
      <LinhaAjuste
        ajuste="vale-troca"
        titulo="Vale-troca no cupom"
        texto={TEXTO_DO_VALE_TROCA}
        extra={valeTrocaLigado ? (
          <View style={{ flexBasis: "100%", minWidth: 0 } as any}><ValeTrocaPrazoCampo
            dias={lerPrazoDoValeEmDias(display)}
            paleta={PALETA_DO_PRAZO_NOVA}
            onEscolher={(d) => { gravar("vale_troca_prazo_dias", d); }}
            salvarLivre={(d) => salvarDetalhado("vale_troca_prazo_dias", d)}
          /></View>
        ) : undefined}
        salvo={<Salvo visivel={salvo("vale_troca_enabled") || salvo("vale_troca_prazo_dias")} />}
        direita={<Interruptor value={valeTrocaLigado} onValueChange={(v) => { gravar("vale_troca_enabled", v); }} label="Vale-troca no cupom" testID="toggle-vale-troca" />}
      />
      {/* 22/12/2026: vale-presente (nasce ligado). Ligado, a loja escolhe a validade. */}
      <LinhaAjuste
        ajuste="vale-presente"
        direitaNoTitulo
        titulo="Vale-presente"
        texto="Vender e receber vale-presente no Caixa"
        extra={valePresente ? (
          <View style={{ flexBasis: "100%", minWidth: 0 } as any}><ValePresenteValidadeCampo
            meses={lerValidadeEmMeses(display)}
            paleta={PALETA_DO_PRAZO_NOVA}
            onEscolher={(m) => { gravar("vale_presente_validade_meses", m); }}
            salvarLivre={(m) => salvarDetalhado("vale_presente_validade_meses", m)}
          /></View>
        ) : (
          <View style={{ flexBasis: "100%", minWidth: 0 } as any}>
            <Text testID="vale-presente-desligado" style={tx(12, C.ink3)}>{TEXTO_DO_VALE_DESLIGADO}</Text>
          </View>
        )}
        salvo={<Salvo visivel={salvo("vale_presente_enabled") || salvo("vale_presente_validade_meses")} />}
        direita={<Interruptor value={valePresente} onValueChange={(v) => { gravar("vale_presente_enabled", v); }} label="Vale-presente" testID="toggle-vale-presente" />}
      />
      {/* 31/12/2026 (Quero essa): só com a função ligada e para quem tem Estoque. */}
      <LinhaDoPrazoDasReservas />
    </BlocoSolido>
  );
}

// ── Restaurante (só a frente Food, depois de "No fechamento") ────────
export function BlocoRestaurante() {
  const { company } = useAuthStore() as any;
  const { display, isLoading, gravar, salvo, salvarDetalhado } = useBlocoDoPdv();
  // Taxa de serviço (0 a 30): salva sozinha; vazio vale 0, como sempre valeu (o "0 = desativada").
  const taxa = useCampoQueSalva({
    valorSalvo: formatPercent(display.food_service_fee_pct),
    salvar: (v) => salvarDetalhado("food_service_fee_pct" as keyof PdvSettings, parsePercent(v, 30)),
    normalizar: (v) => formatPercent(parsePercent(v, 30)),
    vazioNaoSalva: false,
  });
  if ((company as any)?.vertical_active !== "food") return null;
  const impressaoLigada = display.food_comanda_print_enabled === true;
  return (
    <BlocoSolido id="restaurante" titulo="Restaurante" sub="Mesa, cozinha e taxa de serviço." carregando={isLoading}>
      <LinhaAjuste
        titulo="Emitir NFC-e ao fechar mesa"
        texto="Mostra um botão no fechamento da mesa pra gerar cupom fiscal (NFC-e). Recurso do plano Negócio+."
        salvo={<Salvo visivel={salvo("food_nfce_manual_enabled")} />}
        direita={<Interruptor value={display.food_nfce_manual_enabled === true} onValueChange={(v) => { gravar("food_nfce_manual_enabled", v); }} label="Emitir NFC-e ao fechar mesa" testID="toggle-food-nfce" />}
      />
      <LinhaAjuste
        titulo="Imprimir comanda automaticamente"
        texto="Ao confirmar um pedido, manda a comanda 80mm pra impressora da cozinha (apenas no navegador desktop)."
        extra={Platform.OS !== "web" && impressaoLigada ? (
          <Text style={tx(12.5, C.warn, "600", { lineHeight: 17 })}>Auto-impressão só funciona no navegador desktop. No iPad/celular, gerencie comandas manualmente pelo KDS.</Text>
        ) : undefined}
        salvo={<Salvo visivel={salvo("food_comanda_print_enabled")} />}
        direita={<Interruptor value={impressaoLigada} onValueChange={(v) => { gravar("food_comanda_print_enabled", v); }} label="Imprimir comanda automaticamente" testID="toggle-food-comanda" />}
      />
      {/* Taxa de servico (food_service_fee_pct — campo dedicado food, separado do service_fee_pct legacy) */}
      <LinhaAjuste
        titulo="Taxa de serviço padrão"
        texto="Sugestão de gorjeta calculada sobre o subtotal da comanda. 0 = desativada. Aparece como linha separada no fechamento (fora da NFC-e)."
        extra={(
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
            <CampoSalva campo={taxa} id="cfg-f-taxa-de-servico" idTeste="food-service-fee" rotulo="Taxa em %" unidade="%" largura={190} teclado="decimal-pad" placeholder="0" />
            <Text style={tx(13, C.ink3, "400", { marginTop: 29 })}>(0–30)</Text>
          </View>
        )}
      />
    </BlocoSolido>
  );
}

// ── Caixa por turno ──────────────────────────────────────────────────
export function BlocoTurno() {
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  const ligado = display.caixa_enabled === true;
  return (
    <BlocoSolido id="turno" carregando={isLoading}>
      <LinhaAjuste
        ajuste="caixa-por-turno"
        semBorda
        altura={88}
        titulo="Abrir e fechar o caixa por turno"
        texto="Cada turno começa com o valor da gaveta e termina com a conferência."
        extra={ligado ? <LinkSeta href="/caixa" testID="link-ver-os-caixas">Ver os caixas</LinkSeta> : undefined}
        salvo={<Salvo visivel={salvo("caixa_enabled")} />}
        direita={<Interruptor value={ligado} onValueChange={(v) => { gravar("caixa_enabled", v); }} label="Abrir e fechar o caixa por turno" testID="toggle-caixa-por-turno" />}
      />
    </BlocoSolido>
  );
}

// ── Cartão ───────────────────────────────────────────────────────────
const TAXAS: Array<{ key: PctKey; testID: string; rotulo: string; dica?: string }> = [
  { key: "card_fee_credit_pct", testID: "card-fee-credit", rotulo: "Crédito" },
  { key: "card_fee_debit_pct", testID: "card-fee-debit", rotulo: "Débito" },
  { key: "card_fee_pix_pct", testID: "card-fee-pix", rotulo: "Pix pela maquininha", dica: "Se o Pix cai direto na chave da loja, deixe 0." },
];

/** O número que vale num "cobro mais no cartão" digitado: de 0 a 100, "" se vazio. */
function pctDoPrecoNoCartao(raw: string): string {
  if (!raw.trim()) return "";
  return String(Math.max(0, Math.min(100, Number(raw.replace(",", ".").replace(/[^\d.]/g, "")) || 0)));
}

/** Uma alíquota da maquininha que salva sozinha. Normaliza para o número ("3,50" e "3,5" são o mesmo). */
function usePctDaMaquininha(key: PctKey, display: PdvSettings, salvarDetalhado: (k: keyof PdvSettings, v: number) => Promise<Resultado>): CampoQueSalva {
  return useCampoQueSalva({
    valorSalvo: formatPercent(display[key]),
    salvar: (v) => salvarDetalhado(key, parsePercent(v, 100)),
    normalizar: (v) => formatPercent(parsePercent(v, 100)),
    vazioNaoSalva: false,
  });
}

export function BlocoCartao() {
  const { company } = useAuthStore() as any;
  const { display, isLoading, gravar, salvo, salvarDetalhado } = useBlocoDoPdv();
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";

  // As alíquotas salvam sozinhas (1 s depois de parar, ao sair ou no Enter). Mesmo parsePercent e mesmos limites da
  // CardFeeSection (o Studio usa a dela); vazio vale 0, como na maquininha de sempre.
  const credito = usePctDaMaquininha("card_fee_credit_pct", display, salvarDetalhado);
  const debito = usePctDaMaquininha("card_fee_debit_pct", display, salvarDetalhado);
  const pix = usePctDaMaquininha("card_fee_pix_pct", display, salvarDetalhado);
  const campoDaTaxa: Record<PctKey, CampoQueSalva> = { card_fee_credit_pct: credito, card_fee_debit_pct: debito, card_fee_pix_pct: pix };
  const tudoZerado = [credito, debito, pix].every((c) => parsePercent(c.valor, 100) <= 0);

  const preco = usePrecoNoCartao(display, (k, v) => gravar(k, v as any));
  // "No cartão, cobro": salva sozinho; vazio não grava (volta ao salvo). Depois de gravar, o aviso de reimprimir as etiquetas.
  const campoPreco = useCampoQueSalva({
    valorSalvo: preco.pctSalvo == null ? "" : fmtPct(preco.pctSalvo),
    mascara: (t) => t.replace(/[^\d,.]/g, ""),
    normalizar: pctDoPrecoNoCartao,
    salvar: async (v) => {
      const r = await salvarDetalhado("card_price_pct", Number(pctDoPrecoNoCartao(v)));
      if (r.ok) preco.marcarMudou();
      return r;
    },
  });

  // 22/09/2026 (preço no cartão): "342 produtos seguem os 11% · 18 com preço no cartão ajustado à mão".
  // Mesma chave do useProducts (cache compartilhado com o Estoque) e só busca com a opção ligada.
  // 25/09/2026 (decisão do Caio): o recurso é só de lojas Matcon — sem matcon_enabled a opção não existe.
  const matcon = display.matcon_enabled === true;
  const cartaoLigado = display.card_price_enabled === true && matcon;
  const { data: produtosData } = useQuery({
    queryKey: ["products", company?.id],
    queryFn: () => companiesApi.products(company!.id),
    enabled: !!company?.id && cartaoLigado,
    staleTime: 30000,
  });
  const contagemDoCartao = useMemo(() => {
    const arr: any = (produtosData as any)?.products || (produtosData as any)?.rows || produtosData;
    if (!Array.isArray(arr)) return null;
    let manual = 0;
    arr.forEach((p: any) => { const c = parseFloat(p?.card_price); if (isFinite(c) && c > 0) manual++; });
    return { auto: arr.length - manual, manual };
  }, [produtosData]);
  const contagem = cartaoLigado ? contagemDoCartao : null;

  const taxaLigada = display.card_fee_enabled === true;
  return (
    <BlocoSolido id="cartao" titulo="Cartão" sub="Quanto a maquininha fica, para o lucro sair certo." carregando={isLoading}>
      {/* 17/08/2026: Taxa da maquininha — não é gated por vertical (vale para o Negócio e para o Studio).
          Ligada, toda venda no cartão lança sozinha a despesa do que a adquirente retém. */}
      <LinhaAjuste
        ajuste="taxa-da-maquininha"
        titulo="Taxa da maquininha"
        texto="Lança sozinho a despesa do que a maquininha retém em cada venda no cartão. Sua receita continua cheia — a taxa entra separada, na data da venda."
        salvo={<Salvo visivel={salvo("card_fee_enabled")} />}
        direita={<Interruptor value={taxaLigada} onValueChange={(v) => { gravar("card_fee_enabled", v); }} label="Taxa da maquininha" testID="toggle-taxa-maquininha" />}
      />
      {taxaLigada ? (
        <View testID="card-fee-campos" style={{ paddingHorizontal: cel ? 16 : 24, paddingTop: 14, paddingBottom: cel ? 16 : 22, gap: 12, borderTopWidth: 1, borderTopColor: C.line }}>
          {tudoZerado ? (
            <Text testID="card-fee-aviso-zero" style={tx(13, C.warn, "600", { lineHeight: 18 })}>
              Preencha a taxa do crédito, do débito ou do Pix. Com 0%, nada é lançado.
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: cel ? 12 : 18 }}>
            {TAXAS.map((t) => (
              <View key={t.key} testID={t.key === "card_fee_pix_pct" ? "card-fee-pix-row" : undefined} style={{ minWidth: 0, flexGrow: 1, flexBasis: cel ? (t.key === "card_fee_pix_pct" ? "100%" : "44%") : "28%" } as any}>
                <CampoSalva
                  campo={campoDaTaxa[t.key]} id={"cfg-f-" + t.testID} idTeste={t.testID} rotulo={t.rotulo} unidade="%" teclado="decimal-pad"
                  placeholder="0" hint={t.dica}
                />
              </View>
            ))}
          </View>
          <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>As alíquotas estão no extrato da sua adquirente. Taxa extra por parcelamento não entra nesta conta.</Text>
        </View>
      ) : null}

      {/* 25/09/2026 (decisão do Caio): "Cobro mais no cartão" é só de lojas com Matcon ligado. */}
      {matcon ? (
        <LinhaAjuste
          ajuste="cobrar-mais-no-cartao"
          titulo="Cobro mais no cartão"
          texto="Cada produto ganha um preço no cartão, para débito e crédito. Dinheiro, PIX e crediário continuam no preço de sempre."
          extra={preco.ligado ? (
            <View testID="pdv-settings-card-price-box" style={{ gap: 10, alignSelf: "stretch" }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 10 }}>
                <CampoSalva
                  campo={campoPreco} id="cfg-f-cobro-no-cartao" idTeste="pdv-settings-card-price-pct" rotulo="No cartão, cobro" unidade="%" largura={240}
                  teclado="decimal-pad" placeholder="ex.: 10"
                />
                <Text style={tx(14, C.ink, "600", { marginTop: 29 })}>a mais</Text>
              </View>
              <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>
                {!preco.temPct ? TEXTOS_DO_PRECO_NO_CARTAO.semPct : TEXTOS_DO_PRECO_NO_CARTAO.exemplo(preco.pct)}
              </Text>
              {contagem && preco.temPct ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <View style={{ borderWidth: 1, borderColor: C.line2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                    <Text style={tx(12.5, C.ink2, "600")}>{TEXTOS_DO_PRECO_NO_CARTAO.seguem(contagem.auto, preco.pct)}</Text>
                  </View>
                  {contagem.manual > 0 ? (
                    <View style={{ borderWidth: 1, borderColor: C.line2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                      <Text style={tx(12.5, C.ink2, "600")}>{TEXTOS_DO_PRECO_NO_CARTAO.ajustados(contagem.manual)}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {preco.pctMudou ? (
                <View testID="pdv-settings-card-price-aviso" style={{ borderWidth: 1, borderColor: C.warn, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={tx(13, C.ink, "400", { lineHeight: 18 })}>{TEXTOS_DO_PRECO_NO_CARTAO.aviso(contagem, preco.pct)}</Text>
                </View>
              ) : null}
              <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{TEXTOS_DO_PRECO_NO_CARTAO.lei}</Text>
            </View>
          ) : undefined}
          salvo={<Salvo visivel={salvo("card_price_enabled") || salvo("card_price_pct")} />}
          direita={<Interruptor value={preco.ligado} onValueChange={(v) => { gravar("card_price_enabled", v); }} label="Cobro mais no cartão" testID="pdv-settings-card-price" />}
        />
      ) : null}
    </BlocoSolido>
  );
}

// ── Cupons ───────────────────────────────────────────────────────────
export function BlocoCupons() {
  return (
    <BlocoSolido id="cupons" seco>
      <LinhaAjuste
        ajuste="cupons-de-desconto"
        semBorda
        titulo="Cupons de desconto"
        texto="Criar e encerrar fica na tela de cupons."
        direita={<PilulaLink href="/cupons" testID="link-abrir-os-cupons">Abrir os cupons</PilulaLink>}
      />
    </BlocoSolido>
  );
}

export { LinhaLivre };
