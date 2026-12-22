// ============================================================
// AURA. — Banco local do app instalado: esquema e migrações (card ap-16, 09/12/2026)
//
// Plano Apps Aura, núcleo offline. O app instalado (desktop Electron primeiro,
// celular depois) guarda uma cópia do cadastro e a fila de operações num
// SQLite local. Este arquivo é o desenho desse banco e o jeito de evoluí-lo.
// Contrato com o servidor: Aura-backend/docs/CONTRACT_SYNC_OFFLINE.md.
//
// REGRAS
//   - A versão do banco mora no PRAGMA user_version. Cada migração roda
//     dentro de uma transação e só sobe a versão se tudo deu certo.
//   - "Com cópia": antes de migrar um banco que JÁ tem dado (versão > 0), o
//     app tira uma cópia do arquivo (opts.copiar). Se a migração falhar, a
//     versão fica onde estava e a cópia está lá para o suporte.
//   - Banco mais novo que o app (o lojista voltou para uma versão velha):
//     recusa abrir em vez de mexer. A fila de vendas é sagrada.
//   - Migração nova vai SEMPRE no fim da lista, com a versão seguinte.
//     Nunca editar uma migração já publicada.
//   - Só SQL que o SQLite do desktop (better-sqlite3/SQLCipher) e o do
//     celular (expo-sqlite) aceitam: nada de extensão.
//
// O adaptador de banco (ap-17, adaptador.ts) chega aqui por comoExecutor().
// ============================================================

/** O mínimo que o esquema precisa do banco. adaptador.ts (ap-17) faz a ponte. */
export interface ExecutorDoBanco {
  /** Roda um ou mais comandos sem parâmetro e sem retorno. */
  exec(sql: string): Promise<void> | void;
  /** Primeira linha de uma consulta, ou undefined. */
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined> | T | undefined;
}

export interface Migracao {
  versao: number;
  nome: string;
  sql: string;
}

export const MIGRACOES: Migracao[] = [
  {
    versao: 1,
    nome: 'esquema inicial: cadastro, saldo, fila, caixa e ids locais',
    sql: `
      -- Chave e valor do aparelho: device_id, licenca, cursor da descida,
      -- versao do contrato, empresa.
      CREATE TABLE meta (
        chave TEXT PRIMARY KEY,
        valor TEXT
      );

      -- Cadastro que desce do servidor. "dados" e o JSON inteiro que o
      -- servidor mandou; as colunas ao lado sao as que a busca e o bipe usam.
      CREATE TABLE produtos (
        id            TEXT PRIMARY KEY,
        company_id    TEXT NOT NULL,
        nome          TEXT NOT NULL,
        codigo_barras TEXT,
        sku           TEXT,
        preco         REAL,
        categoria_id  TEXT,
        ativo         INTEGER NOT NULL DEFAULT 1,
        dados         TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
      );
      CREATE INDEX idx_produtos_codigo_barras ON produtos (codigo_barras);
      CREATE INDEX idx_produtos_sku ON produtos (sku);
      CREATE INDEX idx_produtos_nome ON produtos (nome COLLATE NOCASE);

      CREATE TABLE variantes (
        id            TEXT PRIMARY KEY,
        produto_id    TEXT NOT NULL,
        codigo_barras TEXT,
        sku           TEXT,
        ativo         INTEGER NOT NULL DEFAULT 1,
        dados         TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
      );
      CREATE INDEX idx_variantes_produto ON variantes (produto_id);
      CREATE INDEX idx_variantes_codigo_barras ON variantes (codigo_barras);

      CREATE TABLE categorias (
        id            TEXT PRIMARY KEY,
        dados         TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
      );

      -- Cliente que desceu (local = 0) ou que nasceu no aparelho (local = 1,
      -- id = customer_local_id ate o servidor devolver o id dele).
      CREATE TABLE clientes (
        id            TEXT PRIMARY KEY,
        company_id    TEXT,
        nome          TEXT NOT NULL,
        telefone      TEXT,
        cpf           TEXT,
        local         INTEGER NOT NULL DEFAULT 0,
        dados         TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
      );
      CREATE INDEX idx_clientes_telefone ON clientes (telefone);
      CREATE INDEX idx_clientes_cpf ON clientes (cpf);
      CREATE INDEX idx_clientes_nome ON clientes (nome COLLATE NOCASE);

      CREATE TABLE vendedores (
        id            TEXT PRIMARY KEY,
        dados         TEXT NOT NULL,
        atualizado_em TEXT NOT NULL
      );

      -- Saldo que desceu do servidor (valor absoluto). O saldo mostrado e
      -- este mais as operacoes da fila ainda nao confirmadas (secao 4 do
      -- contrato): a fila e reaplicada sobre o valor que desceu.
      CREATE TABLE saldos (
        produto_id    TEXT NOT NULL,
        variante_id   TEXT NOT NULL DEFAULT '',
        stock_qty     REAL NOT NULL,
        atualizado_em TEXT NOT NULL,
        PRIMARY KEY (produto_id, variante_id)
      );

      -- Fila de saida (secao 2 do contrato). device_seq e a ordem de envio;
      -- op_id (UUID v7) e a chave de idempotencia. Nada sai daqui por erro de
      -- rede ou de login: so com resposta do servidor para a operacao.
      CREATE TABLE fila (
        device_seq      INTEGER PRIMARY KEY AUTOINCREMENT,
        op_id           TEXT NOT NULL UNIQUE,
        tipo            TEXT NOT NULL,
        feito_em        TEXT NOT NULL,
        fuso            TEXT NOT NULL,
        sessao_local_id TEXT,
        user_id         TEXT,
        payload         TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'pendente'
                        CHECK (status IN ('pendente', 'adiar', 'aplicada', 'repetida', 'pendencia', 'rejeitada')),
        tentativas      INTEGER NOT NULL DEFAULT 0,
        proxima_em      TEXT,
        server_id       TEXT,
        resposta        TEXT,
        criado_em       TEXT NOT NULL
      );
      CREATE INDEX idx_fila_status ON fila (status, device_seq);

      -- Sessao de caixa aberta no aparelho (caixa.abrir). Fechar e so online (D7).
      CREATE TABLE sessoes_caixa (
        sessao_local_id TEXT PRIMARY KEY,
        operador_id     TEXT,
        valor_inicial   REAL NOT NULL DEFAULT 0,
        aberta_em       TEXT NOT NULL,
        server_id       TEXT
      );

      -- Id local -> id do servidor (cliente juntado, sessao anexada, venda).
      CREATE TABLE mapa_ids (
        local_id   TEXT PRIMARY KEY,
        entidade   TEXT NOT NULL,
        server_id  TEXT NOT NULL,
        juntado    INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    versao: 2,
    nome: 'busca sem acento no produto (ap-21) e indice de SKU da variante',
    sql: `
      -- Nome, SKU, marca e categoria sem acento e minusculos (buscaLocal.ts,
      -- textoDeBusca). A descida (ap-19) preenche; linha antiga fica '' ate
      -- o proximo upsert ou a proxima carga.
      ALTER TABLE produtos ADD COLUMN busca TEXT NOT NULL DEFAULT '';
      CREATE INDEX idx_variantes_sku ON variantes (sku);
    `,
  },
  {
    versao: 3,
    nome: 'indice do sale_id da venda na fila (ap-20)',
    sql: `
      -- registrarVendaLocal confere se o sale_id ja esta na fila antes de
      -- gravar (duplo clique). Sem o indice, cada venda leria o JSON de
      -- todas as operacoes (a fila nunca apaga linha).
      CREATE INDEX idx_fila_sale_id ON fila (json_extract(payload, '$.sale_id')) WHERE tipo = 'venda.criar';
    `,
  },
  {
    versao: 4,
    nome: 'crediario no Caixa offline (ap-30b): reler os clientes com o credito',
    sql: `
      -- A cliente passou a descer com dados.crediario (limite, saldo devedor,
      -- bloqueio). A copia que ja esta no PC nao tem: a descida (descida.ts,
      -- META_RECARREGAR_CLIENTES) rele so os clientes depois do proximo pull,
      -- sem apagar nada. So banco que ja tem a copia (cursor guardado).
      INSERT OR REPLACE INTO meta (chave, valor)
        SELECT 'descida.recarregar_clientes', 'pendente'
         WHERE EXISTS (SELECT 1 FROM meta WHERE chave = 'descida.cursor');
    `,
  },
];

export const VERSAO_ATUAL = MIGRACOES[MIGRACOES.length - 1].versao;

export class EsquemaMaisNovoQueOApp extends Error {
  constructor(public versaoDoBanco: number, public versaoDoApp: number) {
    super(`O banco deste aparelho é da versão ${versaoDoBanco} e o app só conhece até a ${versaoDoApp}. Atualize o app.`);
    this.name = 'EsquemaMaisNovoQueOApp';
  }
}

export class MigracaoFalhou extends Error {
  constructor(public versao: number, public causa: unknown) {
    super(`A migração ${versao} do banco local falhou: ${causa instanceof Error ? causa.message : String(causa)}`);
    this.name = 'MigracaoFalhou';
  }
}

export interface OpcoesDeMigracao {
  /** Tira uma cópia do arquivo do banco. Só é chamada quando há dado e migração pendente. */
  copiar?: (versaoAtual: number) => Promise<void> | void;
  /** Lista de migrações (os testes passam outra). */
  migracoes?: Migracao[];
}

export interface ResultadoDaMigracao {
  de: number;
  para: number;
  copiou: boolean;
}

async function versaoDoBanco(db: ExecutorDoBanco): Promise<number> {
  const r = await db.get<{ user_version: number }>('PRAGMA user_version');
  return Number(r?.user_version ?? 0);
}

/**
 * Leva o banco local até a última versão. Idempotente: banco em dia não muda
 * e não tira cópia.
 */
export async function migrar(db: ExecutorDoBanco, opts: OpcoesDeMigracao = {}): Promise<ResultadoDaMigracao> {
  const lista = [...(opts.migracoes ?? MIGRACOES)].sort((a, b) => a.versao - b.versao);
  lista.forEach((m, i) => {
    if (m.versao !== i + 1) throw new Error(`Migrações do banco local fora de ordem: esperava ${i + 1}, veio ${m.versao}`);
  });
  const ultima = lista.length ? lista[lista.length - 1].versao : 0;
  const de = await versaoDoBanco(db);

  if (de > ultima) throw new EsquemaMaisNovoQueOApp(de, ultima);
  const pendentes = lista.filter((m) => m.versao > de);
  if (!pendentes.length) return { de, para: de, copiou: false };

  let copiou = false;
  if (de > 0 && opts.copiar) {
    await opts.copiar(de);
    copiou = true;
  }

  for (const m of pendentes) {
    await db.exec('BEGIN');
    try {
      await db.exec(m.sql);
      // PRAGMA nao aceita parametro; a versao e numero inteiro validado acima.
      await db.exec(`PRAGMA user_version = ${Math.trunc(m.versao)}`);
      await db.exec('COMMIT');
    } catch (e) {
      try { await db.exec('ROLLBACK'); } catch { /* a transacao pode ja ter caido */ }
      throw new MigracaoFalhou(m.versao, e);
    }
  }
  return { de, para: ultima, copiou };
}
