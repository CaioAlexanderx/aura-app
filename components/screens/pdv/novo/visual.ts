// Caixa novo (31/12/2026): as medidas do desenho aprovado. As cores e os cartões
// vêm de cfgVisual e tons; aqui só o que é desta tela.
import { StyleSheet } from "react-native";
import { ANIMA, C, ESCURO, MONO, SANS, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LUZ, SECAO, TOM } from "@/components/painel-vidro/tons";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { TESTID_DO_SELETOR } from "@/hooks/useCursorNaBusca";
import { estilosDaLinha, type VisualDaLinha } from "../CartPanel";

/** Marca a peça para o CSS abaixo. `viaja`: a peça que muda de lugar entre os passos (novo/movimento). */
export const peca = (nome: string, viaja?: string): any => (WEB ? { dataSet: viaja ? { cx: nome, viaja } : { cx: nome } } : null);

/** "Nova venda" é o único botão cheio da placa: os cheios dos blocos de hoje ficam de vidro, sem mexer neles. */
const CHEIOS = [
  '[data-testid="venda-nota-nfce"]>[tabindex="0"]:first-child', '[data-testid="venda-nfce-alternativa"]>[tabindex="0"]', '[data-testid="venda-emitir-nfe"]', '[data-testid="nota-pendente-emitir"]',
  '[data-testid="nfse-venda-emitir"]', '[data-testid="nfse-venda-completar"]', '[data-testid="nfse-venda-tentar"]', '[data-testid="convite-nota-fiscal-ligar"]',
  '[data-testid^="os-entregar-"]', '[data-testid="warranty-print"]', '[data-testid="warranty-retry"]',
];
const CHEIOS_DA_PLACA_COM = (dentro: string) => CHEIOS.map((x) => `[data-cx="placa"] ${x}${dentro}`).join(",");
const CHEIOS_DA_PLACA = CHEIOS_DA_PLACA_COM("");

/** Os botões que no computador têm menos de 44 px. Só eles crescem no toque: quem já é maior fica como está. */
const MENOR_QUE_O_DEDO = [30, 32, 34, 36, 40, 42].map((n) => `[data-toque] [role="button"][style*="min-height: ${n}px"]`)
  .concat(["caixa-acao-cupom", "ajuste-", "cta-frete", "desconto-em-", "venda-anterior", "venda-numero"].map((t) => `[data-toque] [role="button"][data-testid^="${t}"]`))
  .join(",");

/** O que o React Native não escreve: foco, cantos do total e o que aparece. Só transform e opacity se movem. */
export const CSS_DO_CAIXA_NOVO = `
@keyframes cx-sobe{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
[data-cfg-root] [data-cx="busca"]:focus-within{border-color:${C.selb}!important;box-shadow:0 0 24px ${LUZ.halo}}
[data-cfg-root] [data-cx="busca"] input:focus-visible,[data-cfg-root] [data-cx="campo"] input:focus-visible,[data-cfg-root] [data-cx="linha"] input:focus-visible{outline:none!important}
[data-cfg-root] [data-testid="${TESTID_DO_SELETOR}"] input:focus-visible{outline:none!important;border-color:${C.selb}!important}
[data-cx="total"] .casca-canto{position:absolute!important;box-sizing:border-box;width:20px;height:10px;pointer-events:none;opacity:1;transform:none;color:${C.acc}}
[data-cx="total"] .casca-canto.a{left:0;top:0;border-top:1.5px solid;border-left:1.5px solid}
[data-cx="total"] .casca-canto.b{right:0;bottom:0;border-bottom:1.5px solid;border-right:1.5px solid}
[data-cx~="rola"]{scrollbar-width:thin;scrollbar-color:${C.line2} transparent}
[data-cx="embaixo"]>[data-testid="pdv-previa-regiao"]:not(:empty),[data-cx="embaixo"]>[data-testid="linha-sem-cadastro"]{margin-top:14px;margin-bottom:-12px}
[data-cx="faixa"]:not(:empty){padding-top:10px}
[data-cx="avisos"]:has(>:not(:empty)){padding-bottom:8px}
[data-cx="faixa"]>*:last-child{margin-bottom:0!important}
[data-cx="cats"]{scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 40px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 40px),transparent)}
[data-cx~="esmaece"]{-webkit-mask-image:linear-gradient(transparent,#000 10px);mask-image:linear-gradient(transparent,#000 10px)}
[data-cx="foto"]::after,[data-cx="letra"]::after{content:"";position:absolute;inset:0;border-radius:inherit;border:1px solid ${C.line2};pointer-events:none}
[data-cx="foto"] img{transition:opacity .16s}
${ESCURO ? '[data-cx="foto"]::after{background:rgba(5,3,15,.12)}' : ""}
[data-cx~="prod"]{transition:transform .16s ease}
[data-cx~="prod"]:active{transform:scale(.97)}
@media (hover:hover){[data-cx~="prod"]:hover:not(:active){transform:translateY(-2px);border-color:${C.selb}!important}}
[data-cx="cats"]::-webkit-scrollbar{display:none}
[data-cx="aperta"]{transition:transform .12s ease-out}
[data-cx="aperta"]:active{transform:scale(.98)}
[data-cx~="recuavel"]{transition:opacity .38s ease}
[data-cx~="recuada"]{opacity:.32}
[data-cx~="cartao"]::after{content:"";position:absolute;inset:-1px;border-radius:28px;pointer-events:none;opacity:0;box-shadow:0 0 0 1px ${LUZ.acesa},0 0 26px ${LUZ.halo};transition:opacity .4s ease}
[data-cx~="recebendo"]::after{opacity:1}
[data-cfg-root] [data-testid="pdv-receber"]:focus-visible{outline:none!important}
[data-cx="pergunta"]{animation:cx-sobe .35s cubic-bezier(.2,.8,.2,1) .12s backwards}
[data-cx="chama"]{position:absolute;inset:-1px;border-radius:18px;opacity:0;box-shadow:0 0 0 1.5px ${LUZ.acesa},0 0 18px ${LUZ.halo};background:${C.sel};animation:cx-chama .5s ease-out}
[data-cx~="fim"]{animation:cx-sobe .45s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes cx-abre-a{from{transform:translate(60px,150px)}}
@keyframes cx-abre-b{from{transform:translate(-60px,-190px)}}
[data-cx="quadro"]>.casca-canto{position:absolute!important;box-sizing:border-box;width:35px;height:23px;pointer-events:none;opacity:1;color:${C.acc}}
[data-cx="quadro"]>.casca-canto.a{left:0;top:0;border-top:1.5px solid;border-left:1.5px solid;animation:cx-abre-a .55s cubic-bezier(.2,.8,.2,1)}
[data-cx="quadro"]>.casca-canto.b{right:0;bottom:0;border-bottom:1.5px solid;border-right:1.5px solid;animation:cx-abre-b .55s cubic-bezier(.2,.8,.2,1)}
[data-cx~="acaba"]{-webkit-mask-image:linear-gradient(#000 calc(100% - 14px),transparent);mask-image:linear-gradient(#000 calc(100% - 14px),transparent)}
[data-cx="placa"] [data-cx~="blocos"]>*{margin-top:0!important;margin-bottom:12px!important}
[data-cx="placa"] [data-cx~="dois"]{margin-bottom:8px}
[data-cx="nota"]{display:contents}
[data-cx="nota"]>*,[data-cx~="dois"]>[data-testid="venda-imprimir"]{grid-column:1/-1}
[data-cx~="dois"]>[data-testid="venda-imprimir"]{order:-1}
[data-cx="nota"]>[data-testid="venda-nota-nfce"]:has(>[tabindex="0"]:first-child){display:contents}
[data-cx="nota"]>[data-testid="venda-nota-nfce"]>[data-testid="venda-precisa-nfe"]{grid-column:1/-1;order:3}
[data-cx~="dois"]:has([data-cx="nota"]>[data-testid="venda-nota-nfce"]>[tabindex="0"]:first-child)>[data-testid="venda-imprimir"]:not([data-cx~="larga"]){grid-column:auto;order:0}
[data-cx~="dois"]:has(>[data-cx~="larga"]) [data-testid="venda-nota-nfce"]>[tabindex="0"]:first-child{grid-column:1/-1}
${CHEIOS_DA_PLACA}{min-height:48px!important;background:${C.d2}!important;border:1px solid ${C.line2}!important;border-radius:999px!important}
${CHEIOS_DA_PLACA_COM(" *")}{color:${C.ink}!important;stroke:${C.ink}}
@media (prefers-reduced-motion:reduce){[data-cx="quadro"]>.casca-canto{animation:none!important}}
[data-cx="veu"]{opacity:0;pointer-events:none;transition:opacity .24s ease}
[data-cx="veu"][data-aberta="1"]{opacity:1;pointer-events:auto}
[data-cx="folha"]{transform:translateY(103%);visibility:hidden;transition:transform .38s cubic-bezier(.2,.8,.2,1),visibility 0s .38s}
[data-cx="folha"][data-aberta="1"]{transform:none;visibility:visible;transition:transform .38s cubic-bezier(.2,.8,.2,1)}
[data-cx~="arrasta"]{touch-action:none}
[data-cx="folha"] [data-cx~="rola"],[data-cx~="lista"] [data-cx~="rola"]{overscroll-behavior:contain}
[data-cx="folha"] [data-testid="${TESTID_DO_SELETOR}"]{max-height:calc(var(--visivel) - 136px);overflow-y:auto}
[data-cx~="tudo-rola"]{overflow-y:auto!important}
[data-cx~="tudo-rola"]>*{flex-shrink:0!important}
[data-cx~="tudo-rola"]>[data-testid="caixa-novo-corpo"]{flex:none!important;overflow:visible!important}
[data-cx="pe-da-folha"]{padding-bottom:max(16px,env(safe-area-inset-bottom,0px))!important}
[data-toque] [role="button"],[data-toque] button,[data-toque] [role="menuitem"]{min-width:44px;min-height:44px}
${MENOR_QUE_O_DEDO}{min-width:44px!important;min-height:44px!important}
[data-toque] [data-cx~="alca"]{min-width:100%!important}
[data-toque] [data-testid="${TESTID_DO_SELETOR}"] [tabindex="0"]:not(input){min-height:44px!important}
[data-toque] input,[data-toque] textarea{font-size:16px!important}
[data-toque] [data-testid="dividido-partes"] input{outline:none!important;min-height:44px}
[data-toque] [data-testid="${TESTID_DO_SELETOR}"] input{min-height:44px}
@keyframes cx-aro{from{opacity:0;transform:scale(.55)}}
@keyframes cx-chama{0%{opacity:0}40%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){[data-cx],[data-cx]::before,[data-cx]::after{animation:none!important;transition:none!important}[data-cx="chama"]{opacity:.6}}
`;

/** A pílula de vidro claro com sombra (--pil e --pilS do desenho). */
export const vidro: any = WEB ? {
  backgroundImage: ESCURO ? "linear-gradient(160deg,rgba(255,255,255,.15),rgba(255,255,255,.045))" : "linear-gradient(160deg,rgba(255,255,255,.95),rgba(255,255,255,.5))",
  boxShadow: ESCURO ? "inset 0 1px 0 rgba(255,255,255,.2)" : "inset 0 1px 0 #fff, 0 8px 18px -12px rgba(60,30,140,.32)",
} : null;

/** Entra subindo, em paralelo: nada espera por ela. */
export const entra: any = ANIMA ? { animation: "cx-sobe .24s cubic-bezier(.2,.8,.2,1)" } : null;

export const semQuebra: any = WEB ? { whiteSpace: "nowrap" } : null;
const numeros: any = WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : null;

export const v = StyleSheet.create({
  tecla: {
    fontFamily: MONO, fontSize: 11.5, lineHeight: 22, height: 24, minWidth: 24, paddingHorizontal: 6, borderRadius: 8, borderWidth: 1, borderBottomWidth: 1,
    borderColor: C.line2, backgroundColor: C.d2, color: C.ink3, textAlign: "center",
  },
  capsula: { minWidth: 34, height: 34, borderRadius: 17, paddingHorizontal: 7, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" },
  teclaDaCapsula: {
    fontFamily: MONO, fontSize: 12, lineHeight: 34, height: 34, minWidth: 34, paddingHorizontal: 7, borderRadius: 17, borderWidth: 0, borderBottomWidth: 0,
    backgroundColor: "rgba(9,9,11,.28)", color: "#fff", textAlign: "center",
  },
  cheio: {
    flex: 1, minWidth: 0, minHeight: 52, paddingLeft: 22, paddingRight: 9, borderRadius: 999, borderWidth: 1, borderColor: "transparent",
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: "#7c3aed",
    ...(WEB ? {
      backgroundImage: GRAD_BTN, cursor: "pointer",
      boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
    } : null),
  } as any,
  cheioEstreito: { paddingLeft: 17, paddingRight: 7, gap: 8 },
  cheioDesligado: { backgroundColor: C.chip, ...(WEB ? { backgroundImage: "none", boxShadow: "none", cursor: "default" } : null) } as any,
  selo: { minHeight: 22, paddingHorizontal: 9, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center", flexDirection: "row", flexShrink: 0 },
  menu: {
    position: "absolute", top: "100%", marginTop: 8, padding: 8, borderRadius: 24, borderWidth: 1, borderColor: SECAO.cartaoLinha, zIndex: 999,
    backgroundColor: ESCURO ? "#20183f" : "#ffffff", ...(WEB ? { boxShadow: SECAO.cartaoSombra } : null), ...entra,
  } as any,
  campo: {
    flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.selb, backgroundColor: C.fld,
    fontFamily: SANS, fontSize: 14, color: C.ink, ...(WEB ? { outlineStyle: "none" } : null),
  } as any,
});

export const corDoSelo = (tom: "bom" | "atenc" | "ruim" | "acao" | "neutro"): any => ({ backgroundColor: TOM[tom].fundo, borderColor: tom === "neutro" ? C.line2 : TOM[tom].linha });

let pronta: VisualDaLinha | null = null, noToque: VisualDaLinha | null = null;
/** As linhas da venda: as peças de CartPanel, com esta folha (montada no primeiro uso). */
export const linhaDaVenda = (): VisualDaLinha => (pronta = pronta || {
  perigo: TOM.ruim.texto,
  apagado: C.ink3,
  estilos: {
    ...estilosDaLinha(),
    ...StyleSheet.create({
      item: { paddingTop: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line },
      // O fundo entra 3 px em cima e embaixo, sem mexer na altura da linha.
      itemEscolhido: {
        backgroundColor: C.sel, borderRadius: 14, marginHorizontal: -10, paddingHorizontal: 10, paddingTop: 9, paddingBottom: 8, borderTopWidth: 3, borderBottomWidth: 3,
        borderTopColor: "transparent", borderBottomColor: "transparent", ...(WEB ? { backgroundClip: "padding-box" } : null),
      } as any,
      itemMudando: { ...(WEB ? { boxShadow: `inset 0 0 0 1px ${C.selb}` } : { borderWidth: 1, borderColor: C.selb }) } as any,
      itemRow1: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
      itemRow2: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
      itemRow3: { flexDirection: "row", alignItems: "center", marginTop: 6 },
      itemIndent: { display: "none" },
      itemName: { ...tx(14.5, C.ink, "700", { letterSpacing: -0.145 }), flex: 1, minWidth: 0 },
      itemPrice: { ...tx(14.5, C.ink, "700", { letterSpacing: -0.145 }), ...numeros, flexShrink: 0 },
      itemMeta: { ...tx(13, C.ink3), ...numeros },
      itemOther: { ...tx(12, C.ink3), flexShrink: 1, minWidth: 0 },
      itemMetaStrike: { ...tx(12, C.ink3), ...numeros, textDecorationLine: "line-through" },
      itemMetaDiscounted: { color: TOM.bom.texto, fontWeight: "700" },
      itemDiscBadge: { ...tx(11, TOM.bom.texto, "700"), backgroundColor: TOM.bom.fundo, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, overflow: "hidden" },
      priceEditableTouch: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, flexShrink: 1, minWidth: 0 },
      priceEditRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.selb, backgroundColor: C.fld },
      priceEditPrefix: tx(12, C.ink3, "600"),
      priceEditInput: { ...tx(13, C.ink, "700"), width: 66, paddingVertical: 0, textAlign: "right" },
      qtyCtrl: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.line2, borderRadius: 999, flexShrink: 0 },
      qtyBtn: { width: 34, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
      qtyBtnTxt: tx(16, C.ink2),
      qtyVal: { ...tx(14, C.ink, "700"), width: 30, minWidth: 24, height: 32, textAlign: "center", paddingHorizontal: 0, paddingVertical: 0 },
      decCtrl: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 34, paddingHorizontal: 12, borderWidth: 1, borderColor: C.selb, borderRadius: 999, flexShrink: 0 },
      decVal: { ...tx(14, C.ink, "700"), width: 58, textAlign: "right", paddingVertical: 0 },
      decUnit: tx(12, C.ink3, "600"),
      itemTrash: { width: 30, height: 34, marginRight: -8, borderRadius: 999, alignItems: "center", justifyContent: "center", flexShrink: 0 },
      itemTrashConfirm: { backgroundColor: TOM.ruim.fundo },
      valeNome: tx(14.5, C.ink, "700"),
      valeSelo: { ...tx(11, C.chipt, "700"), backgroundColor: C.chip, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
      valeDetalhe: { ...tx(13, C.ink3), marginTop: 2 },
      valeCampo: { width: 66, minHeight: 34 },
      valeTirar: { width: 30, height: 44, marginVertical: -8, marginRight: -8, marginLeft: -4, alignItems: "center", justifyContent: "center" },
      splitChip: { flex: 1, minWidth: 0, minHeight: 34, alignItems: "center", justifyContent: "center", paddingHorizontal: 2, borderRadius: 999, borderWidth: 1, borderColor: "transparent", backgroundColor: C.d2 },
      splitChipActive: { backgroundColor: C.sel, borderColor: C.selb },
      splitChipTxt: tx(11.5, C.ink2, "600"),
      splitValBox: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 34, minWidth: 104, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld },
      splitValBoxAuto: { borderStyle: "dashed", borderColor: C.selb },
      splitValPrefix: tx(12, C.ink3, "600"),
      splitValInput: { ...tx(13.5, C.ink, "700"), flex: 1, minWidth: 0, textAlign: "right", paddingVertical: 0 },
      splitAutoTag: { ...tx(12, C.ink3), flex: 1, minWidth: 0 },
      splitRemove: { width: 30, height: 34, alignItems: "center", justifyContent: "center" },
    }),
  },
});

/** No toque, os mesmos itens com botões de 44 px. */
export const linhaDaVendaNoToque = (): VisualDaLinha => {
  if (noToque) return noToque;
  const v0 = linhaDaVenda(), e: any = v0.estilos;
  const t = StyleSheet.create({
    itemRow2: { marginTop: 2, gap: 2 },
    priceEditableTouch: { minHeight: 44 }, priceEditRow: { minHeight: 44 }, priceEditInput: { width: 76 },
    qtyBtn: { width: 44, height: 44 }, qtyVal: { width: 44, minWidth: 44, height: 44 },
    decCtrl: { minHeight: 44 }, decVal: { width: 66 },
    itemTrash: { width: 44, height: 44, marginRight: -14 },
    valeCampo: { minHeight: 44 }, valeTirar: { width: 44, marginVertical: 0, marginRight: -14 },
    splitChip: { minHeight: 44 }, splitValBox: { minHeight: 44 }, splitRemove: { width: 44, height: 44 },
  }) as any;
  const estilos: any = { ...e };
  for (const k of Object.keys(t)) estilos[k] = StyleSheet.flatten([e[k], t[k]]);
  return (noToque = { ...v0, estilos });
};
