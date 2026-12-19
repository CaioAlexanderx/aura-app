// ============================================================
// Configurações › Funções da loja (PR B, 29/11/2026)
//
// A grade de cartões do quadro Funções (2 colunas; 1 no celular). Cada cartão
// é uma função que a loja liga e desliga, com o "Ajustar" dela no rodapé. As
// regras de quem vê o quê são as de hoje:
//   Crediário        sempre; "Ajustar" só com o módulo crediario.config
//   Venda condicional só com o acesso (trava + módulo): CondicionalNasPoliticas
//   Frete e entrega, Comandas   sempre
//   Vender kits      sempre (18/12/2026, Perfumaria fase 2)
//   Decants          frente perfumaria + módulo decants; só a dona liga, com
//                    aceite (18/12/2026, Perfumaria fase 3)
//   Ordem de serviço o interruptor é só da equipe Aura; o dono liga pela
//                    Frente da loja (Sua loja). Desligada e sem poder trocar a
//                    frente, o cartão não aparece
//   Ótica, Materiais cartão só com a função ligada, ou para a equipe Aura
// Nenhum comportamento mudou: mesmo campo, mesma fila, mesmos links.
// Sem número de clientes ou condicionais (pediria rota nova).
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { useAuthStore } from "@/stores/auth";
import type { PdvSettings } from "@/services/api";
import { lerComandaEnabled } from "@/utils/comanda";
import { lerFreteEnabled } from "@/utils/frete";
import { loteValidadeLigado, modoVencidoNoCaixa } from "@/utils/loteValidade";
import { lerKitsEnabled } from "@/utils/kits";
import { CartaoDosDecants } from "@/components/screens/decants/CartaoDosDecants";
import { CondicionalNasPoliticas } from "@/components/screens/configuracoes/CondicionalNasPoliticas";
import { WarrantyTermsEditor } from "@/components/screens/configuracoes/WarrantyTermsEditor";
import { WEB } from "./cfgVisual";
import { ICONES_DAS_FUNCOES as I } from "./iconesDasFuncoes";
import { usePdvDaCasca } from "./pdv";
import { useCascaSeHouver } from "./cascaContext";
import { prefixoDoBloco } from "./Bloco";
import { BlocoSolido, CartaoDaFuncao, LinkSeta, PilulaEscolha, Salvo, TextoMiudo, useSalvos } from "./pecas";
import { C, tx } from "./cfgVisual";
import { tourTarget } from "@/utils/tourTarget";

export function FuncoesDaLoja() {
  const { company, isStaff } = useAuthStore() as any;
  const { display, salvar, isLoading } = usePdvDaCasca();
  const { marcar, salvo } = useSalvos();
  const casca = useCascaSeHouver();
  const cel = !!casca && casca.modo === "celular";
  // Os módulos que a pessoa vê, já lidos pela casca (sem consulta nova). Fora da casca, nenhum.
  const modulos: ReadonlySet<string> = casca ? casca.ctx.modulos : new Set<string>();
  const gravar = (chave: keyof PdvSettings, valor: boolean | string) => marcar(String(chave), salvar(chave, valor as any));

  const papel = company?.member_role || "owner";
  const podeTrocarFrente = !!company?.id && (!!isStaff || papel === "owner" || papel === "admin");
  const crediario = !!display.crediario_enabled;
  const os = display.os_enabled === true;
  const otica = display.otica_enabled === true;
  const matcon = display.matcon_enabled === true;
  // 18/12/2026 (perfumaria, fase 1): ausente = ligado só na frente perfumaria.
  const lote = loteValidadeLigado(display, company?.segment ?? null);
  const vencido = modoVencidoNoCaixa(display);
  const kits = lerKitsEnabled(display, company?.segment);

  const grade: any = WEB
    ? { display: "grid", gridTemplateColumns: cel ? "minmax(0,1fr)" : "repeat(2,minmax(0,1fr))", gap: 16 }
    : { flexDirection: "column", gap: 16 };

  if (isLoading) return <BlocoSolido id="funcoes" carregando />;

  return (
    <View nativeID={prefixoDoBloco + "funcoes"} testID="cfg-bloco-funcoes" style={[grade, WEB ? ({ scrollMarginTop: 76 } as any) : null]}>
      {/* 09/05/2026: Crediário (fiado) */}
      <CartaoDaFuncao
        ajuste="crediario"
        idDoInterruptor="toggle-crediario"
        icone={I.crediario}
        titulo="Crediário"
        texto="Vender no fiado e receber depois, parcela por parcela, pelo cadastro da cliente."
        ligado={crediario}
        onValueChange={(v) => { gravar("crediario_enabled", v); }}
        salvo={<Salvo visivel={salvo("crediario_enabled")} />}
        rodape={crediario ? (
          <>
            <LinkSeta href="/clientes?tab=crediario" testID="link-ver-clientes-com-saldo">Ver clientes com saldo</LinkSeta>
            {modulos.has("crediario.config") ? <LinkSeta href="/crediario/settings" testID="link-ajustar-crediario">Ajustar parcelas, juros e multa</LinkSeta> : null}
          </>
        ) : (
          <TextoMiudo>Desligar não apaga nada: as parcelas em aberto continuam na ficha de cada cliente.</TextoMiudo>
        )}
      />

      {/* 29/11/2026: Venda condicional (só com a trava liberada e o módulo; some inteira sem o acesso) */}
      <CondicionalNasPoliticas display={display} salvar={salvar as any} />

      {/* 30/10/2026: Frete / entrega */}
      <CartaoDaFuncao
        ajuste="frete-e-entrega"
        idDoInterruptor="toggle-frete"
        icone={I.frete}
        titulo="Frete e entrega"
        texto="Cobra a entrega na própria venda. No Caixa aparece o atalho “Frete”."
        ligado={lerFreteEnabled(display)}
        onValueChange={(v) => { gravar("frete_enabled", v); }}
        salvo={<Salvo visivel={salvo("frete_enabled")} />}
        rodape={<TextoMiudo>Sem ajustes: o valor do frete vai em cada venda, e o desconto vale só sobre os produtos.</TextoMiudo>}
      />

      {/* 09/10/2026: Comandas (bar, adega, lanchonete) */}
      <CartaoDaFuncao
        ajuste="comandas"
        idDoInterruptor="toggle-comandas"
        icone={I.comandas}
        titulo="Comandas"
        texto="Lança o consumo no número da comanda e cobra tudo no fim."
        ligado={lerComandaEnabled(display)}
        onValueChange={(v) => { gravar("comanda_enabled", v); }}
        salvo={<Salvo visivel={salvo("comanda_enabled")} />}
        rodape={<TextoMiudo>No Caixa aparecem “Adicionar à comanda” e “Comandas”, com as abertas.{matcon ? " O Orçamento fica, e as comandas viram o atalho ao lado de “Adicionar à comanda”." : ""}</TextoMiudo>}
      />

      {/* 18/12/2026 (perfumaria, fase 1): lote e validade. Vale para qualquer frente; vem ligado só na perfumaria. */}
      <CartaoDaFuncao
        ajuste="lote-e-validade"
        idDoInterruptor="toggle-lote-validade"
        icone={I.validade}
        titulo="Controlar lote e validade"
        texto="Lote e validade na entrada da mercadoria, a tela Validades e o aviso de produto vencido no Caixa."
        ligado={lote}
        onValueChange={(v) => { gravar("lote_validade", v); }}
        salvo={<Salvo visivel={salvo("lote_validade") || salvo("vencido_no_caixa")} />}
        rodape={lote ? (
          <>
            <View style={{ gap: 8, flexBasis: "100%", paddingVertical: 8 } as any} testID="cfg-vencido-no-caixa">
              <Text style={tx(13, C.ink2, "600")}>Produto vencido no Caixa</Text>
              <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <PilulaEscolha ligada={vencido === "avisa"} onPress={() => { if (vencido !== "avisa") gravar("vencido_no_caixa", "avisa"); }} testID="vencido-no-caixa-avisa">Só avisar</PilulaEscolha>
                <PilulaEscolha ligada={vencido === "trava"} onPress={() => { if (vencido !== "trava") gravar("vencido_no_caixa", "trava"); }} testID="vencido-no-caixa-trava">Não deixar vender</PilulaEscolha>
              </View>
              {/* 18/12/2026: parecer fiscal (Célia) — o lote da venda é estimado. */}
              <Text testID="vencido-no-caixa-estimado" style={tx(12.5, C.ink3, "400", { lineHeight: 18 })}>A Aura estima o lote de cada venda. Vale a data impressa na embalagem.</Text>
            </View>
            {modulos.has("validades") ? <LinkSeta href="/validades" testID="link-ver-validades">Ver validades</LinkSeta> : null}
          </>
        ) : (
          <TextoMiudo>Desligar não apaga nada: os lotes já lançados ficam guardados.</TextoMiudo>
        )}
      />

      {/* 18/12/2026 (Perfumaria, fase 2): Vender kits (pdv_settings.kits). Ausente = ligado só na
          frente perfumaria. Desligado, o menu Kits some e os kits já criados continuam vendendo. */}
      <CartaoDaFuncao
        idDoInterruptor="toggle-kits"
        icone={I.kits}
        titulo="Vender kits"
        texto="Junta produtos num kit com preço próprio, montado na hora da venda ou antes. O estoque dos itens acompanha."
        ligado={kits}
        onValueChange={(v) => { gravar("kits", v); }}
        salvo={<Salvo visivel={salvo("kits")} />}
        rodape={kits ? (
          modulos.has("kits") ? <LinkSeta href="/kits" testID="link-ver-kits">Ver os kits</LinkSeta> : undefined
        ) : (
          <TextoMiudo>Desligar só tira o menu Kits. Os kits já criados continuam vendendo no Caixa.</TextoMiudo>
        )}
      />

      {/* 18/12/2026 (Perfumaria, fase 3): Decants. Ausente = desligado; liga pela rota da dona, com aceite. */}
      <CartaoDosDecants companyId={company?.id ? String(company.id) : null} segmento={company?.segment} modulos={modulos} />

      {/* 31/08/2026: Ordem de Serviço (migration 313). Opt-in: nem toda loja emite OS; desligado,
          o módulo inteiro fica invisível. O dono liga pela Frente da loja; o interruptor é da equipe Aura. */}
      {(isStaff || os || podeTrocarFrente) ? (
        <CartaoDaFuncao
          ajuste="ordem-de-servico"
          idDoInterruptor={isStaff ? "pdv-settings-os" : undefined}
          icone={I.os}
          titulo="Ordem de serviço"
          texto="Entrada de peça ou aparelho para conserto: defeito, orçamento, prazo e garantia, com impressão em A4 com a sua marca."
          ligado={os}
          onValueChange={isStaff ? (v) => { gravar("os_enabled", v); } : undefined}
          salvo={<Salvo visivel={salvo("os_enabled")} />}
          rodape={os ? (
            <>
              <LinkSeta href="/os" testID="link-ver-ordens-de-servico">Ver ordens de serviço</LinkSeta>
              {/* Garantia de produto (extensão da OS): modelo dos termos impressos */}
              <View {...tourTarget("configuracoes.termos-da-garantia")}><WarrantyTermsEditor comoLink /></View>
            </>
          ) : isStaff ? (
            <TextoMiudo>Ligada, aparece em Vendas e os termos da garantia ficam aqui.</TextoMiudo>
          ) : (
            <LinkSeta href="/configuracoes/loja?foco=frente-da-loja" testID="link-ligar-os-na-frente">Ligar em Frente da loja</LinkSeta>
          )}
        />
      ) : null}

      {/* 15/09/2026: Ótica (migration 334). Semi-vertical sobre o shell Negócio; o dono não tem interruptor
          (a frente vem do cadastro), a equipe Aura mantém o dela. */}
      {(otica || isStaff) ? (
        <CartaoDaFuncao
          idDoInterruptor={isStaff ? "pdv-settings-otica" : undefined}
          icone={I.otica}
          titulo="Ótica"
          texto="Receituário do cliente, OS de óculos com etapa de laboratório, sinal na abertura e aviso de “óculos prontos” pelo WhatsApp."
          ligado={otica}
          onValueChange={isStaff ? (v) => { gravar("otica_enabled", v); } : undefined}
          salvo={<Salvo visivel={salvo("otica_enabled")} />}
          rodape={otica ? (
            <>
              <LinkSeta href="/otica" testID="link-abrir-o-laboratorio">Abrir o laboratório</LinkSeta>
              <LinkSeta href="/otica/config" testID="link-ajustar-otica">Laboratórios, validade da receita e garantia</LinkSeta>
            </>
          ) : (
            <TextoMiudo>Ligada, aparece o menu Ótica (Laboratório e Receitas).</TextoMiudo>
          )}
        />
      ) : null}

      {/* 22/09/2026: Materiais de construção (Matcon), mesmo desenho de opt-in da Ótica. */}
      {(matcon || isStaff) ? (
        <CartaoDaFuncao
          idDoInterruptor={isStaff ? "pdv-settings-matcon" : undefined}
          icone={I.matcon}
          titulo="Materiais de construção"
          texto="Venda por metro, m², saco e milheiro, e a conta de quantas caixas de piso o cliente leva."
          ligado={matcon}
          onValueChange={isStaff ? (v) => { gravar("matcon_enabled", v); } : undefined}
          salvo={<Salvo visivel={salvo("matcon_enabled")} />}
          rodape={matcon ? (
            <LinkSeta href="/matcon/config" testID="link-ajustar-matcon">Unidades, entrega e parceiros</LinkSeta>
          ) : (
            <TextoMiudo>Ligada, as unidades fracionadas aparecem no Estoque e no Caixa.</TextoMiudo>
          )}
        />
      ) : null}
    </View>
  );
}
