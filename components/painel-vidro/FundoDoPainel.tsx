// O fundo do Painel (dois brilhos parados) e o CSS que os cartões mais antigos
// ainda usam (mês zerado e "por loja"): giro do anel e o realce ao passar o
// mouse, que nunca esconde nada em tela de toque.
import { View } from "react-native";
import { WEB, estiloSpot } from "@/components/screens/configuracoes/casca/cfgVisual";

const CSS = `
[data-painel-lado]:empty{display:none!important}
@keyframes auraSpin{to{transform:rotate(360deg)}}
[data-aura-hover="card"]{transition:transform .16s cubic-bezier(.3,0,.2,1)}
@media (hover:hover) and (pointer:fine){[data-aura-hover="card"]:hover{transform:translateY(-2px);border-color:rgba(124,58,237,.45)!important}}
[data-aura-hover="card"]:focus-visible{outline:2px solid #a78bfa;outline-offset:3px;border-color:rgba(124,58,237,.45)!important}
[data-aura-hover="card"]:active{transform:none;border-color:rgba(124,58,237,.45)!important}
@media (prefers-reduced-motion:reduce){[data-aura-hover="card"]{transition:none}[data-aura-hover="card"]:hover{transform:none}}
`;

export function FundoDoPainel() {
  if (!WEB) return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", zIndex: 0 }}>
        <View style={estiloSpot({ left: "4%", top: -160, width: 900, height: 520 })} />
        <View style={estiloSpot({ right: "-8%", top: 420, width: 760, height: 460, opacity: 0.5 })} />
      </View>
    </>
  );
}
