// Caixa novo no celular: a venda numa folha que sobe por cima dos produtos. Ela
// está sempre pronta, só fora da vista: abrir é só transform. Fecha com toque
// fora, com a alça, arrastando para baixo e com o voltar do aparelho, e a venda
// continua como estava.
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { Pressable, View } from "react-native";
import { createPortal } from "react-dom";
import { C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SECAO, cartaoPrincipal } from "@/components/painel-vidro/tons";
import { useCamadaNoHistorico } from "@/components/studio/storefront/historicoDaVitrine";
import type { AreaVisivel } from "@/hooks/useAreaVisivel";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { peca } from "./visual";

/** Arrastou isto, ou soltou depressa: fecha. */
const ARRASTOU = 110, DEPRESSA = 0.55;
/** Menos que isto é um toque. */
const COMECOU = 6;

/** Arrastar para baixo pela alça ou pelo título. Só a folha se mexe, e só com transform. */
function useArrastar(folha: { current: any }, ligado: boolean, fechar: () => void) {
  const vivo = useRef(fechar);
  vivo.current = fechar;
  useEffect(() => {
    const el: HTMLElement | null = folha.current;
    if (!WEB || !ligado || !el?.addEventListener) return;
    let de: { y: number; quando: number; id: number } | null = null, andou = 0, arrastando = false;
    const soltar = () => { el.style.transition = ""; el.style.transform = ""; de = null; arrastando = false; };
    const desce = (e: PointerEvent) => {
      if (de || (e.button || 0) > 0 || !(e.target as Element)?.closest?.('[data-cx~="arrasta"]')) return;
      de = { y: e.clientY, quando: Date.now(), id: e.pointerId };
      andou = 0;
    };
    const move = (e: PointerEvent) => {
      if (!de || e.pointerId !== de.id) return;
      andou = e.clientY - de.y;
      if (!arrastando) { if (Math.abs(andou) < COMECOU) return; arrastando = true; el.style.transition = "none"; }
      el.style.transform = `translateY(${Math.max(0, andou)}px)`;
    };
    const sobe = (e: PointerEvent) => {
      if (!de || e.pointerId !== de.id) return;
      const foi = arrastando, fecha = andou > ARRASTOU || (andou > 24 && andou / Math.max(1, Date.now() - de.quando) > DEPRESSA);
      soltar();
      if (!foi) return;
      // Quem arrastou começando no "Limpar" não quis limpar.
      const calar = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      el.addEventListener("click", calar, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", calar, true), 60);
      if (fecha && e.type === "pointerup") vivo.current();
    };
    el.addEventListener("pointerdown", desce);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", sobe);
    window.addEventListener("pointercancel", sobe);
    return () => { soltar(); el.removeEventListener("pointerdown", desce); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", sobe); window.removeEventListener("pointercancel", sobe); };
  }, [folha, ligado]);
}

export function Folha({ aberta, onFechar, area, alturaDaTela, toque, folhaRef, children }: {
  aberta: boolean; onFechar: () => void; area: AreaVisivel; alturaDaTela: number; toque: boolean; folhaRef: Ref<any>; children: ReactNode;
}) {
  const folha = useRef<any>(null);
  useCamadaNoHistorico("venda-do-caixa", aberta, onFechar);
  useArrastar(folha, aberta, onFechar);
  const dados = (cx: string) => (WEB ? { dataSet: { cx, aberta: aberta ? "1" : "0" } } as any : null);
  // Com o teclado aberto a folha fica inteira no pedaço visível; celular deitado, quase nada fica de fora.
  const respiro = area.teclado || alturaDaTela < 520 ? 8 : 44;
  const lugar: any = area.teclado ? { top: area.topo + respiro, height: area.altura - respiro } : { top: WEB ? `calc(${respiro}px + env(safe-area-inset-top, 0px))` : respiro, bottom: 0 };
  const tudo = (
    <View ref={folhaRef} {...(WEB ? ({ dataSet: { cfgRoot: "", cx: "folha-raiz", ...(toque ? { toque: "1" } : null) } } as any) : null)} style={RAIZ}>
      <View {...dados("veu")} testID="caixa-novo-veu" style={VEU} {...(WEB ? ({ onClick: onFechar, "aria-hidden": true } as any) : null)} />
      <View ref={folha} {...dados("folha")} testID="caixa-novo-folha" style={[cartaoPrincipal(0), FOLHA, lugar, { "--visivel": (area.teclado ? area.altura : alturaDaTela) - respiro + "px" } as any]}>
        <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel={T.voltarAosProdutos} testID="caixa-novo-alca" {...peca("arrasta alca")} style={ALCA as any}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: C.line2 }} />
        </Pressable>
        {children}
      </View>
    </View>
  );
  // Fora da página: a transição de entrada do app prenderia a folha abaixo da barra de abas.
  return WEB && typeof document !== "undefined" ? <>{createPortal(tudo, document.body)}</> : tudo;
}

const RAIZ: any = { position: WEB ? "fixed" : "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 70, pointerEvents: "none" };
const VEU: any = { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(9,6,24,.5)" };
const FOLHA: any = {
  position: "absolute", left: 0, right: 0, pointerEvents: "auto", flexDirection: "column", borderTopLeftRadius: 28, borderTopRightRadius: 28, borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
  borderBottomWidth: 0, backgroundColor: SECAO.pagina,
};
/** Alta no toque, baixa à vista: sobe por cima do título. */
const ALCA = { alignItems: "center", paddingTop: 10, height: 44, marginBottom: -22, zIndex: 1 };

export default Folha;
