// O fundo do Painel (três manchas de luz que derivam devagar), o CSS do movimento
// (movimento.tsx) e o CSS que os cartões mais antigos
// ainda usam (mês zerado e "por loja"): giro do anel e o realce ao passar o
// mouse, que nunca esconde nada em tela de toque.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ANIMA, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { amostra, modoLeve } from "@/components/whatsapp/waVisual";
import { CSS_DO_MOVIMENTO } from "./movimento";
import { MANCHAS, SECAO } from "./tons";

// Só translate e scale, sem desfoque: o degradê já nasce macio.
const LUZES = [
  { deriva: "a", dura: 34, largo: { left: "-6%", top: -300, width: 1000, height: 1000 }, estreito: { left: "-45%", top: -220, width: 560, height: 560 } },
  { deriva: "b", dura: 46, largo: { right: "-12%", top: 240, width: 880, height: 880 }, estreito: { right: "-55%", top: 200, width: 520, height: 520 } },
  { deriva: "c", dura: 58, largo: { left: "24%", top: "78%", width: 1040, height: 1040 }, estreito: { left: "-20%", top: 520, width: 560, height: 560 } },
];

const CSS = `
[data-painel-lado]:empty{display:none!important}
@keyframes auraSpin{to{transform:rotate(360deg)}}
[data-aura-hover="card"]{transition:transform .16s cubic-bezier(.3,0,.2,1)}
@media (hover:hover) and (pointer:fine){[data-aura-hover="card"]:hover{transform:translateY(-2px);border-color:rgba(124,58,237,.45)!important}}
[data-aura-hover="card"]:focus-visible{outline:2px solid #a78bfa;outline-offset:3px;border-color:rgba(124,58,237,.45)!important}
[data-aura-hover="card"]:active{transform:none;border-color:rgba(124,58,237,.45)!important}
@media (prefers-reduced-motion:reduce){[data-aura-hover="card"]{transition:none}[data-aura-hover="card"]:hover{transform:none}}
`;

/** Mais que isto entre um quadro e outro (menos de 30 por segundo) e o fundo pesa neste aparelho. */
const PESA_MS = 34;
const GUARDADO = "aura-fundo-parado";
const jaPesou = (): boolean => { try { return sessionStorage.getItem(GUARDADO) === "1"; } catch { return false; } };

/** Mede com o Painel já em movimento, duas vezes. Se pesar, o fundo para até a pessoa abrir o app de novo. */
function useFundoPesa(anda: boolean): boolean {
  const [pesa, setPesa] = useState(() => anda && jaPesou());
  useEffect(() => {
    if (!anda || pesa) return;
    let vivo = true;
    let espera: any = null;
    const lento = (q: number | null) => vivo && q != null && q > PESA_MS;
    espera = setTimeout(() => amostra((q) => {
      if (!lento(q)) return;
      espera = setTimeout(() => amostra((q2) => {
        if (!lento(q2)) return;
        try { sessionStorage.setItem(GUARDADO, "1"); } catch { /* sem onde guardar, mede de novo */ }
        setPesa(true);
      }), 600);
    }), 2500);
    return () => { vivo = false; clearTimeout(espera); };
  }, [anda, pesa]);
  return pesa;
}

/** Aparelho que não acompanha ou pediu menos movimento: as luzes ficam paradas. */
export function FundoDoPainel({ celular }: { celular: boolean }) {
  const quer = WEB && ANIMA && !modoLeve();
  const anda = !useFundoPesa(quer) && quer;
  if (!WEB) return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS + CSS_DO_MOVIMENTO }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", zIndex: 0, backgroundColor: SECAO.pagina }}>
        {LUZES.map((l, i) => (
          <View key={l.deriva} testID={"painel-luz-" + l.deriva} style={[{ position: "absolute", borderRadius: 9999 }, (celular ? l.estreito : l.largo) as any, {
            backgroundImage: `radial-gradient(closest-side,${MANCHAS[i]},transparent)`,
            ...(anda ? { willChange: "transform", animation: `pv-deriva-${l.deriva} ${l.dura}s ease-in-out infinite alternate` } : {}),
          } as any]} />
        ))}
      </View>
    </>
  );
}
