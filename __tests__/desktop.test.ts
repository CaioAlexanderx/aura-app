// ============================================================
// ap-23 (12/12/2026): o painel sabe que está no app para PC, e o backend
// também. Segura:
//   1. lib/desktop: window.auraDesktop (posto pelo desktop/src/preload.js)
//      → ehDesktop / versaoDesktop / cabecalhoDoDesktop; lixo vira null;
//   2. services/api: X-Aura-App = "desktop/<versao>" no request(), no
//      /auth/refresh e no /auth/logout, com o refresh token no CORPO (o
//      cookie SameSite=Strict não sai de app://aura, Aura-backend#1230);
//   3. navegador comum: nenhum cabeçalho a mais (igual a antes); PWA
//      continua "standalone".
// ============================================================
let mockInstalado = false;
jest.mock("@/services/instalarApp", () => ({ estaInstalado: () => mockInstalado }));

import { ehDesktop, versaoDesktop, cabecalhoDoDesktop, distribuicaoDesktop } from "@/lib/desktop";
import { request, setTokenGetter, setOnUnauthorized, setSessaoDoRefresh, encerrarSessaoNoServidor, valorDoXAuraApp } from "@/services/api";

const resposta = (status: number, body: any = {}) =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) } as any);

function porDesktop(valor: any) {
  if (valor === undefined) delete (window as any).auraDesktop;
  else (window as any).auraDesktop = valor;
}

afterEach(() => { porDesktop(undefined); mockInstalado = false; });

describe("lib/desktop", () => {
  test("fora do app para PC: false/null", () => {
    expect(ehDesktop()).toBe(false);
    expect(versaoDesktop()).toBeNull();
    expect(cabecalhoDoDesktop()).toBeNull();
    expect(ehDesktop(undefined)).toBe(false);
    expect(ehDesktop(null)).toBe(false);
  });

  test("dentro do app para PC", () => {
    porDesktop(Object.freeze({ plataforma: "win32", versao: "0.1.0", ehDesktop: true }));
    expect(ehDesktop()).toBe(true);
    expect(versaoDesktop()).toBe("0.1.0");
    expect(cabecalhoDoDesktop()).toBe("desktop/0.1.0");
  });

  test("objeto que não é o do preload não conta", () => {
    porDesktop({ versao: "1.0.0" });
    expect(ehDesktop()).toBe(false);
    porDesktop({ ehDesktop: "sim", versao: "1.0.0" });
    expect(ehDesktop()).toBe(false);
  });

  test("versão estranha: sem versão no cabeçalho, mas segue desktop", () => {
    for (const v of ["", " ", "1.0.0; drop", "x".repeat(40), "../1", ".1", 7, null]) {
      porDesktop({ ehDesktop: true, versao: v, plataforma: "win32" });
      expect(versaoDesktop()).toBeNull();
      expect(cabecalhoDoDesktop()).toBe("desktop");
    }
    porDesktop({ ehDesktop: true, versao: "1.4.0-beta.2", plataforma: "darwin" });
    expect(cabecalhoDoDesktop()).toBe("desktop/1.4.0-beta.2");
  });

  test("janela passada à mão (para quem não tem window)", () => {
    expect(ehDesktop({ auraDesktop: { ehDesktop: true, versao: "2.0.0" } })).toBe(true);
    expect(versaoDesktop({})).toBeNull();
  });
});

describe("lib/desktop: de onde veio o app (Microsoft Store)", () => {
  test("loja, instalador, casca antiga e fora do app", () => {
    expect(distribuicaoDesktop({ auraDesktop: { ehDesktop: true, versao: "0.2.0", distribuicao: "loja" } })).toBe("loja");
    expect(distribuicaoDesktop({ auraDesktop: { ehDesktop: true, versao: "0.2.0", distribuicao: "instalador" } })).toBe("instalador");
    expect(distribuicaoDesktop({ auraDesktop: { ehDesktop: true, versao: "0.1.0" } })).toBe("instalador");
    expect(distribuicaoDesktop({ auraDesktop: { ehDesktop: true, distribuicao: "outra" } })).toBe("instalador");
    expect(distribuicaoDesktop({})).toBeNull();
  });
});

describe("X-Aura-App nas chamadas ao backend", () => {
  const estado: any = {};
  let chamadas: { url: string; init: any }[];

  beforeEach(() => {
    for (const k of Object.keys(estado)) delete estado[k];
    Object.assign(estado, { token: "access-velho", refreshToken: "refresh-1" });
    window.localStorage.clear();
    setTokenGetter(() => estado.token);
    setSessaoDoRefresh({ getState: () => estado, setState: (p: any) => Object.assign(estado, p) });
    setOnUnauthorized(jest.fn());
    chamadas = [];
    (global as any).fetch = jest.fn((url: string, init: any) => {
      chamadas.push({ url, init });
      if (url.endsWith("/auth/refresh")) return resposta(200, { token: "access-novo", refresh_token: "refresh-2" });
      if (url.endsWith("/auth/logout")) return resposta(200, {});
      return estado.token === "access-novo" ? resposta(200, { ok: true }) : resposta(401);
    });
  });

  const cabecalho = (i: number) => (chamadas[i].init.headers as Record<string, string>)["X-Aura-App"];

  test("app para PC: desktop/<versao> no request e no refresh; refresh token no corpo", async () => {
    porDesktop({ ehDesktop: true, versao: "0.1.0", plataforma: "win32" });
    await request("/dashboard", { retry: 0 });
    expect(chamadas.map((c) => c.url.replace(/^.*\/api\/v1/, ""))).toEqual(["/dashboard", "/auth/refresh", "/dashboard"]);
    expect(cabecalho(0)).toBe("desktop/0.1.0");
    expect(cabecalho(1)).toBe("desktop/0.1.0");
    expect(cabecalho(2)).toBe("desktop/0.1.0");
    expect(JSON.parse(chamadas[1].init.body).refresh_token).toBe("refresh-1");
    // O refresh novo (prazo deslizante) fica guardado para a próxima vez.
    expect(estado.refreshToken).toBe("refresh-2");
  });

  test("app para PC: logout leva o cabeçalho e o refresh token no corpo", () => {
    porDesktop({ ehDesktop: true, versao: "0.1.0", plataforma: "win32" });
    encerrarSessaoNoServidor("refresh-9");
    expect(chamadas[0].url).toMatch(/\/auth\/logout$/);
    expect(cabecalho(0)).toBe("desktop/0.1.0");
    expect(JSON.parse(chamadas[0].init.body)).toEqual({ refresh_token: "refresh-9" });
  });

  test("navegador comum: nenhum X-Aura-App (igual a antes)", async () => {
    await request("/dashboard", { retry: 0 });
    encerrarSessaoNoServidor("refresh-9");
    expect(chamadas.length).toBe(4);
    for (let i = 0; i < chamadas.length; i++) expect(cabecalho(i)).toBeUndefined();
    expect(valorDoXAuraApp()).toBeNull();
  });

  test("PWA mockInstalado: continua standalone; logout sem cabeçalho (igual a antes)", async () => {
    mockInstalado = true;
    await request("/dashboard", { retry: 0 });
    expect(cabecalho(0)).toBe("standalone");
    expect(cabecalho(1)).toBe("standalone");
    encerrarSessaoNoServidor("refresh-9");
    expect(cabecalho(3)).toBeUndefined();
  });

  test("app para PC vence o standalone", () => {
    mockInstalado = true;
    porDesktop({ ehDesktop: true, versao: "0.1.0", plataforma: "win32" });
    expect(valorDoXAuraApp()).toBe("desktop/0.1.0");
  });
});
