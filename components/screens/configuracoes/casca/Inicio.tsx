// ============================================================
// Configurações: o início (PR A, 29/11/2026)
//
// Desktop: título, busca, sugestões, os cartões dos grupos e "Ficam na própria
// tela". Celular: a lista do quadro "Celular · lista dos grupos". A busca vale
// nos dois: acha pelo nome do ajuste e por palavras parecidas, sem acento, e
// cada resultado leva ao ajuste (/configuracoes/<grupo>?foco=<ajuste>).
// Teclado: "/" põe o foco na busca (fora de campo de texto), Esc limpa.
// Sem acesso, o grupo e o ajuste somem: sem cadeado.
// ============================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { Colors } from "@/constants/colors";
import { C, WEB, alvo, animaRise, estiloMeta, superficie, tx } from "./cfgVisual";
import { Etiqueta, IconeCfg, LinkDeRota, Meta, TituloCfg } from "./cfgUi";
import { ICONES_EXTRAS, rotaDoGrupo, type GrupoDef } from "./grupos";
import {
  atalhosDasTelas, buscar, etiquetasDoGrupo, gruposDaSecao, numeroPorExtenso, resumoDoGrupo, sugestoesComResultado, textoDaContagem,
} from "./busca";
import { useCasca } from "./cascaContext";
import { TrocaDeLoja } from "./TrocaDeLoja";
import { PeDoMenu } from "./PeDoMenu";
import { PerCompanyGate } from "./PerCompanyGate";
import { trocarDeLoja } from "./trocarDeLoja";

function ehCampoDeTexto(el: any): boolean {
  if (!el) return false;
  const tag = String(el.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || !!el.isContentEditable;
}

/** "/" põe o foco na busca, fora de campo de texto. Só existe enquanto o início está aberto. */
export function useAtalhoDaBusca(focar: () => void) {
  useEffect(() => {
    if (!WEB || typeof document === "undefined") return;
    const f = (e: any) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (ehCampoDeTexto(e.target)) return;
      e.preventDefault();
      focar();
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [focar]);
}

function Busca({ q, setQ, celular, inputRef }: { q: string; setQ: (v: string) => void; celular: boolean; inputRef: React.MutableRefObject<any> }) {
  const [focado, setFocado] = useState(false);
  return (
    <View
      accessibilityRole="search"
      style={[
        superficie("glass", 999),
        { flexDirection: "row", alignItems: "center", gap: celular ? 10 : 12, minHeight: celular ? 50 : 56, paddingLeft: celular ? 16 : 18, paddingRight: 10, maxWidth: celular ? undefined : 780 },
        focado ? { borderColor: C.ring } : null,
      ]}
    >
      <IconeCfg prim={ICONES_EXTRAS.busca} size={celular ? 18 : 20} cor={C.ink3} espessura={2} />
      <TextInput
        ref={inputRef}
        testID="cfg-busca"
        accessibilityLabel="Procurar um ajuste"
        value={q}
        onChangeText={setQ}
        placeholder={celular ? "Procurar um ajuste" : "Procurar um ajuste: estoque, cartão, etiqueta…"}
        placeholderTextColor={C.ink3}
        autoComplete="off"
        autoCorrect={false}
        returnKeyType="search"
        onFocus={() => setFocado(true)}
        onBlur={() => setFocado(false)}
        onKeyPress={(e: any) => { if (e?.nativeEvent?.key === "Escape") setQ(""); }}
        style={[tx(celular ? 15 : 16, C.ink), { flex: 1, minWidth: 0, minHeight: celular ? 46 : 52 }, WEB ? ({ outlineStyle: "none", borderWidth: 0, backgroundColor: "transparent" } as any) : null]}
      />
      {!celular && WEB ? (
        <View style={{ minWidth: 26, height: 26, paddingHorizontal: 7, borderRadius: 8, borderWidth: 1, borderColor: C.line2, alignItems: "center", justifyContent: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[tx(12, C.ink3), { fontFamily: '"DM Mono", ui-monospace, monospace' }]}>/</Text>
        </View>
      ) : null}
    </View>
  );
}

function Resultados({ q, celular }: { q: string; celular: boolean }) {
  const { ctx } = useCasca();
  const lista = useMemo(() => buscar(ctx, q), [ctx, q]);
  return (
    <View testID="cfg-resultados" accessibilityLabel="Resultados da busca" style={[superficie("solid", 26), { maxWidth: 920 }, animaRise()]}>
      <View style={{ paddingTop: 20, paddingBottom: 10, paddingHorizontal: celular ? 16 : 24 }}>
        <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} testID="cfg-contagem" style={tx(19, C.ink, "700", { letterSpacing: -0.285 })}>{textoDaContagem(lista.length)}</Text>
        <Text style={tx(13.5, C.ink3, "400", { marginTop: 2 })}>Toque para ir direto ao ajuste.</Text>
      </View>
      {lista.map((r) => (
        <LinkDeRota
          key={r.ajuste.id}
          href={r.href}
          testID={"cfg-resultado-" + r.ajuste.id}
          style={{ flexDirection: "row", alignItems: "center", gap: celular ? 12 : 18, minHeight: 68, paddingVertical: 14, paddingHorizontal: celular ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line }}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={tx(15.5, C.ink, "650")}>{r.ajuste.nome}</Text>
            <Text style={tx(13.5, C.ink2)}>{r.grupoNome}</Text>
          </View>
          {r.estado ? <Etiqueta texto={r.estado.texto} desligado={r.estado.desligado} /> : null}
          <IconeCfg prim={ICONES_EXTRAS.seta} size={16} cor={C.ink3} espessura={2} />
        </LinkDeRota>
      ))}
      {lista.length === 0 ? (
        <View style={{ minHeight: 68, paddingVertical: 14, paddingHorizontal: celular ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line, gap: 2 }}>
          <Text style={tx(15.5, C.ink, "650")}>Nada com esse nome</Text>
          <Text style={tx(13.5, C.ink2, "400", { maxWidth: 520 })}>Tente outra palavra, como "troco", "frete" ou "logo". Se não achar, fale com a gente.</Text>
        </View>
      ) : null}
    </View>
  );
}

function CartaoDoGrupo({ g, atraso, seco }: { g: GrupoDef; atraso: number; seco?: boolean }) {
  const { ctx } = useCasca();
  const etiquetas = etiquetasDoGrupo(g.chave, ctx);
  return (
    <LinkDeRota
      href={rotaDoGrupo(g.chave)}
      testID={"cfg-cartao-" + g.chave}
      estiloWeb={{ minWidth: 0, borderRadius: 24 }}
      style={({ hovered }: any) => [
        superficie(seco ? "dry" : "glass", 24),
        { padding: 20, gap: 10, minHeight: seco ? 150 : 172 },
        hovered ? { borderColor: C.selb } : null,
        animaRise(atraso),
      ]}
    >
      <Meta>{g.metaDoCartao}</Meta>
      <Text style={tx(17, C.ink, "700", { letterSpacing: -0.17 })}>{g.nome}</Text>
      <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{g.descricao}</Text>
      {etiquetas.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: "auto" as any }}>
          {etiquetas.map((e, i) => <Etiqueta key={i} texto={e.texto} desligado={e.desligado} />)}
        </View>
      ) : null}
    </LinkDeRota>
  );
}

function FicamNaTela({ celular }: { celular: boolean }) {
  const { ctx } = useCasca();
  const atalhos = atalhosDasTelas(ctx);
  if (atalhos.length === 0) return null;
  return (
    <View testID="cfg-ficam" accessibilityLabel="Ajustes que ficam na própria tela" style={[superficie("dry", 24), { flexGrow: 2, flexBasis: 400, padding: 20, gap: 10 }, animaRise(0.28)]}>
      <Meta>Ficam na própria tela</Meta>
      <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>Alguns ajustes moram junto do trabalho que eles mudam. Daqui, um toque leva até lá.</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: "auto" as any }}>
        {atalhos.map((a) => (
          <LinkDeRota
            key={a.chave}
            href={a.rota}
            testID={"cfg-atalho-" + a.chave}
            estiloWeb={{ flex: "none" }}
            style={({ hovered }: any) => ({ flexGrow: 0, flexShrink: 0, flexBasis: "auto", alignSelf: "flex-start", minHeight: celular ? 44 : alvo(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, justifyContent: "center" })}
          >
            <Text style={tx(13, C.ink, "600", { whiteSpace: "nowrap" })}>{a.nome}</Text>
          </LinkDeRota>
        ))}
      </View>
    </View>
  );
}

/** Cabeçalho consolidado de hoje (MULTICNPJ Onda 2.6) + as lojas para escolher. */
function CabecalhoConsolidado() {
  const { availableCompanies, switchCompany } = useAuthStore() as any;
  const total = (availableCompanies || []).length || 1;
  return (
    <View style={{ gap: 14 }}>
      <View testID="cfg-consolidado" style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", backgroundColor: "rgba(124,58,237,0.10)", borderWidth: 1, borderColor: "rgba(124,58,237,0.28)", borderRadius: 16, padding: 16 }}>
        <Icon name="bag" size={20} color="#a78bfa" />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#c4b5fd", letterSpacing: 0.2, marginBottom: 4 }}>Configurações — Visão consolidada</Text>
          <Text style={{ fontSize: 11.5, color: Colors.ink3, lineHeight: 16 }}>
            {total} empresa{total !== 1 ? "s" : ""} ativa{total !== 1 ? "s" : ""}.
            Configuracoes globais ficam aqui; especificas exigem entrar em uma empresa.
          </Text>
        </View>
      </View>
      {availableCompanies && availableCompanies.length > 0 ? (
        <PerCompanyGate availableCompanies={availableCompanies} switchToCompany={(id) => trocarDeLoja(switchCompany, id, "/configuracoes")} />
      ) : null}
    </View>
  );
}

function Lista({ titulo, grupos, seco }: { titulo: string; grupos: GrupoDef[]; seco?: boolean }) {
  const { ctx } = useCasca();
  if (grupos.length === 0) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={[estiloMeta(11), { paddingLeft: 4 }]}>{titulo}</Text>
      <View style={[superficie(seco ? "dry" : "glass", 22)]}>
        {grupos.map((g, i) => (
          <LinkDeRota
            key={g.chave}
            href={rotaDoGrupo(g.chave)}
            testID={"cfg-lista-" + g.chave}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}
          >
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
              <IconeCfg prim={g.icone} size={17} cor={C.chipt} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={tx(15.5, C.ink, "650", { lineHeight: 20 })}>{g.nome}</Text>
              <Text numberOfLines={1} style={tx(12.5, C.ink3, "400", { lineHeight: 16 })}>{resumoDoGrupo(g, ctx)}</Text>
            </View>
            <IconeCfg prim={ICONES_EXTRAS.seta} size={16} cor={C.ink3} espessura={2} />
          </LinkDeRota>
        ))}
      </View>
    </View>
  );
}

export function Inicio() {
  const { ctx, modo, nomeDaLoja } = useCasca();
  const celular = modo === "celular";
  const [q, setQ] = useState("");
  const inputRef = useRef<any>(null);
  const focar = React.useCallback(() => { try { inputRef.current?.focus?.(); } catch { /* sem foco */ } }, []);
  useAtalhoDaBusca(focar);

  const temBusca = q.trim().length > 0;
  const daLoja = gruposDaSecao("Da loja", ctx);
  const seus = gruposDaSecao("Seus", ctx);
  const sugestoes = sugestoesComResultado(ctx);
  const total = daLoja.length + seus.length;

  if (celular) {
    return (
      <View testID="cfg-inicio" style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Meta tamanho={11}>Configurações</Meta>
          <TituloCfg tamanho={38}>Ajustes da loja</TituloCfg>
        </View>
        <Busca q={q} setQ={setQ} celular inputRef={inputRef} />
        {ctx.consolidado ? <CabecalhoConsolidado /> : null}
        {temBusca ? (
          <Resultados q={q} celular />
        ) : (
          <>
            {!ctx.consolidado ? <TrocaDeLoja celular /> : null}
            <Lista titulo="Da loja" grupos={daLoja} />
            <Lista titulo="Seus" grupos={seus} seco />
          </>
        )}
        <PeDoMenu celular />
      </View>
    );
  }

  return (
    <View testID="cfg-inicio" style={{ gap: 24, paddingTop: 8 }}>
      <View style={{ gap: 10 }}>
        <Meta>{"Configurações · " + nomeDaLoja}</Meta>
        <TituloCfg tamanho={54}>Ajustes da loja</TituloCfg>
        <Text style={tx(16.5, C.ink2, "400", { lineHeight: 24, maxWidth: 620 })}>
          {"Tudo em " + numeroPorExtenso(total) + (total === 1 ? " lugar" : " lugares") + ". Procure pelo nome do ajuste ou escolha um grupo."}
        </Text>
      </View>

      {ctx.consolidado ? <CabecalhoConsolidado /> : null}

      <View style={{ gap: 10 }}>
        <Busca q={q} setQ={setQ} celular={false} inputRef={inputRef} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {sugestoes.length > 0 ? <Text style={tx(13, C.ink3)}>Experimente:</Text> : null}
          {sugestoes.map((sg) => (
            <PilulaDeBusca key={sg} onPress={() => setQ(sg)} rotulo={sg} />
          ))}
          {temBusca ? <PilulaDeBusca link onPress={() => setQ("")} rotulo="Limpar" /> : null}
        </View>
      </View>

      {temBusca ? (
        <Resultados q={q} celular={false} />
      ) : (
        <>
          <View
            testID="cfg-cartoes"
            style={WEB ? ({ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 16 } as any) : { gap: 16 }}
          >
            {daLoja.map((g, i) => <CartaoDoGrupo key={g.chave} g={g} atraso={i * 0.04} />)}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            {seus.map((g) => (
              <View key={g.chave} style={{ flexGrow: 1, flexBasis: 260, minWidth: 0 }}>
                <CartaoDoGrupo g={g} atraso={0.24} seco />
              </View>
            ))}
            <FicamNaTela celular={false} />
          </View>
        </>
      )}
    </View>
  );
}

/** Pílula pequena (.pill.sm) ou link de texto (.lnk) que age no lugar. */
function PilulaDeBusca({ onPress, rotulo, link }: { onPress: () => void; rotulo: string; link?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={"cfg-sugestao-" + rotulo}
      style={({ hovered }: any) => link
        ? { minHeight: 44, justifyContent: "center", paddingHorizontal: 2 }
        : { minHeight: alvo(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, justifyContent: "center" }}
    >
      <Text style={link ? tx(14, C.acc, "600") : tx(13, C.ink, "600")}>{rotulo}</Text>
    </Pressable>
  );
}
