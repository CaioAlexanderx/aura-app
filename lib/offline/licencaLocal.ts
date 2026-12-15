// ============================================================
// AURA. — Licença offline no computador (card ap-33, 14/12/2026)
//
// Plano Apps Aura. O servidor assina a licença do aparelho (ap-07): vale 7
// dias e avisa a partir do 3º dia sem renovar (D4). O motor guarda a licença
// e a validade no banco local (meta `licenca` e `licenca_expira_em`); a venda
// pela fila (ap-30) recusa quando a validade passou.
//
// O QUE ESTE ARQUIVO CONSERTA
//   A licença renovada chega no pull (ap-09) e no push (ap-12a) só como texto
//   assinado: até aqui o app guardava o texto e NÃO a validade nova, então a
//   validade ficava a do cadastro e o computador parava de vender offline 7
//   dias depois de cadastrado, mesmo renovando todo dia. Agora quem grava a
//   licença grava junto a validade, lida do próprio payload.
//
// A assinatura (Ed25519) não é conferida aqui: a licença chega pelo HTTPS do
// próprio servidor, e conferir no navegador do Electron fica para quando o
// WebCrypto dele tiver Ed25519 estável. Ela só AUMENTA o prazo que o próprio
// servidor deu; quem mexe no banco local (cifrado) já manda no computador.
//
// Sem react-native: roda no Caixa, no motor e nos testes (node:sqlite).
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';

export const META_LICENCA_TEXTO = 'licenca';
export const META_LICENCA_EXPIRA = 'licenca_expira_em';

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
/** D4: a licença vale 7 dias e avisa a partir do 3º sem renovar (nos 4 últimos). */
export const DIAS_DA_LICENCA = 7;
export const AVISO_A_PARTIR_DO_DIA = 3;
const FUSO_SP = -3 * HORA;

function deBase64Url(s: string): string | null {
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
    let binario: string;
    if (typeof atob === 'function') binario = atob(b64);
    else if (typeof Buffer !== 'undefined') binario = Buffer.from(b64, 'base64').toString('binary');
    else return null;
    // UTF-8 → texto (o payload é JSON).
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    return decodeURIComponent(Array.from(bytes, (b) => '%' + b.toString(16).padStart(2, '0')).join(''));
  } catch {
    return null;
  }
}

/** `expira_em` do payload da licença ("<payload>.<assinatura>"), ou null se não der para ler. */
export function expiraDaLicenca(licenca: string | null | undefined): string | null {
  const partes = String(licenca || '').split('.');
  if (partes.length !== 2 || !partes[0]) return null;
  const texto = deBase64Url(partes[0]);
  if (!texto) return null;
  try {
    const p = JSON.parse(texto);
    const e = p && typeof p.expira_em === 'string' ? p.expira_em : null;
    return e && Number.isFinite(Date.parse(e)) ? e : null;
  } catch {
    return null;
  }
}

const gravarMeta = (chave: string, valor: string | null): Comando => ({
  sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  params: [chave, valor],
});

/** Comandos para guardar uma licença nova: o texto e, se der para ler, a validade. */
export function comandosDaLicencaNova(licenca: string): Comando[] {
  const out = [gravarMeta(META_LICENCA_TEXTO, licenca)];
  const expira = expiraDaLicenca(licenca);
  if (expira) out.push(gravarMeta(META_LICENCA_EXPIRA, expira));
  return out;
}

export type TipoDaLicencaLocal = 'ok' | 'aviso' | 'vencida' | 'sem';

export interface SituacaoDaLicencaLocal {
  tipo: TipoDaLicencaLocal;
  expiraEm: string | null;
  /** Dias inteiros desde a última renovação (0 no dia em que renovou). */
  diasSemRenovar: number | null;
  /** Dias (arredondados para cima) até vencer; 0 se venceu. */
  diasRestantes: number | null;
}

/**
 * ok: menos de 3 dias sem renovar; aviso: do 3º dia até vencer; vencida:
 * passou da validade (o Caixa não vende sem internet). sem: o computador
 * ainda não tem licença (nunca falou com o servidor).
 */
export function situacaoDaLicencaLocal(expiraEm: string | null | undefined, agora: number = Date.now()): SituacaoDaLicencaLocal {
  const t = expiraEm ? Date.parse(expiraEm) : NaN;
  if (!Number.isFinite(t)) return { tipo: 'sem', expiraEm: null, diasSemRenovar: null, diasRestantes: null };
  const resta = t - agora;
  const diasSemRenovar = Math.max(0, Math.floor((agora - (t - DIAS_DA_LICENCA * DIA)) / DIA));
  if (resta <= 0) return { tipo: 'vencida', expiraEm: expiraEm!, diasSemRenovar, diasRestantes: 0 };
  const diasRestantes = Math.ceil(resta / DIA);
  const tipo = resta <= (DIAS_DA_LICENCA - AVISO_A_PARTIR_DO_DIA) * DIA ? 'aviso' : 'ok';
  return { tipo, expiraEm: expiraEm!, diasSemRenovar, diasRestantes };
}

/** "dd/mm" no horário de São Paulo. */
export function diaEMesSP(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t + FUSO_SP);
  return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

/** O texto da faixa do Caixa (mockup "Caixa offline", estados da faixa). null = nada a mostrar. */
export function textoDaLicenca(s: SituacaoDaLicencaLocal): { titulo: string; detalhe: string } | null {
  if (s.tipo === 'aviso') {
    const d = s.diasSemRenovar ?? AVISO_A_PARTIR_DO_DIA;
    const r = s.diasRestantes ?? 1;
    return {
      titulo: (d === 1 ? '1 dia' : d + ' dias') + ' sem internet.',
      detalhe: 'Conecte em até ' + (r === 1 ? '1 dia' : r + ' dias') + ' para continuar vendendo sem internet.',
    };
  }
  if (s.tipo === 'vencida') {
    return {
      titulo: 'O modo sem internet venceu em ' + diaEMesSP(s.expiraEm) + '.',
      detalhe: 'Sem internet, o Caixa deste computador não registra vendas. Com internet, tudo segue normal: conecte para renovar.',
    };
  }
  return null;
}

/** A validade guardada no computador (null se ainda não tem). */
export async function lerExpiraDaLicenca(db: AdaptadorDoBanco): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [META_LICENCA_EXPIRA]);
  return r ? r.valor : null;
}
