import { useEffect } from "react";
import { create } from "zustand";
import { filaApi, codigoDoErro, fraseDoErro, type Fila, type FilaItem } from "@/services/filaApi";

// ============================================================
// Fila do dia (contrato E2, seção 6) — o retrato da fila de hoje, por loja
//
// Mora aqui, fora do componente, por três motivos:
//   - a tela monta duas vezes (PageTransition): estado local se perderia e a leitura sairia em dobro;
//   - o selo da aba (total da fila) e a tela leem do mesmo retrato;
//   - o toque muda o item NA HORA (a vez avança) e só depois o servidor confirma; se falhar, volta.
//
// Reler no foco da janela e a cada 60 s, sem piscar: só a primeira leitura mostra "carregando"; as outras
// trocam o retrato só se algo mudou (mesmos itens, mesma referência: o foco do teclado fica onde está) e
// nenhuma troca acontece enquanto um toque está sendo confirmado.
// 404 = servidor sem a fila: a aba não aparece.
// ============================================================

export type EstadoFila = "nada" | "carregando" | "ok" | "inexistente" | "erro";
export interface ErroFila { status: number | null; code: string | null; mensagem: string }
export interface AvisoFila { tipo: "erro" | "bloqueio"; texto: string; itemId?: string }

interface S {
  companyId: string | null;
  estado: EstadoFila;
  fila: Fila | null;
  erro: ErroFila | null;
  aviso: AvisoFila | null;
  /** Toques sendo confirmados pelo servidor: enquanto houver, a leitura não troca o retrato. */
  ocupados: number;
  lidoEm: number;
}

const VAZIO: S = { companyId: null, estado: "nada", fila: null, erro: null, aviso: null, ocupados: 0, lidoEm: 0 };
export const useWaFilaStore = create<S>(() => ({ ...VAZIO }));
const st = () => useWaFilaStore.getState();
const set = (p: Partial<S>) => useWaFilaStore.setState(p);

export const RELER_MS = 60000;
/** Duas montagens seguidas (PageTransition) não leem duas vezes. */
const FRESCO_MS = 3000;
let emVoo: { companyId: string; p: Promise<void> } | null = null;

/** Zera o retrato quando a loja muda (e só então). */
export function usarLoja(companyId: string): void {
  if (st().companyId === companyId) return;
  emVoo = null;
  set({ ...VAZIO, companyId });
}

export function lerFila(companyId: string, forcar = false): Promise<void> {
  usarLoja(companyId);
  if (emVoo && emVoo.companyId === companyId) return emVoo.p;
  if (!forcar && st().estado === "ok" && Date.now() - st().lidoEm < FRESCO_MS) return Promise.resolve();
  if (st().estado === "nada" || st().estado === "erro") set({ estado: "carregando" });
  const p = (async () => {
    try {
      const nova = await filaApi.fila(companyId);
      if (st().companyId !== companyId) return;
      // Servidor sem a fila (corpo que não é uma fila): igual ao 404, a aba não aparece.
      if (!nova || !Array.isArray((nova as any).itens)) { set({ estado: "inexistente", fila: null, erro: null }); return; }
      if (st().ocupados > 0) return; // um toque está sendo confirmado: a próxima leitura traz o resultado
      const ant = st().fila;
      const igual = !!ant && JSON.stringify(ant) === JSON.stringify(nova);
      set({ estado: "ok", erro: null, lidoEm: Date.now(), ...(igual ? {} : { fila: normalizar(nova) }) });
    } catch (e: any) {
      if (st().companyId !== companyId) return;
      const status = typeof e?.status === "number" ? e.status : null;
      if (status === 404) { set({ estado: "inexistente", fila: null, erro: null }); return; }
      // Leitura de fundo que falhou com a fila já na tela: fica o que há (sem piscar erro a cada 60 s).
      if (st().estado === "ok" && st().fila) return;
      set({ estado: "erro", erro: { status, code: codigoDoErro(e), mensagem: fraseDoErro(e, "Não consegui carregar a fila agora.") } });
    } finally {
      if (emVoo && emVoo.companyId === companyId) emVoo = null;
    }
  })();
  emVoo = { companyId, p };
  return p;
}

function normalizar(f: Fila): Fila {
  return { ...f, itens: Array.isArray(f?.itens) ? f.itens : [] };
}

/** Liga a fila da loja: lê agora, no foco da janela e a cada 60 s. Devolve o que a tela precisa. */
export function useWaFila(companyId: string | null | undefined, enabled = true) {
  const ativo = !!companyId && enabled;
  useEffect(() => {
    if (!ativo) return;
    const id = companyId as string;
    lerFila(id);
    const timer = setInterval(() => { lerFila(id, true); }, RELER_MS);
    const noFoco = () => { lerFila(id); };
    const noVisivel = () => { if (typeof document === "undefined" || document.visibilityState !== "hidden") lerFila(id); };
    if (typeof window !== "undefined") window.addEventListener("focus", noFoco);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", noVisivel);
    return () => {
      clearInterval(timer);
      if (typeof window !== "undefined") window.removeEventListener("focus", noFoco);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", noVisivel);
    };
  }, [ativo, companyId]);
  const doisIguais = useWaFilaStore((s) => s.companyId === (ativo ? companyId : null));
  const estado = useWaFilaStore((s) => s.estado);
  const fila = useWaFilaStore((s) => s.fila);
  const erro = useWaFilaStore((s) => s.erro);
  if (!ativo || !doisIguais) return { estado: "nada" as EstadoFila, fila: null as Fila | null, erro: null as ErroFila | null };
  return { estado, fila, erro };
}

/** A aba aparece com a fila lida (ou com erro que não seja 404). Antes da primeira resposta e no 404, não. */
export function abaDaFilaExiste(estado: EstadoFila): boolean {
  return estado === "ok" || estado === "erro";
}

// ── mudanças na hora (a vez avança) e a volta se o servidor recusar ──
export function itemDe(id: string): FilaItem | undefined {
  return st().fila?.itens.find((i) => i.id === id);
}

function trocarItem(item: FilaItem): void {
  const f = st().fila;
  if (!f) return;
  const existe = f.itens.some((i) => i.id === item.id);
  set({ fila: { ...f, itens: existe ? f.itens.map((i) => (i.id === item.id ? item : i)) : [...f.itens, item] } });
}

export function aplicarItem(item: FilaItem): void { trocarItem(item); }

export function comecarMudanca(): void { set({ ocupados: st().ocupados + 1 }); }
export function terminarMudanca(): void { set({ ocupados: Math.max(0, st().ocupados - 1) }); }

/** O item vira "tocada" agora. Devolve o item de antes, para a volta. */
export function marcarTocadaAgora(id: string): FilaItem | null {
  const it = itemDe(id);
  if (!it) return null;
  trocarItem({ ...it, estado: "tocada", tocada_em: new Date().toISOString() });
  return it;
}

export function marcarEnviadaAgora(id: string): FilaItem | null {
  const it = itemDe(id);
  if (!it) return null;
  const agora = new Date().toISOString();
  trocarItem({ ...it, estado: "enviada", enviada_em: agora, enviada_por: "manual", tocada_em: it.tocada_em || agora });
  return it;
}

export function restaurarItem(antes: FilaItem | null): void { if (antes) trocarItem(antes); }

export function avisar(a: AvisoFila | null): void { set({ aviso: a }); }

/** Depois de salvar os textos ou pôr alguém na fila: relê já. */
export function reler(): Promise<void> {
  const id = st().companyId;
  return id ? lerFila(id, true) : Promise.resolve();
}

/** Só para os testes: volta ao zero. */
export function zerarFila(): void { emVoo = null; set({ ...VAZIO }); }
