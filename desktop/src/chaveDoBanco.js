// ============================================================
// AURA. — app para PC (ap-28): a chave do banco local cifrado.
//
// Criado: 12/12/2026 (ap-28, banco local cifrado)
//
// O banco do computador da loja (aura-local.db) é cifrado com SQLCipher.
// A chave são 32 bytes aleatórios, criados na primeira vez que o app abre,
// e ficam no arquivo banco.chave (na pasta de dados do app) CIFRADOS pelo
// cofre do sistema (Electron safeStorage: DPAPI no Windows, Keychain no
// Mac). Quem copia o HD não leva a chave: ela só abre na mesma conta do
// mesmo computador.
//
// REGRAS
//   - A chave nunca fica em texto puro no disco e nunca vai para a tela
//     (renderer): só o processo principal a vê.
//   - Sem cofre (Linux sem chaveiro: o safeStorage cai no "basic_text", que
//     é texto puro com senha fixa) o app RECUSA abrir o banco e avisa com
//     o código COFRE_INDISPONIVEL. Gravar a chave em claro só com a opção
//     de desenvolvimento explícita (semCofre), e o arquivo fica marcado
//     como tal: um app normal recusa esse arquivo depois.
//
// Puro: sem require do Electron. O safeStorage e o gerador de bytes são
// injetados (testes em __tests__/desktop/chaveDoBanco.test.ts).
// ============================================================
"use strict";

const TAMANHO_DA_CHAVE = 32;
const VERSAO_DO_ARQUIVO = 1;

const COFRE_INDISPONIVEL = "COFRE_INDISPONIVEL";
const CHAVE_ILEGIVEL = "CHAVE_ILEGIVEL";
const CHAVE_SEM_COFRE_RECUSADA = "CHAVE_SEM_COFRE_RECUSADA";

class ErroDaChave extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.name = "ErroDaChave";
    this.code = codigo;
  }
}

/**
 * O cofre do sistema protege de verdade? No Linux o Electron diz que cifra
 * mesmo sem chaveiro, usando "basic_text" (senha fixa no código): isso não
 * conta como cofre.
 */
function cofreDisponivel(safeStorage, plataforma) {
  if (!safeStorage || typeof safeStorage.isEncryptionAvailable !== "function") return false;
  let ok = false;
  try { ok = safeStorage.isEncryptionAvailable() === true; } catch { ok = false; }
  if (!ok) return false;
  if (plataforma === "linux" && typeof safeStorage.getSelectedStorageBackend === "function") {
    let backend = "unknown";
    try { backend = safeStorage.getSelectedStorageBackend(); } catch { backend = "unknown"; }
    if (backend === "basic_text" || backend === "unknown") return false;
  }
  return true;
}

function ehChave(chave) {
  return Buffer.isBuffer(chave) && chave.length === TAMANHO_DA_CHAVE;
}

/** 32 bytes novos. aleatorio(n) é o crypto.randomBytes (injetado nos testes). */
function gerarChave(aleatorio) {
  const chave = aleatorio(TAMANHO_DA_CHAVE);
  if (!ehChave(chave)) throw new ErroDaChave("O gerador não devolveu 32 bytes.", CHAVE_ILEGIVEL);
  return chave;
}

/**
 * O valor do PRAGMA key: chave crua em hexa ("x'...'"), sem derivação por
 * senha. Só sai daqui com exatamente 64 dígitos hexa, então não tem como
 * virar SQL injetado.
 */
function chaveEmPragma(chave) {
  if (!ehChave(chave)) throw new ErroDaChave("Chave do banco com tamanho errado.", CHAVE_ILEGIVEL);
  return "x'" + chave.toString("hex") + "'";
}

/** O conteúdo do banco.chave. Com cofre: só o texto cifrado pelo sistema. */
function codificarArquivoDaChave(chave, { safeStorage, semCofre = false } = {}) {
  if (!ehChave(chave)) throw new ErroDaChave("Chave do banco com tamanho errado.", CHAVE_ILEGIVEL);
  const hexa = chave.toString("hex");
  let arquivo;
  if (semCofre) {
    arquivo = { v: VERSAO_DO_ARQUIVO, modo: "sem-cofre", aviso: "SO PARA DESENVOLVIMENTO: chave em claro", chave: hexa };
  } else {
    const cifrado = safeStorage.encryptString(hexa);
    arquivo = { v: VERSAO_DO_ARQUIVO, modo: "cofre", dado: Buffer.from(cifrado).toString("base64") };
  }
  return Buffer.from(JSON.stringify(arquivo) + "\n", "utf8");
}

function hexaParaChave(hexa) {
  if (typeof hexa !== "string" || !/^[0-9a-f]{64}$/i.test(hexa)) return null;
  return Buffer.from(hexa, "hex");
}

/**
 * Lê o banco.chave. Lança ErroDaChave com:
 *   CHAVE_ILEGIVEL            arquivo estragado, ou o cofre não decifra
 *                             (outro usuário, outro computador, chaveiro
 *                             trocado)
 *   CHAVE_SEM_COFRE_RECUSADA  arquivo de desenvolvimento num app normal
 */
function decodificarArquivoDaChave(conteudo, { safeStorage, semCofre = false } = {}) {
  let arquivo;
  try {
    arquivo = JSON.parse(Buffer.isBuffer(conteudo) ? conteudo.toString("utf8") : String(conteudo));
  } catch {
    throw new ErroDaChave("O arquivo da chave do banco está estragado.", CHAVE_ILEGIVEL);
  }
  if (!arquivo || typeof arquivo !== "object" || arquivo.v !== VERSAO_DO_ARQUIVO) {
    throw new ErroDaChave("O arquivo da chave do banco está num formato desconhecido.", CHAVE_ILEGIVEL);
  }
  if (arquivo.modo === "sem-cofre") {
    if (!semCofre) throw new ErroDaChave("A chave do banco foi gravada sem o cofre do sistema (modo de desenvolvimento).", CHAVE_SEM_COFRE_RECUSADA);
    const chave = hexaParaChave(arquivo.chave);
    if (!chave) throw new ErroDaChave("O arquivo da chave do banco está estragado.", CHAVE_ILEGIVEL);
    return chave;
  }
  if (arquivo.modo !== "cofre" || typeof arquivo.dado !== "string") {
    throw new ErroDaChave("O arquivo da chave do banco está num formato desconhecido.", CHAVE_ILEGIVEL);
  }
  let hexa;
  try {
    hexa = safeStorage.decryptString(Buffer.from(arquivo.dado, "base64"));
  } catch {
    throw new ErroDaChave("O cofre do sistema não abriu a chave do banco.", CHAVE_ILEGIVEL);
  }
  const chave = hexaParaChave(hexa);
  if (!chave) throw new ErroDaChave("A chave do banco decifrada veio estragada.", CHAVE_ILEGIVEL);
  return chave;
}

module.exports = {
  TAMANHO_DA_CHAVE,
  COFRE_INDISPONIVEL,
  CHAVE_ILEGIVEL,
  CHAVE_SEM_COFRE_RECUSADA,
  ErroDaChave,
  cofreDisponivel,
  gerarChave,
  chaveEmPragma,
  codificarArquivoDaChave,
  decodificarArquivoDaChave,
};
