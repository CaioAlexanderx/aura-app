// ============================================================
// AURA. — A casca do Negócio: barra lateral geométrica e topo (aprovados em 29/12/2026)
//
// Um gesto só: dois cantos retos que não fecham o quadro (em cima à esquerda,
// embaixo à direita). Em cinza no cartão da loja, em violeta no item atual.
// Ao passar o mouse, a linha inteira afunda; no clique, afunda mais.
//
// Nada aqui se mexe sozinho: a casca está em todas as telas, e animação sem fim
// custa processador o dia inteiro. O realce do mouse nunca esconde nada no toque.
// O tema é fixo no carregamento (trocar de tema recarrega a página).
// ============================================================
import { C, ESCURO } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Fonts } from "@/constants/fonts";

const V = ESCURO
  ? {
      canto: "rgba(255,255,255,.26)", cantoAtual: "#c4b5fd",
      barra: "linear-gradient(180deg,#120e2a,#0b081c)", barraLinha: "rgba(255,255,255,.12)", barraSombra: "12px 0 36px -10px rgba(0,0,0,.65)",
      topo: "rgba(8,5,22,.55)", topoLinha: "rgba(255,255,255,.1)", regua: "rgba(255,255,255,.14)", loja: "rgba(255,255,255,.04)",
      fundo: "rgba(0,0,0,.28)", afunda: "inset 0 2px 6px rgba(0,0,0,.65),inset 0 -1px 0 rgba(255,255,255,.12)",
      logo: "0 10px 26px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.14)",
      menu: "rgba(22,16,48,.95)", menuSombra: "0 18px 44px rgba(0,0,0,.5)",
    }
  : {
      canto: "rgba(23,19,43,.26)", cantoAtual: "#6d28d9",
      barra: "linear-gradient(180deg,#fff,#f9f7fe)", barraLinha: "rgba(23,19,43,.1)", barraSombra: "10px 0 32px -14px rgba(50,30,120,.22)",
      topo: "rgba(255,255,255,.5)", topoLinha: "rgba(23,19,43,.09)", regua: "rgba(23,19,43,.12)", loja: "rgba(23,19,43,.035)",
      fundo: "rgba(23,19,43,.05)", afunda: "inset 0 2px 5px rgba(23,19,43,.2),inset 0 -1px 0 rgba(255,255,255,.9)",
      logo: "0 8px 22px rgba(60,30,120,.18),0 0 0 1px rgba(23,19,43,.06)",
      menu: "rgba(255,255,255,.94)", menuSombra: "0 18px 44px rgba(23,19,43,.16)",
    };

const MOLA = "cubic-bezier(.3,0,.2,1)";
const TRACO = "cubic-bezier(.2,.7,.2,1)";

export const LARGURA_DA_BARRA = 264;
export const LARGURA_RECOLHIDA = 76;

export const CSS_DA_CASCA = `
.casca-barra,.casca-topo{color:${C.ink};font-family:${Fonts.body}}
.casca-barra{flex:0 0 ${LARGURA_DA_BARRA}px;width:${LARGURA_DA_BARRA}px;height:100%;box-sizing:border-box;padding:20px 0 0;display:flex;flex-direction:column;position:relative;z-index:1;overflow:hidden;border-right:1px solid ${V.barraLinha};background:${V.barra};box-shadow:${V.barraSombra};transition:flex-basis .25s ${MOLA},width .25s ${MOLA}}
.casca-barra.recolhida{flex-basis:${LARGURA_RECOLHIDA}px;width:${LARGURA_RECOLHIDA}px}
.casca-barra button,.casca-topo button{font:inherit;color:inherit;margin:0}
.casca-cabeca{flex:none;padding:0 14px}
.casca-barra.recolhida .casca-cabeca{padding:0 10px}
.casca-marca-linha{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 0 20px 4px}
.casca-barra.recolhida .casca-marca-linha{flex-direction:column;padding:0 0 20px}
.casca-marca{display:flex;align-items:center;gap:10px;cursor:pointer;text-decoration:none;color:inherit}
.casca-marca img{display:block;width:36px;height:36px;border-radius:50%}
.casca-barra .casca-marca-nome{font-family:${Fonts.heading};font-size:26px;line-height:1;letter-spacing:-.6px}
.casca-lista{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:0 14px 20px}
.casca-barra.recolhida .casca-lista{padding:0 10px 20px}
.casca-canto{position:absolute!important;box-sizing:border-box;width:20px;height:10px;pointer-events:none;z-index:1;color:${V.cantoAtual};opacity:0;transition:opacity .2s,transform .32s ${TRACO}}
.casca-canto.a{left:0;top:0;border-top:1.5px solid;border-left:1.5px solid;transform-origin:left top;transform:scale(.35)}
.casca-canto.b{right:0;bottom:0;border-bottom:1.5px solid;border-right:1.5px solid;transform-origin:right bottom;transform:scale(.35)}
.casca-barra .casca-loja{position:relative;width:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px 12px 16px;border:0;border-radius:0;background:${V.loja};text-align:center;cursor:pointer}
.casca-barra.recolhida .casca-loja{padding:12px 0}
.casca-loja .casca-canto{opacity:1;transform:none;color:${V.canto};width:14px;height:14px;border-width:1px}
.casca-logo{position:relative;flex:none;width:64px;height:64px;border-radius:50%;box-shadow:${V.logo};transition:transform .2s ${MOLA};display:flex;align-items:center;justify-content:center;overflow:hidden}
.casca-logo img{display:block;width:100%;height:100%;object-fit:contain;background:#fff}
.casca-logo.letra{background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#fff}
.casca-barra .casca-logo.letra>span{font-family:${Fonts.heading};font-size:30px;line-height:1}
.casca-logo::after{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 3px 9px rgba(23,19,43,.42);opacity:0;transition:opacity .2s}
.casca-loja:active .casca-logo{transform:scale(.93)}
.casca-barra.recolhida .casca-logo{width:40px;height:40px}
.casca-barra.recolhida .casca-logo.letra>span{font-size:20px}
.casca-loja-textos{display:flex;flex-direction:column;align-items:center;gap:3px;max-width:100%;min-width:0}
.casca-loja-nome{display:flex;align-items:center;justify-content:center;gap:6px;max-width:100%;font-size:14.5px;line-height:19px;font-weight:700}
.casca-loja-nome>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.casca-loja-nome svg{flex:none;color:${C.ink3}}
.casca-barra .casca-meta,.casca-topo .casca-meta{font-family:${Fonts.mono};font-weight:500;font-size:10.5px;line-height:14px;letter-spacing:.14em;text-transform:uppercase;color:${C.ink3}}
.casca-grupo{display:flex;flex-direction:column;gap:4px;padding-top:26px}
.casca-barra.recolhida .casca-grupo{padding-top:18px}
.casca-barra .casca-grupo-nome{display:flex;align-items:center;gap:10px;padding:0 12px 8px;line-height:16px;letter-spacing:.18em}
.casca-grupo-nome::after{content:"";flex:1;height:1px;background:${V.regua}}
.casca-item{position:relative;width:100%;box-sizing:border-box;display:flex;align-items:center;gap:14px;min-height:44px;padding:0 12px;border:0;border-radius:0;background:transparent;color:${C.ink2};font-size:14px;font-weight:500;text-align:left;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.casca-barra button.casca-item{color:${C.ink3};font-size:13px;font-weight:500}
.casca-lista .casca-item{animation:casca-entra .4s ${TRACO} backwards}
.casca-item>*{position:relative}
.casca-item::before{content:"";position:absolute;inset:0;border-radius:3px;background:${V.fundo};box-shadow:${V.afunda};opacity:0;transition:opacity .18s}
.casca-item .casca-ic{flex:none;width:20px;height:20px;display:flex;align-items:center;justify-content:center;color:${C.ink3}}
.casca-item .casca-ic>*,.casca-item .casca-nome{transition:transform .18s ${MOLA}}
.casca-item .casca-nome{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.casca-item:active::before{opacity:1}
.casca-item:active .casca-ic>*{transform:translateY(2px) scale(.9)}
.casca-item:active .casca-nome{transform:translateY(2px)}
.casca-item.atual{color:${C.ink};font-weight:700}
.casca-item.atual .casca-ic{color:${V.cantoAtual}}
.casca-item.atual .casca-canto{opacity:1;transform:none}
.casca-item.breve{opacity:.5;cursor:not-allowed!important}
.casca-barra.recolhida .casca-item{justify-content:center;padding:0}
.casca-barra.recolhida .casca-item .casca-canto{width:12px;height:8px}
.casca-barra.recolhida .casca-rotulo{display:none!important}
.casca-selo{flex:none;font-size:11px;line-height:15px;font-weight:700;padding:2px 8px;border-radius:999px;background:${C.chip};color:${C.chipt};white-space:nowrap}
.casca-lista .casca-personalizar{margin-top:30px}
.casca-topo{position:relative;display:flex;justify-content:flex-end;align-items:center;gap:8px;height:46px;box-sizing:border-box;padding:0 24px;flex-shrink:0;background:${V.topo};border-bottom:1px solid ${V.topoLinha}}
.casca-topo.aberto{z-index:60}
.casca-botao{position:relative;flex:none;width:40px;height:40px;box-sizing:border-box;border-radius:20px;border:1px solid ${C.line2};background:${C.d2};display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:background-color .16s}
.casca-topo .casca-botao,.casca-barra .casca-botao{color:${C.ink2}}
.casca-topo .casca-botao[aria-current="page"]{color:${V.cantoAtual};background:${C.sel}}
.casca-barra .casca-botao.pequeno{width:32px;height:32px;border:0;border-radius:8px;background:transparent;color:${C.ink3}}
.casca-botao.pequeno::after{content:"";position:absolute;inset:-6px}
.casca-botao svg{transition:transform .3s ${MOLA}}
.casca-botao:active svg{transform:scale(.9)}
.casca-topo .casca-botao{width:36px;height:36px}
.casca-topo .casca-botao::after,.casca-topo .casca-conta::after,.casca-topo-celular>[role=button]::after{content:"";position:absolute;inset:-4px}
.casca-topo .casca-suporte{width:auto;padding:0 16px;gap:8px;font-size:13px;font-weight:600;color:${C.ink}}
.casca-fio{width:1px;height:22px;margin:0 4px;background:${C.line2}}
.casca-conta{position:relative;height:36px;box-sizing:border-box;padding:0 10px 0 3px;border-radius:20px;border:1px solid ${C.line2};background:${C.d2};display:inline-flex;align-items:center;gap:8px;cursor:pointer;transition:background-color .16s}
.casca-topo .casca-conta{font-size:13px;font-weight:600;color:${C.ink}}
.casca-conta>span:nth-child(2){max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.casca-conta svg{color:${C.ink3}}
.casca-avatar{flex:none;width:28px;height:28px;font-size:13px;border-radius:50%;background:linear-gradient(135deg,#8b5cf6,#7c3aed);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700}
.casca-avatar.grande{width:40px;height:40px;font-size:16px}
.casca-fecha{position:fixed;inset:0;z-index:40;border:0;background:transparent;cursor:default!important}
.casca-menu{position:absolute;right:24px;top:52px;width:268px;box-sizing:border-box;z-index:41;padding:8px;border-radius:18px;border:1px solid ${C.db};background:${V.menu};box-shadow:${V.menuSombra};-webkit-backdrop-filter:blur(24px) saturate(165%);backdrop-filter:blur(24px) saturate(165%);display:flex;flex-direction:column;gap:2px;animation:casca-abre .22s ${TRACO} backwards}
.casca-menu-quem{display:flex;align-items:center;gap:12px;padding:10px 10px 12px;margin-bottom:4px;border-bottom:1px solid ${C.line}}
.casca-menu-quem>span:last-child{min-width:0;display:flex;flex-direction:column;gap:2px}
.casca-topo .casca-menu-quem .casca-meta{letter-spacing:.06em}
.casca-menu-nome{font-size:14.5px;line-height:19px;font-weight:700;overflow-wrap:anywhere}
.casca-topo .casca-menu .casca-item{color:${C.ink2};font-size:14px;font-weight:500;border-radius:12px}
.casca-menu .casca-item::before{border-radius:inherit;background:${C.sel};box-shadow:none}
.casca-item:focus-visible,.casca-loja:focus-visible,.casca-botao:focus-visible,.casca-conta:focus-visible,.casca-marca:focus-visible{outline:2px solid ${C.ring};outline-offset:-2px}
@keyframes casca-entra{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
@keyframes casca-abre{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@media (hover:hover) and (pointer:fine){
.casca-item:not(.breve):hover::before{opacity:1}
.casca-item:not(.breve):not(.atual):hover{color:${C.ink}!important}
.casca-item:not(.breve):not(.atual):hover .casca-canto{opacity:.5;transform:none}
.casca-item:not(.breve):hover .casca-ic>*{transform:translateY(1px) scale(.94)}
.casca-item:not(.breve):hover .casca-nome{transform:translateY(1px)}
.casca-item:not(.breve):active .casca-ic>*{transform:translateY(2px) scale(.9)}
.casca-item:not(.breve):active .casca-nome{transform:translateY(2px)}
.casca-loja:hover .casca-logo{transform:scale(.95)}
.casca-loja:active .casca-logo{transform:scale(.93)}
.casca-loja:hover .casca-logo::after{opacity:1}
.casca-botao:hover,.casca-conta:hover{background-color:${C.sel}!important}
.casca-botao.gira:hover svg{transform:rotate(40deg)}
}
@media (prefers-reduced-motion:reduce){.casca-barra,.casca-barra *,.casca-topo *{animation:none!important;transition:none!important}}
`;
