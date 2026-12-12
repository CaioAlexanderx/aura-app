// ============================================================
// AURA. — app para PC (ap-28): abrir o banco local cifrado.
//
// Criado: 12/12/2026 (ap-28, banco local cifrado)
//
// Decide o que fazer ao abrir o aura-local.db (pasta de dados do app):
//
//   chave ok + banco ok          abre normal
//   primeira vez (nada no disco) cria a chave e o banco
//   sem cofre do sistema         NÃO abre (COFRE_INDISPONIVEL); nada muda
//   chave sumiu ou estragou      o banco não tem como ser lido: vai para o
//   chave não abre este banco    lado (renomeado com data, NUNCA apagado),
//                                nasce um banco novo e o estado avisa
//                                (filaPodeTerSidoPerdida). O servidor é a
//                                fonte da verdade: a sincronização baixa o
//                                cadastro de novo. O que pode ter se perdido
//                                é a fila de saída (vendas ainda não
//                                enviadas), e por isso o aviso: a tela pode
//                                mostrar e o suporte tem o arquivo de lado.
//
// Cifra: SQLCipher 4 (better-sqlite3-multiple-ciphers, cipher=sqlcipher,
// legacy=4), chave crua em hexa no PRAGMA key, ANTES de qualquer outro
// comando. A leitura de sqlite_master logo em seguida confere a chave.
//
// Cópia antes de migrar (opção "copiar" do esquema.ts): VACUUM INTO num
// arquivo novo em backups/, ficam as 3 mais novas. Não é o db.backup() do
// driver porque ele recusa destino cifrado ("incompatible source and
// target") e, se aceitasse destino sem chave, a cópia sairia em claro. O
// VACUUM INTO do SQLite3MultipleCiphers grava a cópia já cifrada com a
// mesma chave, e é uma foto consistente do banco.
//
// Também aqui: remetenteValido(), quem pode falar com o banco pela ponte.
//
// Sem require do Electron nem do driver: tudo injetado (testes em
// __tests__/desktop/bancoCifrado.test.ts).
// ============================================================
"use strict";

const path = require("path");
const nodeFs = require("fs");

const {
  COFRE_INDISPONIVEL,
  CHAVE_ILEGIVEL,
  CHAVE_SEM_COFRE_RECUSADA,
  cofreDisponivel,
  gerarChave,
  chaveEmPragma,
  codificarArquivoDaChave,
  decodificarArquivoDaChave,
} = require("./chaveDoBanco");
const { origemDe } = require("./regrasDaJanela");

const ARQUIVO_DO_BANCO = "aura-local.db";
const ARQUIVO_DA_CHAVE = "banco.chave";
const PASTA_DE_BACKUPS = "backups";
const BACKUPS_GUARDADOS = 3;

// Motivos de recriar o banco (estado.motivo).
const CHAVE_PERDIDA = "CHAVE_PERDIDA";
const BANCO_ILEGIVEL = "BANCO_ILEGIVEL";

// 2026-12-12T13:05:09.123Z → 20261212T130509Z (ordena por nome = por data).
function carimbo(data) {
  return data.toISOString().replace(/\.\d+Z$/, "Z").replace(/[-:]/g, "");
}

function nomeDeLado(arquivo, data) {
  return arquivo + ".ilegivel-" + carimbo(data);
}

function nomeDoBackup(versao, data) {
  return "aura-local-v" + Math.trunc(Number(versao) || 0) + "-" + carimbo(data) + ".db";
}

const RE_BACKUP = /^aura-local-v\d+-(\d{8}T\d{6}Z)\.db$/;

/** Backups além dos `guardar` mais novos (só os nossos; outro arquivo fica). */
function backupsParaApagar(nomes, guardar = BACKUPS_GUARDADOS) {
  const nossos = nomes
    .map((n) => ({ n, m: RE_BACKUP.exec(n) }))
    .filter((x) => x.m)
    .sort((a, b) => (a.m[1] < b.m[1] ? 1 : a.m[1] > b.m[1] ? -1 : a.n < b.n ? 1 : -1));
  return nossos.slice(Math.max(0, guardar)).map((x) => x.n);
}

/** Aspas simples para literal SQL (caminho do VACUUM INTO). */
function literalSql(texto) {
  if (texto.includes("\0")) throw new Error("Caminho inválido.");
  return "'" + texto.replace(/'/g, "''") + "'";
}

/**
 * Só a janela principal do próprio app fala com o banco: o quadro que mandou
 * é o principal (sem pai) e a origem é app://aura (ou o servidor do Expo no
 * desenvolvimento, que vem em `permitidas`). Iframe, janela de recibo ou
 * página de fora: recusado.
 */
function remetenteValido(evento, permitidas) {
  const quadro = evento && evento.senderFrame;
  if (!quadro) return false;
  if (quadro.parent) return false;
  const principal = evento.sender && evento.sender.mainFrame;
  if (principal && principal !== quadro) return false;
  const origem = origemDe(quadro.url);
  return !!origem && Array.isArray(permitidas) && permitidas.includes(origem);
}

function existe(fs, arquivo) {
  try { fs.accessSync(arquivo); return true; } catch { return false; }
}

/** Renomeia o banco (e o -wal/-shm) para o lado. Devolve os nomes novos. */
function moverDeLado(fs, arquivo, data) {
  const movidos = [];
  for (const sufixo of ["", "-wal", "-shm"]) {
    const de = arquivo + sufixo;
    if (!existe(fs, de)) continue;
    const para = nomeDeLado(arquivo, data) + sufixo;
    fs.renameSync(de, para);
    movidos.push(para);
  }
  return movidos;
}

/** Grava inteiro ou nada (arquivo temporário + rename), só para o dono. */
function gravarSeguro(fs, arquivo, conteudo) {
  const temp = arquivo + ".novo";
  fs.writeFileSync(temp, conteudo, { mode: 0o600 });
  fs.renameSync(temp, arquivo);
}

function ehBancoIlegivel(e) {
  const c = e && e.code;
  return c === "SQLITE_NOTADB" || c === "SQLITE_CORRUPT";
}

/**
 * Abre o arquivo com a chave. Cifra e chave ANTES de qualquer outro comando;
 * a leitura de sqlite_master confere se a chave abre o arquivo (chave errada
 * ou arquivo estragado: SQLITE_NOTADB).
 */
function abrirComChave(Database, arquivo, chave) {
  const db = new Database(arquivo);
  try {
    db.pragma("cipher = 'sqlcipher'");
    db.pragma("legacy = 4");
    db.pragma('key = "' + chaveEmPragma(chave) + '"');
    db.prepare("SELECT count(*) AS n FROM sqlite_master").get();
    return db;
  } catch (e) {
    try { db.close(); } catch { /* já caiu */ }
    throw e;
  }
}

/**
 * Prepara a chave e abre o banco cifrado. Nunca apaga arquivo.
 *
 * opcoes: { pasta, Database, safeStorage, plataforma, semCofre, aleatorio,
 *           agora, log, fs }
 * Devolve { db, estado } — db é null quando não abriu (estado.codigo diz
 * por quê). Erro inesperado (disco cheio, permissão) sobe.
 */
function abrirBancoCifrado(opcoes) {
  const { pasta, Database, safeStorage, plataforma = process.platform, semCofre = false, aleatorio } = opcoes;
  const fs = opcoes.fs || nodeFs;
  const agora = opcoes.agora || (() => new Date());
  const log = opcoes.log || (() => undefined);

  const arquivoDoBanco = path.join(pasta, ARQUIVO_DO_BANCO);
  const arquivoDaChave = path.join(pasta, ARQUIVO_DA_CHAVE);
  const deLado = [];
  let motivo = null;

  if (!semCofre && !cofreDisponivel(safeStorage, plataforma)) {
    log("Cofre do sistema indisponível: o banco local não foi aberto.");
    return { db: null, estado: { pronto: false, codigo: COFRE_INDISPONIVEL } };
  }
  if (semCofre) log("ATENÇÃO: chave do banco local SEM o cofre do sistema (modo de desenvolvimento).");

  fs.mkdirSync(pasta, { recursive: true });

  let chave = null;
  if (existe(fs, arquivoDaChave)) {
    try {
      chave = decodificarArquivoDaChave(fs.readFileSync(arquivoDaChave), { safeStorage, semCofre });
    } catch (e) {
      if (e && e.code === CHAVE_SEM_COFRE_RECUSADA) {
        log("Chave do banco gravada em modo de desenvolvimento: recusada.");
        return { db: null, estado: { pronto: false, codigo: CHAVE_SEM_COFRE_RECUSADA } };
      }
      if (!(e && e.code === CHAVE_ILEGIVEL)) throw e;
      log("Chave do banco ilegível (" + e.message + "). Arquivo da chave e banco vão para o lado.");
      motivo = CHAVE_ILEGIVEL;
      const para = nomeDeLado(arquivoDaChave, agora());
      fs.renameSync(arquivoDaChave, para);
      deLado.push(para);
    }
  }

  if (!chave) {
    if (existe(fs, arquivoDoBanco)) {
      motivo = motivo || CHAVE_PERDIDA;
      log("Banco local sem chave que o abra (" + motivo + "): vai para o lado e nasce um novo.");
      deLado.push(...moverDeLado(fs, arquivoDoBanco, agora()));
    }
    chave = gerarChave(aleatorio);
    gravarSeguro(fs, arquivoDaChave, codificarArquivoDaChave(chave, { safeStorage, semCofre }));
  }

  let db;
  try {
    db = abrirComChave(Database, arquivoDoBanco, chave);
  } catch (e) {
    if (!ehBancoIlegivel(e)) throw e;
    motivo = BANCO_ILEGIVEL;
    log("A chave não abre o banco local (" + e.code + "): vai para o lado e nasce um novo.");
    deLado.push(...moverDeLado(fs, arquivoDoBanco, agora()));
    db = abrirComChave(Database, arquivoDoBanco, chave);
  }

  const bancoFoiDeLado = deLado.some((a) => a.startsWith(arquivoDoBanco + ".ilegivel-"));
  return {
    db,
    estado: {
      pronto: true,
      recriado: bancoFoiDeLado,
      motivo: motivo || undefined,
      // A fila de saída do banco antigo não subiu: só o arquivo de lado tem.
      filaPodeTerSidoPerdida: bancoFoiDeLado,
      arquivosDeLado: deLado,
      quando: motivo ? agora().toISOString() : undefined,
    },
  };
}

/**
 * Cópia antes de migrar (OpcoesDeMigracao.copiar do esquema.ts): VACUUM INTO
 * em backups/, cifrada com a mesma chave, e só as 3 mais novas ficam.
 * Roda FORA de transação (o migrar() chama antes do BEGIN).
 */
function copiarAntesDeMigrar({ db, pasta, versao, agora = () => new Date(), fs = nodeFs, guardar = BACKUPS_GUARDADOS }) {
  const pastaDeBackups = path.join(pasta, PASTA_DE_BACKUPS);
  fs.mkdirSync(pastaDeBackups, { recursive: true });
  const destino = path.join(pastaDeBackups, nomeDoBackup(versao, agora()));
  db.exec("VACUUM INTO " + literalSql(destino));
  for (const velho of backupsParaApagar(fs.readdirSync(pastaDeBackups), guardar)) {
    try { fs.unlinkSync(path.join(pastaDeBackups, velho)); } catch { /* fica para a próxima */ }
  }
  return destino;
}

/** O estado que a tela pode ver: sem caminho de arquivo. */
function estadoPublico(estado) {
  const e = estado || {};
  return {
    pronto: e.pronto === true,
    codigo: e.codigo,
    recriado: e.recriado === true,
    motivo: e.motivo,
    filaPodeTerSidoPerdida: e.filaPodeTerSidoPerdida === true,
    quando: e.quando,
  };
}

module.exports = {
  ARQUIVO_DO_BANCO,
  ARQUIVO_DA_CHAVE,
  PASTA_DE_BACKUPS,
  BACKUPS_GUARDADOS,
  CHAVE_PERDIDA,
  BANCO_ILEGIVEL,
  carimbo,
  nomeDeLado,
  nomeDoBackup,
  backupsParaApagar,
  literalSql,
  remetenteValido,
  abrirComChave,
  abrirBancoCifrado,
  copiarAntesDeMigrar,
  estadoPublico,
};
