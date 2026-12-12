/**
 * @jest-environment node
 */
// ============================================================
// ap-23 (12/12/2026): o que a janela do app para PC pode abrir e pedir
// (desktop/src/regrasDaJanela.js). Segura: a janela nunca sai de
// app://aura; link de fora vai para o navegador (só http/https); a
// impressão de hoje (window.open("") e blob:) segue funcionando;
// permissões negadas, menos copiar e câmera sem microfone.
// ============================================================
// eslint-disable-next-line @typescript-eslint/no-var-requires
const regras = require("../../desktop/src/regrasDaJanela");
const { ORIGEM_DO_APP, origemDe, origensPermitidas, podeNavegarNaJanela, podeAbrirNoNavegador, decidirJanelaNova, podeDarPermissao } = regras;

const SO_APP = origensPermitidas(null);
const COM_DEV = origensPermitidas("http://localhost:8081");

describe("origem", () => {
  test("app://aura e http(s)", () => {
    expect(ORIGEM_DO_APP).toBe("app://aura");
    expect(origemDe("app://aura/pdv?x=1")).toBe("app://aura");
    expect(origemDe("https://app.getaura.com.br/login")).toBe("https://app.getaura.com.br");
    expect(origemDe("lixo")).toBeNull();
    expect(origemDe("about:blank")).toBeNull();
  });

  test("dev: só entra a origem http(s) do servidor do Expo", () => {
    expect(SO_APP).toEqual(["app://aura"]);
    expect(COM_DEV).toEqual(["app://aura", "http://localhost:8081"]);
    expect(origensPermitidas("file:///c/x")).toEqual(["app://aura"]);
    expect(origensPermitidas("javascript:alert(1)")).toEqual(["app://aura"]);
  });
});

describe("navegar dentro da janela", () => {
  test("só o app", () => {
    expect(podeNavegarNaJanela("app://aura/", SO_APP)).toBe(true);
    expect(podeNavegarNaJanela("app://aura/produtos/1", SO_APP)).toBe(true);
    for (const url of [
      "https://app.getaura.com.br/",
      "https://evil.com/",
      "app://aura.evil/",
      "app://outro/",
      "file:///C:/Windows/win.ini",
      "javascript:alert(1)",
      "data:text/html,<script>1</script>",
      "http://localhost:8081/",
      "",
    ]) expect(podeNavegarNaJanela(url, SO_APP)).toBe(false);
  });

  test("dev: o servidor do Expo também", () => {
    expect(podeNavegarNaJanela("http://localhost:8081/pdv", COM_DEV)).toBe(true);
    expect(podeNavegarNaJanela("http://localhost:9999/", COM_DEV)).toBe(false);
  });
});

describe("abrir no navegador do computador", () => {
  test("só http e https", () => {
    expect(podeAbrirNoNavegador("https://wa.me/5511999999999")).toBe(true);
    expect(podeAbrirNoNavegador("http://exemplo.com")).toBe(true);
    for (const url of ["file:///C:/x.exe", "javascript:alert(1)", "smb://servidor/x", "ms-settings:", "mailto:a@b.c", "lixo", ""]) {
      expect(podeAbrirNoNavegador(url)).toBe(false);
    }
  });
});

describe("janela nova (window.open / target=_blank)", () => {
  test("de fora: navegador", () => {
    expect(decidirJanelaNova("https://wa.me/55119", SO_APP)).toBe("navegador");
    expect(decidirJanelaNova("https://app.getaura.com.br/karate/verify/x", SO_APP)).toBe("navegador");
  });

  test("impressão de hoje: janela do app", () => {
    expect(decidirJanelaNova("", SO_APP)).toBe("janela-do-app");
    expect(decidirJanelaNova("about:blank", SO_APP)).toBe("janela-do-app");
    expect(decidirJanelaNova("blob:app://aura/2f1c-uuid", SO_APP)).toBe("janela-do-app");
    expect(decidirJanelaNova("app://aura/nfce/123", SO_APP)).toBe("janela-do-app");
  });

  test("o resto: negado", () => {
    for (const url of ["file:///C:/x.exe", "javascript:alert(1)", "data:text/html,x", "blob:https://evil.com/x", "about:config", "ms-settings:"]) {
      expect(decidirJanelaNova(url, SO_APP)).toBe("negar");
    }
  });
});

describe("permissões", () => {
  test("copiar e câmera (sem microfone), só para o app", () => {
    expect(podeDarPermissao("clipboard-sanitized-write", "app://aura/", {}, SO_APP)).toBe(true);
    expect(podeDarPermissao("media", "app://aura/pdv", { mediaTypes: ["video"] }, SO_APP)).toBe(true);
    expect(podeDarPermissao("media", "app://aura/pdv", { mediaTypes: ["video", "audio"] }, SO_APP)).toBe(false);
    expect(podeDarPermissao("media", "app://aura/pdv", { mediaTypes: ["audio"] }, SO_APP)).toBe(false);
    expect(podeDarPermissao("media", "https://evil.com/", { mediaTypes: ["video"] }, SO_APP)).toBe(false);
  });

  test("o resto: negado", () => {
    for (const p of ["notifications", "geolocation", "midi", "midiSysex", "pointerLock", "fullscreen", "openExternal", "clipboard-read", "hid", "serial", "usb", "unknown"]) {
      expect(podeDarPermissao(p, "app://aura/", {}, SO_APP)).toBe(false);
    }
  });
});
