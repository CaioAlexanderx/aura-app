/**
 * @jest-environment node
 */
// ============================================================
// ap-28 (12/12/2026): abrir o banco local cifrado
// (desktop/src/bancoCifrado.js). Pasta temporária de verdade, cofre falso e
// um "driver" falso que só abre o arquivo com a chave que o criou (o
// SQLCipher de verdade roda no teste de fumaça do Electron, ver o PR).
// ============================================================
import fs from "fs";
import os from "os";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const banco = require("../../desktop/src/bancoCifrado");
const {
  abrirBancoCifrado,
  abrirComChave,
  copiarAntesDeMigrar,
  backupsParaApagar,
  nomeDoBackup,
  nomeDeLado,
  carimbo,
  literalSql,
  remetenteValido,
  estadoPublico,
  CHAVE_PERDIDA,
  BANCO_ILEGIVEL,
} = banco;

function cofreFalso(dono = "loja") {
  return {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => "keychain",
    encryptString: (t: string) => Buffer.from(dono + ":" + t),
    decryptString: (b: Buffer) => {
      const s = b.toString();
      if (!s.startsWith(dono + ":")) throw new Error("não decifra");
      return s.slice(dono.length + 1);
    },
  };
}

// Driver falso: o arquivo guarda "CIFRADO:<chave>"; abrir com outra chave dá
// SQLITE_NOTADB na primeira leitura, como o SQLCipher.
const comandos: string[] = [];
class DatabaseFalso {
  arquivo: string;
  chave: string | null = null;
  constructor(arquivo: string) { this.arquivo = arquivo; }
  pragma(p: string) {
    comandos.push("PRAGMA " + p);
    const m = /^key = "x'([0-9a-f]{64})'"$/.exec(p);
    if (m) this.chave = m[1];
  }
  prepare(sql: string) {
    comandos.push(sql);
    return {
      get: () => {
        if (!this.chave) throw Object.assign(new Error("sem chave"), { code: "SQLITE_NOTADB" });
        if (fs.existsSync(this.arquivo)) {
          const c = fs.readFileSync(this.arquivo, "utf8");
          if (c !== "CIFRADO:" + this.chave) throw Object.assign(new Error("file is not a database"), { code: "SQLITE_NOTADB" });
        } else fs.writeFileSync(this.arquivo, "CIFRADO:" + this.chave);
        return { n: 0 };
      },
    };
  }
  close() { comandos.push("close"); }
}

let pasta: string;
let seq: number;
beforeEach(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aura-ap28-"));
  comandos.length = 0;
  seq = 0;
});
afterEach(() => fs.rmSync(pasta, { recursive: true, force: true }));

const DIA = new Date("2026-12-12T13:05:09.123Z");
function abrir(extra: Record<string, unknown> = {}) {
  return abrirBancoCifrado({
    pasta,
    Database: DatabaseFalso,
    safeStorage: cofreFalso(),
    plataforma: "win32",
    aleatorio: (n: number) => Buffer.alloc(n, ++seq),
    agora: () => DIA,
    ...extra,
  });
}
const arquivos = () => fs.readdirSync(pasta).sort();
const DB = () => path.join(pasta, "aura-local.db");

describe("abrir", () => {
  test("primeira vez: cria a chave (cifrada) e o banco", () => {
    const r = abrir();
    expect(r.db).toBeTruthy();
    expect(r.estado).toMatchObject({ pronto: true, recriado: false, filaPodeTerSidoPerdida: false });
    expect(arquivos()).toEqual(["aura-local.db", "banco.chave"]);
    const chave = fs.readFileSync(path.join(pasta, "banco.chave"), "utf8");
    expect(chave).not.toContain("01".repeat(32));
    expect(JSON.parse(chave).modo).toBe("cofre");
  });

  test("cifra e chave ANTES de qualquer outro comando", () => {
    abrir();
    expect(comandos.slice(0, 4)).toEqual([
      "PRAGMA cipher = 'sqlcipher'",
      "PRAGMA legacy = 4",
      `PRAGMA key = "x'${"01".repeat(32)}'"`,
      "SELECT count(*) AS n FROM sqlite_master",
    ]);
  });

  test("segunda vez: mesma chave, nada muda", () => {
    abrir();
    const r = abrir();
    expect(r.estado).toMatchObject({ pronto: true, recriado: false });
    expect(seq).toBe(1); // não gerou outra chave
    expect(arquivos()).toEqual(["aura-local.db", "banco.chave"]);
  });

  test("sem cofre (Linux sem chaveiro): recusa e não toca em nada", () => {
    const r = abrir({ safeStorage: { ...cofreFalso(), getSelectedStorageBackend: () => "basic_text" }, plataforma: "linux" });
    expect(r.db).toBeNull();
    expect(r.estado).toEqual({ pronto: false, codigo: "COFRE_INDISPONIVEL" });
    expect(arquivos()).toEqual([]);
  });

  test("modo de desenvolvimento (semCofre): abre sem cofre, chave marcada", () => {
    const r = abrir({ safeStorage: null, plataforma: "linux", semCofre: true });
    expect(r.estado.pronto).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(pasta, "banco.chave"), "utf8")).modo).toBe("sem-cofre");
    // App normal depois: recusa o arquivo de desenvolvimento e não mexe no banco.
    const r2 = abrir();
    expect(r2.db).toBeNull();
    expect(r2.estado.codigo).toBe("CHAVE_SEM_COFRE_RECUSADA");
    expect(arquivos()).toEqual(["aura-local.db", "banco.chave"]);
  });

  test("chave sumiu: banco vai para o lado (não apaga), nasce outro, estado avisa", () => {
    abrir();
    fs.writeFileSync(DB() + "-wal", "wal");
    fs.unlinkSync(path.join(pasta, "banco.chave"));
    const r = abrir();
    expect(r.estado).toMatchObject({ pronto: true, recriado: true, motivo: CHAVE_PERDIDA, filaPodeTerSidoPerdida: true, quando: DIA.toISOString() });
    const lado = nomeDeLado("aura-local.db", DIA);
    expect(arquivos()).toEqual(["aura-local.db", lado, lado + "-wal", "banco.chave"].sort());
    expect(fs.readFileSync(path.join(pasta, lado), "utf8")).toBe("CIFRADO:" + "01".repeat(32));
    expect(fs.readFileSync(DB(), "utf8")).toBe("CIFRADO:" + "02".repeat(32));
  });

  test("chave estragada: chave e banco vão para o lado", () => {
    abrir();
    fs.writeFileSync(path.join(pasta, "banco.chave"), "{lixo");
    const r = abrir();
    expect(r.estado).toMatchObject({ recriado: true, motivo: "CHAVE_ILEGIVEL", filaPodeTerSidoPerdida: true });
    expect(arquivos()).toEqual(["aura-local.db", nomeDeLado("aura-local.db", DIA), "banco.chave", nomeDeLado("banco.chave", DIA)].sort());
    expect(fs.readFileSync(path.join(pasta, nomeDeLado("banco.chave", DIA)), "utf8")).toBe("{lixo");
  });

  test("cofre de outro usuário não abre a chave: recria sem apagar", () => {
    abrir();
    const r = abrir({ safeStorage: cofreFalso("outro") });
    expect(r.estado).toMatchObject({ recriado: true, motivo: "CHAVE_ILEGIVEL" });
    expect(arquivos()).toContain(nomeDeLado("aura-local.db", DIA));
  });

  test("chave lida não abre o banco (NOTADB): banco vai para o lado", () => {
    fs.writeFileSync(DB(), "SQLite format 3 de outro lugar");
    // Sem banco.chave mas com banco: é CHAVE_PERDIDA. Para cair no NOTADB,
    // cria a chave antes e troca o banco.
    fs.rmSync(DB());
    abrir();
    fs.writeFileSync(DB(), "outro conteúdo");
    const r = abrir();
    expect(r.estado).toMatchObject({ recriado: true, motivo: BANCO_ILEGIVEL, filaPodeTerSidoPerdida: true });
    expect(fs.readFileSync(path.join(pasta, nomeDeLado("aura-local.db", DIA)), "utf8")).toBe("outro conteúdo");
  });

  test("erro que não é de chave (disco, permissão) sobe e não move nada", () => {
    abrir();
    class Quebrado extends DatabaseFalso {
      prepare(): any { throw Object.assign(new Error("disk I/O error"), { code: "SQLITE_IOERR" }); }
    }
    expect(() => abrir({ Database: Quebrado })).toThrow("disk I/O error");
    expect(arquivos()).toEqual(["aura-local.db", "banco.chave"]);
  });

  test("abrirComChave fecha a conexão quando a chave não serve", () => {
    fs.writeFileSync(DB(), "outro");
    expect(() => abrirComChave(DatabaseFalso, DB(), Buffer.alloc(32, 9))).toThrow(expect.objectContaining({ code: "SQLITE_NOTADB" }));
    expect(comandos[comandos.length - 1]).toBe("close");
  });

  test("estado para a tela não leva caminho de arquivo", () => {
    abrir();
    fs.unlinkSync(path.join(pasta, "banco.chave"));
    const pub = estadoPublico(abrir().estado);
    expect(pub).toEqual({ pronto: true, codigo: undefined, recriado: true, motivo: CHAVE_PERDIDA, filaPodeTerSidoPerdida: true, quando: DIA.toISOString() });
    expect(JSON.stringify(pub)).not.toContain(pasta);
  });
});

describe("cópia antes de migrar", () => {
  test("nome com versão e data, ordenável", () => {
    expect(carimbo(DIA)).toBe("20261212T130509Z");
    expect(nomeDoBackup(3, DIA)).toBe("aura-local-v3-20261212T130509Z.db");
  });

  test("ficam as 3 mais novas; arquivo que não é nosso fica", () => {
    const nomes = [
      "aura-local-v1-20261201T000000Z.db",
      "aura-local-v2-20261205T000000Z.db",
      "aura-local-v3-20261210T000000Z.db",
      "aura-local-v4-20261212T000000Z.db",
      "aura-local-v1-20261130T000000Z.db",
      "anotacao.txt",
    ];
    expect(backupsParaApagar(nomes).sort()).toEqual(["aura-local-v1-20261130T000000Z.db", "aura-local-v1-20261201T000000Z.db"]);
    expect(backupsParaApagar(nomes.slice(0, 3))).toEqual([]);
  });

  test("VACUUM INTO na pasta backups e rotação", () => {
    const pastaB = path.join(pasta, "backups");
    fs.mkdirSync(pastaB);
    for (const d of ["20261201", "20261202", "20261203"]) fs.writeFileSync(path.join(pastaB, `aura-local-v1-${d}T000000Z.db`), "x");
    const sqls: string[] = [];
    const db = { exec: (s: string) => { sqls.push(s); const m = /^VACUUM INTO '(.*)'$/.exec(s); if (m) fs.writeFileSync(m[1].replace(/''/g, "'"), "copia"); } };
    const destino = copiarAntesDeMigrar({ db, pasta, versao: 2, agora: () => DIA });
    expect(destino).toBe(path.join(pastaB, "aura-local-v2-20261212T130509Z.db"));
    expect(sqls).toEqual([`VACUUM INTO '${destino}'`]);
    expect(fs.readdirSync(pastaB).sort()).toEqual([
      "aura-local-v1-20261202T000000Z.db",
      "aura-local-v1-20261203T000000Z.db",
      "aura-local-v2-20261212T130509Z.db",
    ]);
  });

  test("caminho com aspas vira literal SQL seguro", () => {
    expect(literalSql("C:\\Users\\D'Ávila\\b.db")).toBe("'C:\\Users\\D''Ávila\\b.db'");
    expect(() => literalSql("a\0b")).toThrow();
  });
});

describe("quem pode falar com o banco", () => {
  const PERMITIDAS = ["app://aura"];
  function evento(url: string, { comPai = false, outroPrincipal = false } = {}) {
    const quadro: any = { url, parent: comPai ? { url: "app://aura/" } : null };
    return { senderFrame: quadro, sender: { mainFrame: outroPrincipal ? { url } : quadro } };
  }
  test("janela principal do app: sim", () => {
    expect(remetenteValido(evento("app://aura/vendas"), PERMITIDAS)).toBe(true);
  });
  test("iframe, outra origem, quadro que não é o principal, sem quadro: não", () => {
    expect(remetenteValido(evento("app://aura/x", { comPai: true }), PERMITIDAS)).toBe(false);
    expect(remetenteValido(evento("app://aura/x", { outroPrincipal: true }), PERMITIDAS)).toBe(false);
    expect(remetenteValido(evento("https://getaura.com.br/"), PERMITIDAS)).toBe(false);
    expect(remetenteValido(evento("app://outro/"), PERMITIDAS)).toBe(false);
    expect(remetenteValido(evento("about:blank"), PERMITIDAS)).toBe(false);
    expect(remetenteValido({ senderFrame: null }, PERMITIDAS)).toBe(false);
    expect(remetenteValido(undefined, PERMITIDAS)).toBe(false);
  });
  test("servidor do Expo só quando está na lista (desenvolvimento)", () => {
    expect(remetenteValido(evento("http://localhost:8081/"), PERMITIDAS)).toBe(false);
    expect(remetenteValido(evento("http://localhost:8081/"), ["app://aura", "http://localhost:8081"])).toBe(true);
  });
});
