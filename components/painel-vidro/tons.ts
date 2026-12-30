// ============================================================
// AURA. — As cores com sentido do Painel (aprovadas em 29/12/2026)
//
// Tons da casa, no lugar do verde, do âmbar e do vermelho de fábrica:
//   bom    menta      dinheiro que entra, em dia
//   atenc  pêssego    é para hoje
//   ruim   framboesa  atrasado, dinheiro que sai
//   acao   violeta    só falta um passo da pessoa
// A cor nunca vai sozinha: sempre com ícone, seta ou palavra.
// ============================================================
import { C, ESCURO, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";

export type Tom = "bom" | "atenc" | "ruim" | "acao" | "neutro";
export type CorDoTom = {
  /** Texto e ícone. */
  texto: string;
  /** Ponto, barra e legenda. */
  cheio: string;
  fundo: string;
  linha: string;
};

export const TOM: Record<Tom, CorDoTom> = ESCURO
  ? {
      bom: { texto: "#86e6dc", cheio: "#4fd1c5", fundo: "rgba(94,220,210,.14)", linha: "rgba(134,230,220,.3)" },
      atenc: { texto: "#f6cdae", cheio: "#f0a878", fundo: "rgba(240,191,154,.13)", linha: "rgba(240,191,154,.36)" },
      ruim: { texto: "#ffa3c2", cheio: "#f0709b", fundo: "rgba(255,120,165,.15)", linha: "rgba(255,163,194,.32)" },
      acao: { texto: C.chipt, cheio: C.acc2, fundo: C.chip, linha: "transparent" },
      neutro: { texto: C.ink3, cheio: C.ink3, fundo: C.line, linha: "transparent" },
    }
  : {
      bom: { texto: "#0b6a74", cheio: "#17a2a8", fundo: "rgba(23,162,168,.12)", linha: "rgba(23,162,168,.26)" },
      atenc: { texto: "#9a3412", cheio: "#ee8a3c", fundo: "rgba(251,146,60,.13)", linha: "rgba(194,65,12,.26)" },
      ruim: { texto: "#a1164f", cheio: "#d6336c", fundo: "rgba(214,51,108,.09)", linha: "rgba(214,51,108,.24)" },
      acao: { texto: C.chipt, cheio: C.acc2, fundo: C.chip, linha: "transparent" },
      neutro: { texto: C.ink3, cheio: C.ink3, fundo: C.line, linha: "transparent" },
    };

const GRAD = ESCURO
  ? { bom: "linear-gradient(135deg,#9af0e4,#39b5c4)", ruim: "linear-gradient(135deg,#ffb3cc,#e2557f)", acao: "linear-gradient(180deg,#b79cff,#7c3aed)" }
  : { bom: "linear-gradient(135deg,#4fd6c8,#178fa6)", ruim: "linear-gradient(135deg,#f783ac,#c2255c)", acao: "linear-gradient(180deg,#8b5cf6,#6d28d9)" };

/** Barra cheia: degradê no navegador, a cor chapada fora dele. */
export function cheia(tom: "bom" | "ruim" | "acao"): any {
  return { backgroundColor: tom === "acao" ? "#7c3aed" : TOM[tom].cheio, ...(WEB ? { backgroundImage: GRAD[tom] } : {}) };
}

/**
 * Contraste de seção (aprovado em 29/12/2026): três níveis sobre um fundo mais
 * calmo. O cartão principal é sólido e tem cabeçalho; o de segundo nível é
 * discreto, sem sombra e sem cabeçalho. As cores com sentido não mudam.
 *
 * Nada aqui desfoca o que está atrás: com o fundo se movendo, o navegador refaria
 * a conta em todos os cartões a cada quadro (medido em 29/12/2026: rolar a tela
 * caía de 60 para 32 quadros sem placa de vídeo).
 */
export const SECAO = ESCURO
  ? {
      pagina: "#05030f",
      cartao: "linear-gradient(160deg,rgba(43,33,90,.94),rgba(22,16,50,.95))", cartaoChapado: "#20183f", cartaoLinha: "rgba(255,255,255,.14)",
      cartaoSombra: "0 26px 60px -14px rgba(0,0,0,.75), inset 0 1px 0 rgba(255,255,255,.14)",
      cabeca: "rgba(255,255,255,.04)", cabecaLinha: "rgba(255,255,255,.1)",
      leve: "linear-gradient(160deg,rgba(255,255,255,.055),rgba(255,255,255,.025))", leveChapado: "rgba(255,255,255,.04)", leveLinha: "rgba(255,255,255,.1)",
    }
  : {
      pagina: "#e7e3f2",
      cartao: "linear-gradient(160deg,#fff,#fdfcff)", cartaoChapado: "#ffffff", cartaoLinha: "rgba(23,19,43,.09)",
      cartaoSombra: "0 1px 2px rgba(23,19,43,.05), 0 22px 48px -14px rgba(50,30,120,.24), inset 0 1px 0 #fff",
      cabeca: "rgba(23,19,43,.03)", cabecaLinha: "rgba(23,19,43,.09)",
      leve: "linear-gradient(160deg,rgba(255,255,255,.6),rgba(255,255,255,.42))", leveChapado: "rgba(255,255,255,.5)", leveLinha: "rgba(23,19,43,.1)",
    };

/** Fundo em degradê no navegador, chapado fora dele. */
const fundo = (degrade: string, chapado: string): any => (WEB ? { backgroundColor: "transparent", backgroundImage: degrade } : { backgroundColor: chapado });

/** "Precisa de você", "Resultado" e "Calendário de contas". */
export function cartaoPrincipal(raio: number): any {
  return { borderRadius: raio, borderWidth: 1, borderColor: SECAO.cartaoLinha, ...fundo(SECAO.cartao, SECAO.cartaoChapado), ...(WEB ? { boxShadow: SECAO.cartaoSombra } : {}) };
}

/** Atalhos, últimas vendas, aniversários, quem mais vendeu e a data do comércio. */
export function segundoNivel(raio: number): any {
  return { borderRadius: raio, borderWidth: 1, borderColor: SECAO.leveLinha, ...fundo(SECAO.leve, SECAO.leveChapado) };
}

/** A linha do título do cartão principal, de borda a borda. `dentro` é o espaço interno do cartão. */
export function cabecaDoCartao(raio: number, dentro: number, compacto: boolean): any {
  return {
    marginTop: -dentro, marginHorizontal: -dentro, paddingHorizontal: dentro, paddingVertical: compacto ? 6 : 12, minHeight: compacto ? 56 : 64,
    backgroundColor: SECAO.cabeca, borderBottomWidth: 1, borderBottomColor: SECAO.cabecaLinha,
    borderTopLeftRadius: raio - 1, borderTopRightRadius: raio - 1,
  };
}

/** A luz dos avisos: contorno violeta que respira, sem cor de alerta no fundo. */
export const LUZ = ESCURO
  ? { linha: "rgba(196,181,253,.22)", acesa: "rgba(196,181,253,.75)", halo: "rgba(139,92,246,.45)", haloForte: "rgba(167,139,250,.7)", dentro: "rgba(167,139,250,.1)", feixe: "rgba(255,255,255,.12)" }
  : { linha: "rgba(124,58,237,.2)", acesa: "rgba(124,58,237,.5)", halo: "rgba(124,58,237,.2)", haloForte: "rgba(124,58,237,.38)", dentro: "rgba(124,58,237,.06)", feixe: "rgba(139,92,246,.16)" };

/** As três manchas de luz do fundo. */
export const MANCHAS = ESCURO
  ? ["rgba(139,92,246,.4)", "rgba(139,92,246,.26)", "rgba(99,102,241,.2)"]
  : ["rgba(167,139,250,.34)", "rgba(167,139,250,.22)", "rgba(129,140,248,.16)"];

export const SETA_SOBE = "M12 19V5 M6 11l6-6 6 6";
export const SETA_DESCE = "M12 5v14 M6 13l6 6 6-6";
/** Os ícones das linhas e dos atalhos, por assunto. */
export const ICONE = {
  alerta: "M10.3 3.9L2.5 17.5a2 2 0 001.7 3h15.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z M12 9v4 M12 16.5v.01",
  prazo: "M12 22a10 10 0 100-20 10 10 0 000 20z M12 6v6l4 2",
  entra: "M17 7L7 17 M16 17H7V8",
  sai: "M7 17L17 7 M8 7h9v9",
  caixa: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12",
  doc: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8",
  troca: "M17 1l4 4-4 4 M3 11V9a4 4 0 014-4h14 M7 23l-4-4 4-4 M21 13v2a4 4 0 01-4 4H3",
  certo: "M20 6L9 17l-5-5",
} as const;
export type NomeDoIcone = keyof typeof ICONE;
