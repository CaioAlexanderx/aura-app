// ============================================================
// CSS do palco da porta de entrada (tq-67) — injetado uma vez, só na web.
//
// Substitui os cinco blocos "aura-login-v2-css" que login, cadastro,
// esqueci/redefinir senha e confirmação de e-mail injetavam cada um (com
// grade, partículas e anéis). Fonte visual: mockup "Porta de entrada v4".
//
// Ganchos em componentes React Native vão por `dataSet` (vira data-* no
// DOM): o react-native-web 0.19 NÃO repassa `className` para View/Text/
// TextInput, então `[data-as-*]` é o único seletor que chega neles. O
// atributo vai repetido ([data-x][data-x]) para a especificidade (0,2,0)
// vencer a classe atômica do RNW sem depender da ordem das folhas.
//
// Orçamento de desempenho: `.as-static` (reduzir movimento, até 4 núcleos
// ou até 2 GB) tira TODA animação do palco; `.as-paused` (aba oculta ou
// janela fora de foco) congela as animações onde estão. As regras miram só
// os elementos do palco — o ActivityIndicator do botão continua girando.
// ============================================================
import { Stage } from "@/constants/colors";

export const AUTH_STAGE_CSS_ID = "aura-auth-stage-css";

// Em loop (pausam com a aba oculta). A entrada do cartão (as-cardIn) fica
// de fora da pausa: pausada no primeiro quadro, o cartão nasceria invisível
// numa aba aberta em segundo plano.
// tq-68: o brilho dos espaços vazios do crachá ([data-as-ph]) também é loop;
// a entrada da etapa, do carimbo e da tinta do crachá são de uma vez só.
const EM_LOOP = [".as-blob", ".as-card::before", ".as-orb", ".as-orb .as-arc", ".as-orb .as-core", "[data-as-ph]"];
// tq-69: o verso do cadastro ([data-as-verso]) entra virando, uma vez só.
const TODOS = [...EM_LOOP, ".as-card", "[data-as-step]", "[data-as-stamp]", "[data-as-ink]", "[data-as-verso]"];
const sob = (raiz: string, lista: string[]) => lista.map((s) => raiz + " " + s).join(", ");

export const AUTH_STAGE_CSS = `
@property --as-rim { syntax: '<angle>'; inherits: false; initial-value: 0deg; }

.aura-stage { position: relative; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; isolation: isolate;
  color: ${Stage.ink}; font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(ellipse 40% 34% at 50% 48%, rgba(139,92,246,0.26) 0%, rgba(124,58,237,0.10) 45%, transparent 72%),
    radial-gradient(ellipse 60% 54% at 0% 100%, #010005 0%, rgba(1,0,5,0.9) 32%, transparent 66%),
    radial-gradient(ellipse 60% 54% at 100% 0%, #010005 0%, rgba(1,0,5,0.9) 32%, transparent 66%),
    radial-gradient(ellipse 60% 50% at 14% 10%, rgba(196,181,253,0.06) 0%, transparent 60%),
    radial-gradient(ellipse 60% 50% at 88% 92%, rgba(91,33,182,0.16) 0%, transparent 60%),
    radial-gradient(ellipse 90% 70% at 50% 50%, #0b0724 0%, ${Stage.bg} 72%);
  background-color: ${Stage.bg}; }

/* luz: duas massas de violeta */
.as-aura { position: absolute; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }
.as-blob { position: absolute; border-radius: 50%; filter: blur(100px); mix-blend-mode: screen; will-change: transform; }
.as-b1 { width: 720px; height: 720px; left: -12%; top: -28%; background: radial-gradient(circle, rgba(139,92,246,0.42), rgba(124,58,237,0) 70%); animation: as-drift1 24s ease-in-out infinite alternate; }
.as-b2 { width: 640px; height: 640px; right: -16%; bottom: -30%; background: radial-gradient(circle, rgba(91,33,182,0.48), rgba(59,7,100,0) 70%); animation: as-drift2 28s ease-in-out infinite alternate; }
@keyframes as-drift1 { to { translate: 80px 50px; } }
@keyframes as-drift2 { to { translate: -70px -40px; } }

/* espiral + ondas (canvas) e grão: nunca capturam clique */
.as-waves { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; display: block; }
.as-grain { position: absolute; inset: 0; pointer-events: none; z-index: 2; opacity: 0.05; mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }

/* rolagem: o palco fica parado e só o conteúdo rola */
.as-scroll { position: absolute; inset: 0; z-index: 3; overflow-x: hidden; overflow-y: auto; -webkit-overflow-scrolling: touch; }
.as-center { min-height: 100%; box-sizing: border-box; display: flex; align-items: center; justify-content: center; padding: 24px 0; }

/* cartão de vidro com aro de prata e violeta */
.as-scene { position: relative; width: min(448px, calc(100% - 32px)); padding-top: 46px; box-sizing: border-box; }
/* cartão largo (consentimento da conexão com o ChatGPT, .scene.wide do mockup) */
.as-scene[data-largo] { width: min(500px, calc(100% - 32px)); }
/* coluna flex como uma View do RN: sem isso o <Text> do RNW, fora de uma View,
   fica display:inline (título e subtítulo na mesma linha, sem text-align) */
.as-card { position: relative; display: flex; flex-direction: column; align-items: stretch; border-radius: 24px; padding: 54px 26px 24px; box-sizing: border-box; animation: as-cardIn 800ms cubic-bezier(0.16, 1, 0.3, 1) both;
  background: linear-gradient(168deg, rgba(196,181,253,0.15) 0%, rgba(124,58,237,0.10) 22%, rgba(16,10,40,0.70) 48%, rgba(7,4,22,0.84) 100%);
  backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%);
  box-shadow: 0 34px 90px rgba(3,0,20,0.70), 0 0 0 1px rgba(255,255,255,0.03), inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.35); }
.as-card::before { content: ""; position: absolute; inset: -2.5px; border-radius: 26.5px; padding: 2.5px; pointer-events: none;
  background: conic-gradient(from var(--as-rim), rgba(230,226,244,0.85), rgba(167,139,250,0.55) 12%, rgba(255,255,255,0.10) 26%, rgba(124,58,237,0.75) 40%, rgba(230,226,244,0.70) 52%, rgba(255,255,255,0.08) 66%, rgba(196,181,253,0.55) 80%, rgba(255,255,255,0.12) 90%, rgba(230,226,244,0.85));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;
  animation: as-rim 16s linear infinite; }
.as-card.as-solid { backdrop-filter: none; -webkit-backdrop-filter: none; }
@keyframes as-rim { to { --as-rim: 360deg; } }
@keyframes as-cardIn { from { opacity: 0; transform: translateY(18px) scale(0.985); } to { opacity: 1; transform: none; } }

/* o orbe: a logo viva */
.as-orb { position: absolute; left: 50%; top: -46px; translate: -50% 0; width: 92px; height: 92px; z-index: 5; pointer-events: none;
  filter: drop-shadow(0 18px 30px rgba(124,58,237,0.45)); animation: as-breathe 5s ease-in-out infinite; }
.as-orb svg { width: 100%; height: 100%; overflow: visible; display: block; }
.as-orb .as-arc { transform-origin: 60px 60px; animation: as-sway var(--d) ease-in-out infinite alternate; }
.as-orb .as-a1 { --d: 7s; } .as-orb .as-a2 { --d: 5.6s; animation-delay: -1.3s; } .as-orb .as-a3 { --d: 4.6s; animation-delay: -2.1s; } .as-orb .as-a4 { --d: 3.8s; animation-delay: -0.7s; }
.as-orb .as-core { transform-origin: 60px 60px; animation: as-core 3.2s ease-in-out infinite; }
.as-orb.as-listen .as-arc { animation: as-ripple 700ms cubic-bezier(0.4, 0, 0.2, 1) 1; }
.as-orb.as-listen .as-a2 { animation-delay: 60ms; } .as-orb.as-listen .as-a3 { animation-delay: 120ms; } .as-orb.as-listen .as-a4 { animation-delay: 180ms; }
.as-orb.as-listen .as-core { animation-duration: 0.8s; }
.as-orb.as-happy { animation: as-happy 900ms cubic-bezier(0.16, 1, 0.3, 1) 1; }
.as-orb.as-hmm { animation: as-hmm 500ms cubic-bezier(0.4, 0, 0.2, 1) 1; }
@keyframes as-breathe { 0%, 100% { translate: -50% 0; } 50% { translate: -50% -4px; } }
@keyframes as-sway { from { rotate: -5deg; } to { rotate: 5deg; } }
@keyframes as-ripple { 0% { scale: 1; opacity: 1; } 40% { scale: 1.06; opacity: 0.75; } 100% { scale: 1; opacity: 1; } }
@keyframes as-core { 0%, 100% { scale: 1; opacity: 0.9; } 50% { scale: 1.18; opacity: 1; } }
@keyframes as-happy { 0% { translate: -50% 0; scale: 1; } 35% { translate: -50% -14px; scale: 1.12; } 70% { translate: -50% 2px; scale: 0.97; } 100% { translate: -50% 0; scale: 1; } }
@keyframes as-hmm { 0%, 100% { rotate: 0deg; } 25% { rotate: -7deg; } 75% { rotate: 6deg; } }

/* campos e botões do login (RN Views com dataSet) */
[data-as-inp][data-as-inp] { transition: border-color 200ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 200ms cubic-bezier(0.4, 0, 0.2, 1), background-color 200ms cubic-bezier(0.4, 0, 0.2, 1); }
[data-as-inp][data-as-inp]:focus-within { border-color: rgba(196,181,253,0.85); background-color: rgba(124,58,237,0.10); box-shadow: 0 0 0 3px rgba(167,139,250,0.16), inset 0 0 18px rgba(167,139,250,0.08); }
[data-as-inp] input::placeholder { color: rgba(184,172,223,0.55); }
/* preenchimento automático do Chrome/Safari: sem isso o campo vira branco com
   texto preto em cima do vidro escuro (print do Caio, 22/10). A sombra interna
   cobre o fundo que o navegador força, e o text-fill mantém a cor do texto. */
[data-as-inp] input:-webkit-autofill, [data-as-inp] input:-webkit-autofill:hover, [data-as-inp] input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #0e0826 inset; box-shadow: 0 0 0 1000px #0e0826 inset;
  -webkit-text-fill-color: ${Stage.ink}; caret-color: ${Stage.ink}; border-radius: 8px;
  transition: background-color 2147483647s ease-in-out 0s; }
[data-as-inp] input:autofill { background-color: #0e0826 !important; color: ${Stage.ink} !important; }
[data-as-btn][data-as-btn] { position: relative; overflow: hidden; background-image: linear-gradient(135deg, #9d6cff, #7c3aed 55%, #5b21b6);
  box-shadow: 0 12px 28px rgba(124,58,237,0.38), inset 0 1px 0 rgba(255,255,255,0.32), inset 0 -1px 0 rgba(0,0,0,0.25);
  transition: transform 120ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 120ms cubic-bezier(0.4, 0, 0.2, 1); }
[data-as-divider][data-as-divider] { background-image: linear-gradient(90deg, transparent, rgba(230,226,244,0.16), transparent); background-color: transparent; }
/* hover só onde existe ponteiro fino: no toque, nada depende de passar o dedo */
@media (hover: hover) and (pointer: fine) {
  [data-as-btn][data-as-btn]:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(124,58,237,0.5), inset 0 1px 0 rgba(255,255,255,0.32); }
  [data-as-link][data-as-link]:hover { color: ${Stage.violet4}; text-decoration: underline; text-underline-offset: 3px; }
  [data-as-ghost][data-as-ghost]:hover { background-color: rgba(167,139,250,0.10); }
}

/* cadastro em etapas (tq-68): luz que anda com a etapa, entrada da etapa,
   crachá, trilho, medidor da senha, seletor, caixa dos Termos e carimbo */
.as-blob { transition: transform 1.6s cubic-bezier(0.16, 1, 0.3, 1); }
.aura-stage[data-step="2"] .as-b1 { transform: translate(24%, 12%); }
.aura-stage[data-step="2"] .as-b2 { transform: translate(-16%, -12%); }
.aura-stage[data-step="3"] .as-b1 { transform: translate(-4%, 26%) scale(0.9); }
.aura-stage[data-step="3"] .as-b2 { transform: translate(-30%, -40%) scale(1.15); }
[data-as-step][data-as-step] { animation: as-stepIn 320ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes as-stepIn { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: none; } }
[data-as-idcard][data-as-idcard] { background-image: linear-gradient(135deg, rgba(196,181,253,0.10), rgba(7,4,22,0.35)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.10); }
[data-as-mono][data-as-mono] { box-shadow: inset 0 1px 0 rgba(255,255,255,0.10), inset 0 0 0 1px rgba(230,226,244,0.12), 0 6px 16px rgba(124,58,237,0.25); }
[data-as-mono] svg { width: 100%; height: 100%; display: block; transition: opacity 280ms cubic-bezier(0.4, 0, 0.2, 1); }
[data-as-mono="empty"] svg { opacity: 0.4; filter: saturate(0.6); }
[data-as-mono="half"] svg { opacity: 0.72; }
[data-as-ph][data-as-ph] { background-image: linear-gradient(90deg, rgba(230,226,244,0.08), rgba(230,226,244,0.16), rgba(230,226,244,0.08)); background-size: 200% 100%; animation: as-shimmer 2.4s linear infinite; }
@keyframes as-shimmer { to { background-position: -200% 0; } }
[data-as-ink][data-as-ink] { animation: as-ink 520ms cubic-bezier(0.4, 0, 0.2, 1) both; }
@keyframes as-ink { from { opacity: 0; filter: blur(4px); translate: 0 3px; } to { opacity: 1; filter: blur(0); translate: 0 0; } }
[data-as-rail][data-as-rail] { transition: width 280ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 280ms cubic-bezier(0.4, 0, 0.2, 1); }
[data-as-rail="done"] { background-image: linear-gradient(90deg, ${Stage.violet2}, ${Stage.violet4}); }
[data-as-rail="now"] { background-image: linear-gradient(90deg, ${Stage.violet}, ${Stage.lilac}); box-shadow: 0 0 14px rgba(196,181,253,0.6); }
[data-as-meter="on"] { background-image: linear-gradient(90deg, ${Stage.violet2}, ${Stage.violet4}); box-shadow: 0 0 8px rgba(167,139,250,0.45); }
[data-as-meter="full"] { background-image: linear-gradient(135deg, #1f5a43 0%, #3f9d7a 38%, #9be3c6 50%, #3f9d7a 62%, #1f5a43 100%); box-shadow: 0 0 10px rgba(63,157,122,0.45); }
[data-as-seg="on"] { background-image: linear-gradient(135deg, rgba(139,92,246,0.55), rgba(91,33,182,0.40)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.18); }
[data-as-box="on"] { background-image: linear-gradient(135deg, ${Stage.violet2}, ${Stage.violet}); box-shadow: 0 0 12px rgba(124,58,237,0.5); }
[data-as-okk][data-as-okk] { box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 0 0 3px rgba(63,157,122,0.12); }
[data-as-stamp][data-as-stamp] { background-image: linear-gradient(135deg, rgba(196,181,253,0.14), rgba(124,58,237,0.06)); animation: as-stampIn 520ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes as-stampIn { 0% { opacity: 0; transform: scale(1.18) rotate(-3deg); filter: blur(3px); } 60% { opacity: 1; transform: scale(0.985) rotate(0.5deg); filter: blur(0); } 100% { transform: none; } }
[data-as-btn][aria-disabled="true"] { box-shadow: none; cursor: not-allowed; }

/* etapa 3 e verso do cadastro (tq-69): a luz abre no "Pronto" e o verso
   entra virando, como o cartão do mockup */
.aura-stage[data-step="done"] .as-b1 { transform: translate(18%, 22%) scale(1.3); }
.aura-stage[data-step="done"] .as-b2 { transform: translate(-28%, -34%) scale(1.3); }
[data-as-verso][data-as-verso] { animation: as-verso 900ms cubic-bezier(0.16, 1, 0.3, 1) both; transform-origin: 50% 50%; backface-visibility: hidden; }
@keyframes as-verso { from { opacity: 0; transform: perspective(1600px) rotateY(-90deg); } 40% { opacity: 1; } to { opacity: 1; transform: perspective(1600px) rotateY(0deg); } }
[data-as-qr][data-as-qr] { box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); }

/* orçamento de desempenho */
${sob(".as-static", TODOS)} { animation: none !important; }
.as-static .as-blob, .as-static [data-as-rail] { transition: none !important; }
${sob(".as-paused", EM_LOOP)} { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) {
  ${sob(".aura-stage", TODOS)} { animation: none !important; }
  [data-as-btn][data-as-btn], [data-as-inp][data-as-inp], .aura-stage .as-blob, [data-as-rail][data-as-rail] { transition: none !important; }
}

/* celular: regras .stage-wrap.mobile e @media (max-width:480px) do mockup */
@media (max-width: 480px) {
  .as-blob { filter: blur(70px); } .as-b2 { display: none; }
  .as-scene, .as-scene[data-largo] { width: calc(100% - 28px); padding-top: 36px; }
  .as-orb { width: 72px; height: 72px; top: -36px; }
  .as-card { padding: 44px 18px 20px; backdrop-filter: blur(16px) saturate(140%); -webkit-backdrop-filter: blur(16px) saturate(140%); }
  .as-center { padding: 16px 0; }
}
`;
