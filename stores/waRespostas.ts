import { create } from "zustand";

// ============================================================
// Respostas do mês pela Aura (contrato E1, seção 3)
//
// O servidor conta TODA mensagem sem modelo que sai pela API (texto, foto, áudio,
// produto, orçamento, Pix, link), por número e mês, e freia em 980 de 1.000. Este
// store guarda o último retrato (GET /whatsapp/respostas ou o `respostas` que vem
// no 200 de reply/send/midia/reservar-pix) para a tela inteira trocar junto:
// o contador do topo, o cabeçalho do celular e o campo de mensagem.
//
// Só vale na tela nova do hub: quem monta a tela chama `ativar`. Fora dela (telas
// antigas, dojô) nada daqui muda a conversa.
// ============================================================

export type NivelRespostas = "normal" | "perto" | "limite";

export interface Respostas {
  conta: boolean;
  mes: string;
  mes_nome: string;
  usadas: number;
  limite: number;
  freio: number;
  restantes: number;
  nivel: NivelRespostas;
  volta_em: string | null;
}

export const CODE_LIMITE_RESPOSTAS = "LIMITE_RESPOSTAS";
const FREIO_PADRAO = 980;
const LIMITE_PADRAO = 1000;
const NIVEIS: NivelRespostas[] = ["normal", "perto", "limite"];

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Nome do mês de um "2026-11-01" (sem Date: nada de fuso). */
export function nomeDoMes(mes: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})/.exec(String(mes || ""));
  return m ? MESES[Number(m[2]) - 1] || "" : "";
}

/** Aceita só o objeto do contrato; qualquer outra coisa (servidor antigo, corpo torto) vira null. */
export function normalizarRespostas(raw: any): Respostas | null {
  if (!raw || typeof raw !== "object") return null;
  if (!NIVEIS.includes(raw.nivel)) return null;
  if (typeof raw.usadas !== "number" || !isFinite(raw.usadas)) return null;
  const freio = typeof raw.freio === "number" && raw.freio > 0 ? raw.freio : FREIO_PADRAO;
  const usadas = Math.max(0, raw.usadas);
  const mes = typeof raw.mes === "string" ? raw.mes : "";
  return {
    conta: raw.conta !== false,
    mes,
    mes_nome: typeof raw.mes_nome === "string" && raw.mes_nome ? raw.mes_nome : nomeDoMes(mes),
    usadas,
    limite: typeof raw.limite === "number" && raw.limite > 0 ? raw.limite : LIMITE_PADRAO,
    freio,
    restantes: typeof raw.restantes === "number" ? Math.max(0, raw.restantes) : Math.max(0, freio - usadas),
    nivel: raw.nivel,
    volta_em: typeof raw.volta_em === "string" ? raw.volta_em : null,
  };
}

interface State {
  usos: number;
  companyId: string | null;
  dados: Respostas | null;
  ativar: (companyId: string) => void;
  desativar: () => void;
  definir: (companyId: string, r: Respostas | null) => void;
  limiteAtingido: (companyId: string, r: Respostas | null) => void;
}

export const useWaRespostasStore = create<State>((set, get) => ({
  usos: 0,
  companyId: null,
  dados: null,
  ativar: (companyId) => {
    const s = get();
    set({ usos: s.usos + 1, ...(s.companyId !== companyId ? { companyId, dados: null } : {}) });
  },
  desativar: () => {
    const usos = Math.max(0, get().usos - 1);
    set(usos === 0 ? { usos: 0, companyId: null, dados: null } : { usos });
  },
  definir: (companyId, r) => {
    if (get().usos === 0 || get().companyId !== companyId || !r) return;
    set({ dados: r });
  },
  // O servidor recusou (409): a tela troca na hora, com o retrato que veio ou, sem ele, com o último que tinha.
  limiteAtingido: (companyId, r) => {
    const s = get();
    if (s.usos === 0 || s.companyId !== companyId) return;
    const base = r || s.dados;
    set({
      dados: base
        ? { ...base, conta: true, nivel: "limite", usadas: Math.max(base.usadas, base.freio), restantes: 0 }
        : { conta: true, mes: "", mes_nome: "", usadas: FREIO_PADRAO, limite: LIMITE_PADRAO, freio: FREIO_PADRAO, restantes: 0, nivel: "limite", volta_em: null },
    });
  },
}));

/** O retrato da tela nova para uma loja (null fora dela, sem número que conta ou com backend antigo). */
export function useWaRespostasDaLoja(companyId: string | null | undefined): Respostas | null {
  return useWaRespostasStore((s) => (s.usos > 0 && !!companyId && s.companyId === companyId && s.dados?.conta ? s.dados : null));
}

/** A tela nova está montada para esta loja? (decide o que a conversa mostra mesmo sem o retrato ainda.) */
export function useTelaNovaDoHub(companyId: string | null | undefined): boolean {
  return useWaRespostasStore((s) => s.usos > 0 && !!companyId && s.companyId === companyId);
}

/** Envolve uma chamada de envio: o `respostas` do 200 atualiza o contador; o 409 LIMITE_RESPOSTAS trava o campo na hora. */
export function comRespostas<T>(companyId: string, p: Promise<T>): Promise<T> {
  return p.then(
    (r: any) => {
      try { useWaRespostasStore.getState().definir(companyId, normalizarRespostas(r?.respostas)); } catch { /* o contador nunca derruba o envio */ }
      return r;
    },
    (e: any) => {
      try {
        if (e?.data?.code === CODE_LIMITE_RESPOSTAS) useWaRespostasStore.getState().limiteAtingido(companyId, normalizarRespostas(e?.data?.respostas));
      } catch { /* idem */ }
      throw e;
    },
  );
}
