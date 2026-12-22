// ============================================================
// AURA. — Cofre fiscal do app para PC (card ap-54b, 22/12/2026)
//
// O certificado A1, a senha e o CSC moram no cofre do sistema, no processo
// principal (desktop/src/cofreFiscal.js). Este passo do motor só faz a ponte
// entre o servidor e o processo principal, sem nunca ver o segredo:
//
//   1. pede ao principal a chave pública do computador (ele cria o par na
//      primeira vez) e a cadastra no servidor se faltar;
//   2. lê o estado no servidor (GET .../cofre-fiscal): `apagar` → manda o
//      principal apagar; `pronto` com `versao` diferente da guardada → busca
//      o material, que vem SELADO para a chave do computador, e entrega o
//      selo ao principal, que abre, confere e guarda;
//   3. computador bloqueado (DEVICE_REVOKED, aqui ou no motor) → apaga tudo,
//      inclusive a chave.
//
// Contrato: Aura-backend docs/CONTRACT_SYNC_OFFLINE.md, seção 9.
// Nunca lança: o cofre não derruba a sincronização.
// ============================================================

export type EstadoDoCofreLocal = {
  disponivel: boolean;
  chaveCriada: boolean;
  temCertificado: boolean;
  validoAte: string | null;
  vencido: boolean;
  cscPresente: boolean;
  versao: string | null;
  companyId: string | null;
  deviceId: string | null;
  ambiente: string | null;
  uf: string | null;
  guardadoEm: string | null;
  problema?: string;
};

type RespostaDaPonte<T> = ({ ok: true } & T) | { ok: false; erro: { codigo: string; mensagem: string } };

/** window.auraDesktop.cofreFiscal (desktop/src/preload.js). */
export interface PonteDoCofre {
  chavePublica(): Promise<RespostaDaPonte<{ chavePublica: string; impressao: string }>>;
  guardar(selo: unknown, esperado: { company_id: string; device_id: string }): Promise<RespostaDaPonte<{ estado: EstadoDoCofreLocal }>>;
  estado(): Promise<RespostaDaPonte<{ estado: EstadoDoCofreLocal }>>;
  apagar(opcoes?: { tambemChave?: boolean }): Promise<RespostaDaPonte<{ estado: EstadoDoCofreLocal }>>;
}

export type EstadoDoCofreNoServidor = {
  device_id: string;
  permitido: boolean;
  chave_registrada: boolean;
  chave_impressao: string | null;
  emite_nfce: boolean;
  certificado: { presente: boolean; not_after: string | null; vencido: boolean };
  csc_presente: boolean;
  pendencias: { code: string; mensagem: string }[];
  pronto: boolean;
  apagar: boolean;
  versao: string | null;
};

export interface ServidorDoCofre {
  estado(deviceId: string): Promise<EstadoDoCofreNoServidor>;
  registrarChave(deviceId: string, chavePublica: string): Promise<unknown>;
  material(deviceId: string): Promise<{ versao: string; selo: unknown }>;
}

export type ResultadoDoCofre =
  | 'sem_ponte'        // casca antiga, sem o cofre
  | 'sem_cofre'        // computador sem cofre do sistema: não guarda
  | 'em_dia'
  | 'atualizado'       // material novo guardado
  | 'apagado'          // o servidor mandou apagar (ou bloqueado)
  | 'aguardando'       // sem permissão/pendência, nada guardado
  | 'chave_divergente' // a chave no servidor não é a deste computador
  | 'erro';

const codigoDe = (e: any): string | null => (e && e.data && typeof e.data.code === 'string' && e.data.code) || null;

/** A ponte do cofre, se a casca tem. */
export function ponteDoCofre(w?: any): PonteDoCofre | null {
  const janela = w !== undefined ? w : typeof window !== 'undefined' ? window : undefined;
  try {
    const p = janela && janela.auraDesktop && janela.auraDesktop.cofreFiscal;
    return p && typeof p.estado === 'function' && typeof p.guardar === 'function' ? (p as PonteDoCofre) : null;
  } catch {
    return null;
  }
}

/** Estado local (para a tela). null fora do app para PC ou em casca antiga. */
export async function estadoDoCofreLocal(ponte: PonteDoCofre | null = ponteDoCofre()): Promise<EstadoDoCofreLocal | null> {
  if (!ponte) return null;
  try {
    const r = await ponte.estado();
    return r && r.ok ? r.estado : null;
  } catch {
    return null;
  }
}

/**
 * Impressão (16 hexa) da chave do cofre DESTE computador, direto do processo
 * principal. Vai junto quando o dono permite a emissão sem internet no próprio
 * computador: o servidor só aprova se a chave cadastrada for esta (409
 * CHAVE_NAO_CONFERE se alguém cadastrou outra por cima). null sem ponte/cofre.
 */
export async function impressaoDaChaveLocal(ponte: PonteDoCofre | null = ponteDoCofre()): Promise<string | null> {
  if (!ponte || typeof ponte.chavePublica !== 'function') return null;
  try {
    const r = await ponte.chavePublica();
    return r && r.ok && typeof r.impressao === 'string' && /^[0-9a-f]{16}$/.test(r.impressao) ? r.impressao : null;
  } catch {
    return null;
  }
}

/** Computador bloqueado: apaga material e chave. Nunca lança. */
export async function apagarCofreDoBloqueado(ponte: PonteDoCofre | null = ponteDoCofre()): Promise<void> {
  if (!ponte) return;
  try { await ponte.apagar({ tambemChave: true }); } catch { /* fica para a próxima */ }
}

/** Um passo do cofre, depois de uma rodada boa do motor. */
export async function sincronizarCofreFiscal(
  ponte: PonteDoCofre | null,
  servidor: ServidorDoCofre,
  companyId: string,
  deviceId: string,
): Promise<ResultadoDoCofre> {
  if (!ponte) return 'sem_ponte';
  try {
    const local = await ponte.estado();
    if (!local.ok) return 'erro';
    if (!local.estado.disponivel) return 'sem_cofre';
    // Material de outra loja ou de outro cadastro deste PC: fora.
    if (local.estado.temCertificado && (local.estado.companyId !== companyId || local.estado.deviceId !== deviceId)) {
      await ponte.apagar();
    }

    const chave = await ponte.chavePublica();
    if (!chave.ok) return chave.erro.codigo === 'COFRE_INDISPONIVEL' ? 'sem_cofre' : 'erro';

    let st: EstadoDoCofreNoServidor;
    try {
      st = await servidor.estado(deviceId);
    } catch (e) {
      if (codigoDe(e) === 'DEVICE_REVOKED') { await apagarCofreDoBloqueado(ponte); return 'apagado'; }
      return 'erro';
    }

    if (!st.chave_registrada || st.chave_impressao !== chave.impressao) {
      try {
        await servidor.registrarChave(deviceId, chave.chavePublica);
        st = await servidor.estado(deviceId);
      } catch (e) {
        if (codigoDe(e) === 'CHAVE_TRAVADA') {
          // O dono aprovou outra chave: este computador não abriria o selo.
          await ponte.apagar();
          return 'chave_divergente';
        }
        if (codigoDe(e) === 'DEVICE_REVOKED') { await apagarCofreDoBloqueado(ponte); return 'apagado'; }
        return 'erro';
      }
    }

    const agora = await ponte.estado();
    const temAlgo = agora.ok && agora.estado.temCertificado;
    if (st.apagar) {
      if (temAlgo) { await ponte.apagar(); return 'apagado'; }
      return 'aguardando';
    }
    if (!st.pronto || !st.versao) return temAlgo ? 'em_dia' : 'aguardando';
    if (temAlgo && agora.ok && agora.estado.versao === st.versao) return 'em_dia';

    let m: { versao: string; selo: unknown };
    try {
      m = await servidor.material(deviceId);
    } catch (e: any) {
      if (codigoDe(e) === 'DEVICE_REVOKED') { await apagarCofreDoBloqueado(ponte); return 'apagado'; }
      if (e && e.data && e.data.apagar === true) { await ponte.apagar(); return 'apagado'; }
      return 'erro';
    }
    const g = await ponte.guardar(m.selo, { company_id: companyId, device_id: deviceId });
    return g.ok ? 'atualizado' : 'erro';
  } catch {
    return 'erro';
  }
}

type Pedir = <T>(path: string, opts?: { method?: string; body?: unknown; headers?: Record<string, string>; retry?: number; timeout?: number }) => Promise<T>;

export function criarServidorDoCofre(pedir: Pedir, companyId: string): ServidorDoCofre {
  const base = (deviceId: string) => '/companies/' + encodeURIComponent(companyId) + '/sync/devices/' + encodeURIComponent(deviceId) + '/cofre-fiscal';
  const headers = (deviceId: string) => ({ 'X-Aura-Device': deviceId });
  return {
    estado: (deviceId) => pedir<EstadoDoCofreNoServidor>(base(deviceId), { headers: headers(deviceId), retry: 1, timeout: 20000 }),
    registrarChave: (deviceId, chavePublica) =>
      pedir(base(deviceId) + '/chave', { method: 'PUT', body: { chave_publica: chavePublica }, headers: headers(deviceId), retry: 0, timeout: 20000 }),
    material: (deviceId) =>
      pedir<{ versao: string; selo: unknown }>(base(deviceId) + '/material', { method: 'POST', body: {}, headers: headers(deviceId), retry: 0, timeout: 30000 }),
  };
}
