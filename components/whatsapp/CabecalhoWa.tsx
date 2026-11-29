// ============================================================
// CabecalhoWa — o cabeçalho das telas novas do WhatsApp
//
// Artboards Main e GuiaCentral: o título (meta "WhatsApp da <loja>" + título
// grande com o ponto violeta) à esquerda; as abas e o botão "Guias" à direita,
// na mesma linha. As abas são pílulas translúcidas (a ativa NÃO é sólida: o
// único sólido da tela é a ação). No celular, uma linha só, rolável na
// horizontal, com o Guias só em ícone (aria-label="Guias").
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import type { ScreenTabItem } from "@/components/ScreenHero";
import { IconeAjuda, IconeEngrenagem, Meta, Pilula, Titulo, Voltar, V, t } from "./waVidro";
import { useWaGuias } from "@/stores/waGuias";
import { useSetas } from "./waTeclado";
/**
 * Lista de abas (padrão ARIA tablist): uma só parada de Tab (a aba ativa), ← → (e ↑ ↓) movem e ativam,
 * Home e End vão às pontas, Enter e Espaço ativam. Serve às abas do topo e às subabas de Configurações.
 */
export function ListaAbas({ abas, ativa, onSelect, rotulo, testIDLista, antes, depois, aoLayoutAtiva, compacto }: {
  abas: { key: string; label: string; testID?: string; contagem?: number; /** Só o ícone (aria-label = label): Configurações no celular. */ icone?: "engrenagem" }[];
  ativa: string;
  onSelect: (k: string) => void;
  rotulo: string;
  testIDLista?: string;
  /** Itens depois das abas, na mesma linha (o botão Guias). */
  depois?: React.ReactNode;
  antes?: React.ReactNode;
  /** x da aba ativa dentro da lista (para rolar a linha do celular até ela). */
  aoLayoutAtiva?: (x: number, largura: number) => void;
  /** Pílulas com menos folga lateral (celular de 375 px: tudo cabe sem rolar). */
  compacto?: boolean;
}) {
  const i = abas.findIndex((x) => x.key === ativa);
  const { propsDoItem } = useSetas({
    qtd: abas.length, ativo: i, ativarAoMover: true, ativarComEnterEEspaco: true, vertical: false, grupo: rotulo,
    aoMover: (k) => onSelect(abas[k].key),
  });
  return (
    <>
      {antes}
      <View accessibilityRole="tablist" aria-label={rotulo} testID={testIDLista} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {abas.map((tb, k) => {
          const pil = (
            <Pilula
              key={tb.key} role="tab" ligada={tb.key === ativa} onPress={() => onSelect(tb.key)} testID={tb.testID}
              nativeID={`wa-tab-${tb.key}`} estado={{ selected: tb.key === ativa }} nav={propsDoItem(k)}
              label={tb.icone ? tb.label : undefined}
              style={tb.icone ? { width: 44, paddingHorizontal: 0 } : compacto ? { paddingHorizontal: 12 } : undefined}
            >
              {tb.icone ? <IconeEngrenagem tamanho={18} cor={tb.key === ativa ? V.onTxt : V.ink} /> : <Text style={t(14, tb.key === ativa ? V.onTxt : V.ink, "600")}>{tb.label}</Text>}
              {typeof tb.contagem === "number" && tb.contagem > 0 && (
                <View testID={tb.testID ? `${tb.testID}-contagem` : undefined} accessibilityLabel={`${tb.contagem}`} style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(167,139,250,.35)" }}>
                  <Text style={t(12, V.ink, "700", { lineHeight: 16 })}>{tb.contagem}</Text>
                </View>
              )}
            </Pilula>
          );
          return tb.key === ativa && aoLayoutAtiva
            ? <View key={tb.key} onLayout={(e) => aoLayoutAtiva(e.nativeEvent.layout.x, e.nativeEvent.layout.width)}>{pil}</View>
            : pil;
        })}
      </View>
      {depois}
    </>
  );
}

/** As abas do topo: pílulas translúcidas (a ativa NÃO é sólida) e o botão Guias (só ícone no celular). */
export function AbasWa({ tabs, ativa, onSelect, estreito, onGuias }: { tabs: (ScreenTabItem & { contagem?: number })[]; ativa: string; onSelect: (k: string) => void; estreito?: boolean; onGuias?: () => void }) {
  const menuAberto = useWaGuias((s) => s.aberto === "menu");
  const abas = tabs.map((tb) => ({ key: tb.key, label: tb.label, testID: tb.testID, contagem: tb.contagem }));
  // O botão Guias abre o menu dos guias (components/whatsapp/guias): a tela nova só, atrás da trava.
  const guias = (
    <Pilula onPress={onGuias || (() => {})} testID="wa-varejo-guias" tour="wa.guias" label="Guias" estado={{ expanded: menuAberto }}>
      <IconeAjuda tamanho={17} />
      {!estreito && <Text style={t(14, V.ink, "600")}>Guias</Text>}
    </Pilula>
  );
  if (estreito) {
    // Celular: Conversas, Fila do dia, a engrenagem (Configurações) e Guias numa linha só, sem rolagem (cabe em 375 px).
    const abasCel = abas.map((x) => (x.key === "config" ? { ...x, icone: "engrenagem" as const } : x));
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, minWidth: 0, width: "100%" }} testID="wa-varejo-abas-fila">
        <ListaAbas abas={abasCel} ativa={ativa} onSelect={onSelect} rotulo="Seções do WhatsApp" compacto />
        {guias}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 6, flexShrink: 0 }}>
      <ListaAbas abas={abas} ativa={ativa} onSelect={onSelect} rotulo="Seções do WhatsApp" />
      {guias}
    </View>
  );
}
interface Props {
  largo: boolean;
  lojaNome: string;
  tabs: (ScreenTabItem & { contagem?: number })[];
  ativa: string;
  titulo: string;
  /** Depois do "WhatsApp da loja", na linha do meta (ex.: "segunda, 30/11"). */
  metaExtra?: string;
  sub?: string;
  voltar?: boolean;
  onSelect: (k: string) => void;
  onVoltar: () => void;
  /** Abre o menu de guias (botão "Guias"). */
  onGuias?: () => void;
  /** Peça a mais ao lado das abas (ex.: o medidor das Conversas, como no artboard Main). Só no desktop. */
  extra?: React.ReactNode;
}

export function CabecalhoWa({ largo, lojaNome, tabs, ativa, titulo, sub, voltar, onSelect, onVoltar, onGuias, extra, metaExtra }: Props) {
  // As abas ficam sempre na linha do topo, à direita, em TODAS as telas; o título vem embaixo e
  // quebra à vontade. Trocar de aba não mexe nas abas de lugar.
  return (
    <View style={{ gap: 18 }} testID="wa-varejo-cabecalho">
      {largo ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 10 }} testID="wa-varejo-abas-topo">
          <AbasWa tabs={tabs} ativa={ativa} onSelect={onSelect} onGuias={onGuias} />
          {extra}
        </View>
      ) : (
        <AbasWa tabs={tabs} ativa={ativa} estreito onSelect={onSelect} onGuias={onGuias} />
      )}
      <View style={{ gap: 10, minWidth: 0 }}>
        {!!voltar && <Voltar rotulo="Automáticas" onPress={onVoltar} testID="wa-varejo-voltar-automaticas" />}
        <Meta>{`WhatsApp da ${lojaNome || "loja"}${metaExtra ? ` · ${metaExtra}` : ""}`}</Meta>
        {!!titulo && <Titulo tamanho={largo ? 52 : 36}>{titulo}</Titulo>}
        {!!sub && <Text style={t(18, V.ink2, "400", { lineHeight: 26 })}>{sub}</Text>}
      </View>
    </View>
  );
}