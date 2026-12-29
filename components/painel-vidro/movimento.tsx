// ============================================================
// AURA. — O movimento do Painel (aprovado em 29/12/2026)
//
// Só `transform` e `opacity`. Quem pediu menos movimento no aparelho
// (prefers-reduced-motion) vê tudo parado, e fora do navegador nada se move.
// O CSS entra uma vez só, com FundoDoPainel.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { ANIMA, C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LUZ, TOM } from "./tons";

const CURVA = "cubic-bezier(.2,.7,.2,1)";
/** Marca a peça para o CSS abaixo. */
export const marca = (nome: string): any => (WEB ? { dataSet: { pv: nome } } : null);

export const CSS_DO_MOVIMENTO = `
@keyframes pv-sobe{from{transform:scaleY(.04);opacity:.3}to{transform:none;opacity:1}}
@keyframes pv-enche{from{transform:scaleX(0)}to{transform:none}}
@keyframes pv-pulso{0%{transform:scale(1);opacity:.5}70%,100%{transform:scale(2.8);opacity:0}}
@keyframes pv-chega{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:none}}
@keyframes pv-apaga{0%,40%{opacity:1}100%{opacity:0}}
@keyframes pv-respira{0%,100%{opacity:.22}50%{opacity:1}}
@keyframes pv-feixe{0%{transform:translateX(-130%) skewX(-18deg)}38%,100%{transform:translateX(520%) skewX(-18deg)}}
@keyframes pv-deriva-a{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(13%,9%,0) scale(1.14)}}
@keyframes pv-deriva-b{from{transform:translate3d(0,0,0) scale(1.08)}to{transform:translate3d(-15%,-9%,0) scale(.94)}}
@keyframes pv-deriva-c{from{transform:translate3d(0,0,0) scale(.96)}to{transform:translate3d(9%,-12%,0) scale(1.12)}}
[data-pv="pulso"]::after{content:"";position:absolute;inset:0;border-radius:inherit;background:inherit;animation:pv-pulso 2.4s ease-out infinite}
[data-pv="chega"]{animation:pv-chega .5s ${CURVA} backwards}
[data-pv="chega"]::before{content:"";position:absolute;inset:0;border-radius:14px;background:${TOM.bom.fundo};pointer-events:none;opacity:0;animation:pv-apaga 3s ease-out}
[data-pv="luz"]::before,[data-pv="luz-forte"]::before{content:"";position:absolute;inset:-1px;border-radius:inherit;pointer-events:none;box-shadow:0 0 0 1px ${LUZ.acesa},0 0 20px ${LUZ.halo},inset 0 0 16px ${LUZ.dentro};animation:pv-respira 3.2s ease-in-out infinite}
[data-pv="luz-forte"]::before{box-shadow:0 0 0 1.5px ${LUZ.acesa},0 0 30px ${LUZ.haloForte},inset 0 0 20px ${LUZ.dentro};animation-duration:2.2s}
[data-pv="feixe"]{animation:pv-feixe 4.6s cubic-bezier(.4,0,.2,1) 1s 3 backwards}
[data-pv="atalho"]{transition:transform .16s ease}
[data-pv="atalho"]:active{transform:scale(.97)}
[data-pv="atalho-icone"]{transition:transform .18s ease}
[data-pv="atalho-vai"]{opacity:.75}
@media (hover:hover) and (pointer:fine){
[data-pv="atalho-vai"]{opacity:0;transform:translate(-4px,4px);transition:opacity .16s ease,transform .16s ease}
[data-pv="atalho"]:hover{transform:translateY(-2px)}
[data-pv="atalho"]:active{transform:scale(.97)}
[data-pv="atalho"]:hover [data-pv="atalho-icone"]{transform:scale(1.08) rotate(-4deg)}
[data-pv="atalho"]:hover [data-pv="atalho-vai"],[data-pv="atalho"]:focus-visible [data-pv="atalho-vai"]{opacity:1;transform:none}
}
@media (prefers-reduced-motion:reduce){[data-pv],[data-pv]::before,[data-pv]::after{animation:none!important;transition:none!important}[data-pv="luz"]::before,[data-pv="luz-forte"]::before{opacity:.6}}
`;

/** Barra que sobe do chão. */
export const sobe = (atraso = 0): any => (ANIMA ? { transformOrigin: "50% 100%", animation: `pv-sobe .55s ${CURVA} ${atraso}s backwards` } : null);
/** Barra que enche da esquerda. */
export const enche = (atraso = 0): any => (ANIMA ? { transformOrigin: "0 50%", animation: `pv-enche .7s ${CURVA} ${atraso}s backwards` } : null);

/** O ponto que pulsa: ao vivo, conta atrasada, aviso. */
export function Ponto({ cor, tam = 9, pulsa = true, estilo }: { cor: string; tam?: number; pulsa?: boolean; estilo?: any }) {
  return <View {...(pulsa ? marca("pulso") : null)} style={[{ width: tam, height: tam, borderRadius: tam, flexShrink: 0, backgroundColor: cor }, estilo]} />;
}

/** O feixe que passa três vezes quando o aviso aparece. Sem movimento, não existe. */
export function Feixe({ raio }: { raio: number }) {
  if (!ANIMA) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: raio, overflow: "hidden" }}>
      <View {...marca("feixe")} style={[{ position: "absolute", top: "-30%", bottom: "-30%", left: 0, width: "26%" }, { backgroundImage: `linear-gradient(100deg,transparent,${LUZ.feixe},transparent)` } as any]} />
    </View>
  );
}

/** O vidro neutro do aviso: a luz do contorno é que chama, não a cor. */
export const estiloDaLuz: any = {
  borderRadius: 16, borderWidth: 1, borderColor: LUZ.linha, backgroundColor: C.d2,
  ...(WEB ? { backgroundImage: `linear-gradient(160deg,${C.d1},${C.d2})` } : {}),
};

const DURA_MS = 700;
/** 0 a 1, rápido no começo e manso no fim. */
export const curvaDaContagem = (t: number): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
/** Onde o número está no meio da contagem, sempre em centavos inteiros. */
export const passoDaContagem = (de: number, ate: number, t: number): number =>
  (t >= 1 ? ate : Math.round((de + (ate - de) * curvaDaContagem(t)) * 100) / 100);

/**
 * O número conta até o valor: do zero quando abre ou quando a `chave` muda
 * (outro período, outra loja), do valor antigo quando entra uma venda.
 */
export function useContagem(valor: number | null, chave: string, semAbertura = false): number | null {
  const anterior = useRef<{ chave: string; valor: number } | null>(null);
  const [visto, setVisto] = useState<number | null>(ANIMA && !semAbertura && valor != null ? 0 : valor);
  const mostrado = useRef(visto);
  mostrado.current = visto;
  useEffect(() => {
    if (valor == null || !ANIMA) { setVisto(valor); if (valor == null) anterior.current = null; return; }
    const antes = anterior.current;
    const mesma = !!antes && antes.chave === chave;
    anterior.current = { chave, valor };
    const de = mesma ? (mostrado.current ?? valor) : semAbertura ? valor : 0;
    if (de === valor || (typeof document !== "undefined" && document.hidden)) { setVisto(valor); return; }
    let quadro = 0;
    const t0 = performance.now();
    const anda = (agora: number) => {
      const t = (agora - t0) / DURA_MS;
      setVisto(passoDaContagem(de, valor, t));
      if (t < 1) quadro = requestAnimationFrame(anda);
    };
    setVisto(de);
    quadro = requestAnimationFrame(anda);
    // A aba escondida para os quadros: o número certo chega de qualquer jeito.
    const garante = setTimeout(() => setVisto(valor), DURA_MS + 300);
    return () => { cancelAnimationFrame(quadro); clearTimeout(garante); };
  }, [valor, chave, semAbertura]);
  // Trocou de período: o valor novo não pisca antes de contar.
  return valor == null ? null : visto;
}

/** Só o texto se redesenha enquanto o número conta. O leitor de tela ouve o valor final. */
export function NumeroQueConta({ valor, chave, formata, semAbertura, style, testID }: {
  valor: number | null; chave: string; formata: (v: number | null) => string; semAbertura?: boolean; style?: any; testID?: string;
}) {
  const v = useContagem(valor, chave, semAbertura);
  return <Text testID={testID} style={style} {...(WEB && v !== valor ? { accessibilityLabel: formata(valor) } : null)}>{formata(v)}</Text>;
}
