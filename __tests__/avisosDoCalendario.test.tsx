// ============================================================
// Avisos do Calendário do Financeiro (28/12/2026)
//
//   · os quatro tipos no catálogo, nas preferências e no "visualizou, sumiu";
//   · sem crediário, a linha das parcelas some;
//   · o toque segue o link do servidor COM os parâmetros, do sino e do push
//     (public/sw.js rodando de verdade, com o self de mentira);
//   · aberto sem sessão, o link inteiro sobrevive ao login.
// ============================================================
jest.mock("@/stores/auth", () => ({ useAuthStore: jest.fn() }));
jest.mock("@/services/api", () => ({ request: jest.fn() }));
import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";
import {
  visualForEvent, rotaDoEvento, idsQueSomemAoVer, SOME_AO_VER, PREF_SECTIONS, PREF_ROWS,
  secoesDePreferencia, allMuted, mergePrefs, buildFeed,
} from "@/components/notificationEventModel";
import { lojaTemCrediario } from "@/utils/lojaTemCrediario";
import { destinoSeguro } from "@/utils/destinoDepoisDoLogin";
import { tocaParaPush } from "@/utils/avisosDePedido";

const TIPOS = ["loja_conta_vencendo", "loja_conta_a_receber_vencendo", "loja_parcelas_vencendo", "loja_conta_atrasada"];
const CONTA_ID = "11111111-1111-4111-8111-111111111111";
const LINKS = [
  "/financeiro?tab=calendario&dia=2027-01-12",
  `/financeiro?tab=calendario&dia=2027-01-12&conta=${CONTA_ID}`,
  "/financeiro?tab=calendario&dia=2027-01-15&parcelas=1",
  "/financeiro?tab=calendario&ver=atrasadas",
];

describe("catálogo e preferências", () => {
  test("os quatro tipos têm card próprio, pedem ação e somem depois de vistos", () => {
    const rotulos = TIPOS.map((type) => visualForEvent({ type } as any).label);
    expect(rotulos).toEqual(["Conta a pagar vencendo", "Conta a receber vencendo", "Parcelas do crediário vencendo", "Conta atrasada"]);
    for (const type of TIPOS) {
      expect(visualForEvent({ type } as any)).toMatchObject({ severity: "atencao", requiresAction: true });
      expect(SOME_AO_VER.has(type)).toBe(true);
      expect(tocaParaPush({ type })).toBe(false);
    }
    const eventos = TIPOS.map((type, i) => ({ id: String(i), type, title: "x", created_at: "2027-01-12T11:00:00Z", read_at: null }));
    expect(idsQueSomemAoVer(eventos as any)).toEqual(["0", "1", "2", "3"]);
    expect(buildFeed(eventos as any, Date.parse("2027-01-12T12:00:00Z")).acoes).toHaveLength(4);
  });

  test("seção Financeiro com os textos aprovados, tudo ligado por padrão", () => {
    const sec = PREF_SECTIONS.find((s) => s.titulo === "Financeiro")!;
    expect(sec.linhas.map((l) => [l.type, l.nome, l.desc])).toEqual([
      ["loja_conta_vencendo", "Conta a pagar vencendo", "2 dias antes e no dia do vencimento, às 8h."],
      ["loja_conta_a_receber_vencendo", "Conta a receber vencendo", "No dia do vencimento, às 8h."],
      ["loja_parcelas_vencendo", "Parcelas do crediário vencendo", "Um aviso por dia, com as parcelas que vencem."],
      ["loja_conta_atrasada", "Conta atrasada", "No dia seguinte, se continuar em aberto."],
    ]);
    expect(sec.linhas.every((l) => l.padrao && !l.fixo)).toBe(true);
  });

  test("sem crediário, o aviso das parcelas some (e só ele)", () => {
    const todos = PREF_ROWS.map((r) => r.type);
    const sem = secoesDePreferencia(false).flatMap((s) => s.linhas.map((l) => l.type));
    expect(todos.filter((t) => !sem.includes(t))).toEqual(["loja_parcelas_vencendo"]);
    expect(secoesDePreferencia(true)).toBe(PREF_SECTIONS);
    expect(lojaTemCrediario({ plan: "essencial" })).toBe(false);
    expect(lojaTemCrediario({ plan: "negocio" })).toBe(true);
    expect(lojaTemCrediario({ plan: "negocio", module_overrides: { crediario: false } })).toBe(false);
    expect(lojaTemCrediario(null)).toBe(false);
  });

  test("tudo desligado na loja sem crediário: a linha que ela não vê não atrapalha", () => {
    const prefs = mergePrefs(null);
    Object.keys(prefs).forEach((k) => { prefs[k] = k === "loja_parcelas_vencendo"; });
    expect(allMuted(prefs, false)).toBe(true);
    expect(allMuted(prefs, true)).toBe(false);
  });
});

describe("o toque leva ao evento, nunca à página geral", () => {
  test("sino: o link do servidor vai inteiro", () => {
    for (const cta_route of LINKS) {
      expect(rotaDoEvento({ type: "loja_conta_vencendo", cta_route } as any)).toBe(cta_route);
    }
  });
  test("aviso antigo, sem link ou com a página geral, abre o calendário", () => {
    expect(rotaDoEvento({ type: "loja_conta_vencendo", cta_route: "/financeiro" } as any)).toBe("/financeiro?tab=calendario");
    expect(rotaDoEvento({ type: "loja_conta_atrasada" } as any)).toBe("/financeiro?tab=calendario&ver=atrasadas");
    expect(rotaDoEvento({ type: "loja_pedido_novo", cta_route: "/canal?pedido=1" } as any)).toBe("/canal?pedido=1");
  });
  test("a gaveta usa a mesma regra", () => {
    const fonte = fs.readFileSync(path.join(__dirname, "..", "components", "NotificationDrawer.tsx"), "utf8");
    expect(fonte).toMatch(/const rota = rotaDoEvento\(ev\);/);
  });
  test("aberto sem sessão, o destino guardado para depois do login mantém os parâmetros", () => {
    for (const url of LINKS) expect(destinoSeguro(url)).toBe(url);
  });
});

describe("push: public/sw.js", () => {
  const codigo = fs.readFileSync(path.join(__dirname, "..", "public", "sw.js"), "utf8");
  const ORIGEM = "https://app.exemplo.test";

  function montar(abas: any[]) {
    const ouvintes: Record<string, (e: any) => void> = {};
    const mostradas: any[] = [];
    const abertas: string[] = [];
    const self: any = {
      location: { origin: ORIGEM },
      addEventListener: (nome: string, f: any) => { ouvintes[nome] = f; },
      registration: { showNotification: (titulo: string, opcoes: any) => { mostradas.push({ titulo, ...opcoes }); return Promise.resolve(); } },
      clients: { matchAll: () => Promise.resolve(abas), openWindow: (u: string) => { abertas.push(u); return Promise.resolve(); } },
    };
    vm.runInNewContext(codigo, { self, URL, Promise, String });
    async function disparar(nome: string, evento: any) {
      let espera: any = Promise.resolve();
      ouvintes[nome]({ ...evento, waitUntil: (p: any) => { espera = p; } });
      await espera;
    }
    return { disparar, mostradas, abertas };
  }
  const push = (url: string) => ({ data: { json: () => ({ title: "2 contas a pagar vencem hoje", body: "", url, type: "loja_conta_vencendo", tag: "t" }) } });

  test.each(LINKS)("com o painel fechado, abre %s", async (url) => {
    const sw = montar([]);
    await sw.disparar("push", push(url));
    expect(sw.mostradas[0].data.url).toBe(url);
    await sw.disparar("notificationclick", { notification: { close() {}, data: sw.mostradas[0].data } });
    expect(sw.abertas).toEqual([ORIGEM + url]);
  });

  test("com o painel aberto, a aba vai para o link inteiro", async () => {
    const idas: string[] = [];
    const aba: any = { url: ORIGEM + "/pdv", postMessage() {}, navigate: (u: string) => { idas.push(u); return Promise.resolve(); } };
    aba.focus = () => Promise.resolve(aba);
    const sw = montar([aba]);
    await sw.disparar("notificationclick", { notification: { close() {}, data: { url: LINKS[1] } } });
    expect(idas).toEqual([ORIGEM + LINKS[1]]);
    expect(sw.abertas).toEqual([]);
  });

  test("aba que não aceita navigate recebe o link inteiro por mensagem", async () => {
    const msgs: any[] = [];
    const aba: any = { url: ORIGEM + "/", postMessage: (m: any) => msgs.push(m), navigate: () => Promise.reject(new Error("não controlada")) };
    aba.focus = () => Promise.resolve(aba);
    const sw = montar([aba]);
    await sw.disparar("notificationclick", { notification: { close() {}, data: { url: LINKS[2] } } });
    expect(msgs.map((m) => ({ ...m }))).toEqual([{ tipo: "aura-abrir", url: ORIGEM + LINKS[2] }]);
  });
});
