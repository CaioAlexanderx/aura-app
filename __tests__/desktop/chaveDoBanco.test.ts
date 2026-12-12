/**
 * @jest-environment node
 */
// ============================================================
// ap-28 (12/12/2026): a chave do banco local cifrado
// (desktop/src/chaveDoBanco.js). Cofre falso no lugar do safeStorage.
// ============================================================
// eslint-disable-next-line @typescript-eslint/no-var-requires
const chave = require("../../desktop/src/chaveDoBanco");
const { cofreDisponivel, gerarChave, chaveEmPragma, codificarArquivoDaChave, decodificarArquivoDaChave, COFRE_INDISPONIVEL, CHAVE_ILEGIVEL, CHAVE_SEM_COFRE_RECUSADA } = chave;

// "Cifra" reversível de mentira, com a marca de quem cifrou.
function cofreFalso(dono = "loja", backend = "dpapi") {
  return {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => backend,
    encryptString: (t: string) => Buffer.from(dono + ":" + Buffer.from(t).reverse().toString("latin1"), "latin1"),
    decryptString: (b: Buffer) => {
      const s = b.toString("latin1");
      if (!s.startsWith(dono + ":")) throw new Error("Error while decrypting the ciphertext provided to safeStorage.decryptString.");
      return Buffer.from(s.slice(dono.length + 1), "latin1").reverse().toString();
    },
  };
}

const bytes = (n: number, v = 7) => Buffer.alloc(n, v);
const K = bytes(32, 0xab);

describe("cofre do sistema", () => {
  test("Windows/Mac com cofre: disponível", () => {
    expect(cofreDisponivel(cofreFalso(), "win32")).toBe(true);
    expect(cofreDisponivel(cofreFalso(), "darwin")).toBe(true);
  });
  test("Linux sem chaveiro (basic_text) não conta como cofre", () => {
    expect(cofreDisponivel(cofreFalso("loja", "basic_text"), "linux")).toBe(false);
    expect(cofreDisponivel(cofreFalso("loja", "unknown"), "linux")).toBe(false);
    expect(cofreDisponivel(cofreFalso("loja", "gnome_libsecret"), "linux")).toBe(true);
  });
  test("sem safeStorage ou indisponível", () => {
    expect(cofreDisponivel(null, "win32")).toBe(false);
    expect(cofreDisponivel({ isEncryptionAvailable: () => false }, "win32")).toBe(false);
    expect(cofreDisponivel({ isEncryptionAvailable: () => { throw new Error("antes do ready"); } }, "win32")).toBe(false);
  });
  test("código de recusa é claro", () => {
    expect(COFRE_INDISPONIVEL).toBe("COFRE_INDISPONIVEL");
  });
});

describe("chave", () => {
  test("32 bytes do gerador", () => {
    expect(gerarChave((n: number) => bytes(n)).length).toBe(32);
    expect(() => gerarChave(() => bytes(16))).toThrow();
  });
  test("PRAGMA key com chave crua em hexa, 64 dígitos", () => {
    expect(chaveEmPragma(K)).toBe("x'" + "ab".repeat(32) + "'");
    expect(() => chaveEmPragma(bytes(31))).toThrow();
    expect(() => chaveEmPragma("x'00'; DROP TABLE t")).toThrow();
  });
});

describe("arquivo da chave", () => {
  test("com cofre: ida e volta, e a chave não aparece em claro", () => {
    const cofre = cofreFalso();
    const arquivo = codificarArquivoDaChave(K, { safeStorage: cofre });
    const texto = arquivo.toString("utf8");
    expect(texto).not.toContain("ab".repeat(32));
    expect(JSON.parse(texto)).toMatchObject({ v: 1, modo: "cofre" });
    expect(decodificarArquivoDaChave(arquivo, { safeStorage: cofre }).equals(K)).toBe(true);
  });

  test("outro usuário/computador (cofre não decifra): CHAVE_ILEGIVEL", () => {
    const arquivo = codificarArquivoDaChave(K, { safeStorage: cofreFalso("loja") });
    expect(() => decodificarArquivoDaChave(arquivo, { safeStorage: cofreFalso("ladrao") })).toThrow(expect.objectContaining({ code: CHAVE_ILEGIVEL }));
  });

  test.each([
    ["lixo", Buffer.from("não é json")],
    ["versão desconhecida", Buffer.from(JSON.stringify({ v: 9, modo: "cofre", dado: "" }))],
    ["modo desconhecido", Buffer.from(JSON.stringify({ v: 1, modo: "?" }))],
    ["cortado", Buffer.from('{"v":1,"modo":"cofre","da')],
  ])("estragado (%s): CHAVE_ILEGIVEL", (_n, conteudo) => {
    expect(() => decodificarArquivoDaChave(conteudo, { safeStorage: cofreFalso() })).toThrow(expect.objectContaining({ code: CHAVE_ILEGIVEL }));
  });

  test("decifra mas não é chave de 32 bytes: CHAVE_ILEGIVEL", () => {
    const cofre = cofreFalso();
    const arquivo = Buffer.from(JSON.stringify({ v: 1, modo: "cofre", dado: cofre.encryptString("abc").toString("base64") }));
    expect(() => decodificarArquivoDaChave(arquivo, { safeStorage: cofre })).toThrow(expect.objectContaining({ code: CHAVE_ILEGIVEL }));
  });

  test("modo de desenvolvimento: só com a opção explícita, e marcado", () => {
    const arquivo = codificarArquivoDaChave(K, { semCofre: true });
    expect(JSON.parse(arquivo.toString())).toMatchObject({ modo: "sem-cofre" });
    expect(decodificarArquivoDaChave(arquivo, { semCofre: true }).equals(K)).toBe(true);
    expect(() => decodificarArquivoDaChave(arquivo, { safeStorage: cofreFalso() })).toThrow(expect.objectContaining({ code: CHAVE_SEM_COFRE_RECUSADA }));
  });
});
