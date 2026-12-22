// ============================================================
// AURA. — app para PC (ap-54b): o cofre fiscal do computador.
//
// Criado: 22/12/2026 (ap-54b, certificado A1, senha e CSC no cofre)
//
// Para assinar a NFC-e sem internet (contingência, ap-55a/55b) o computador
// guarda o certificado A1 da loja (.pfx), a senha dele e o CSC. Os três
// ficam SÓ no processo principal, cifrados pelo cofre do sistema (Electron
// safeStorage: DPAPI no Windows, Keychain no Mac), do mesmo jeito da chave do
// banco local (src/chaveDoBanco.js).
//
// Como chegam (contrato do backend, docs/CONTRACT_SYNC_OFFLINE.md seção 9):
//   1. aqui nasce um par X25519; a privada vai para cofre-fiscal.chave
//      (cifrada pelo cofre); só a pública sai, pela ponte, para o painel
//      cadastrar no servidor;
//   2. com o dono tendo permitido, o servidor manda o material SELADO para
//      essa chave (X25519 + HKDF-SHA256 + AES-256-GCM). O painel só repassa
//      o selo: ele nunca vê o .pfx, a senha ou o token;
//   3. aqui o selo é aberto, conferido (empresa, computador, cabeçalho) e
//      gravado em cofre-fiscal.dados, cifrado pelo cofre.
//
// REGRAS
//   - Sem cofre do sistema (Linux sem chaveiro), NÃO guarda. Não existe
//     modo de desenvolvimento em claro para o material fiscal.
//   - A ponte devolve ao painel só o estado (estadoPublico): tem certificado,
//     válido até, CSC presente, versão. Nunca o segredo.
//   - Apagar sobrescreve e remove os arquivos (bloqueio, permissão
//     desligada, outra loja).
//
// Puro: sem require do Electron. safeStorage e fs injetados (testes em
// __tests__/desktop/cofreFiscal.test.ts, com o mesmo vetor fixo do backend).
// ============================================================
"use strict";

const path = require("path");
const crypto = require("crypto");
const nodeFs = require("fs");
const { cofreDisponivel } = require("./chaveDoBanco");

const ARQUIVO_DA_CHAVE = "cofre-fiscal.chave";
const ARQUIVO_DO_MATERIAL = "cofre-fiscal.dados";
const VERSAO_DO_ARQUIVO = 1;

const ALG = "X25519-HKDF-SHA256-A256GCM";
const VERSAO_DO_SELO = 1;
const INFO = Buffer.from("aura-cofre-fiscal v1", "utf8");
const PKCS8_X25519 = Buffer.from("302e020100300506032b656e04220420", "hex");

const COFRE_INDISPONIVEL = "COFRE_INDISPONIVEL";
const SELO_INVALIDO = "SELO_INVALIDO";
const MATERIAL_DE_OUTRO = "MATERIAL_DE_OUTRO";
const ARQUIVO_ILEGIVEL = "ARQUIVO_ILEGIVEL";

class ErroDoCofreFiscal extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.name = "ErroDoCofreFiscal";
    this.code = codigo;
  }
}

// ─── base64url e chaves ───────────────────────────────────────────────────

function b64url(buf) {
  return Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function deB64url(texto) {
  return Buffer.from(String(texto).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function publicaDeBytes(raw) {
  return crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: b64url(raw) }, format: "jwk" });
}
function bytesDaPublica(keyObject) {
  return deB64url(keyObject.export({ format: "jwk" }).x);
}

/** Privada X25519 a partir dos 32 bytes crus (arquivo e vetor de teste). */
function privadaDeBytes(raw) {
  if (!Buffer.isBuffer(raw) || raw.length !== 32) throw new ErroDoCofreFiscal("Chave do cofre com tamanho errado.", ARQUIVO_ILEGIVEL);
  return crypto.createPrivateKey({ key: Buffer.concat([PKCS8_X25519, raw]), format: "der", type: "pkcs8" });
}
function bytesDaPrivada(privada) {
  return deB64url(privada.export({ format: "jwk" }).d);
}

function gerarPrivada() {
  return crypto.generateKeyPairSync("x25519").privateKey;
}

/** "x25519:<32 bytes base64url>", o formato que o servidor cadastra. */
function publicaEmTexto(privada) {
  return "x25519:" + b64url(bytesDaPublica(crypto.createPublicKey(privada)));
}

/** Mesma impressão do servidor (sha256 dos bytes, 16 hexa). */
function impressaoDaChave(texto) {
  const m = /^x25519:([A-Za-z0-9_-]{43})$/.exec(String(texto || ""));
  if (!m) return null;
  return crypto.createHash("sha256").update(deB64url(m[1])).digest("hex").slice(0, 16);
}

// ─── selo (espelho do backend: src/services/sync/cofreFiscalSelo.js) ──────

function aadDoCabecalho(c) {
  return Buffer.from(
    ["aura-cofre-fiscal", "v" + c.v, c.alg, c.company_id, c.device_id, c.versao, c.emitido_em, c.epk].join("|"),
    "utf8",
  );
}

/** Abre o selo com a privada. Qualquer falha: SELO_INVALIDO, sem detalhe. */
function abrirSelo(selo, privada) {
  try {
    if (!selo || typeof selo !== "object" || selo.v !== VERSAO_DO_SELO || selo.alg !== ALG) throw new Error("formato");
    for (const k of ["company_id", "device_id", "versao", "emitido_em", "epk", "iv", "ct", "tag"]) {
      if (typeof selo[k] !== "string" || !selo[k]) throw new Error("campo");
    }
    const destinoRaw = bytesDaPublica(crypto.createPublicKey(privada));
    const epkRaw = deB64url(selo.epk);
    if (epkRaw.length !== 32) throw new Error("epk");
    const segredo = crypto.diffieHellman({ privateKey: privada, publicKey: publicaDeBytes(epkRaw) });
    const chave = Buffer.from(crypto.hkdfSync("sha256", segredo, Buffer.concat([epkRaw, destinoRaw]), INFO, 32));
    const iv = deB64url(selo.iv);
    const tag = deB64url(selo.tag);
    if (iv.length !== 12 || tag.length !== 16) throw new Error("iv/tag");
    const decifra = crypto.createDecipheriv("aes-256-gcm", chave, iv);
    decifra.setAAD(aadDoCabecalho(selo));
    decifra.setAuthTag(tag);
    const claro = Buffer.concat([decifra.update(deB64url(selo.ct)), decifra.final()]);
    chave.fill(0);
    segredo.fill(0);
    return JSON.parse(claro.toString("utf8"));
  } catch {
    throw new ErroDoCofreFiscal("O certificado recebido não abriu neste computador.", SELO_INVALIDO);
  }
}

const ehTexto = (v) => typeof v === "string" && v.length > 0;
const ehData = (v) => ehTexto(v) && !Number.isNaN(Date.parse(v));

/**
 * Confere o material aberto: formato, e que é DESTE computador e DESTA loja
 * (cabeçalho do selo, conteúdo e o que o painel espera têm de bater).
 */
function conferirMaterial(material, selo, esperado) {
  const m = material || {};
  const c = m.certificado || {};
  const s = m.csc || {};
  const formatoOk = m.tipo === "aura-cofre-fiscal" && m.v === 1
    && ehTexto(c.pfx) && typeof c.senha === "string" && ehData(c.not_after)
    && ehTexto(s.id) && ehTexto(s.token) && ehTexto(m.versao)
    && (m.ambiente === "producao" || m.ambiente === "homologacao");
  if (!formatoOk) throw new ErroDoCofreFiscal("O certificado recebido veio num formato desconhecido.", SELO_INVALIDO);
  const e = esperado || {};
  const bate = m.company_id === selo.company_id && m.device_id === selo.device_id && m.versao === selo.versao
    && ehTexto(e.company_id) && ehTexto(e.device_id)
    && m.company_id === e.company_id && m.device_id === e.device_id;
  if (!bate) throw new ErroDoCofreFiscal("O certificado recebido é de outra loja ou de outro computador.", MATERIAL_DE_OUTRO);
  return m;
}

// ─── arquivos cifrados pelo cofre ─────────────────────────────────────────

function codificar(texto, safeStorage) {
  const cifrado = safeStorage.encryptString(texto);
  return Buffer.from(JSON.stringify({ v: VERSAO_DO_ARQUIVO, modo: "cofre", dado: Buffer.from(cifrado).toString("base64") }) + "\n", "utf8");
}

function decodificar(conteudo, safeStorage) {
  let arquivo;
  try {
    arquivo = JSON.parse(Buffer.isBuffer(conteudo) ? conteudo.toString("utf8") : String(conteudo));
  } catch {
    throw new ErroDoCofreFiscal("Arquivo do cofre fiscal estragado.", ARQUIVO_ILEGIVEL);
  }
  if (!arquivo || arquivo.v !== VERSAO_DO_ARQUIVO || arquivo.modo !== "cofre" || typeof arquivo.dado !== "string") {
    throw new ErroDoCofreFiscal("Arquivo do cofre fiscal num formato desconhecido.", ARQUIVO_ILEGIVEL);
  }
  try {
    return safeStorage.decryptString(Buffer.from(arquivo.dado, "base64"));
  } catch {
    throw new ErroDoCofreFiscal("O cofre do sistema não abriu o arquivo fiscal.", ARQUIVO_ILEGIVEL);
  }
}

/** O que o painel pode ver. Nunca pfx, senha ou token. */
function estadoPublico(material, { disponivel, agora = new Date(), chaveCriada = false, problema } = {}) {
  const base = {
    disponivel: disponivel === true,
    chaveCriada: chaveCriada === true,
    temCertificado: false,
    validoAte: null,
    vencido: false,
    cscPresente: false,
    versao: null,
    companyId: null,
    deviceId: null,
    ambiente: null,
    uf: null,
    guardadoEm: null,
  };
  if (problema) base.problema = problema;
  if (!material) return base;
  const validoAte = material.certificado && material.certificado.not_after ? material.certificado.not_after : null;
  return {
    ...base,
    temCertificado: !!(material.certificado && material.certificado.pfx),
    validoAte,
    vencido: !!validoAte && Date.parse(validoAte) <= agora.getTime(),
    cscPresente: !!(material.csc && material.csc.id && material.csc.token),
    versao: material.versao || null,
    companyId: material.company_id || null,
    deviceId: material.device_id || null,
    ambiente: material.ambiente || null,
    uf: material.uf || null,
    guardadoEm: material.guardado_em || null,
  };
}

function existe(fs, arquivo) {
  try { fs.accessSync(arquivo); return true; } catch { return false; }
}

/** Grava inteiro ou nada, só para o dono. */
function gravarSeguro(fs, arquivo, conteudo) {
  const temp = arquivo + ".novo";
  fs.writeFileSync(temp, conteudo, { mode: 0o600 });
  fs.renameSync(temp, arquivo);
}

/** Sobrescreve com zeros e remove. Melhor esforço (SSD não garante). */
function apagarArquivo(fs, arquivo) {
  if (!existe(fs, arquivo)) return;
  try {
    const tamanho = fs.statSync(arquivo).size;
    fs.writeFileSync(arquivo, Buffer.alloc(Math.max(1, tamanho)));
  } catch { /* segue para o unlink */ }
  fs.unlinkSync(arquivo);
}

/**
 * O cofre fiscal deste computador.
 * opcoes: { pasta, safeStorage, plataforma, fs, agora, log }
 */
function criarCofreFiscal(opcoes) {
  const { pasta, safeStorage, plataforma = process.platform } = opcoes;
  const fs = opcoes.fs || nodeFs;
  const agora = opcoes.agora || (() => new Date());
  const log = opcoes.log || (() => undefined);
  const arquivoDaChave = path.join(pasta, ARQUIVO_DA_CHAVE);
  const arquivoDoMaterial = path.join(pasta, ARQUIVO_DO_MATERIAL);

  const disponivel = () => cofreDisponivel(safeStorage, plataforma);

  function exigirCofre() {
    if (!disponivel()) throw new ErroDoCofreFiscal("Este computador não tem o cofre do sistema ligado. O certificado não pode ser guardado aqui.", COFRE_INDISPONIVEL);
  }

  function lerPrivada() {
    if (!existe(fs, arquivoDaChave)) return null;
    const hexa = decodificar(fs.readFileSync(arquivoDaChave), safeStorage);
    if (!/^[0-9a-f]{64}$/.test(hexa)) throw new ErroDoCofreFiscal("Chave do cofre fiscal estragada.", ARQUIVO_ILEGIVEL);
    return privadaDeBytes(Buffer.from(hexa, "hex"));
  }

  /** A privada; cria na primeira vez. Arquivo ilegível: apaga tudo e recria. */
  function garantirPrivada() {
    exigirCofre();
    try {
      const ja = lerPrivada();
      if (ja) return ja;
    } catch (e) {
      if (!(e && e.code === ARQUIVO_ILEGIVEL)) throw e;
      log("chave do cofre fiscal ilegível (" + e.message + "): nasce outra e o material é apagado.");
      apagarArquivo(fs, arquivoDoMaterial);
      apagarArquivo(fs, arquivoDaChave);
    }
    fs.mkdirSync(pasta, { recursive: true });
    const nova = gerarPrivada();
    gravarSeguro(fs, arquivoDaChave, codificar(bytesDaPrivada(nova).toString("hex"), safeStorage));
    return nova;
  }

  function lerMaterial() {
    if (!disponivel() || !existe(fs, arquivoDoMaterial)) return null;
    try {
      return JSON.parse(decodificar(fs.readFileSync(arquivoDoMaterial), safeStorage));
    } catch (e) {
      log("material fiscal ilegível: apagado (" + (e && e.code) + ").");
      try { apagarArquivo(fs, arquivoDoMaterial); } catch { /* fica */ }
      return null;
    }
  }

  function estado() {
    const ok = disponivel();
    if (!ok) return estadoPublico(null, { disponivel: false, problema: COFRE_INDISPONIVEL });
    return estadoPublico(lerMaterial(), { disponivel: true, agora: agora(), chaveCriada: existe(fs, arquivoDaChave) });
  }

  return {
    estado,

    /** { chavePublica, impressao } — cria o par se faltar. */
    chavePublica() {
      const texto = publicaEmTexto(garantirPrivada());
      return { chavePublica: texto, impressao: impressaoDaChave(texto) };
    },

    /** Abre o selo, confere e guarda. Devolve só o estado. */
    guardar(selo, esperado) {
      exigirCofre();
      const privada = lerPrivada();
      if (!privada) throw new ErroDoCofreFiscal("Este computador ainda não tem a chave do cofre fiscal.", SELO_INVALIDO);
      const material = conferirMaterial(abrirSelo(selo, privada), selo, esperado);
      const guardado = { ...material, guardado_em: agora().toISOString() };
      gravarSeguro(fs, arquivoDoMaterial, codificar(JSON.stringify(guardado), safeStorage));
      log("material fiscal guardado (versão " + String(material.versao).slice(0, 8) + ").");
      return estado();
    },

    /** Apaga o material; com { tambemChave: true }, a chave também. */
    apagar({ tambemChave = false } = {}) {
      apagarArquivo(fs, arquivoDoMaterial);
      if (tambemChave) apagarArquivo(fs, arquivoDaChave);
      return estado();
    },

    /**
     * Só para o processo principal (assinatura, ap-55a): o material aberto.
     * NUNCA passar pela ponte.
     */
    materialParaAssinar() {
      return lerMaterial();
    },
  };
}

module.exports = {
  ARQUIVO_DA_CHAVE,
  ARQUIVO_DO_MATERIAL,
  ALG,
  COFRE_INDISPONIVEL,
  SELO_INVALIDO,
  MATERIAL_DE_OUTRO,
  ARQUIVO_ILEGIVEL,
  ErroDoCofreFiscal,
  b64url,
  privadaDeBytes,
  publicaEmTexto,
  impressaoDaChave,
  abrirSelo,
  conferirMaterial,
  estadoPublico,
  criarCofreFiscal,
};
