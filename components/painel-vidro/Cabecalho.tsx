// O cabeçalho do Painel: loja e dia, saudação, a frase do dia, a troca de loja
// e "Nova venda", o único botão cheio da tela.
import { Pressable, Text, View } from "react-native";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { Ponto } from "./movimento";
import { Selo, Traco } from "./pecas";
import type { SeloDoPainel } from "./regras/comparacao";
import { TOM } from "./tons";

export type OpcaoDeLoja = { id: string; nome: string; ativa: boolean };

export function BotaoNovaVenda({ onPress, celular }: { onPress: () => void; celular: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID="painel-nova-venda"
      style={[{
        flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 12, minHeight: celular ? 46 : 50,
        paddingLeft: 22, paddingRight: celular ? 6 : 8, borderRadius: 999, backgroundColor: "#7c3aed",
      }, WEB ? ({
        backgroundImage: GRAD_BTN,
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}>
      <Text style={tx(15, "#fff", "700", WEB ? { whiteSpace: "nowrap" } : undefined)}>Nova venda</Text>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d="M5 12h14 M13 6l6 6-6 6" tam={16} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

export function Cabecalho({ meta, saudacao, frase, selo, celular, lojas, onLoja, onNovaVenda }: {
  meta: string;
  saudacao: string;
  /** null enquanto os números não chegam. */
  frase: string | null;
  /** Hoje contra o mesmo dia da semana passada. Sem o que comparar, não existe. */
  selo?: SeloDoPainel | null;
  celular: boolean;
  /** Só com mais de uma loja, e só no computador (no celular, a troca é no "Mais"). */
  lojas: OpcaoDeLoja[];
  onLoja: (id: string) => void;
  /** Sem o Caixa, o botão não existe. */
  onNovaVenda?: () => void;
}) {
  const comLojas = !celular && lojas.length > 1;
  return (
    <View testID="painel-cabecalho" style={[{
      flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: celular ? 14 : 20,
      marginTop: celular ? 4 : 12, marginBottom: celular ? 4 : 24,
    }, animaRise(0)]}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: celular ? "100%" : 420, minWidth: 0, gap: celular ? 8 : 10 }}>
        <Meta tamanho={celular ? 11 : 12} testID="painel-meta">{meta}</Meta>
        <TituloCfg tamanho={celular ? 40 : 60} testID="painel-saudacao">{saudacao}</TituloCfg>
        {frase ? (
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 8, columnGap: celular ? 10 : 12, maxWidth: 880 }}>
            <View style={{ flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <Ponto cor={TOM.bom.cheio} estilo={{ marginTop: celular ? 6 : 8 }} />
              <Text testID="painel-frase" style={tx(celular ? 14 : 16.5, C.ink2, "400", { lineHeight: celular ? 20 : 24, flexShrink: 1, minWidth: 0 })}>{frase}</Text>
            </View>
            {selo ? <Selo tom={selo.tom} seta={selo.seta} testID="painel-selo" style={{ alignSelf: "center" }}>{selo.texto}</Selo> : null}
          </View>
        ) : null}
      </View>
      {comLojas || onNovaVenda ? (
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {comLojas ? (
            <View accessibilityLabel="Lojas" {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {lojas.map((l) => (
                <Pilula key={l.id} on={l.ativa} onPress={() => { if (!l.ativa) onLoja(l.id); }} testID={"painel-loja-" + l.id}
                  extra={WEB ? { "aria-pressed": l.ativa } : undefined}>{l.nome}</Pilula>
              ))}
            </View>
          ) : null}
          {onNovaVenda ? <BotaoNovaVenda onPress={onNovaVenda} celular={celular} /> : null}
        </View>
      ) : null}
    </View>
  );
}
