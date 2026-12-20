// ============================================================
// Botão de atualizar (PWA) — a lógica sem React.
//
// O bug que isto fecha: no app INSTALADO não existe barra de endereço, logo
// não existe F5. Quem abriu o app na segunda podia ficar a semana toda com o
// bundle da segunda, sem nenhum jeito de sair dele. O botão compara o hash
// do entry-<hash>.js que está rodando com o que o servidor serve.
//
// O que aqui segura:
//   1. ler o hash rodando (script tag) e o hash servido (HTML de "/");
//   2. "indisponivel" quando NÃO dá para comparar — sem hash (Expo em dev,
//      nativo), offline, fetch bloqueado, resposta ruim. Nunca inventar um
//      "tem versão nova" e recarregar à toa;
//   3. o reload acontece mesmo quando o service worker dá erro OU trava:
//      rede ruim não pode segurar o que o usuário pediu;
//   4. a leitura de versão é UMA só — o UpdateBanner (o aviso automático,
//      desligado de 11/07 a 05/11/2026 e religado com freios) usa este
//      mesmo serviço, e o botão em Configurações continua existindo.
// ============================================================
import fs from "fs";
import path from "path";
import {
  atualizacaoLiberada,
  atualizarAgora,
  hashCarregado,
  hashServido,
  hotfixServido,
  LIMITE_DO_SW_MS,
  verificarAtualizacao,
  VERSION_URL,
} from "@/services/atualizarApp";

// A janela de fim de ano foi cancelada pelo Caio em 18/12/2026 e a lista real
// está vazia. O mecanismo continua testado com esta janela de exemplo.
jest.mock("@/constants/janelasDeCongelamento.json", () => ({
  janelas: [{ inicio: "2026-12-20", fim: "2027-01-02", motivo: "Exemplo" }],
}));

const HASH_RODANDO = "aaaa1111";
const HASH_SERVIDO = "bbbb2222";
// Relógio fixo: fora e dentro da janela de exemplo (20/12/2026 a 02/01/2027).
const FORA_DA_JANELA = new Date("2026-10-13T12:00:00-03:00");
const DENTRO_DA_JANELA = new Date("2026-12-25T12:00:00-03:00");

function htmlServindo(hash: string): string {
  return `<!DOCTYPE html><html><body><script src="/_expo/static/js/web/entry-${hash}.js" defer></script></body></html>`;
}

/** Uma janela de mentira: o serviço só toca no que está aqui. */
function janelaFalsa(opcoes: {
  hashRodando?: string | null;
  semDocumento?: boolean;
  reload?: jest.Mock;
  serviceWorker?: any;
}) {
  const doc = opcoes.semDocumento
    ? undefined
    : {
        querySelectorAll: () => {
          const scripts: any[] = [{ getAttribute: () => "/_expo/static/js/web/runtime.js" }];
          if (opcoes.hashRodando) {
            scripts.push({ getAttribute: () => `/_expo/static/js/web/entry-${opcoes.hashRodando}.js` });
          }
          return scripts;
        },
      };
  return {
    document: doc,
    location: { reload: opcoes.reload || jest.fn() },
    navigator: opcoes.serviceWorker ? { serviceWorker: opcoes.serviceWorker } : {},
  };
}

function respostaOk(html: string) {
  return { ok: true, text: () => Promise.resolve(html) };
}

describe("hashCarregado: a versão que ESTÁ rodando", () => {
  test("acha o hash na script tag, ignorando os outros scripts", () => {
    const w = janelaFalsa({ hashRodando: HASH_RODANDO });
    expect(hashCarregado({ w })).toBe(HASH_RODANDO);
  });

  test("sem entry-<hash>.js na página (Expo em dev) → null", () => {
    expect(hashCarregado({ w: janelaFalsa({ hashRodando: null }) })).toBeNull();
  });

  test("sem documento (nativo) → null, sem explodir", () => {
    expect(hashCarregado({ w: janelaFalsa({ semDocumento: true }) })).toBeNull();
    expect(hashCarregado({ w: null })).toBeNull();
  });

  test("no jsdom de verdade, lê a script tag do documento", () => {
    const sc = document.createElement("script");
    sc.setAttribute("src", `/_expo/static/js/web/entry-${HASH_RODANDO}.js`);
    document.head.appendChild(sc);
    try {
      expect(hashCarregado()).toBe(HASH_RODANDO);
    } finally {
      sc.remove();
    }
  });
});

describe("hashServido: a versão que o servidor SERVE", () => {
  test("lê o hash do HTML de '/' e pede sem cache", async () => {
    const buscar = jest.fn().mockResolvedValue(respostaOk(htmlServindo(HASH_SERVIDO)));
    await expect(hashServido({ w: janelaFalsa({}), buscar })).resolves.toBe(HASH_SERVIDO);
    expect(buscar).toHaveBeenCalledWith("/", { cache: "no-store" });
  });

  test("resposta ruim, HTML sem hash ou fetch que rejeita → null", async () => {
    const w = janelaFalsa({});
    await expect(hashServido({ w, buscar: jest.fn().mockResolvedValue({ ok: false, text: () => Promise.resolve("") }) })).resolves.toBeNull();
    await expect(hashServido({ w, buscar: jest.fn().mockResolvedValue(respostaOk("<html></html>")) })).resolves.toBeNull();
    await expect(hashServido({ w, buscar: jest.fn().mockRejectedValue(new Error("offline")) })).resolves.toBeNull();
  });

  test("sem fetch nenhum → null, sem lançar", async () => {
    await expect(hashServido({ w: janelaFalsa({}), buscar: undefined })).resolves.toBeNull();
  });
});

describe("verificarAtualizacao", () => {
  test("hashes iguais → atualizado", async () => {
    const w = janelaFalsa({ hashRodando: HASH_RODANDO });
    const buscar = jest.fn().mockResolvedValue(respostaOk(htmlServindo(HASH_RODANDO)));
    await expect(verificarAtualizacao({ w, buscar })).resolves.toBe("atualizado");
  });

  test("hashes diferentes → nova", async () => {
    const w = janelaFalsa({ hashRodando: HASH_RODANDO });
    const buscar = jest.fn().mockResolvedValue(respostaOk(htmlServindo(HASH_SERVIDO)));
    await expect(verificarAtualizacao({ w, buscar, agora: FORA_DA_JANELA })).resolves.toBe("nova");
  });

  test("sem hash rodando → indisponivel, e nem chega a bater no servidor", async () => {
    const buscar = jest.fn();
    const w = janelaFalsa({ hashRodando: null });
    await expect(verificarAtualizacao({ w, buscar })).resolves.toBe("indisponivel");
    expect(buscar).not.toHaveBeenCalled();
  });

  test("offline → indisponivel (não é 'nova': recarregar aqui daria a página offline)", async () => {
    const w = janelaFalsa({ hashRodando: HASH_RODANDO });
    const buscar = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(verificarAtualizacao({ w, buscar })).resolves.toBe("indisponivel");
  });
});

/** Servidor de mentira: "/" serve um HTML, "/version.json" serve o que vier. */
function servidor(opcoes: { hash: string; versao?: any; versaoQuebrada?: boolean; versao404?: boolean }) {
  return jest.fn().mockImplementation(async (url: string) => {
    if (url === VERSION_URL) {
      if (opcoes.versao404) return { ok: false, text: () => Promise.resolve("") };
      if (opcoes.versaoQuebrada) return respostaOk("<html>nao e json</html>");
      return respostaOk(JSON.stringify(opcoes.versao));
    }
    return respostaOk(htmlServindo(opcoes.hash));
  });
}

describe("janela de congelamento: verificarAtualizacao", () => {
  const w = () => janelaFalsa({ hashRodando: HASH_RODANDO });

  test("FORA da janela, versão nova segue sendo 'nova' e nem olha o version.json", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    await expect(verificarAtualizacao({ w: w(), buscar, agora: FORA_DA_JANELA })).resolves.toBe("nova");
    expect(buscar).not.toHaveBeenCalledWith(VERSION_URL, expect.anything());
  });

  test("DENTRO da janela, versão nova SEM hotfix → pausada", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    await expect(verificarAtualizacao({ w: w(), buscar, agora: DENTRO_DA_JANELA })).resolves.toBe("pausada");
  });

  test("DENTRO da janela, versão nova COM hotfix → nova", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: true } });
    await expect(verificarAtualizacao({ w: w(), buscar, agora: DENTRO_DA_JANELA })).resolves.toBe("nova");
    expect(buscar).toHaveBeenCalledWith(VERSION_URL, { cache: "no-store" });
  });

  test("DENTRO da janela, sem version.json / quebrado / de outro bundle → pausada (na dúvida, congelado)", async () => {
    for (const buscar of [
      servidor({ hash: HASH_SERVIDO, versao404: true }),
      servidor({ hash: HASH_SERVIDO, versaoQuebrada: true }),
      servidor({ hash: HASH_SERVIDO, versao: { hash: "cccc3333", hotfix: true } }),
      servidor({ hash: HASH_SERVIDO, versao: { hotfix: true } }),
      servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: "true" } }),
      jest.fn().mockImplementation(async (url: string) => {
        if (url === VERSION_URL) throw new Error("offline");
        return respostaOk(htmlServindo(HASH_SERVIDO));
      }),
    ]) {
      await expect(verificarAtualizacao({ w: w(), buscar, agora: DENTRO_DA_JANELA })).resolves.toBe("pausada");
    }
  });

  test("DENTRO da janela, 'atualizado' e 'indisponivel' continuam iguais", async () => {
    const igual = servidor({ hash: HASH_RODANDO, versao: { hash: HASH_RODANDO, hotfix: false } });
    await expect(verificarAtualizacao({ w: w(), buscar: igual, agora: DENTRO_DA_JANELA })).resolves.toBe("atualizado");
    const offline = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(verificarAtualizacao({ w: w(), buscar: offline, agora: DENTRO_DA_JANELA })).resolves.toBe("indisponivel");
  });

  test("a borda de entrada: 19/12 23h59 libera; 20/12 00h00 já pausa", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2026-12-19T23:59:59-03:00") }),
    ).resolves.toBe("nova");
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2026-12-20T00:00:00-03:00") }),
    ).resolves.toBe("pausada");
  });

  test("a borda de saída: 02/01 23h59 ainda pausa; 03/01 00h00 libera", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2027-01-02T23:59:59-03:00") }),
    ).resolves.toBe("pausada");
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2027-01-03T00:00:00-03:00") }),
    ).resolves.toBe("nova");
  });

  test("a Black Friday não pausa mais: 25/11 e 01/12/2026 trocam de versão", async () => {
    const buscar = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2026-11-25T12:00:00-03:00") }),
    ).resolves.toBe("nova");
    await expect(
      verificarAtualizacao({ w: w(), buscar, agora: new Date("2026-12-01T12:00:00-03:00") }),
    ).resolves.toBe("nova");
  });
});

describe("janela de congelamento: atualizacaoLiberada / hotfixServido", () => {
  test("fora da janela sempre libera; dentro, só hotfix do mesmo hash", async () => {
    const hotfix = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: true } });
    const comum = servidor({ hash: HASH_SERVIDO, versao: { hash: HASH_SERVIDO, hotfix: false } });
    const w = janelaFalsa({});
    await expect(atualizacaoLiberada(HASH_SERVIDO, { w, buscar: comum, agora: FORA_DA_JANELA })).resolves.toBe(true);
    await expect(atualizacaoLiberada(HASH_SERVIDO, { w, buscar: comum, agora: DENTRO_DA_JANELA })).resolves.toBe(false);
    await expect(atualizacaoLiberada(HASH_SERVIDO, { w, buscar: hotfix, agora: DENTRO_DA_JANELA })).resolves.toBe(true);
    await expect(hotfixServido(HASH_SERVIDO, { w, buscar: undefined })).resolves.toBe(false);
  });
});

describe("atualizarAgora: recarrega, doa a quem doer", () => {
  test("pede update() ao service worker antes de recarregar", async () => {
    const reload = jest.fn();
    const update = jest.fn().mockResolvedValue(undefined);
    const w = janelaFalsa({ reload, serviceWorker: { getRegistration: jest.fn().mockResolvedValue({ update }) } });
    await atualizarAgora({ w });
    expect(update).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  test("sem service worker, recarrega do mesmo jeito", async () => {
    const reload = jest.fn();
    await atualizarAgora({ w: janelaFalsa({ reload }) });
    expect(reload).toHaveBeenCalled();
  });

  test("service worker que rejeita não segura o reload", async () => {
    const reload = jest.fn();
    const w = janelaFalsa({ reload, serviceWorker: { getRegistration: jest.fn().mockRejectedValue(new Error("nope")) } });
    await atualizarAgora({ w });
    expect(reload).toHaveBeenCalled();
  });

  test("update() que TRAVA não segura o reload (limite de tempo)", async () => {
    jest.useFakeTimers();
    try {
      const reload = jest.fn();
      const update = jest.fn().mockReturnValue(new Promise(() => {})); // nunca resolve
      const w = janelaFalsa({ reload, serviceWorker: { getRegistration: jest.fn().mockResolvedValue({ update }) } });
      const p = atualizarAgora({ w });
      // deixa os micro-tasks andarem até o update() ser chamado
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(LIMITE_DO_SW_MS + 10);
      await p;
      expect(reload).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("uma leitura de versão só, e o aviso automático voltou com freios (05/11/2026)", () => {
  const RAIZ = path.join(__dirname, "..");
  const ler = (...p: string[]) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");
  const BANNER = ler("components", "UpdateBanner.tsx");

  test("UpdateBanner consome o serviço e não tem uma segunda cópia da leitura", () => {
    expect(BANNER).toMatch(/import \{ atualizacaoLiberada, atualizarAgora, builtAtServido, hashCarregado, hashServido \} from "@\/services\/atualizarApp";/);
    expect(BANNER).not.toMatch(/function (loadedEntryHash|servedEntryHash)/);
    expect(BANNER).not.toMatch(/_expo\/static/);
  });

  test("o aviso automático está LIGADO, com os freios de utils/avisoDeAtualizacao (05/11/2026)", () => {
    // Ficou desligado de 11/07 a 05/11/2026 (bundle único: toast o dia
    // inteiro). Voltou porque a Lulume imprimiu horas com o app velho sem
    // ninguém perceber. Os freios (30 min de vida, "Agora não" por 24 h)
    // estão em __tests__/avisoDeAtualizacao.test.ts.
    expect(BANNER).toMatch(/const ENABLED = true;/);
    expect(BANNER).toMatch(/deveAvisar\(\{ carregado: baseline\.current, servido: served, builtAt, silenciadoAte: silenciadoAte\(\), agora \}\)/);
    expect(BANNER).toMatch(/onPress=\{\(\) => \{ atualizarAgora\(\); \}\}/);
    expect(BANNER).not.toMatch(/window\.location\.reload/);
  });

  test("as duas Configurações montam a linha, com o mesmo hook e o mesmo texto", () => {
    for (const arq of [
      ["components", "screens", "configuracoes", "AuraNoCelularCard.tsx"],
      ["components", "karate", "AuraNoCelularKarateCard.tsx"],
    ]) {
      const src = ler(...arq);
      expect(src).toMatch(/import \{ detalheDaAtualizacao, rotuloDaAtualizacao, useAtualizarApp \} from "@\/hooks\/useAtualizarApp";/);
      expect(src).toMatch(/<LinhaDeAtualizacao \/>/);
      expect(src).toMatch(/Vers[aã]o do app/);
      // A frase é do hook; nenhuma cópia de texto solta no card.
      expect(src).toMatch(/\{detalheDaAtualizacao\(estado\)\}/);
      expect(src).toMatch(/\{rotuloDaAtualizacao\(estado\)\}/);
    }
  });

  test("a linha fica FORA do estado de instalação: a aba do navegador também envelhece", () => {
    const varejo = ler("components", "screens", "configuracoes", "AuraNoCelularCard.tsx");
    // Um <Card> só, com a linha depois do conteúdo dos quatro estados.
    expect(varejo).toMatch(/\{conteudo\}/);
    expect(varejo.match(/<LinhaDeAtualizacao \/>/g)).toHaveLength(1);
    const karate = ler("components", "karate", "AuraNoCelularKarateCard.tsx");
    expect(karate.match(/<LinhaDeAtualizacao \/>/g)).toHaveLength(1);
    expect(karate.indexOf("<LinhaDeAtualizacao />")).toBeGreaterThan(karate.indexOf("podeInstalar || ehIphone"));
  });

  test("o Karatê não importa os tokens violeta do painel para a linha nova", () => {
    const karate = ler("components", "karate", "AuraNoCelularKarateCard.tsx");
    expect(karate).not.toMatch(/from "@\/constants\/colors"/);
  });

  test("ninguém promete mais que 'atualizações chegam sozinhas'", () => {
    // Elas chegam, mas só na próxima abertura de verdade — e é exatamente o
    // que o botão existe para resolver.
    for (const arq of [
      ["components", "screens", "configuracoes", "AuraNoCelularCard.tsx"],
      ["components", "karate", "AuraNoCelularKarateCard.tsx"],
    ]) {
      // Só o JSX: o cabeçalho do arquivo CITA a frase para explicar por que
      // ela saiu, e essa citação tem de continuar valendo.
      const jsx = ler(...arq).split("export function")[1] || "";
      expect(jsx).toBeTruthy();
      expect(jsx).not.toMatch(/Atualiza[cç][oõ]es chegam sozinhas/);
    }
  });
});
