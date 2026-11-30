// Guias do WhatsApp (27/11/2026): o texto e o alvo de cada balão (artboard GuiaPassos),
// o que cada pessoa já viu, o "comece aqui" do menu e o motor (pula alvo ausente, executa e avança pelo estado).
import React from "react";
import fs from "fs";
import path from "path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { guia1, guia3, guiaDe, MENU_GUIAS, type GuiaCtx } from "@/components/whatsapp/guias/guiasConteudo";
import { proximoGuia, rotuloVisto, lerVistos, gravarVistos } from "@/utils/waGuiasVistos";
import { podeVerAnuncio } from "@/components/whatsapp/guias/GuiaAnuncio";
import { posicionaBalao } from "@/components/whatsapp/guias/guiaVisual";
import { GuiaTour } from "@/components/whatsapp/guias/GuiaTour";
import { GuiaMenu } from "@/components/whatsapp/guias/GuiaMenu";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ usePathname: () => "/", useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ user: { id: "u1", is_staff: true }, company: {}, isDemo: false, consolidatedView: false }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set(["whatsapp", "clientes"]) }));
// A trava, simulada (desde a virada a constante é true): o anúncio é testado com ela fechada e aberta.
jest.mock("@/utils/whatsappOficialLiberado", () => require("../../helpers/travaSimulada").moduloComTrava(jest.requireActual("@/utils/whatsappOficialLiberado")));
import { setTrava } from "../../helpers/travaSimulada";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const montados: { root: Root; host: HTMLElement }[] = [];
/** Monta no DOM de verdade (os balões usam portal no body, que o renderer de teste não suporta). */
function monta(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  montados.push({ root, host });
  act(() => { root.render(el); });
  return { atualiza: (n: React.ReactElement) => act(() => { root.render(n); }), desmonta: () => act(() => { root.unmount(); }) };
}

const RAIZ = path.resolve(__dirname, "../../..");

function ctxBase(extra: Partial<GuiaCtx> = {}): GuiaCtx {
  return {
    companyId: "c1", lojaNome: "Lume Moda", status: { connected: false } as any, conectado: false, telefone: "",
    hubVisible: true, celular: false, produtosEnviados: 0, irPara: jest.fn(), ...extra,
  };
}

/** O guia da conversa só com os passos pedidos (os alvos que o teste põe na tela). */
function guiaCurto(ids: string[]) { const g = guia3(); return { ...g, passos: g.passos.filter((p) => ids.includes(p.id)) }; }

function alvo(chave: string, w = 120, h = 40) {
  const d = document.createElement("div");
  d.setAttribute("data-tour", chave);
  (d as any).getBoundingClientRect = () => ({ left: 100, top: 100, width: w, height: h, right: 100 + w, bottom: 100 + h, x: 100, y: 100 });
  (d as any).scrollIntoView = jest.fn();
  document.body.appendChild(d);
  return d;
}

afterEach(() => { montados.splice(0).forEach((m) => { try { act(() => { m.root.unmount(); }); } catch { /* ok */ } }); document.body.innerHTML = ""; try { localStorage.clear(); } catch { /* ok */ } jest.useRealTimers(); });

describe("o texto e o alvo de cada balão", () => {
  it("guia de conectar tem 3 passos; o de conversar, 6; não existe mais o de ligar as automáticas", () => {
    expect(guia1(false).passos).toHaveLength(3);
    expect(guia3().passos).toHaveLength(6);
    expect(require("@/components/whatsapp/guias/guiasConteudo").guia2).toBeUndefined();
  });
  it("alvos na ordem do artboard", () => {
    expect(guia1(false).passos.map((p) => p.alvo ?? "(centro)")).toEqual(["wa.conexao", "wa.conectar", "wa.conexao"]);
    expect(guia3().passos.map((p) => p.alvo)).toEqual(["wa.lista", "wa.janela", "wa.acoes", "wa.microfone", "wa.ligar_cadastro", "wa.convite"]);
  });
  it("textos finais (amostra literal do artboard)", () => {
    expect(guia1(false).passos[1].corpo).toBe("Na janela, escolha o WhatsApp Business que a loja já usa. O celular pede uma confirmação: faça por lá e volte para esta tela.");
    expect(guia3().passos[5].corpo).toBe("Um dia sem resposta da cliente fecha a conversa para a Aura. Para chamar de novo, mande pelo WhatsApp do celular, de graça: o que você mandar aparece aqui sozinho.");
    expect(guia1(false).passos[2].cta).toBe("Ver como usar a conversa");
    // nada de automáticas, saldos, avisos nem convite pago nos guias
    const todos = [guia1(false), guia1(true), guia3()].flatMap((g) => g.passos.map((p) => `${p.titulo} ${p.corpo}`)).join(" ");
    expect(todos).not.toMatch(/automátic|saldo|aviso|novidades|convite|Aurinha/i);
  });
  it("no celular o guia 1 vira um passo só", () => {
    const g = guia1(true);
    expect(g.passos).toHaveLength(1);
    expect(g.passos[0].corpo).toBe("Conecte pelo computador, a janela do Facebook não abre no celular.");
    expect(guiaDe(1, true).passos).toHaveLength(1);
  });
  it("todo alvo wa.* dos guias está marcado no código da tela", () => {
    const fontes = ["components", "app"].flatMap((d) => {
      const out: string[] = [];
      const anda = (dir: string) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
        if (e.name === "node_modules" || e.name === "__tests__") return;
        const f = path.join(dir, e.name);
        if (e.isDirectory()) anda(f); else if (/\.tsx?$/.test(e.name)) out.push(fs.readFileSync(f, "utf8"));
      });
      anda(path.join(RAIZ, d));
      return out;
    }).join("\n");
    const chaves = new Set<string>(["wa.guias", "nav.whatsapp", "nav.mais"]);
    [guia1(false), guia3()].forEach((g) => g.passos.forEach((p) => { if (p.alvo) chaves.add(p.alvo); }));
    chaves.forEach((k) => { expect(fontes).toContain(k); });
  });
});

describe("o que cada pessoa já viu", () => {
  it("guarda por pessoa e lê de volta", () => {
    gravarVistos("u1", { g1: 123, anuncio: 456 });
    expect(lerVistos("u1")).toEqual({ g1: 123, anuncio: 456 });
    expect(lerVistos("u2")).toEqual({});
    expect(lerVistos(null)).toEqual({});
  });
  it("storage torto não derruba", () => {
    localStorage.setItem("aura:wa-guias:v1:u3", "{nao e json");
    expect(lerVistos("u3")).toEqual({});
  });
  it("visto hoje, ontem, há N dias", () => {
    const agora = new Date(2026, 10, 27, 15, 0).getTime();
    expect(rotuloVisto(new Date(2026, 10, 27, 9, 0).getTime(), agora)).toBe("visto hoje");
    expect(rotuloVisto(new Date(2026, 10, 26, 23, 0).getTime(), agora)).toBe("visto ontem");
    expect(rotuloVisto(new Date(2026, 10, 24, 10, 0).getTime(), agora)).toBe("visto há 3 dias");
    expect(rotuloVisto(new Date(2026, 10, 5, 10, 0).getTime(), agora)).toBe("visto em 05/11");
  });
  it("comece aqui: sem número é o 1; conectado, o da conversa (3) e depois nenhum", () => {
    expect(proximoGuia(false, {}, [1, 3])).toBe(1);
    expect(proximoGuia(false, { g1: 1 }, [1, 3])).toBe(1);
    expect(proximoGuia(true, {}, [1, 3])).toBe(3);
    expect(proximoGuia(true, { g3: 1 }, [1, 3])).toBeNull();
    expect(proximoGuia(true, {}, [1])).toBeNull();
  });
});

describe("quem vê o anúncio", () => {
  const base = { user: { is_staff: true }, company: {}, consolidado: false, demo: false, modulos: new Set(["whatsapp", "clientes"]), jaVisto: false };
  it("equipe com WhatsApp no plano e permissão de Clientes", () => { expect(podeVerAnuncio(base)).toBe(true); });
  it("sem WhatsApp no plano ou sem permissão de Clientes, não", () => {
    expect(podeVerAnuncio({ ...base, modulos: new Set(["clientes"]) })).toBe(false);
    expect(podeVerAnuncio({ ...base, modulos: new Set(["whatsapp"]) })).toBe(false);
  });
  afterEach(() => setTrava(null));
  it("trava fechada: loja comum não vê; sandbox vê", () => {
    setTrava(false);
    expect(podeVerAnuncio({ ...base, user: { is_staff: false } })).toBe(false);
    expect(podeVerAnuncio({ ...base, user: { is_staff: false }, company: { is_sandbox: true } })).toBe(true);
  });
  it("trava aberta (a virada, constante de verdade): a loja comum com WhatsApp e Clientes vê; sem o módulo, não", () => {
    setTrava(null);
    expect(podeVerAnuncio({ ...base, user: { is_staff: false } })).toBe(true);
    expect(podeVerAnuncio({ ...base, user: { is_staff: false }, modulos: new Set(["clientes"]) })).toBe(false);
  });
  it("uma vez só, e nunca no demo nem no consolidado", () => {
    expect(podeVerAnuncio({ ...base, jaVisto: true })).toBe(false);
    expect(podeVerAnuncio({ ...base, demo: true })).toBe(false);
    expect(podeVerAnuncio({ ...base, consolidado: true })).toBe(false);
  });
});

describe("onde o balão cai", () => {
  it("à direita do menu quando cabe (artboard do anúncio)", () => {
    const p = posicionaBalao({ x: 10, y: 500, w: 228, h: 48 }, 1440, 900, 220, 380);
    expect(p.lado).toBe("right");
    expect(p.left).toBe(10 + 228 + 18);
  });
  it("no celular vai abaixo ou acima, nunca fora da tela", () => {
    const p = posicionaBalao({ x: 300, y: 780, w: 60, h: 50 }, 390, 844, 260, 400);
    expect(["top", "bottom"]).toContain(p.lado);
    expect(p.left).toBeGreaterThanOrEqual(16);
    expect(p.left + p.largura).toBeLessThanOrEqual(390 - 16);
  });
  it("sem alvo, no meio", () => { expect(posicionaBalao(null, 1000, 800, 200, 400).lado).toBe("centro"); });
});

describe("o menu de guias", () => {
  it("lista os dois, destaca o próximo e mostra o ✓ do que foi visto", () => {
    const ontem = Date.now() - 86400000;
    const t = monta(<GuiaMenu conectado vistos={{ g1: ontem }} hubVisible celular={false} onEscolher={jest.fn()} onFechar={jest.fn()} />);
    const txt = document.body.textContent || "";
    expect(txt).toContain("Por onde começar");
    expect(txt).toContain("Conectar o número da loja");
    expect(txt).toContain("comece aqui");
    expect(txt).toContain("visto ontem");
    expect(document.querySelector("[data-comece='1']")?.textContent).toContain("Como usar a conversa");
    expect(txt).not.toMatch(/automátic/i);
    // numeração do menu em sequência (1 e 2), mesmo com o guia da conversa guardado como 3
    expect(document.querySelector("[data-testid='wa-guia-item-3'] .wag-n")?.textContent).toBe("2");
    t.desmonta();
  });
  it("sem a aba Conversas o guia 3 não aparece", () => {
    const t = monta(<GuiaMenu conectado={false} vistos={{}} hubVisible={false} celular={false} onEscolher={jest.fn()} onFechar={jest.fn()} />);
    expect(document.querySelector("[data-testid='wa-guia-item-3']")).toBeNull();
    expect(document.querySelector("[data-testid='wa-guia-item-1']")).not.toBeNull();
    t.desmonta();
  });
  it("Esc fecha", () => {
    const onFechar = jest.fn();
    const t = monta(<GuiaMenu conectado vistos={{}} hubVisible celular={false} onEscolher={jest.fn()} onFechar={onFechar} />);
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(onFechar).toHaveBeenCalled();
    t.desmonta();
  });
  it("tem 2 guias descritos: conectar e conversar", () => { expect(MENU_GUIAS.map((g) => g.n)).toEqual([1, 3]); });
});

describe("o motor dos guias", () => {
  const passa = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

  it("mostra o contador, os três botões e troca a aba antes de procurar o alvo", () => {
    jest.useFakeTimers();
    alvo("wa.lista");
    const ctx = ctxBase();
    const onFim = jest.fn();
    const t = monta(<GuiaTour guia={guia3()} ctx={ctx} onFim={onFim} />);
    passa(700);
    expect(ctx.irPara).toHaveBeenCalledWith({ aba: "conversas" });
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("1 de 6");
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Suas conversas");
    expect(document.querySelector("[data-testid='guia-proximo']")?.textContent).toContain("Próximo");
    expect(document.querySelector("[data-testid='guia-pular']")?.textContent).toBe("Pular guia");
    expect(document.querySelector("[data-testid='guia-voltar']")).toBeNull(); // primeiro passo
    t.desmonta();
  });

  it("alvo ausente pula o passo (não cai no balão do meio)", () => {
    jest.useFakeTimers();
    alvo("wa.lista");
    // wa.microfone não existe; wa.ligar_cadastro existe
    alvo("wa.ligar_cadastro");
    const ctx = ctxBase();
    const t = monta(<GuiaTour guia={guiaCurto(["g3-lista", "g3-microfone", "g3-cadastro"])} ctx={ctx} onFim={jest.fn()} />);
    passa(700);
    act(() => { (document.querySelector("[data-testid='guia-proximo']") as HTMLElement).click(); });
    passa(3000);
    passa(700);
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("3 de 3");
    t.desmonta();
  });

  it("Esc fecha sem marcar o guia como feito", () => {
    jest.useFakeTimers();
    alvo("wa.lista");
    const onFim = jest.fn();
    const t = monta(<GuiaTour guia={guia3()} ctx={ctxBase()} onFim={onFim} />);
    passa(700);
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(onFim).toHaveBeenCalledWith({ feito: false });
    t.desmonta();
  });

  it("guia 1 já conectado pula direto para o 'Número conectado'", () => {
    jest.useFakeTimers();
    alvo("wa.conexao");
    const ctx = ctxBase({ conectado: true, telefone: "(11) 98765-0000" });
    const t = monta(<GuiaTour guia={guia1(false)} ctx={ctx} onFim={jest.fn()} />);
    passa(900);
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Número conectado");
    expect(document.querySelector("[data-testid='guia-numero-ligado']")?.textContent).toBe("(11) 98765-0000 ligado");
    t.desmonta();
  });

  it("guia 1: lista e botão verde no MESMO balão; acende com as duas conferências; clica o botão REAL; o passo seguinte espera o status", () => {
    jest.useFakeTimers();
    alvo("wa.conexao");
    const real = alvo("wa.conectar");
    const clicou = jest.fn();
    real.addEventListener("click", clicou);
    const t = monta(<GuiaTour guia={guia1(false)} ctx={ctxBase()} onFim={jest.fn()} />);
    passa(700);
    const acao = () => document.querySelector("[data-testid='guia-acao']") as HTMLButtonElement;
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("1 de 3");
    expect(acao().textContent).toBe("Conectar com o WhatsApp");
    expect(document.querySelector("[data-testid='guia-faco-depois']")?.textContent).toBe("Faço depois");
    expect(acao().disabled).toBe(true);
    act(() => { (document.querySelector("[data-testid='guia-chk-cel']") as HTMLElement).click(); });
    expect(acao().disabled).toBe(true);
    act(() => { (document.querySelector("[data-testid='guia-chk-fb']") as HTMLElement).click(); });
    expect(acao().disabled).toBe(false);
    act(() => { acao().click(); });
    expect(clicou).toHaveBeenCalledTimes(1);
    passa(700);
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Siga o que aparece no celular");
    expect(document.querySelector("[data-testid='guia-aguardando']")).not.toBeNull();
    alvo("wa.saldos");
    t.atualiza(<GuiaTour guia={guia1(false)} ctx={ctxBase({ conectado: true, telefone: "(11) 98765-0000" })} onFim={jest.fn()} />);
    passa(1500);
    passa(700);
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Número conectado");
    t.desmonta();
  });

  it("'Faço depois' fecha sem marcar o guia como feito", () => {
    jest.useFakeTimers();
    alvo("wa.conexao");
    const onFim = jest.fn();
    monta(<GuiaTour guia={guia1(false)} ctx={ctxBase()} onFim={onFim} />);
    passa(700);
    act(() => { (document.querySelector("[data-testid='guia-faco-depois']") as HTMLElement).click(); });
    expect(onFim).toHaveBeenCalledWith({ feito: false });
  });

  it("botão real desabilitado: o balão não finge que conectou", () => {
    jest.useFakeTimers();
    alvo("wa.conexao");
    const real = alvo("wa.conectar");
    real.setAttribute("aria-disabled", "true");
    const clicou = jest.fn();
    real.addEventListener("click", clicou);
    const t = monta(<GuiaTour guia={guia1(false)} ctx={ctxBase()} onFim={jest.fn()} />);
    passa(700);
    act(() => { (document.querySelector("[data-testid='guia-chk-cel']") as HTMLElement).click(); (document.querySelector("[data-testid='guia-chk-fb']") as HTMLElement).click(); });
    act(() => { (document.querySelector("[data-testid='guia-acao']") as HTMLElement).click(); });
    expect(clicou).not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid='guia-conectar-falhou']")).not.toBeNull();
    t.desmonta();
  });

  it("guia 3: o passo do produto avança pelo envio de verdade, não pelo clique", () => {
    jest.useFakeTimers();
    alvo("wa.acoes");
    const so = { ...guia3(), passos: guia3().passos.filter((p) => p.id === "g3-acoes") };
    const onFim = jest.fn();
    const t = monta(<GuiaTour guia={so} ctx={ctxBase({ produtosEnviados: 2 })} onFim={onFim} />);
    passa(700);
    expect(document.querySelector("[data-testid='guia-produto-espera']")).not.toBeNull();
    expect(document.querySelector("[data-testid='guia-produto-feito']")).toBeNull();
    t.atualiza(<GuiaTour guia={so} ctx={ctxBase({ produtosEnviados: 3 })} onFim={onFim} />);
    expect(document.querySelector("[data-testid='guia-produto-feito']")?.textContent).toContain("Foi, e de graça");
    t.desmonta();
  });
});

describe("teclado (acessibilidade no computador)", () => {
  const passa = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
  const tecla = (key: string, extra: any = {}) => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra })); });

  it("foco inicial no botão principal; Tab fica preso; setas voltam e avançam; Esc devolve o foco", () => {
    jest.useFakeTimers();
    alvo("wa.lista"); alvo("wa.microfone");
    const origem = document.createElement("button");
    document.body.appendChild(origem);
    origem.focus();
    const onFim = jest.fn();
    monta(<GuiaTour guia={guiaCurto(["g3-lista", "g3-microfone"])} ctx={ctxBase()} onFim={onFim} />);
    passa(700);
    expect(document.activeElement).toBe(document.querySelector("[data-testid='guia-proximo']"));
    // Tab circula só dentro do balão
    const dentro = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='wa-guia'] button"));
    for (let k = 0; k < dentro.length + 2; k++) { tecla("Tab"); expect(dentro).toContain(document.activeElement as HTMLElement); }
    tecla("Tab", { shiftKey: true });
    expect(dentro).toContain(document.activeElement as HTMLElement);
    // → avança, ← volta
    tecla("ArrowRight"); passa(700);
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("2 de 2");
    tecla("ArrowLeft"); passa(700);
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("1 de 2");
    // Esc fecha e devolve o foco a quem abriu
    tecla("Escape");
    expect(onFim).toHaveBeenCalledWith({ feito: false });
    expect(document.activeElement).toBe(origem);
  });

  it("menu: Tab preso, Esc fecha", () => {
    const onFechar = jest.fn();
    monta(<GuiaMenu conectado vistos={{}} hubVisible celular={false} onEscolher={jest.fn()} onFechar={onFechar} />);
    const itens = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='wa-guia-menu'] button"));
    itens[0].focus();
    for (let k = 0; k < 5; k++) { tecla("Tab"); expect(itens).toContain(document.activeElement as HTMLElement); }
    tecla("Escape");
    expect(onFechar).toHaveBeenCalled();
  });
});

describe("buraco que desliza e guia 3 pendente", () => {
  const passa = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

  it("o buraco é um elemento de tamanho fixo posicionado por translate e scale", () => {
    jest.useFakeTimers();
    alvo("wa.lista", 200, 60);
    const so = guiaCurto(["g3-lista"]);
    monta(<GuiaTour guia={so} ctx={ctxBase()} onFim={jest.fn()} />);
    passa(700);
    const f = document.querySelector(".wag-furo-d") as HTMLElement;
    expect(f).not.toBeNull();
    expect(f.style.width).toBe("100px");
    expect(f.style.height).toBe("100px");
    expect(f.style.transform).toContain("translate(94px, 94px)");
    expect(f.style.transform).toContain("scale(2.12, 0.72)");
  });

  it("guia 3 sem conversa aberta fica pendente (não pula) e a retomada volta no passo da janela", () => {
    jest.useFakeTimers();
    alvo("wa.lista");
    const onFim = jest.fn();
    monta(<GuiaTour guia={guia3()} ctx={ctxBase()} onFim={onFim} />);
    passa(700);
    act(() => { (document.querySelector("[data-testid='guia-proximo']") as HTMLElement).click(); });
    passa(3000); passa(700);
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Falta uma conversa aberta");
    act(() => { (document.querySelector("[data-testid='guia-pendente']") as HTMLElement).click(); });
    expect(onFim).toHaveBeenCalledWith({ feito: false, pendente: "g3-janela" });
  });

  it("retomada: com inicioId o guia começa no passo da janela", () => {
    jest.useFakeTimers();
    alvo("wa.janela");
    monta(<GuiaTour guia={guia3()} ctx={ctxBase()} onFim={jest.fn()} inicioId="g3-janela" />);
    passa(700);
    expect(document.querySelector("[data-testid='guia-contador']")?.textContent).toBe("2 de 6");
  });
});

describe("balão do guia 3 ao lado da barra, sem cobrir o menu", () => {
  it("fica à esquerda do alvo, encolhido, a partir da borda do menu", () => {
    const { posicionaBalao: pos } = require("@/components/whatsapp/guias/guiaVisual");
    const furo = { x: 610, y: 690, w: 520, h: 70 };
    const p = pos(furo, 1440, 900, 300, 400, { minLeft: 296 });
    expect(p.lado).toBe("left");
    expect(p.left).toBeGreaterThanOrEqual(296);
    expect(p.left + p.largura).toBeLessThanOrEqual(610 - 18 + 1);
    expect(p.largura).toBeGreaterThanOrEqual(280);
  });
});

describe("guia 3: toque em Produto solta o escurecimento", () => {
  it("o toque num atalho de envio (não só no alvo) tira o buraco e mantém o balão", () => {
    jest.useFakeTimers();
    alvo("wa.acoes");
    const atalho = document.createElement("button");
    atalho.setAttribute("data-testid", "hub-envio-produto");
    document.body.appendChild(atalho);
    const so = { ...guia3(), passos: guia3().passos.filter((p) => p.id === "g3-acoes") };
    monta(<GuiaTour guia={so} ctx={ctxBase()} onFim={jest.fn()} />);
    act(() => { jest.advanceTimersByTime(700); });
    expect(document.querySelector(".wag-furo-d")).not.toBeNull();
    act(() => { atalho.click(); });
    expect(document.querySelector(".wag-furo-d")).toBeNull();
    expect(document.querySelector("[data-testid='guia-titulo']")?.textContent).toContain("Mande sem sair da conversa");
  });
});

describe("balão opaco", () => {
  it("o fundo do balão e do menu é sólido: nenhum tom do gradiente tem transparência", () => {
    const { G, CSS_GUIAS } = require("@/components/whatsapp/guias/guiaVisual");
    [G.bolha, G.bolhaMenu, G.seta].forEach((c: string) => { expect(c).not.toMatch(/rgba|hsla|transparent/); });
    // a regra do balão e a do menu usam esses fundos, sem blur que deixe vazar
    const regra = (sel: string) => (CSS_GUIAS.match(new RegExp("\\" + sel + "\\{[^}]*\\}")) || [""])[0];
    ["wag-tip", "wag-pop"].forEach((c) => {
      const r = CSS_GUIAS.slice(CSS_GUIAS.indexOf("." + c + "{"), CSS_GUIAS.indexOf("}", CSS_GUIAS.indexOf("." + c + "{")));
      expect(r).toContain("background:linear-gradient(160deg,rgb(");
      expect(r).not.toMatch(/backdrop-filter|rgba\(40,28,88|rgba\(22,14,52/);
    });
    void regra;
  });

  it("o anel do spotlight some enquanto o alvo ainda não assentou", () => {
    jest.useFakeTimers();
    alvo("wa.lista");
    alvo("wa.microfone");
    const t = monta(<GuiaTour guia={guiaCurto(["g3-lista", "g3-microfone"])} ctx={ctxBase()} onFim={jest.fn()} />);
    act(() => { jest.advanceTimersByTime(700); });
    const anel = () => document.querySelector(".wag-furo-d") as HTMLElement;
    expect(anel().style.borderColor).toBe("");
    act(() => { (document.querySelector("[data-testid='guia-proximo']") as HTMLElement).click(); });
    expect(anel().style.borderColor).toBe("transparent"); // entre passos: anel escondido
    act(() => { jest.advanceTimersByTime(900); });
    expect(anel().style.borderColor).toBe("");
    t.desmonta();
  });
});
