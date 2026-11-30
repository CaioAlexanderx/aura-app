// ============================================================
// Configurações: o menu dos grupos, o "trilho" (PR A, 29/11/2026)
//
// Quadro "Componente · trilho dos grupos": 252 px, vidro, preso (sticky) ao
// lado do conteúdo. No topo, a loja que se está ajustando; depois "Da loja" e
// "Seus"; no pé, a ajuda. Cada grupo é um <a> (abre em outra aba, o leitor de
// tela lê como link) com aria-current="page" no atual. Setas para cima e para
// baixo movem o foco entre os grupos. Sem acesso, o grupo some (sem cadeado).
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { C, WEB, estiloMeta, superficie, tx } from "./cfgVisual";
import { IconeCfg, LinkDeRota } from "./cfgUi";
import { rotaDoGrupo, type ChaveGrupo, type GrupoDef } from "./grupos";
import { gruposDaSecao, resumoDoGrupo } from "./busca";
import { useCasca } from "./cascaContext";
import { TrocaDeLoja } from "./TrocaDeLoja";
import { PeDoMenu } from "./PeDoMenu";

export const LARGURA_DO_MENU = 252;

/** Seta para cima ou para baixo: foco no grupo vizinho. */
export function moverFocoDoMenu(e: any) {
  const k = e?.key;
  if (k !== "ArrowDown" && k !== "ArrowUp" && k !== "Home" && k !== "End") return;
  const raiz: any = e.currentTarget;
  if (!raiz || typeof raiz.querySelectorAll !== "function") return;
  const itens: any[] = Array.prototype.slice.call(raiz.querySelectorAll("[data-cfg-menu-item]"));
  if (itens.length === 0) return;
  const i = itens.indexOf(typeof document !== "undefined" ? document.activeElement : null);
  let alvo = 0;
  if (k === "ArrowDown") alvo = i < 0 ? 0 : Math.min(itens.length - 1, i + 1);
  else if (k === "ArrowUp") alvo = i < 0 ? itens.length - 1 : Math.max(0, i - 1);
  else if (k === "End") alvo = itens.length - 1;
  e.preventDefault();
  itens[alvo].focus();
}

export function ItemDoMenu({ g, atual, resumo, celular }: { g: GrupoDef; atual: boolean; resumo: string; celular?: boolean }) {
  return (
    <LinkDeRota
      href={rotaDoGrupo(g.chave)}
      atual={atual}
      testID={"cfg-menu-" + g.chave}
      dados={{ "data-cfg-menu-item": "1" }}
      estiloWeb={{ borderRadius: 16 }}
      style={({ hovered }: any) => ({
        flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1,
        borderColor: atual ? C.selb : "transparent", backgroundColor: atual ? C.sel : hovered ? C.d2 : "transparent",
      })}
    >
      <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
        <IconeCfg prim={g.icone} size={18} cor={C.chipt} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={tx(15, C.ink, "650", { lineHeight: 19 })}>{g.nome}</Text>
        <Text numberOfLines={1} style={tx(12.5, C.ink3, "400", { lineHeight: 16 })}>{resumo}</Text>
      </View>
    </LinkDeRota>
  );
}

export function Menu({ grupoAtual }: { grupoAtual: ChaveGrupo | null }) {
  const { ctx } = useCasca();
  const daLoja = gruposDaSecao("Da loja", ctx);
  const seus = gruposDaSecao("Seus", ctx);
  return (
    <View
      testID="cfg-menu"
      {...({ role: "navigation" } as any)}
      accessibilityLabel="Grupos de configurações"
      {...(WEB ? ({ onKeyDown: moverFocoDoMenu } as any) : {})}
      style={[
        superficie("glass", 28),
        { width: LARGURA_DO_MENU, flexShrink: 0, paddingVertical: 16, paddingHorizontal: 12, gap: 6, alignSelf: "flex-start" },
        WEB ? ({ position: "sticky", top: 16 } as any) : null,
      ]}
    >
      <TrocaDeLoja />
      {daLoja.length > 0 ? <Text style={[estiloMeta(12), { paddingTop: 14, paddingHorizontal: 12, paddingBottom: 4 }]}>Da loja</Text> : null}
      {daLoja.map((g) => <ItemDoMenu key={g.chave} g={g} atual={g.chave === grupoAtual} resumo={resumoDoGrupo(g, ctx)} />)}
      {seus.length > 0 ? <Text style={[estiloMeta(12), { paddingTop: 14, paddingHorizontal: 12, paddingBottom: 4 }]}>Seus</Text> : null}
      {seus.map((g) => <ItemDoMenu key={g.chave} g={g} atual={g.chave === grupoAtual} resumo={resumoDoGrupo(g, ctx)} />)}
      <PeDoMenu />
    </View>
  );
}
