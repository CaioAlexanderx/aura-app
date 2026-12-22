/**
 * @jest-environment node
 */
// ============================================================
// ap-54b (22/12/2026): o cofre fiscal do computador
// (desktop/src/cofreFiscal.js e cofreFiscalNoApp.js). Cofre falso no lugar
// do safeStorage, pasta temporária de verdade, certificado e CSC de mentira.
//
//   - vetor fixo: o mesmo selo do backend (Aura-backend,
//     __tests__/sync.cofreFiscal.test.js) abre aqui
//   - par X25519 nasce uma vez, guardado cifrado pelo cofre
//   - guardar: abre o selo, confere loja e computador, grava cifrado
//   - o estado (o que a tela vê) nunca traz pfx, senha ou token
//   - sem cofre do sistema: não guarda nada
//   - apagar: material (e a chave, no bloqueio)
//   - a ponte: erros sem detalhe, só canais aura:cofreFiscal:*
// ============================================================
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const cf = require("../../desktop/src/cofreFiscal");

function cofreFalso(dono = "loja", backend = "dpapi") {
  return {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => backend,
    encryptString: (t: string) => Buffer.from(dono + ":" + Buffer.from(t).reverse().toString("latin1"), "latin1"),
    decryptString: (b: Buffer) => {
      const s = b.toString("latin1");
      if (!s.startsWith(dono + ":")) throw new Error("Error while decrypting");
      return Buffer.from(s.slice(dono.length + 1), "latin1").reverse().toString();
    },
  };
}

// Selador de teste: o mesmo esquema do backend (cofreFiscalSelo.selar).
function selar(material: any, chavePublica: string, cab: { company_id: string; device_id: string; versao: string; emitido_em: string }) {
  const b64u = (b: Buffer) => b.toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const de = (t: string) => Buffer.from(t.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const destinoRaw = de(chavePublica.slice(7));
  const destino = crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: b64u(destinoRaw) }, format: "jwk" });
  const ef = crypto.generateKeyPairSync("x25519").privateKey;
  const epk = de(crypto.createPublicKey(ef).export({ format: "jwk" }).x as string);
  const seg = crypto.diffieHellman({ privateKey: ef, publicKey: destino });
  const k = Buffer.from(crypto.hkdfSync("sha256", seg, Buffer.concat([epk, destinoRaw]), Buffer.from("aura-cofre-fiscal v1"), 32));
  const iv = crypto.randomBytes(12);
  const c = { v: 1, alg: "X25519-HKDF-SHA256-A256GCM", ...cab, epk: b64u(epk) };
  const ci = crypto.createCipheriv("aes-256-gcm", k, iv);
  ci.setAAD(Buffer.from(["aura-cofre-fiscal", "v1", c.alg, c.company_id, c.device_id, c.versao, c.emitido_em, c.epk].join("|")));
  const ct = Buffer.concat([ci.update(Buffer.from(JSON.stringify(material))), ci.final()]);
  return { ...c, iv: b64u(iv), ct: b64u(ct), tag: b64u(ci.getAuthTag()) };
}

const PFX = crypto.randomBytes(900).toString("base64");
const SENHA = "senha-de-mentira-" + crypto.randomBytes(3).toString("hex");
const TOKEN = "CSC-DE-MENTIRA-" + crypto.randomBytes(6).toString("hex");
const LOJA = "11111111-1111-4111-8111-111111111111";
const PC = "dev_01JTESTE0000000000000000AB";

function materialPara(versao = "v1", extra: any = {}) {
  return {
    tipo: "aura-cofre-fiscal", v: 1, company_id: LOJA, device_id: PC, versao, emitido_em: "2026-12-22T12:00:00.000Z",
    ambiente: "homologacao", uf: "SP",
    certificado: { pfx: PFX, senha: SENHA, not_before: "2026-01-01T00:00:00.000Z", not_after: "2027-08-01T00:00:00.000Z", subject_cn: "LOJA:11222333000181" },
    csc: { id: "1", token: TOKEN },
    ...extra,
  };
}
const cab = (versao = "v1") => ({ company_id: LOJA, device_id: PC, versao, emitido_em: "2026-12-22T12:00:00.000Z" });
const semSegredo = (x: unknown) => {
  const t = JSON.stringify(x);
  expect(t).not.toContain(SENHA);
  expect(t).not.toContain(TOKEN);
  expect(t).not.toContain(PFX.slice(0, 40));
};

let pasta: string;
beforeEach(() => { pasta = fs.mkdtempSync(path.join(os.tmpdir(), "cofre-fiscal-")); });
afterEach(() => { fs.rmSync(pasta, { recursive: true, force: true }); });

const novoCofre = (ss: any = cofreFalso(), plataforma = "win32") =>
  cf.criarCofreFiscal({ pasta, safeStorage: ss, plataforma, agora: () => new Date("2026-12-22T15:00:00Z") });

describe("selo", () => {
  test("vetor fixo do backend abre aqui", () => {
    const dev = cf.privadaDeBytes(Buffer.alloc(32, 0x11));
    expect(cf.publicaEmTexto(dev)).toBe("x25519:e06Qm75__kTEZaIgA31gjuNYl9Me-XLwf3SJLLD3PxM");
    const selo = {
      v: 1, alg: "X25519-HKDF-SHA256-A256GCM",
      company_id: "00000000-0000-4000-8000-000000000001", device_id: "dev_01JTESTEVETOR0000000000000",
      versao: "v-teste", emitido_em: "2026-12-22T12:00:00.000Z",
      epk: "D6poTtKIZ7l_Smot7l34zpdOdrcBjj8iocTPJnhXDyA", iv: "MzMzMzMzMzMzMzMz",
      ct: "DRyPT6mTXLUkWGwuoupzNlrL2zCzR8F0b8deyswg", tag: "39Ht4-IbGzy9JuLJGBWnow",
    };
    expect(cf.abrirSelo(selo, dev)).toEqual({ teste: "vetor ap-54b", n: 1 });
    expect(() => cf.abrirSelo({ ...selo, device_id: "dev_outro" }, dev)).toThrow(expect.objectContaining({ code: cf.SELO_INVALIDO }));
    expect(() => cf.abrirSelo(selo, cf.privadaDeBytes(Buffer.alloc(32, 0x12)))).toThrow(expect.objectContaining({ code: cf.SELO_INVALIDO }));
  });

  test("impressão igual à do servidor (sha256, 16 hexa)", () => {
    const t = cf.publicaEmTexto(cf.privadaDeBytes(Buffer.alloc(32, 0x11)));
    const raw = Buffer.from(t.slice(7).replace(/-/g, "+").replace(/_/g, "/"), "base64");
    expect(cf.impressaoDaChave(t)).toBe(crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16));
  });
});

describe("cofre fiscal", () => {
  test("chave nasce uma vez, cifrada pelo cofre; a pública é estável", () => {
    const c = novoCofre();
    const a = c.chavePublica();
    expect(a.chavePublica).toMatch(/^x25519:[A-Za-z0-9_-]{43}$/);
    expect(a.impressao).toMatch(/^[0-9a-f]{16}$/);
    expect(c.chavePublica().chavePublica).toBe(a.chavePublica);
    const arq = JSON.parse(fs.readFileSync(path.join(pasta, cf.ARQUIVO_DA_CHAVE), "utf8"));
    expect(arq.modo).toBe("cofre");
    expect(Object.keys(arq).sort()).toEqual(["dado", "modo", "v"]);
    expect(fs.statSync(path.join(pasta, cf.ARQUIVO_DA_CHAVE)).mode & 0o077).toBe(0);
    // Outro usuário do Windows (cofre que não abre): chave nova, material fora.
    const outro = novoCofre(cofreFalso("outro"));
    expect(outro.chavePublica().chavePublica).not.toBe(a.chavePublica);
  });

  test("guardar: abre, confere e grava cifrado; o estado não traz segredo", () => {
    const c = novoCofre();
    const { chavePublica } = c.chavePublica();
    const e = c.guardar(selar(materialPara(), chavePublica, cab()), { company_id: LOJA, device_id: PC });
    expect(e).toMatchObject({
      disponivel: true, chaveCriada: true, temCertificado: true, validoAte: "2027-08-01T00:00:00.000Z", vencido: false,
      cscPresente: true, versao: "v1", companyId: LOJA, deviceId: PC, ambiente: "homologacao", uf: "SP",
    });
    semSegredo(e);
    semSegredo(c.estado());
    const bruto = fs.readFileSync(path.join(pasta, cf.ARQUIVO_DO_MATERIAL), "utf8");
    expect(bruto).not.toContain(SENHA);
    expect(bruto).not.toContain(TOKEN);
    expect(bruto).not.toContain(PFX.slice(0, 40));
    // Só o principal lê o material aberto.
    expect(c.materialParaAssinar().csc.token).toBe(TOKEN);
    expect(c.materialParaAssinar().certificado.senha).toBe(SENHA);
  });

  test("selo de outra loja ou outro computador: recusado", () => {
    const c = novoCofre();
    const { chavePublica } = c.chavePublica();
    const s = selar(materialPara(), chavePublica, cab());
    expect(() => c.guardar(s, { company_id: "outra", device_id: PC })).toThrow(expect.objectContaining({ code: cf.MATERIAL_DE_OUTRO }));
    expect(() => c.guardar(s, { company_id: LOJA, device_id: "dev_outro" })).toThrow(expect.objectContaining({ code: cf.MATERIAL_DE_OUTRO }));
    expect(() => c.guardar(s, undefined)).toThrow(expect.objectContaining({ code: cf.MATERIAL_DE_OUTRO }));
    // Conteúdo diz outra loja que o cabeçalho.
    const t = selar(materialPara("v1", { company_id: "outra" }), chavePublica, cab());
    expect(() => c.guardar(t, { company_id: LOJA, device_id: PC })).toThrow(expect.objectContaining({ code: cf.MATERIAL_DE_OUTRO }));
    // Selo para outra chave.
    const outra = cf.publicaEmTexto(crypto.generateKeyPairSync("x25519").privateKey);
    expect(() => c.guardar(selar(materialPara(), outra, cab()), { company_id: LOJA, device_id: PC })).toThrow(expect.objectContaining({ code: cf.SELO_INVALIDO }));
    // Formato estranho.
    const sem = selar(materialPara("v1", { csc: { id: "1" } }), chavePublica, cab());
    expect(() => c.guardar(sem, { company_id: LOJA, device_id: PC })).toThrow(expect.objectContaining({ code: cf.SELO_INVALIDO }));
    expect(c.estado().temCertificado).toBe(false);
  });

  test("sem cofre do sistema (Linux sem chaveiro): não cria chave nem guarda", () => {
    const c = novoCofre(cofreFalso("loja", "basic_text"), "linux");
    expect(() => c.chavePublica()).toThrow(expect.objectContaining({ code: cf.COFRE_INDISPONIVEL }));
    expect(c.estado()).toMatchObject({ disponivel: false, temCertificado: false, problema: cf.COFRE_INDISPONIVEL });
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  test("apagar: o material; no bloqueio, a chave também", () => {
    const c = novoCofre();
    const { chavePublica } = c.chavePublica();
    c.guardar(selar(materialPara(), chavePublica, cab()), { company_id: LOJA, device_id: PC });
    expect(c.apagar()).toMatchObject({ temCertificado: false, chaveCriada: true });
    expect(fs.existsSync(path.join(pasta, cf.ARQUIVO_DO_MATERIAL))).toBe(false);
    expect(c.apagar({ tambemChave: true })).toMatchObject({ chaveCriada: false });
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  test("certificado vencido aparece no estado", () => {
    const c = novoCofre();
    const { chavePublica } = c.chavePublica();
    const m = materialPara();
    m.certificado.not_after = "2026-12-01T00:00:00.000Z";
    expect(c.guardar(selar(m, chavePublica, cab()), { company_id: LOJA, device_id: PC }).vencido).toBe(true);
  });
});

describe("ponte (cofreFiscalNoApp)", () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  jest.mock("electron", () => ({ app: {}, ipcMain: {}, safeStorage: {} }), { virtual: true });
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ponte = require("../../desktop/src/cofreFiscalNoApp");

  test("canais e respostas só com o estado", () => {
    expect(Object.values(ponte.CANAIS).sort()).toEqual(["aura:cofreFiscal:apagar", "aura:cofreFiscal:chavePublica", "aura:cofreFiscal:estado", "aura:cofreFiscal:guardar"]);
    const c = novoCofre();
    const k = ponte.tratar(c, ponte.CANAIS.chavePublica, []);
    expect(k).toMatchObject({ ok: true });
    const g = ponte.tratar(c, ponte.CANAIS.guardar, [selar(materialPara(), k.chavePublica, cab()), { company_id: LOJA, device_id: PC }]);
    expect(g).toMatchObject({ ok: true, estado: { temCertificado: true } });
    semSegredo(g);
    semSegredo(ponte.tratar(c, ponte.CANAIS.estado, []));
    expect(ponte.tratar(c, ponte.CANAIS.apagar, [{ tambemChave: "sim" }]).estado.chaveCriada).toBe(true);
    expect(ponte.tratar(c, "aura:cofreFiscal:outro", [])).toMatchObject({ ok: false, erro: { codigo: "CANAL_DESCONHECIDO" } });
  });

  test("erro sem detalhe do segredo", () => {
    const c = novoCofre();
    c.chavePublica();
    const r = ponte.tratar(c, ponte.CANAIS.guardar, [{ v: 1, alg: "x" }, { company_id: LOJA, device_id: PC }]);
    expect(r).toEqual({ ok: false, erro: { codigo: cf.SELO_INVALIDO, mensagem: "O certificado recebido não abriu neste computador." } });
    const quebra = { guardar: () => { throw new Error("detalhe interno " + SENHA); } };
    const q = ponte.tratar(quebra, ponte.CANAIS.guardar, [{}, {}]);
    expect(q).toEqual({ ok: false, erro: { codigo: "ERRO_DO_COFRE", mensagem: "O cofre fiscal deste computador não respondeu." } });
  });
});

describe("preload: cofre fiscal", () => {
  test("congelado, só os 4 canais, apagar só repassa tambemChave", async () => {
    const mockExpor = jest.fn();
    const mockInvoke = jest.fn((..._a: any[]) => Promise.resolve({ ok: true }));
    jest.resetModules();
    jest.doMock("electron", () => ({ contextBridge: { exposeInMainWorld: (...a: any[]) => mockExpor(...a) }, ipcRenderer: { invoke: (...a: any[]) => mockInvoke(...a), send: jest.fn(), on: jest.fn(), removeListener: jest.fn() } }), { virtual: true });
    jest.isolateModules(() => { require("../../desktop/src/preload"); });
    const api = mockExpor.mock.calls[0][1];
    expect(Object.isFrozen(api.cofreFiscal)).toBe(true);
    expect(Object.keys(api.cofreFiscal).sort()).toEqual(["apagar", "chavePublica", "estado", "guardar"]);
    await api.cofreFiscal.guardar({ ct: "x" }, { company_id: "c", device_id: "d" });
    expect(mockInvoke).toHaveBeenLastCalledWith("aura:cofreFiscal:guardar", { ct: "x" }, { company_id: "c", device_id: "d" });
    await api.cofreFiscal.apagar({ tambemChave: true, outra: 1 });
    expect(mockInvoke).toHaveBeenLastCalledWith("aura:cofreFiscal:apagar", { tambemChave: true });
    await api.cofreFiscal.estado();
    expect(mockInvoke).toHaveBeenLastCalledWith("aura:cofreFiscal:estado");
  });
});
