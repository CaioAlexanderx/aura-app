import { useEffect } from "react";
import { create } from "zustand";
import { codigoDoErro, fraseDoErro } from "@/services/filaApi";
import { respostasAuraApi, type ChaveResposta, type OpcaoResposta, type RespostasAura } from "@/services/respostasAuraApi";

// ============================================================
// Respostas da Aura (contrato E4) — o retrato das quatro opções, por loja
//
// Mora aqui, fora do componente: a tela monta duas vezes (PageTransition) e a aba só pode aparecer quando o
// servidor respondeu. O interruptor muda NA HORA (otimista); o servidor confirma e, se recusar, a opção volta
// e a frase dele aparece. Sem piscar: só a primeira leitura mostra "carregando"; as outras só trocam o retrato
// se algo mudou, e nenhuma troca acontece enquanto um interruptor está sendo confirmado.
// 404 ou corpo sem `opcoes` = servidor sem as respostas: a aba não aparece.
// ============================================================

export type EstadoRespostas = "nada" | "carregando" | "ok" | "inexistente" | "erro";
export interface ErroRespostas { status: number | null; code: string | null; mensagem: string }
export interface AvisoResposta { chave: ChaveResposta; texto: string }

interface S {
  companyId: string | null;
  estado: EstadoRespostas;
  dados: RespostasAura | null;
  erro: ErroRespostas | null;
  aviso: AvisoResposta | null;
  /** Interruptores sendo confirmados pelo servidor. */
  ocupadas: Partial<Record<ChaveResposta, boolean>>;
  lidoEm: number;
}

const VAZIO: S = { companyId: null, estado: "nada", dados: null, erro: null, aviso: null, ocupadas: {}, lidoEm: 0 };
export const useWaRespostasAuraStore = create<S>(() => ({ ...VAZIO }));
const st = () => useWaRespostasAuraStore.getState();
const set = (p: Partial<S>) => useWaRespostasAuraStore.setState(p);

/** Duas montagens seguidas (PageTransition) não leem duas vezes. */
const FRESCO_MS = 3000;
let emVoo: { companyId: string; p: Promise<void> } | null = null;

export function usarLojaRespostas(companyId: string): void {
  if (st().companyId === companyId) return;
  emVoo = null;
  set({ ...VAZIO, companyId });
}

const temOpcoes = (d: any): d is RespostasAura => !!d && typeof d === "object" && !!d.opcoes && typeof d.opcoes === "object" && !Array.isArray(d.opcoes);
const nenhumaOcupada = () => !Object.values(st().ocupadas).some(Boolean);

export function lerRespostas(companyId: string, forcar = false): Promise<void> {
  usarLojaRespostas(companyId);
  if (emVoo && emVoo.companyId === companyId) return emVoo.p;
  if (!forcar && st().estado === "ok" && Date.now() - st().lidoEm < FRESCO_MS) return Promise.resolve();
  if (st().estado === "nada" || st().estado === "erro") set({ estado: "carregando" });
  const p = (async () => {
    try {
      const nova = await respostasAuraApi.ler(companyId);
      if (st().companyId !== companyId) return;
      if (!temOpcoes(nova)) { set({ estado: "inexistente", dados: null, erro: null }); return; }
      if (!nenhumaOcupada()) return; // um interruptor está sendo confirmado: a próxima leitura traz o resultado
      const igual = !!st().dados && JSON.stringify(st().dados) === JSON.stringify(nova);
      set({ estado: "ok", erro: null, lidoEm: Date.now(), ...(igual ? {} : { dados: nova }) });
    } catch (e: any) {
      if (st().companyId !== companyId) return;
      const status = typeof e?.status === "number" ? e.status : null;
      if (status === 404) { set({ estado: "inexistente", dados: null, erro: null }); return; }
      // Leitura de fundo que falhou com as opções já na tela: fica o que há.
      if (st().estado === "ok" && st().dados) return;
      set({ estado: "erro", erro: { status, code: codigoDoErro(e), mensagem: fraseDoErro(e, "Não consegui carregar as respostas da Aura agora.") } });
    } finally {
      if (emVoo && emVoo.companyId === companyId) emVoo = null;
    }
  })();
  emVoo = { companyId, p };
  return p;
}

/** Liga a loja: lê agora e ao voltar o foco da janela (o texto do horário vem do Canal digital e pode mudar lá). */
export function useWaRespostasAura(companyId: string | null | undefined, enabled = true) {
  const ativo = !!companyId && enabled;
  useEffect(() => {
    if (!ativo) return;
    const id = companyId as string;
    lerRespostas(id);
    const noFoco = () => { lerRespostas(id); };
    const noVisivel = () => { if (typeof document === "undefined" || document.visibilityState !== "hidden") lerRespostas(id); };
    if (typeof window !== "undefined") window.addEventListener("focus", noFoco);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", noVisivel);
    return () => {
      if (typeof window !== "undefined") window.removeEventListener("focus", noFoco);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", noVisivel);
    };
  }, [ativo, companyId]);
  const mesmaLoja = useWaRespostasAuraStore((s) => s.companyId === (ativo ? companyId : null));
  const estado = useWaRespostasAuraStore((s) => s.estado);
  const dados = useWaRespostasAuraStore((s) => s.dados);
  const erro = useWaRespostasAuraStore((s) => s.erro);
  if (!ativo || !mesmaLoja) return { estado: "nada" as EstadoRespostas, dados: null as RespostasAura | null, erro: null as ErroRespostas | null };
  return { estado, dados, erro };
}

/**
 * E10: a aba só aparece com as opções lidas (a trava do servidor liga). Carregando, 404 e qualquer erro: escondida,
 * sem piscar um cartão que some depois.
 */
export function abaDasRespostasExiste(estado: EstadoRespostas): boolean {
  return estado === "ok";
}

function trocarOpcao(chave: ChaveResposta, op: OpcaoResposta): void {
  const d = st().dados;
  if (!d) return;
  set({ dados: { ...d, opcoes: { ...d.opcoes, [chave]: op } } });
}

/**
 * Liga ou desliga uma opção. Muda na hora; o servidor confirma. Se recusar, a opção volta e a frase dele fica em
 * `aviso`. Opção indisponível não liga (nem chama o servidor). Devolve true se ficou como a lojista pediu.
 */
export async function mudarOpcao(companyId: string, chave: ChaveResposta, ligada: boolean): Promise<boolean> {
  const antes = st().dados?.opcoes?.[chave];
  if (!antes || st().companyId !== companyId || st().ocupadas[chave]) return false;
  if (ligada && !antes.disponivel) return false;
  if (antes.ligada === ligada) return true;
  set({ aviso: null, ocupadas: { ...st().ocupadas, [chave]: true } });
  trocarOpcao(chave, { ...antes, ligada });
  try {
    const nova = await respostasAuraApi.salvar(companyId, { [chave]: ligada });
    if (st().companyId !== companyId) return false;
    // O servidor devolve o mesmo retrato do GET; sem ele, vale o que a lojista pediu.
    if (temOpcoes(nova) && nova.opcoes[chave]) set({ dados: nova, lidoEm: Date.now() });
    return true;
  } catch (e: any) {
    if (st().companyId === companyId) {
      trocarOpcao(chave, antes);
      set({ aviso: { chave, texto: fraseDoErro(e, "Não consegui mudar agora. Tente de novo.") } });
    }
    return false;
  } finally {
    if (st().companyId === companyId) set({ ocupadas: { ...st().ocupadas, [chave]: false } });
  }
}

export function dispensarAviso(): void { set({ aviso: null }); }

/** Só para os testes: volta ao zero. */
export function zerarRespostasAura(): void { emVoo = null; set({ ...VAZIO }); }
