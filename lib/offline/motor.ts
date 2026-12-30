// ============================================================
// AURA. — Motor da sincronização do app para PC (card ap-29b, 14/12/2026)
//
// Plano Apps Aura. Roda sozinho no app para PC, com a loja logada:
//   1. cadastra o computador na loja uma vez (POST /sync/devices, ap-07) e
//      guarda o device_id e a licença no banco local;
//   2. sobe a fila (ap-18) e
//   3. baixa as novidades (ap-19; a carga inteira na primeira vez).
// ap-15: o push e o pull levam a fila do aparelho (`fila`, `fila_desde`) para
// o painel de saúde da tela Aparelhos; a versão vai no X-Aura-App de sempre.
// A cada 30 s com tudo certo; depois de falha, espera cada vez mais (5 s,
// 10 s, 20 s... teto de 5 min); volta na hora quando a rede volta.
//
// REGRAS
//   - Um banco local é de UMA loja. Se a loja logada não é a do banco, o
//     motor não mexe em nada (status "outra_loja"); trocar de loja no PC é
//     do ap-33.
//   - Sincronização desligada no servidor (423, ap-14) ou app velho (426):
//     espera o teto e tenta de novo; a fila fica.
//   - Computador bloqueado pelo dono (403 DEVICE_REVOKED): para.
// ap-54b: depois de uma rodada boa, o passo do cofre fiscal (certificado A1,
// senha e CSC no cofre do sistema, lib/offline/cofreFiscal.ts), no máximo a
// cada 10 min. Bloqueado: o cofre é apagado (material e chave).
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';
import { descidaPronta, sincronizarDescida, ServidorDaDescida, criarServidorDaDescida, ResultadoDaDescida, META_LICENCA, ContagemDaFila } from './descida';
import { META_LICENCA_EXPIRA } from './licencaLocal';
import { sincronizarCofreFiscal, apagarCofreDoBloqueado, criarServidorDoCofre, ponteDoCofre, PonteDoCofre, ServidorDoCofre, ResultadoDoCofre } from './cofreFiscal';
import { enviarFila, ServidorDaFila, criarServidorDaFila, EnvioParado, esperaDepoisDeFalhas, resumoDaFila, ResumoDaFila, ResultadoDoEnvio, contagemParaOServidor } from './fila';

export const META_DEVICE_ID = 'device_id';
export const META_EMPRESA = 'company_id';
// ap-33: mora em licencaLocal.ts (a descida e a fila também gravam a validade).
export { META_LICENCA_EXPIRA };
export const META_CHAVE_SERVIDOR = 'chave_publica_servidor';

export const INTERVALO_MS = 30_000;
export const TETO_MS = 5 * 60_000;
/** ap-54b: o cofre fiscal confere o servidor no máximo a cada 10 min. */
export const INTERVALO_DO_COFRE_MS = 10 * 60_000;

export type EstadoDoMotor =
  | 'pronto'        // rodada terminou bem
  | 'sem_conexao'   // servidor não respondeu; tenta de novo
  | 'desligada'     // 423 SYNC_DISABLED / 426: espera o teto
  | 'sem_plano'     // 403 PLAN_WITHOUT_CAIXA no cadastro
  | 'bloqueado'     // 403 DEVICE_REVOKED: para
  | 'outra_loja'    // banco local é de outra loja
  | 'erro';

export interface ResultadoDaRodada {
  estado: EstadoDoMotor;
  deviceId: string | null;
  envio?: ResultadoDoEnvio;
  descida?: ResultadoDaDescida;
  fila: ResumoDaFila;
  copiaPronta: boolean;
  /** ap-54b: o passo do cofre fiscal (ausente quando não rodou). */
  cofre?: ResultadoDoCofre;
  erro?: unknown;
}

export interface Cadastro {
  device_id: string;
  licenca?: string | null;
  licenca_expira_em?: string | null;
  chave_publica_servidor?: string | null;
}

/** O que o motor precisa do servidor. criarServidorDoMotor monta com o request() do app. */
export interface ServidorDoMotor {
  cadastrar(dados: { nome: string; plataforma: string; app_version: string | null; public_key_cliente: null }): Promise<Cadastro>;
  /** `contagem` (ap-15): a fila depois da subida, para o painel de saúde do servidor. */
  descida(deviceId: string, contagem?: ContagemDaFila | null): ServidorDaDescida;
  fila(): ServidorDaFila;
  /** ap-54b: cofre fiscal. Ausente (testes antigos, navegador): o passo não roda. */
  cofre?: { servidor: ServidorDoCofre; ponte: PonteDoCofre | null };
}

// ap-54b: última vez que o passo do cofre rodou, por loja+computador.
let ultimoCofre: { chave: string; em: number } | null = null;
export function _zerarCofreDoMotor() { ultimoCofre = null; }

async function passoDoCofre(servidor: ServidorDoMotor, companyId: string, deviceId: string, agora: () => Date): Promise<ResultadoDoCofre | undefined> {
  if (!servidor.cofre) return undefined;
  const chave = companyId + '|' + deviceId;
  const t = agora().getTime();
  if (ultimoCofre && ultimoCofre.chave === chave && t - ultimoCofre.em < INTERVALO_DO_COFRE_MS) return undefined;
  const r = await sincronizarCofreFiscal(servidor.cofre.ponte, servidor.cofre.servidor, companyId, deviceId);
  // Erro tenta de novo na próxima rodada; o resto espera o intervalo.
  ultimoCofre = r === 'erro' ? null : { chave, em: t };
  return r;
}

async function cofreDoBloqueado(servidor: ServidorDoMotor): Promise<void> {
  if (servidor.cofre) await apagarCofreDoBloqueado(servidor.cofre.ponte);
}

const gravarMeta = (chave: string, valor: string | null) => ({
  sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  params: [chave, valor],
});

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

/** windows / mac / linux, a partir do process.platform que a casca do PC conta. */
export function plataformaDoPc(p: unknown): string {
  const s = String(p || '').toLowerCase();
  if (s.startsWith('win')) return 'windows';
  if (s === 'darwin' || s.startsWith('mac')) return 'mac';
  return 'linux';
}

const codigoDe = (e: any): string | null => (e && e.data && typeof e.data.code === 'string' && e.data.code) || null;
const semServidor = (e: any) => !e || e.isNetworkError || !(Number(e.status) > 0) || Number(e.status) >= 500;

/**
 * O device_id deste PC nesta loja. Cadastra na primeira vez. null +
 * estado quando não dá (outra loja, sem plano, sem conexão...).
 */
export async function garantirAparelho(
  db: AdaptadorDoBanco,
  servidor: ServidorDoMotor,
  companyId: string,
  info: { nome: string; plataforma: string; appVersion: string | null },
): Promise<{ deviceId: string | null; estado?: EstadoDoMotor; erro?: unknown }> {
  const empresa = await lerMeta(db, META_EMPRESA);
  if (empresa && empresa !== companyId) return { deviceId: null, estado: 'outra_loja' };
  const ja = await lerMeta(db, META_DEVICE_ID);
  if (ja && empresa === companyId) return { deviceId: ja };
  try {
    const r = await servidor.cadastrar({ nome: info.nome, plataforma: info.plataforma, app_version: info.appVersion, public_key_cliente: null });
    if (!r || typeof r.device_id !== 'string' || !r.device_id) throw new Error('Cadastro do aparelho sem device_id.');
    await db.lote([
      gravarMeta(META_EMPRESA, companyId),
      gravarMeta(META_DEVICE_ID, r.device_id),
      gravarMeta(META_LICENCA, r.licenca ?? null),
      gravarMeta(META_LICENCA_EXPIRA, r.licenca_expira_em ?? null),
      gravarMeta(META_CHAVE_SERVIDOR, r.chave_publica_servidor ?? null),
    ]);
    return { deviceId: r.device_id };
  } catch (e) {
    const codigo = codigoDe(e);
    if (codigo === 'PLAN_WITHOUT_CAIXA') return { deviceId: null, estado: 'sem_plano', erro: e };
    if (codigo === 'SYNC_DISABLED' || Number((e as any)?.status) === 423 || Number((e as any)?.status) === 426) return { deviceId: null, estado: 'desligada', erro: e };
    if (semServidor(e)) return { deviceId: null, estado: 'sem_conexao', erro: e };
    return { deviceId: null, estado: 'erro', erro: e };
  }
}

/**
 * ap-32: o que a faixa de conexão do Caixa ouve no meio da rodada (o
 * resultado do fim chega por `aoRodar`).
 */
export interface OuvintesDaRodada {
  /** Começo da rodada, com a fila como está (o total do "3 de 7"). */
  aoComecar?: (fila: ResumoDaFila) => void;
  /** Depois de cada lote que subiu: quantas saíram da fila nesta rodada. */
  aoLote?: (enviadas: number) => void;
}

/** Uma rodada: cadastro (se faltar), sobe a fila, baixa as novidades. */
export async function rodadaDeSync(
  db: AdaptadorDoBanco,
  servidor: ServidorDoMotor,
  companyId: string,
  info: { nome: string; plataforma: string; appVersion: string | null },
  agora: () => Date = () => new Date(),
  ouvintes: OuvintesDaRodada = {},
): Promise<ResultadoDaRodada> {
  const fim = async (estado: EstadoDoMotor, extra: Partial<ResultadoDaRodada> = {}): Promise<ResultadoDaRodada> => ({
    estado, deviceId: null, fila: await resumoDaFila(db), copiaPronta: await descidaPronta(db), ...extra,
  });
  if (ouvintes.aoComecar) {
    try { ouvintes.aoComecar(await resumoDaFila(db)); } catch { /* a tela não derruba a rodada */ }
  }
  const ap = await garantirAparelho(db, servidor, companyId, info);
  if (!ap.deviceId) return fim(ap.estado ?? 'erro', { erro: ap.erro });
  const deviceId = ap.deviceId;

  let envio: ResultadoDoEnvio | undefined;
  try {
    envio = await enviarFila(db, servidor.fila(), deviceId, { agora, aoLote: ouvintes.aoLote });
  } catch (e) {
    const p = e instanceof EnvioParado ? e : null;
    if (p && p.codigo === 'DEVICE_REVOKED') { await cofreDoBloqueado(servidor); return fim('bloqueado', { deviceId, erro: e }); }
    if (p && (p.codigo === 'SYNC_DISABLED' || p.codigo === 'CLIENT_TOO_OLD')) return fim('desligada', { deviceId, erro: e });
    if (p && (p.codigo === 'SEM_CONEXAO' || p.codigo === 'ERRO_DO_SERVIDOR' || p.codigo === 'SESSAO' || p.codigo === 'SYNC_NAO_PRONTO')) return fim('sem_conexao', { deviceId, erro: e });
    return fim('erro', { deviceId, erro: e });
  }

  let descida: ResultadoDaDescida | undefined;
  try {
    // ap-15: a fila que sobrou depois da subida vai junto do pull (painel de saúde).
    descida = await sincronizarDescida(db, servidor.descida(deviceId, await contagemParaOServidor(db)), { agora });
  } catch (e) {
    const codigo = codigoDe(e);
    const status = Number((e as any)?.status) || 0;
    if (codigo === 'DEVICE_REVOKED') { await cofreDoBloqueado(servidor); return fim('bloqueado', { deviceId, envio, erro: e }); }
    if (status === 423 || status === 426) return fim('desligada', { deviceId, envio, erro: e });
    if (semServidor(e)) return fim('sem_conexao', { deviceId, envio, erro: e });
    return fim('erro', { deviceId, envio, erro: e });
  }
  const cofre = await passoDoCofre(servidor, companyId, deviceId, agora);
  return fim('pronto', { deviceId, envio, descida, ...(cofre ? { cofre } : null) });
}

/** Quanto esperar até a próxima rodada. */
export function esperaDoMotor(r: ResultadoDaRodada, falhasSeguidas: number): number | null {
  switch (r.estado) {
    case 'pronto': return INTERVALO_MS;
    case 'desligada':
    case 'sem_plano': return TETO_MS;
    case 'bloqueado':
    case 'outra_loja': return null; // para
    default: return Math.min(TETO_MS, esperaDepoisDeFalhas(falhasSeguidas));
  }
}

export interface Motor {
  /** Roda agora (fim de venda, botão "Sincronizar"). Se já está rodando, devolve a rodada em curso. */
  agora(): Promise<ResultadoDaRodada>;
  parar(): void;
}

/** Liga o motor. `aoRodar` recebe cada resultado (para a faixa de conexão). */
export function iniciarMotor(
  db: AdaptadorDoBanco,
  servidor: ServidorDoMotor,
  companyId: string,
  info: { nome: string; plataforma: string; appVersion: string | null },
  opts: { aoRodar?: (r: ResultadoDaRodada) => void; janela?: any; relogio?: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout } } & OuvintesDaRodada = {},
): Motor {
  // Chamados soltos: o navegador recusa `rel.setTimeout(...)` com o original
  // guardado num objeto ("Illegal invocation"), e a nova tentativa nunca era marcada.
  const rel = opts.relogio ?? {
    setTimeout: ((f: () => void, ms: number) => setTimeout(f, ms)) as typeof setTimeout,
    clearTimeout: ((t: any) => clearTimeout(t)) as typeof clearTimeout,
  };
  let parado = false;
  let timer: any = null;
  let falhas = 0;
  let emCurso: Promise<ResultadoDaRodada> | null = null;

  const agendar = (ms: number | null) => {
    if (timer) rel.clearTimeout(timer);
    timer = null;
    if (parado || ms === null) return;
    timer = rel.setTimeout(() => { void rodar(); }, ms);
  };

  function rodar(): Promise<ResultadoDaRodada> {
    if (emCurso) return emCurso;
    emCurso = rodadaDeSync(db, servidor, companyId, info, undefined, { aoComecar: opts.aoComecar, aoLote: opts.aoLote })
      .catch(async (erro) => ({ estado: 'erro' as const, deviceId: null, erro, fila: await resumoDaFila(db).catch(() => ({ aEnviar: 0, vendasAEnviar: 0, comPendencia: 0, rejeitadas: 0, maisAntiga: null })), copiaPronta: false }))
      .then((r) => {
        falhas = r.estado === 'pronto' ? 0 : falhas + 1;
        if (opts.aoRodar) { try { opts.aoRodar(r); } catch { /* a tela não derruba o motor */ } }
        agendar(esperaDoMotor(r, falhas));
        return r;
      })
      .finally(() => { emCurso = null; });
    return emCurso;
  }

  const janela = opts.janela !== undefined ? opts.janela : typeof window !== 'undefined' ? window : undefined;
  const aoVoltarARede = () => { falhas = 0; void rodar(); };
  if (janela && typeof janela.addEventListener === 'function') janela.addEventListener('online', aoVoltarARede);

  void rodar();
  return {
    agora: rodar,
    parar() {
      parado = true;
      agendar(null);
      if (janela && typeof janela.removeEventListener === 'function') janela.removeEventListener('online', aoVoltarARede);
    },
  };
}

// O motor ligado agora (um por app): o Caixa pede uma rodada logo depois de
// guardar uma venda na fila, sem esperar os 30 s.
let motorAtivo: Motor | null = null;
export function definirMotorAtivo(m: Motor | null) { motorAtivo = m; }
/** Roda o motor agora, se ele está ligado. Nunca lança. */
export function pedirSincronizacao(): void {
  if (!motorAtivo) return;
  try { void motorAtivo.agora().catch(() => undefined); } catch { /* nada */ }
}

/**
 * Roda o motor agora e espera a rodada terminar (ap-13a: a venda online de
 * uma cliente criada aqui precisa do cliente.criar no servidor antes).
 * Sem motor ligado, false. Nunca lança.
 */
export async function sincronizarAgora(): Promise<boolean> {
  if (!motorAtivo) return false;
  try { await motorAtivo.agora(); return true; } catch { return false; }
}

// ------------------------------------------------------------
// Servidor de verdade (services/api)
// ------------------------------------------------------------

type Pedir = <T>(path: string, opts?: { method?: string; body?: unknown; headers?: Record<string, string>; retry?: number; timeout?: number }) => Promise<T>;

export function criarServidorDoMotor(pedir: Pedir, companyId: string): ServidorDoMotor {
  return {
    cadastrar: (dados) =>
      pedir<Cadastro>('/companies/' + encodeURIComponent(companyId) + '/sync/devices', { method: 'POST', body: dados, retry: 0, timeout: 30000 }),
    descida: (deviceId, contagem) => criarServidorDaDescida(pedir as any, companyId, deviceId, contagem),
    fila: () => criarServidorDaFila(pedir as any, companyId),
    // ap-54b: só no app para PC com a casca nova (window.auraDesktop.cofreFiscal).
    ...(ponteDoCofre() ? { cofre: { servidor: criarServidorDoCofre(pedir as any, companyId), ponte: ponteDoCofre() } } : null),
  };
}
