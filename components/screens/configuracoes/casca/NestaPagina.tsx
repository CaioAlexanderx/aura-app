// ============================================================
// Configurações: o índice "Nesta página" (PR A, 29/11/2026)
//
// Desktop largo: placa de 196 px presa (sticky) à direita do conteúdo.
// Médio e celular: chips presos no topo da rolagem. Nos dois, o toque rola até
// o bloco e a seção que está na tela fica marcada (IntersectionObserver).
// Só aparece com 2 ou mais seções: um índice de um item não leva a lugar nenhum.
// ============================================================
import React, { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { mascaraDasBordas, xParaCentralizar } from "@/components/whatsapp/waAbas";
import { C, ESCURO, SEM_MOVIMENTO_CFG, WEB, alvo, estiloMeta, superficie, tx } from "./cfgVisual";
import { prefixoDoBloco } from "./Bloco";
import type { SecaoDoGrupo } from "./grupos";

export const LARGURA_DO_INDICE = 196;
const FUNDO_DOS_CHIPS = ESCURO ? "rgba(4,2,15,.55)" : "rgba(245,243,251,.7)";

function elementoDoBloco(id: string): any {
  if (typeof document === "undefined") return null;
  return document.getElementById(prefixoDoBloco + id);
}

/** Id da seção que está na parte de cima da tela. Sem IntersectionObserver (jest, navegador antigo), fica na primeira. */
export function useSecaoVisivel(ids: string[]): [string | null, (id: string) => void] {
  const chave = ids.join("|");
  const [ativa, setAtiva] = useState<string | null>(ids[0] || null);

  useEffect(() => {
    setAtiva(ids[0] || null);
    if (!WEB || typeof IntersectionObserver === "undefined" || ids.length < 2) return;
    const visiveis = new Set<string>();
    const io = new IntersectionObserver((entradas) => {
      entradas.forEach((e: any) => {
        const id = String((e.target as any).id || "").slice(prefixoDoBloco.length);
        if (e.isIntersecting) visiveis.add(id); else visiveis.delete(id);
      });
      const primeira = ids.find((i) => visiveis.has(i));
      if (primeira) setAtiva(primeira);
    }, { rootMargin: "-15% 0px -65% 0px", threshold: 0 });
    const vistos = new Set<string>();
    const liga = () => {
      ids.forEach((id) => {
        const el = elementoDoBloco(id);
        if (el && !vistos.has(id)) { vistos.add(id); io.observe(el); }
      });
    };
    liga();
    // Blocos que montam depois (carregando dados): tenta de novo por alguns segundos.
    const t = setInterval(() => { liga(); if (vistos.size >= ids.length) clearInterval(t); }, 400);
    const parar = setTimeout(() => clearInterval(t), 6000);
    return () => { clearInterval(t); clearTimeout(parar); io.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return [ativa, setAtiva];
}

/** Rola até o bloco; com movimento reduzido, sem animação. */
export function irParaOBloco(id: string) {
  const el = elementoDoBloco(id);
  if (el && typeof el.scrollIntoView === "function") {
    try { el.scrollIntoView({ behavior: SEM_MOVIMENTO_CFG ? "auto" : "smooth", block: "start" }); } catch { el.scrollIntoView(); }
  }
}

type Props = { secoes: SecaoDoGrupo[]; variante: "indice" | "chips" };

export function NestaPagina({ secoes, variante }: Props) {
  const ids = secoes.map((s) => s.id);
  const [ativa, setAtiva] = useSecaoVisivel(ids);
  if (secoes.length < 2) return null;

  const ir = (id: string) => { setAtiva(id); irParaOBloco(id); };

  if (variante === "indice") {
    return (
      <View
        testID="cfg-nesta-pagina"
        {...({ role: "navigation" } as any)}
        accessibilityLabel="Nesta página"
        style={[
          superficie("dry", 22),
          { width: LARGURA_DO_INDICE, flexShrink: 0, paddingVertical: 14, paddingHorizontal: 10, gap: 2, alignSelf: "flex-start", marginTop: 150 },
          WEB ? ({ position: "sticky", top: 32 } as any) : null,
        ]}
      >
        <Text style={[estiloMeta(11), { paddingTop: 2, paddingHorizontal: 10, paddingBottom: 8 }]}>Nesta página</Text>
        {secoes.map((s) => {
          const on = s.id === ativa;
          return (
            <Pressable
              key={s.id}
              testID={"cfg-indice-" + s.id}
              accessibilityRole="link"
              {...(on ? ({ "aria-current": "true" } as any) : {})}
              onPress={() => ir(s.id)}
              style={({ hovered }: any) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: alvo(40), paddingHorizontal: 10, borderRadius: 12, backgroundColor: on ? C.sel : hovered ? C.d2 : "transparent" })}
            >
              <View
                style={[
                  { width: 6, height: 6, borderRadius: 3, backgroundColor: on ? C.acc2 : C.line2 },
                  on && WEB ? ({ boxShadow: `0 0 0 3px ${C.sel}` } as any) : null,
                ]}
              />
              <Text numberOfLines={1} style={tx(13.5, on ? C.ink : C.ink2, "600")}>{s.nome}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return <FilaDeChips secoes={secoes} ativa={ativa} ir={ir} />;
}

/** Chips presos no topo. Rola na horizontal; a borda com mais conteúdo esmaece e o chip ativo vem para o centro (como as abas do WhatsApp). */
function FilaDeChips({ secoes, ativa, ir }: { secoes: SecaoDoGrupo[]; ativa: string | null; ir: (id: string) => void }) {
  const ref = useRef<any>(null);
  const pos = useRef<Record<string, { x: number; w: number }>>({});
  const jaRolou = useRef(false);
  const [m, setM] = useState({ x: 0, vis: 0, total: 0 });
  useEffect(() => {
    const p = ativa ? pos.current[ativa] : null;
    if (!p || !(m.vis > 0) || !(m.total > m.vis)) return;
    const x = xParaCentralizar(p.x, p.w, m.vis, m.total);
    ref.current?.scrollTo?.({ x, y: 0, animated: jaRolou.current && !SEM_MOVIMENTO_CFG });
    jaRolou.current = true;
    setM((a) => (Math.abs(a.x - x) < 1 ? a : { ...a, x }));
  }, [ativa, m.vis, m.total]);
  const mascara = WEB ? mascaraDasBordas(m.x, m.vis, m.total) : null;
  return (
    <View
      testID="cfg-nesta-pagina"
      {...({ role: "navigation" } as any)}
      accessibilityLabel="Nesta página"
      style={[
        // Sangra até a borda da área e desfoca o que passa por baixo, sem virar uma tarja no fundo.
        { marginHorizontal: -16, zIndex: 5 },
        WEB ? ({ position: "sticky", top: 0, backgroundColor: FUNDO_DOS_CHIPS, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as any) : { backgroundColor: C.bg },
      ]}
    >
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        testID="cfg-chips-rolagem"
        {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : {})}
        style={mascara ? ({ WebkitMaskImage: mascara, maskImage: mascara } as any) : null}
        contentContainerStyle={{ flexDirection: "row", gap: 6, paddingVertical: 8, paddingHorizontal: 16 }}
        scrollEventThrottle={16}
        onScroll={(e) => { const x = e.nativeEvent.contentOffset.x; setM((a) => (Math.abs(a.x - x) < 1 ? a : { ...a, x })); }}
        onLayout={(e) => { const vis = e.nativeEvent.layout.width; setM((a) => (a.vis === vis ? a : { ...a, vis })); }}
        onContentSizeChange={(w) => setM((a) => (a.total === w ? a : { ...a, total: w }))}
      >
        {secoes.map((s) => {
          const on = s.id === ativa;
          return (
            <Pressable
              key={s.id}
              testID={"cfg-indice-" + s.id}
              accessibilityRole="link"
              {...(on ? ({ "aria-current": "true" } as any) : {})}
              onPress={() => ir(s.id)}
              onLayout={(e) => { pos.current[s.id] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }; }}
              style={{ flexShrink: 0, minHeight: 44, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, justifyContent: "center", borderColor: on ? C.selb : C.line2, backgroundColor: on ? C.sel : C.d2 }}
            >
              <Text style={tx(13, on ? C.ink : C.ink2, "600", { whiteSpace: "nowrap" })}>{s.nome}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
