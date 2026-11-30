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
import { parsePercent, formatPercent } from "@/utils/parsePercent";
import { ValeTrocaPrazoCampo, type PaletaDoPrazo } from "@/components/screens/configuracoes/ValeTrocaPrazoCampo";
import { useTaxaDaMaquininha, type PctKey } from "@/components/screens/configuracoes/useTaxaDaMaquininha";
import { TEXTOS_DO_PRECO_NO_CARTAO, usePrecoNoCartao } from "@/components/screens/configuracoes/usePrecoNoCartao";
import { C, tx } from "./cfgVisual";
import { usePdvDaCasca } from "./pdv";
import { useCascaSeHouver } from "./cascaContext";
import { BlocoSolido, CampoUnidade, Interruptor, LinhaAjuste, LinhaLivre, LinkSeta, PilulaLink, RotuloDoCampo, Salvo, useSalvos } from "./pecas";

/** O estado único da casca + o "Salvo" por campo. `gravar` devolve a Promise<boolean> de `salvar`. */
function useBlocoDoPdv() {
  const { display, salvar, isLoading } = usePdvDaCasca();
  const { marcar, salvo } = useSalvos();
  const gravar = (chave: keyof PdvSettings, valor: boolean | number | string | null) => marcar(String(chave), salvar(chave, valor));
  return { display, isLoading, gravar, salvo };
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
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  // 13/10/2026: vale-troca no cupom (padrão ligado), de pdv_settings.
  const valeTrocaLigado = lerValeTrocaLigado(company?.id, display);
  const troco = display.cash_tender_modal_enabled !== false;
  const semEstoque = lerVendaSemEstoque(display);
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
          /></View>
        ) : undefined}
        salvo={<Salvo visivel={salvo("vale_troca_enabled") || salvo("vale_troca_prazo_dias")} />}
        direita={<Interruptor value={valeTrocaLigado} onValueChange={(v) => { gravar("vale_troca_enabled", v); }} label="Vale-troca no cupom" testID="toggle-vale-troca" />}
      />
    </BlocoSolido>
  );
}

// ── Restaurante (só a frente Food, depois de "No fechamento") ────────
export function BlocoRestaurante() {
  const { company } = useAuthStore() as any;
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  const [feeInput, setFeeInput] = React.useState<string | null>(null);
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
          <>
            <CampoUnidade
              testID="food-service-fee"
              label="Taxa de serviço padrão, em % (de 0 a 30)"
              unidade="%"
              largura={120}
              value={feeInput ?? formatPercent(display.food_service_fee_pct)}
              onChangeText={setFeeInput}
              onBlur={() => {
                if (feeInput === null) return;
                const n = parsePercent(feeInput, 30);
                setFeeInput(null);
                if (n !== Number(display.food_service_fee_pct || 0)) {
                  gravar("food_service_fee_pct" as keyof PdvSettings, n);
                }
              }}
            />
            <Text style={tx(13, C.ink3)}>(0–30)</Text>
          </>
        )}
        salvo={<Salvo visivel={salvo("food_service_fee_pct")} />}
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

export function BlocoCartao() {
  const { company } = useAuthStore() as any;
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";

  // Mesma lógica de gravação da CardFeeSection (o Studio usa a dela).
  const taxa = useTaxaDaMaquininha(display, (k, v) => gravar(k, v as any));
  const preco = usePrecoNoCartao(display, (k, v) => gravar(k, v as any));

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
          {taxa.tudoZerado ? (
            <Text testID="card-fee-aviso-zero" style={tx(13, C.warn, "600", { lineHeight: 18 })}>
              Preencha a taxa do crédito, do débito ou do Pix. Com 0%, nada é lançado.
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: cel ? 12 : 18 }}>
            {TAXAS.map((t) => {
              const c = taxa.campo(t.key);
              return (
                <View key={t.key} testID={t.key === "card_fee_pix_pct" ? "card-fee-pix-row" : undefined} style={{ gap: 6, minWidth: 0, flexGrow: 1, flexBasis: cel ? (t.key === "card_fee_pix_pct" ? "100%" : "44%") : "28%" } as any}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <RotuloDoCampo>{t.rotulo}</RotuloDoCampo>
                    <Salvo visivel={salvo(t.key)} />
                  </View>
                  <CampoUnidade testID={t.testID} label={t.rotulo + ", em %"} unidade="%" value={c.valor} onChangeText={c.digitar} onBlur={c.sair} onSubmitEditing={c.enviar} />
                  {t.dica ? <Text style={tx(12.5, C.ink3)}>{t.dica}</Text> : null}
                </View>
              );
            })}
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
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                <RotuloDoCampo>No cartão, cobro</RotuloDoCampo>
                <CampoUnidade
                  testID="pdv-settings-card-price-pct"
                  label="Quanto a mais no cartão, em %"
                  unidade="%"
                  largura={120}
                  placeholder="ex.: 10"
                  value={preco.valorDoCampo}
                  onChangeText={preco.digitar}
                  onBlur={preco.sair}
                  onSubmitEditing={preco.enviar}
                />
                <Text style={tx(14, C.ink, "600")}>a mais</Text>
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
