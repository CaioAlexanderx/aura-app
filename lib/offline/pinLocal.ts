// ============================================================
// AURA. — PIN do operador do Caixa no computador (card ap-33, 14/12/2026)
//
// Plano Apps Aura. No app para PC a loja já está logada; quem opera o Caixa
// troca tocando no nome e digitando um PIN de 4 dígitos, inclusive sem
// internet. Contrato: Aura-backend/docs/CONTRACT_SYNC_OFFLINE.md, seção 4,
// "PIN do operador" (Aura-backend, migration 505).
//
// COMO CONFERE
//   O vendedor desce com `pin` = { v, algoritmo, iteracoes, sal, verificador }.
//   verificador = HMAC-SHA256(chave = PBKDF2-SHA256(pin, sal, iteracoes),
//                             "aura-pin-v1|<device_id>|<employee_id>").
//   Aqui: PBKDF2 do PIN digitado + o HMAC com o device_id DESTE computador, e
//   compara. Tudo pelo WebCrypto (o navegador do Electron e o Node têm).
//
// O QUE O PIN É (e o que não é)
//   Um interruptor de operador no balcão, não uma fechadura: quem tem o banco
//   local acha um PIN de 4 dígitos em minutos. Por isso a trava daqui (5
//   erros seguidos → 30 s) é só para o balcão, e o PIN nunca vale como login.
//
// OPERADOR ATUAL
//   Guardado no banco local (meta `operador.*`), por computador: sobrevive a
//   fechar o app. O Caixa usa como a vendedora de cada venda nova.
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';

export interface PinDescido {
  v: number;
  algoritmo: string;
  iteracoes: number;
  sal: string;
  verificador: string;
}

export interface OperadorLocal {
  id: string;
  nome: string;
  /** Pode entrar por PIN (a vendedora tem PIN que desceu para este computador). */
  temPin: boolean;
  pin: PinDescido | null;
}

export const META_OPERADOR_ID = 'operador.employee_id';
export const META_OPERADOR_NOME = 'operador.nome';
export const META_OPERADOR_DESDE = 'operador.desde';

/** 5 erros seguidos travam a vendedora por 30 s (só para o balcão). */
export const ERROS_ATE_TRAVAR = 5;
export const TRAVA_MS = 30_000;

// ------------------------------------------------------------
// base64url e WebCrypto
// ------------------------------------------------------------

function bytesDeBase64Url(s: string): Uint8Array {
  const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4);
  let bin: string;
  if (typeof atob === 'function') bin = atob(b64);
  else bin = Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Só ASCII aqui (dígitos, "aura-pin-v1|dev_...|<uuid>"): sem depender do TextEncoder. */
function textoEmBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0x7f;
  return out;
}

function subtlePadrao(): SubtleCrypto | null {
  const c: any = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  return c && c.subtle ? (c.subtle as SubtleCrypto) : null;
}

function iguais(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

/**
 * O PIN digitado confere com o que desceu para este computador?
 * Nunca lança: PIN torto, pin sem formato ou sem WebCrypto → false.
 */
export async function conferirPin(
  pin: string,
  pinDescido: PinDescido | null | undefined,
  deviceId: string,
  employeeId: string,
  subtle: SubtleCrypto | null = subtlePadrao(),
): Promise<boolean> {
  try {
    if (!subtle || !pinDescido || !/^[0-9]{4}$/.test(String(pin))) return false;
    if (pinDescido.v !== 1 || pinDescido.algoritmo !== 'pbkdf2-sha256') return false;
    const iter = Number(pinDescido.iteracoes);
    if (!Number.isInteger(iter) || iter < 1 || iter > 10_000_000) return false;
    const base = await subtle.importKey('raw', textoEmBytes(String(pin)) as BufferSource, 'PBKDF2', false, ['deriveBits']);
    const hash = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytesDeBase64Url(pinDescido.sal) as BufferSource, iterations: iter }, base, 256);
    const chave = await subtle.importKey('raw', hash, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const calc = new Uint8Array(await subtle.sign('HMAC', chave, textoEmBytes(`aura-pin-v1|${deviceId}|${employeeId}`) as BufferSource));
    return iguais(calc, bytesDeBase64Url(pinDescido.verificador));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------
// Banco local
// ------------------------------------------------------------

function lerJson(s: string): any {
  try { return JSON.parse(s); } catch { return {}; }
}

function pinValido(p: any): PinDescido | null {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.sal !== 'string' || typeof p.verificador !== 'string') return null;
  return { v: Number(p.v), algoritmo: String(p.algoritmo || ''), iteracoes: Number(p.iteracoes), sal: p.sal, verificador: p.verificador };
}

/** As vendedoras que desceram, com e sem PIN, em ordem de nome. */
export async function operadoresDoComputador(db: AdaptadorDoBanco): Promise<OperadorLocal[]> {
  const linhas = await db.todos<{ id: string; dados: string }>('SELECT id, dados FROM vendedores');
  return linhas
    .map((l) => {
      const d = lerJson(l.dados);
      const nome = String((d.social_name && String(d.social_name).trim()) || d.name || 'Vendedora');
      const pin = pinValido(d.pin);
      return { id: l.id, nome, temPin: !!pin, pin };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

const gravarMeta = (chave: string, valor: string | null): Comando => ({
  sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  params: [chave, valor],
});

export async function deviceIdDoComputador(db: AdaptadorDoBanco): Promise<string | null> {
  return lerMeta(db, 'device_id');
}

/** Quem está operando o Caixa neste computador (null = ninguém entrou por PIN). */
export async function lerOperadorAtual(db: AdaptadorDoBanco): Promise<{ id: string; nome: string; desde: string | null } | null> {
  const [id, nome, desde] = await Promise.all([lerMeta(db, META_OPERADOR_ID), lerMeta(db, META_OPERADOR_NOME), lerMeta(db, META_OPERADOR_DESDE)]);
  if (!id) return null;
  // A vendedora saiu da loja (ou ficou inativa): ninguém opera.
  const ainda = await db.um<{ id: string }>('SELECT id FROM vendedores WHERE id = ?', [id]);
  if (!ainda) return null;
  return { id, nome: nome || 'Vendedora', desde };
}

export async function definirOperadorAtual(db: AdaptadorDoBanco, op: { id: string; nome: string } | null, agora: Date = new Date()): Promise<void> {
  if (!op) {
    await db.lote([{ sql: 'DELETE FROM meta WHERE chave IN (?, ?, ?)', params: [META_OPERADOR_ID, META_OPERADOR_NOME, META_OPERADOR_DESDE] }]);
    return;
  }
  await db.lote([gravarMeta(META_OPERADOR_ID, op.id), gravarMeta(META_OPERADOR_NOME, op.nome), gravarMeta(META_OPERADOR_DESDE, agora.toISOString())]);
}

// ------------------------------------------------------------
// Entrar por PIN (com a trava do balcão)
// ------------------------------------------------------------

export type ResultadoDoPin =
  | { ok: true; operador: { id: string; nome: string } }
  | { ok: false; motivo: 'PIN_ERRADO'; restam: number }
  | { ok: false; motivo: 'TRAVADO'; liberaEm: number }
  | { ok: false; motivo: 'SEM_PIN' | 'SEM_APARELHO' };

/** Contagem de erros por vendedora, na memória da tela (fechar o app zera; ok, não é barreira). */
export function criarTravaDoPin(relogio: () => number = Date.now) {
  const erros = new Map<string, { n: number; ate: number }>();
  return {
    travadoAte(id: string): number {
      const e = erros.get(id);
      return e && e.ate > relogio() ? e.ate : 0;
    },
    errou(id: string): { restam: number; ate: number } {
      const e = erros.get(id) || { n: 0, ate: 0 };
      e.n += 1;
      if (e.n >= ERROS_ATE_TRAVAR) { e.ate = relogio() + TRAVA_MS; e.n = 0; }
      erros.set(id, e);
      return { restam: e.ate > relogio() ? 0 : ERROS_ATE_TRAVAR - e.n, ate: e.ate };
    },
    acertou(id: string) { erros.delete(id); },
  };
}
export type TravaDoPin = ReturnType<typeof criarTravaDoPin>;

/**
 * Confere o PIN da vendedora e, se bater, grava como operadora deste
 * computador. Tudo local: funciona sem internet.
 * `soConferir`: só confere (com a mesma trava), sem trocar a operadora — é a
 * escolha da vendedora na lista do Caixa, que vale só para a venda.
 */
export async function entrarComPin(
  db: AdaptadorDoBanco,
  operador: OperadorLocal,
  pin: string,
  trava: TravaDoPin,
  opts: { subtle?: SubtleCrypto | null; agora?: Date; soConferir?: boolean } = {},
): Promise<ResultadoDoPin> {
  const liberaEm = trava.travadoAte(operador.id);
  if (liberaEm) return { ok: false, motivo: 'TRAVADO', liberaEm };
  if (!operador.pin) return { ok: false, motivo: 'SEM_PIN' };
  const deviceId = await deviceIdDoComputador(db);
  if (!deviceId) return { ok: false, motivo: 'SEM_APARELHO' };
  const ok = await conferirPin(pin, operador.pin, deviceId, operador.id, opts.subtle === undefined ? subtlePadrao() : opts.subtle);
  if (!ok) {
    const e = trava.errou(operador.id);
    return e.restam === 0 ? { ok: false, motivo: 'TRAVADO', liberaEm: e.ate } : { ok: false, motivo: 'PIN_ERRADO', restam: e.restam };
  }
  trava.acertou(operador.id);
  if (!opts.soConferir) await definirOperadorAtual(db, { id: operador.id, nome: operador.nome }, opts.agora);
  return { ok: true, operador: { id: operador.id, nome: operador.nome } };
}

/** Iniciais para o avatar ("Ana Souza" → "AS", "Bruno" → "BR"). */
export function iniciais(nome: string): string {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}
