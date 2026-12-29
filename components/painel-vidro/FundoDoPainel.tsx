// O fundo do Painel (três manchas de luz que derivam devagar), o CSS do movimento
// (movimento.tsx) e o CSS que os cartões mais antigos
// ainda usam (mês zerado e "por loja"): giro do anel e o realce ao passar o
// mouse, que nunca esconde nada em tela de toque.
import { View } from "react-native";
import { ANIMA, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { modoLeve } from "@/components/whatsapp/waVisual";
import { CSS_DO_MOVIMENTO } from "./movimento";
import { MANCHAS } from "./tons";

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

/** Aparelho que não acompanha (modo leve, medido ao abrir) ou pediu menos movimento: as luzes ficam paradas. */
export function FundoDoPainel({ celular }: { celular: boolean }) {
  if (!WEB) return null;
  const anda = ANIMA && !modoLeve();
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS + CSS_DO_MOVIMENTO }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", zIndex: 0 }}>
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
