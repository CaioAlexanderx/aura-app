import { useEffect } from "react";
import { create } from "zustand";
import { codigoDoErro, fraseDoErro } from "@/services/filaApi";
import type { Resultado } from "@/hooks/useCampoQueSalva";
import { LIMITE_TEXTO_PAPEL, papeisApi, type ChavePapel, type Papel, type Papeis } from "@/services/papeisApi";

// ============================================================
// Papéis da loja (contrato E5) — o retrato dos dois interruptores e do cartaz, por loja
//
// Mesmo desenho de stores/waRespostasAura: mora fora do componente (a tela monta duas vezes), o interruptor muda
// NA HORA e o servidor confirma; se recusar, volta e a frase dele aparece. 404 ou corpo sem `cupom`/`carne` = servidor
// sem a rota: a seção não aparece. Nada é lido no consolidado (quem liga o hook decide).
// ============================================================

export type EstadoPapeis = "nada" | "carregando" | "ok" | "inexistente" | "erro";
export interface ErroPapeis { status: number | null; code: string | null; mensagem: string }
export interface AvisoPapel { chave: ChavePapel; texto: string }

/** Quem tem texto da loja no papel (servidor novo). Ausente = servidor antigo: sem editor. */
export const temTextoDoPapel = (p: { texto?: string | null } | null | undefined): boolean => !!p && typeof p.texto === "string";

interface S {
  companyId: string | null;
  estado: EstadoPapeis;
  dados: Papeis | null;
  erro: ErroPapeis | null;
  aviso: AvisoPapel | null;
  ocupadas: Partial<Record<ChavePapel, boolean>>;
  /** O que a lojista está digitando em cada papel (E7). Mora aqui: a releitura e a dupla montagem não o perdem. */
  rascunhos: Partial<Record<ChavePapel, string>>;
  /** A frase do servidor (ou nossa) sobre o texto, por papel. */
  avisosTexto: Partial<Record<ChavePapel, string>>;
  salvandoTexto: Partial<Record<ChavePapel, boolean>>;
  lidoEm: number;
}

const VAZIO: S = { companyId: null, estado: "nada", dados: null, erro: null, aviso: null, ocupadas: {}, rascunhos: {}, avisosTexto: {}, salvandoTexto: {}, lidoEm: 0 };
export const useWaPapeisStore = create<S>(() => ({ ...VAZIO }));
const st = () => useWaPapeisStore.getState();
const set = (p: Partial<S>) => useWaPapeisStore.setState(p);

const FRESCO_MS = 3000;
let emVoo: { companyId: string; p: Promise<void> } | null = null;

export function usarLojaPapeis(companyId: string): void {
  if (st().companyId === companyId) return;
  emVoo = null;
  set({ ...VAZIO, companyId });
}

const objeto = (x: any) => !!x && typeof x === "object" && !Array.isArray(x);
/** E10: com a trava das respostas desligada o servidor manda `cupom:null, carne:null` e fica só o cartaz. */
const temPapeis = (d: any): d is Papeis => objeto(d) && (objeto(d.cupom) || objeto(d.carne) || objeto(d.cartaz));
const nenhumaOcupada = () => !Object.values(st().ocupadas).some(Boolean) && !Object.values(st().salvandoTexto).some(Boolean);

export function lerPapeis(companyId: string, forcar = false): Promise<void> {
  usarLojaPapeis(companyId);
  if (emVoo && emVoo.companyId === companyId) return emVoo.p;
  if (!forcar && st().estado === "ok" && Date.now() - st().lidoEm < FRESCO_MS) return Promise.resolve();
  // Só a primeira leitura mostra "carregando". Em "erro" o estado fica até a resposta: voltar a "carregando" esconderia a
  // seção, a tela voltaria à Conexão e a seção remontaria lendo de novo, sem parar.
  if (st().estado === "nada") set({ estado: "carregando" });
  const p = (async () => {
    try {
      const nova = await papeisApi.ler(companyId);
      if (st().companyId !== companyId) return;
      if (!temPapeis(nova)) { set({ estado: "inexistente", dados: null, erro: null }); return; }
      if (!nenhumaOcupada()) return; // um interruptor está sendo confirmado: a próxima leitura traz o resultado
      const igual = !!st().dados && JSON.stringify(st().dados) === JSON.stringify(nova);
      set({ estado: "ok", erro: null, lidoEm: Date.now(), ...(igual ? {} : { dados: nova }) });
    } catch (e: any) {
      if (st().companyId !== companyId) return;
      const status = typeof e?.status === "number" ? e.status : null;
      if (status === 404) { set({ estado: "inexistente", dados: null, erro: null }); return; }
      if (st().estado === "ok" && st().dados) return; // leitura de fundo que falhou: fica o que há
      set({ estado: "erro", erro: { status, code: codigoDoErro(e), mensagem: fraseDoErro(e, "Não consegui carregar os papéis da loja agora.") } });
    } finally {
      if (emVoo && emVoo.companyId === companyId) emVoo = null;
    }
  })();
  emVoo = { companyId, p };
  return p;
}

/** Liga a loja: lê agora e ao voltar o foco (o número e as respostas mudam em outras telas). */
export function useWaPapeis(companyId: string | null | undefined, enabled = true) {
  const ativo = !!companyId && enabled;
  useEffect(() => {
    if (!ativo) return;
    const id = companyId as string;
    lerPapeis(id);
    const noFoco = () => { lerPapeis(id); };
    const noVisivel = () => { if (typeof document === "undefined" || document.visibilityState !== "hidden") lerPapeis(id); };
    if (typeof window !== "undefined") window.addEventListener("focus", noFoco);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", noVisivel);
    return () => {
      if (typeof window !== "undefined") window.removeEventListener("focus", noFoco);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", noVisivel);
    };
  }, [ativo, companyId]);
  const mesmaLoja = useWaPapeisStore((s) => s.companyId === (ativo ? companyId : null));
  const estado = useWaPapeisStore((s) => s.estado);
  const dados = useWaPapeisStore((s) => s.dados);
  const erro = useWaPapeisStore((s) => s.erro);
  if (!ativo || !mesmaLoja) return { estado: "nada" as EstadoPapeis, dados: null as Papeis | null, erro: null as ErroPapeis | null };
  return { estado, dados, erro };
}

/**
 * A seção só aparece com os papéis lidos. Antes da primeira resposta, no 404 e em qualquer falha da primeira leitura
 * ela não existe. Falha da primeira leitura (rede, 5xx, 409) mostra a seção com "Tentar de novo"; 403 e 404 seguem sem ela.
 */
export function secaoDosPapeisExiste(estado: EstadoPapeis): boolean {
  return estado === "ok";
}

/** A seção aparece: papéis lidos, ou primeira leitura que falhou por motivo passageiro (não 403, não 404). */
export function secaoDosPapeisAparece(estado: EstadoPapeis, erro: ErroPapeis | null | undefined): boolean {
  if (estado === "ok") return true;
  return estado === "erro" && erro?.status !== 403 && erro?.status !== 404;
}

/** Os interruptores do QR no cupom e no carnê existem (servidor com a trava das respostas ligada). Ausente ou null = escondidos. */
export function qrNosPapeisDisponivel(dados: Papeis | null | undefined): boolean {
  return !!dados && (objeto(dados.cupom) || objeto(dados.carne));
}

/** O cartão "Baixar o cartaz" do Pronto: só com os papéis lidos e o cartaz disponível. */
export function cartazDisponivel(dados: Papeis | null | undefined): boolean {
  return !!dados && !!dados.cartaz && dados.cartaz.disponivel === true;
}

function trocar(chave: ChavePapel, papel: Papel): void {
  const d = st().dados;
  if (!d) return;
  set({ dados: { ...d, [chave]: papel } });
}

/** Liga ou desliga um papel. Muda na hora; o servidor confirma; se recusar, volta e a frase dele fica em `aviso`. */
export async function mudarPapel(companyId: string, chave: ChavePapel, ligado: boolean): Promise<boolean> {
  const antes = st().dados?.[chave];
  if (!antes || st().companyId !== companyId || st().ocupadas[chave]) return false;
  if (antes.ligado === ligado) return true;
  set({ aviso: null, ocupadas: { ...st().ocupadas, [chave]: true } });
  trocar(chave, { ...antes, ligado });
  try {
    const nova = await papeisApi.salvar(companyId, { [chave]: ligado });
    if (st().companyId !== companyId) return false;
    // O servidor devolve o mesmo retrato do GET (com `sai` e `motivo` novos); sem ele, vale o que a lojista pediu.
    if (temPapeis(nova)) set({ dados: nova, lidoEm: Date.now() });
    return true;
  } catch (e: any) {
    if (st().companyId === companyId) {
      trocar(chave, antes);
      set({ aviso: { chave, texto: fraseDoErro(e, "Não deu para mudar agora. Tente de novo em instantes.") } });
    }
    return false;
  } finally {
    if (st().companyId === companyId) set({ ocupadas: { ...st().ocupadas, [chave]: false } });
  }
}

const semChave = <T,>(o: Partial<Record<ChavePapel, T>>, chave: ChavePapel) => { const { [chave]: _x, ...resto } = o; return resto as Partial<Record<ChavePapel, T>>; };
const juntaEspacos = (s: string) => s.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();

/** O que a lojista digita: vai para o rascunho (sem quebra de linha) e a frase de erro anterior some. */
export function digitarTextoPapel(chave: ChavePapel, valor: string): void {
  set({ rascunhos: { ...st().rascunhos, [chave]: valor.replace(/[\r\n]+/g, " ") }, avisosTexto: semChave(st().avisosTexto, chave) });
}

/** Esc: larga o rascunho e volta ao texto salvo. */
export function desfazerTextoPapel(chave: ChavePapel): void {
  set({ rascunhos: semChave(st().rascunhos, chave), avisosTexto: semChave(st().avisosTexto, chave) });
}

const filaTexto: Partial<Record<ChavePapel, Promise<unknown>>> = {};
/** O erro do último save de texto de cada papel (para o campo que salva sozinho saber se foi rede ou recusa). */
const ultimoErroDoTexto: Partial<Record<ChavePapel, any>> = {};

/**
 * Grava o texto do papel (`null` restaura o padrão). Muda na hora; se o servidor recusar, volta o texto salvo, o rascunho
 * FICA no campo e a frase do servidor aparece naquele campo. Duas gravações do mesmo papel andam em fila (blur e "Salvar").
 */
export function mudarTextoPapel(companyId: string, chave: ChavePapel, texto: string | null): Promise<boolean> {
  const vez = (filaTexto[chave] || Promise.resolve()).then(() => gravarTexto(companyId, chave, texto), () => gravarTexto(companyId, chave, texto));
  filaTexto[chave] = vez;
  return vez;
}

async function gravarTexto(companyId: string, chave: ChavePapel, pedido: string | null): Promise<boolean> {
  delete ultimoErroDoTexto[chave];
  const antes = st().dados?.[chave];
  if (!antes || st().companyId !== companyId || !temTextoDoPapel(antes)) return false;
  const limpo = pedido === null ? null : juntaEspacos(pedido);
  if (limpo !== null) {
    if (!limpo) { set({ avisosTexto: { ...st().avisosTexto, [chave]: "Escreva o texto ou restaure o padrão." } }); return false; }
    if (Array.from(limpo).length > LIMITE_TEXTO_PAPEL) { set({ avisosTexto: { ...st().avisosTexto, [chave]: `O texto pode ter até ${LIMITE_TEXTO_PAPEL} letras.` } }); return false; }
  }
  const alvo = limpo === null ? (antes.texto_padrao ?? antes.texto) : limpo;
  const largaRascunho = () => (st().rascunhos[chave] === pedido || pedido === null ? semChave(st().rascunhos, chave) : st().rascunhos);
  if (alvo === antes.texto && (limpo === null ? antes.personalizado !== true : true)) { set({ rascunhos: largaRascunho(), avisosTexto: semChave(st().avisosTexto, chave) }); return true; }
  set({ avisosTexto: semChave(st().avisosTexto, chave), salvandoTexto: { ...st().salvandoTexto, [chave]: true } });
  trocar(chave, { ...antes, texto: alvo, personalizado: limpo !== null && alvo !== antes.texto_padrao });
  try {
    const nova = await papeisApi.salvar(companyId, { [chave === "cupom" ? "texto_cupom" : "texto_carne"]: limpo });
    if (st().companyId !== companyId) return false;
    if (temPapeis(nova)) set({ dados: nova, lidoEm: Date.now() });
    set({ rascunhos: largaRascunho() });
    return true;
  } catch (e: any) {
    ultimoErroDoTexto[chave] = e;
    if (st().companyId === companyId) {
      trocar(chave, antes);
      set({ avisosTexto: { ...st().avisosTexto, [chave]: fraseDoErro(e, "Não deu para salvar o texto agora. Tente de novo em instantes.") } });
    }
    return false;
  } finally {
    if (st().companyId === companyId) set({ salvandoTexto: { ...st().salvandoTexto, [chave]: false } });
  }
}

/**
 * O mesmo save do texto, para o campo que salva sozinho (hooks/useCampoQueSalva): 4xx é recusa (a frase do servidor,
 * sem repetir); rede e 5xx voltam como "tentar de novo".
 */
export async function salvarTextoDoPapel(companyId: string, chave: ChavePapel, texto: string | null): Promise<Resultado> {
  const ok = await mudarTextoPapel(companyId, chave, texto);
  if (ok) return { ok: true };
  const e = ultimoErroDoTexto[chave];
  const mensagem = fraseDoErro(e, "Não deu para salvar o texto agora. Tente de novo em instantes.");
  const status = e && typeof e.status === "number" ? e.status : 0;
  if (status >= 400 && status < 500) return { ok: false, tipo: "servidor", mensagem };
  return { ok: false, tipo: "rede", mensagem };
}

export function dispensarAvisoPapel(): void { set({ aviso: null }); }

/** Só para os testes: volta ao zero. */
export function zerarPapeis(): void { emVoo = null; set({ ...VAZIO }); }
