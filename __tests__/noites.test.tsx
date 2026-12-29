// ============================================================
// Noites com música ao vivo (Adegas e Bares, fase 3)
//
// Trava:
//   1. regras puras: "18" + "SEX", hora "21h"/"21h30", valores, linha da
//      noite, texto da agenda para o WhatsApp, título, saldo e frases do
//      resultado, linhas do quadro, leitura do formulário;
//   2. a tela, com a API mockada: próximas na ordem, a próxima em destaque,
//      resultado da última noite que acabou, copiar agenda, 404 = aviso
//      curto sem quebrar, Nova noite (POST), editar e cancelar (DELETE);
//   3. módulo próprio "noites" nos mapas e no NAV (regra 3).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

notifyManager.setScheduler((cb) => cb());

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
// O <Modal> do react-native-web monta por portal, que o react-test-renderer
// não sabe desenhar: achatado para dentro da árvore, preservando `visible`
// (o mesmo mock de __tests__/barraInferiorDoDojo.test.tsx).
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null) };
});
const mockRequest = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; this.isNetworkError = false; this.code = null; }
  }
  return { ApiError, request: (...a: any[]) => mockRequest(...a) };
});
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({
  toast: {
    success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m),
    info: (m: string) => mockToast.info(m), warning: (m: string) => mockToast.warning(m),
  },
}));
const mockCopy = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyText: (...a: any[]) => mockCopy(...a) }));

import fs from "fs";
import path from "path";
import { TelaNoites, AVISO_SEM_ROTA, AVISO_PLANO, AVISO_COMANDA } from "@/components/screens/noites/TelaNoites";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { ApiError } from "@/services/api";
import {
  brl, brlCurto, fraseDoSaldo, horaCurta, lerData, lerFormulario, lerHora, lerValor, linhaDaAgenda, linhaDaNoite, linhasDoResultado,
  noiteAcabou, quadradoDaData, seloAoVivo, toastDoCancelamento, CONFIRMA_CANCELAR_NOITE, saldoGrande, separarNoites, textoDaAgenda, tituloDoResultado, camposDaNoite, type Noite,
} from "@/utils/noites";

// Quarta, 16/12/2026, 15:30 em Brasília.
const AGORA = new Date("2026-12-16T18:30:00Z").getTime();

const PASSADA: Noite = { id: "n0", data: "2026-12-11", hora: "21:00:00", atracao: "Trio Marambaia", couvert: "15.00", cache: "900.00", publicar_na_loja: true };
const SEXTA: Noite = { id: "n1", data: "2026-12-18", hora: "21:00:00", atracao: "Trio Marambaia", couvert: "15.00", cache: "900.00", publicar_na_loja: true };
const SABADO: Noite = { id: "n2", data: "2026-12-19", hora: "21:30:00", atracao: "Banda Quintal", couvert: 20, cache: 1400, publicar_na_loja: true };
const QUARTA: Noite = { id: "n3", data: "2026-12-23", hora: "19:00:00", atracao: "Roda de samba", couvert: 0, cache: 600, publicar_na_loja: false };

const RESULTADO = {
  noite: PASSADA, couvert_cobrado: 1230, pessoas_couvert: 82, couvert_retirado_pessoas: 4, cache: 900, saldo: 330,
  consumo: 6480, pessoas: 82, consumo_por_pessoa: 79.02, taxa_servico: 612,
};

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("|");
const idDe = (n: any) => String(n.props["data-testid"] || n.props.testID || "");
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type === "string" && idDe(n) === id);
const comHandler = (t: renderer.ReactTestRenderer, id: string, h: string) =>
  t.root.findAll((n) => idDe(n) === id).find((n) => typeof (n.props as any)[h] === "function");
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = comHandler(t, id, "onPress") || comHandler(t, id, "onClick");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await ((alvo.props as any).onPress || (alvo.props as any).onClick)(); });
};
const digitar = async (t: renderer.ReactTestRenderer, id: string, v: string) => {
  const alvo = comHandler(t, id, "onChangeText");
  if (!alvo) throw new Error("sem campo " + id);
  await act(async () => { (alvo.props as any).onChangeText(v); });
};
const esperar = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };

let qc: QueryClient;
async function montar() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><TelaNoites agora={AGORA} /></QueryClientProvider>); });
  await esperar();
  return t;
}

function backend(lista: any, resultado: any = RESULTADO, escrita?: (path: string, o: any) => any) {
  mockRequest.mockImplementation((p: string, o: any = {}) => {
    if (o.method && o.method !== "GET") return escrita ? escrita(p, o) : Promise.resolve({ noite: { ...SEXTA, ...(o.body || {}), id: "novo" } });
    if (p.includes("/resultado")) return resultado instanceof Error ? Promise.reject(resultado) : Promise.resolve(resultado);
    return lista instanceof Error ? Promise.reject(lista) : Promise.resolve(lista);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  mockAuth = { token: "t", company: { id: "c1", name: "Adega de Exemplo" }, availableCompanies: [], consolidatedView: false };
});
afterEach(() => { qc.clear(); });

describe("regras puras", () => {
  test("data em destaque, hora curta e valores", () => {
    expect(quadradoDaData("2026-12-18")).toEqual({ dia: "18", semana: "SEX" });
    expect(quadradoDaData("2026-12-19")).toEqual({ dia: "19", semana: "SÁB" });
    expect(quadradoDaData("2026-12-23")).toEqual({ dia: "23", semana: "QUA" });
    expect(quadradoDaData("2027-01-03")).toEqual({ dia: "3", semana: "DOM" });
    expect(horaCurta("21:00:00")).toBe("21h");
    expect(horaCurta("21:30")).toBe("21h30");
    expect(horaCurta("09:00")).toBe("9h");
    expect(brl(1230)).toBe("R$ 1.230,00");
    expect(brl("79.02")).toBe("R$ 79,02");
    expect(brl(-120.5)).toBe("−R$ 120,50");
    expect(brlCurto(1400)).toBe("R$ 1.400");
    expect(brlCurto("15.50")).toBe("R$ 15,50");
  });

  test("linha da noite como no mockup; cachê zero não aparece", () => {
    expect(linhaDaNoite(SEXTA)).toBe("21h · couvert R$ 15 · cachê R$ 900");
    expect(linhaDaNoite(SABADO)).toBe("21h30 · couvert R$ 20 · cachê R$ 1.400");
    expect(linhaDaNoite(QUARTA)).toBe("19h · sem couvert · cachê R$ 600");
    expect(linhaDaNoite({ ...QUARTA, cache: 0 })).toBe("19h · sem couvert");
  });

  test("texto da agenda para o WhatsApp: uma linha por noite, em ordem, sem as canceladas", () => {
    expect(linhaDaAgenda(SEXTA)).toBe("Sex 18/12 · 21h · Trio Marambaia · couvert R$ 15");
    expect(textoDaAgenda([QUARTA, SEXTA, SABADO, { ...SABADO, id: "x", cancelada_em: "2026-12-10T10:00:00Z" }])).toBe(
      "Sex 18/12 · 21h · Trio Marambaia · couvert R$ 15\n" +
      "Sáb 19/12 · 21h30 · Banda Quintal · couvert R$ 20\n" +
      "Qua 23/12 · 19h · Roda de samba · sem couvert",
    );
    expect(textoDaAgenda([])).toBe("");
  });

  test("janela da noite: só acaba às 06:00 do dia seguinte (Brasília)", () => {
    expect(noiteAcabou({ data: "2026-12-11" }, AGORA)).toBe(true);
    expect(noiteAcabou({ data: "2026-12-15" }, new Date("2026-12-16T08:59:00Z").getTime())).toBe(false);
    expect(noiteAcabou({ data: "2026-12-15" }, new Date("2026-12-16T09:00:00Z").getTime())).toBe(true);
    const { proximas, ultima } = separarNoites([QUARTA, PASSADA, SABADO, SEXTA, { ...SEXTA, id: "c", cancelada_em: "x" }], AGORA);
    expect(proximas.map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
    expect(ultima && ultima.id).toBe("n0");
  });

  test("selo Ao vivo do Salão", () => {
    expect(seloAoVivo({ atracao: "Trio Marambaia", hora: "21:00:00", couvert: "15.00" })).toEqual({ titulo: "Ao vivo: Trio Marambaia", linha: "21h · couvert R$ 15 por pessoa" });
    expect(seloAoVivo({ atracao: "Roda de samba", hora: "19:30", couvert: 0 })).toEqual({ titulo: "Ao vivo: Roda de samba", linha: "19h30 · sem couvert" });
    expect(seloAoVivo({ atracao: "DJ", hora: "22:00", couvert: 12.5 })!.linha).toBe("22h · couvert R$ 12,50 por pessoa");
    expect(seloAoVivo(null)).toBeNull();
    expect(seloAoVivo(undefined)).toBeNull();
    expect(seloAoVivo({ atracao: " ", hora: "21:00" })).toBeNull();
  });

  test("cancelar: confirmação e toast com as comandas que perderam o couvert", () => {
    expect(CONFIRMA_CANCELAR_NOITE).toBe("Cancelar esta noite? Ela sai da agenda, e as comandas abertas que receberam o couvert dela ficam sem couvert.");
    expect(toastDoCancelamento({ comandas_sem_couvert: 3 })).toBe("Noite cancelada. 3 comandas ficaram sem couvert.");
    expect(toastDoCancelamento({ comandas_sem_couvert: 1 })).toBe("Noite cancelada. 1 comanda ficou sem couvert.");
    expect(toastDoCancelamento({ comandas_sem_couvert: 0 })).toBe("Noite cancelada.");
    expect(toastDoCancelamento({ ok: true } as any)).toBe("Noite cancelada.");
    expect(toastDoCancelamento(undefined)).toBe("Noite cancelada.");
  });

  test("título, saldo e frases do resultado", () => {
    expect(tituloDoResultado(PASSADA)).toBe("Como foi a sexta, 11/12 · Trio Marambaia");
    expect(tituloDoResultado({ ...PASSADA, data: "2026-12-12" })).toBe("Como foi o sábado, 12/12 · Trio Marambaia");
    expect(saldoGrande(330)).toBe("+ R$ 330");
    expect(saldoGrande(-120.5)).toBe("− R$ 120,50");
    expect(saldoGrande(0)).toBe("R$ 0");
    expect(fraseDoSaldo({ saldo: 330, couvert_cobrado: 1230, cache: 900 })).toBe("O couvert pagou o cachê e ainda sobrou.");
    expect(fraseDoSaldo({ saldo: 0, couvert_cobrado: 900, cache: 900 })).toBe("O couvert pagou o cachê, sem sobra.");
    expect(fraseDoSaldo({ saldo: 0, couvert_cobrado: 0, cache: 0 })).toBe("Noite sem couvert e sem cachê.");
    expect(fraseDoSaldo({ saldo: -300, couvert_cobrado: 600, cache: 900 })).toBe("O couvert não pagou o cachê: faltaram R$ 300,00.");
    expect(fraseDoSaldo({ saldo: -600, couvert_cobrado: 0, cache: 600 })).toBe("Sem couvert cobrado, o cachê ficou por conta da casa.");
  });

  test("linhas do quadro na ordem do mockup; por pessoa some com 0 pessoas", () => {
    expect(linhasDoResultado(RESULTADO as any).map((l) => l.rotulo + " = " + l.valor)).toEqual([
      "Couvert cobrado · 82 pessoas × R$ 15 = R$ 1.230,00",
      "Cachê = R$ 900,00",
      "Couvert retirado, com motivo = 4 pessoas",
      "Consumo da noite = R$ 6.480,00",
      "Consumo por pessoa = R$ 79,02",
      "10% da equipe = R$ 612,00",
    ]);
    const vazio = linhasDoResultado({ ...RESULTADO, pessoas: 0, pessoas_couvert: 0, couvert_retirado_pessoas: 1, consumo_por_pessoa: null } as any);
    expect(vazio.map((l) => l.chave)).toEqual(["couvert", "cache", "retirado", "consumo", "taxa"]);
    expect(vazio[0].rotulo).toBe("Couvert cobrado");
    expect(vazio[2].valor).toBe("1 pessoa");
    // O backend manda consumo_por_pessoa null quando não há pessoas: a linha some.
    expect(linhasDoResultado({ ...RESULTADO, consumo_por_pessoa: null } as any).map((l) => l.chave)).not.toContain("por_pessoa");
  });

  test("formulário: data, hora, valores e erros", () => {
    expect(lerData("18/12", AGORA)).toBe("2026-12-18");
    expect(lerData("10/12", AGORA)).toBe("2027-12-10"); // já passou: o ano que vem
    expect(lerData("02/01/27", AGORA)).toBe("2027-01-02");
    expect(lerData("31/02/2027", AGORA)).toBeNull();
    // De ontem em diante fica no ano corrente; só antes de ontem vai para o ano seguinte.
    expect(lerData("15/12", AGORA)).toBe("2026-12-15"); // ontem
    expect(lerData("14/12", AGORA)).toBe("2027-12-14"); // anteontem
    // Virada: 0h30 de 01/01/2027 em Brasília (03h30 UTC). "31/12" é o de ontem.
    const virada = new Date("2027-01-01T03:30:00Z").getTime();
    expect(lerData("31/12", virada)).toBe("2026-12-31");
    expect(lerData("01/01", virada)).toBe("2027-01-01");
    expect(lerData("30/12", virada)).toBe("2027-12-30");
    // 29/02 sem ano em ano comum: o próximo ano bissexto só se for o seguinte.
    expect(lerData("29/02", new Date("2027-03-10T15:00:00Z").getTime())).toBe("2028-02-29");
    expect(lerHora("21")).toBe("21:00");
    expect(lerHora("21h30")).toBe("21:30");
    expect(lerHora("2130")).toBe("21:30");
    expect(lerHora("25:00")).toBeNull();
    expect(lerValor("")).toBe(0);
    expect(lerValor("15,50")).toBe(15.5);
    expect(lerValor("R$ 1.400")).toBe(1400);
    expect(lerValor("1.400,00")).toBe(1400);
    expect(lerValor("abc")).toBeNull();
    expect(lerFormulario({ data: "18/12", hora: "21:00", atracao: "  Trio Marambaia ", couvert: "15", cache: "900", observacao: "", publicar_na_loja: true }, AGORA)).toEqual({
      ok: true, corpo: { data: "2026-12-18", hora: "21:00", atracao: "Trio Marambaia", couvert: 15, cache: 900, observacao: null, publicar_na_loja: true },
    });
    expect(lerFormulario({ data: "", hora: "21:00", atracao: "X", couvert: "", cache: "", observacao: "", publicar_na_loja: true }, AGORA)).toEqual({ ok: false, erro: "Confira a data: dia/mês, como 18/12." });
    expect(lerFormulario({ data: "18/12", hora: "21:00", atracao: " ", couvert: "", cache: "", observacao: "", publicar_na_loja: true }, AGORA)).toEqual({ ok: false, erro: "Diga quem vai tocar." });
    expect(camposDaNoite(SEXTA)).toEqual({ data: "18/12/2026", hora: "21:00", atracao: "Trio Marambaia", couvert: "15", cache: "900", observacao: "", publicar_na_loja: true });
  });
});

describe("a tela", () => {
  test("próximas na ordem, a próxima em destaque e o resultado da última noite", async () => {
    backend({ noites: [QUARTA, SABADO, PASSADA, SEXTA] });
    const t = await montar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/noites?de=2026-11-01&ate=2027-02-14", { retry: 1 });
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/noites/n0/resultado", { retry: 1 });
    const ordem = t.root.findAll((n) => typeof n.type === "string" && /^noite-n\d$/.test(idDe(n))).map(idDe);
    expect(ordem).toEqual(["noite-n1", "noite-n2", "noite-n3"]);
    const txt = tudo(t);
    expect(txt).toContain("Noites");
    expect(txt).toContain("Próximas");
    expect(txt).toContain("18|SEX|Trio Marambaia|21h · couvert R$ 15 · cachê R$ 900");
    expect(txt).toContain("19|SÁB|Banda Quintal|21h30 · couvert R$ 20 · cachê R$ 1.400");
    expect(txt).toContain("23|QUA|Roda de samba|19h · sem couvert · cachê R$ 600");
    expect(txt).toContain("Como foi a sexta, 11/12 · Trio Marambaia");
    expect(txt).toContain("+ R$ 330");
    expect(txt).toContain("O couvert pagou o cachê e ainda sobrou.");
    expect(txt).toContain("Couvert cobrado · 82 pessoas × R$ 15|R$ 1.230,00");
    expect(txt).toContain("Consumo por pessoa|R$ 79,02");
    expect(txt).toContain("10% da equipe|R$ 612,00");
  });

  test("Copiar agenda para o WhatsApp monta o texto das próximas", async () => {
    backend({ noites: [SEXTA, PASSADA, SABADO] });
    const t = await montar();
    await apertar(t, "noites-copiar");
    expect(mockCopy).toHaveBeenCalledWith(
      "Sex 18/12 · 21h · Trio Marambaia · couvert R$ 15\nSáb 19/12 · 21h30 · Banda Quintal · couvert R$ 20",
      "Agenda copiada. É só colar no WhatsApp.",
    );
  });

  test("sem noite marcada: copiar avisa e não copia; sem noite passada, o quadro explica", async () => {
    backend({ noites: [] });
    const t = await montar();
    expect(achar(t, "noites-vazio").length).toBe(1);
    expect(achar(t, "noite-resultado-vazio").length).toBe(1);
    await apertar(t, "noites-copiar");
    expect(mockCopy).not.toHaveBeenCalled();
    expect(mockToast.info).toHaveBeenCalledWith("Nenhuma noite marcada para copiar.");
  });

  test("404 (backend sem as rotas): aviso curto, sem quebrar", async () => {
    backend(new (ApiError as any)("Rota nao encontrada", 404, {}));
    const t = await montar();
    expect(achar(t, "noites-sem-rota").length).toBe(1);
    expect(tudo(t)).toContain(AVISO_SEM_ROTA);
    expect(achar(t, "noites-falhou").length).toBe(0);
  });

  test("503 NOITES_UNAVAILABLE (migration ainda não aplicada): o mesmo aviso curto", async () => {
    backend(new (ApiError as any)("Noites indisponíveis", 503, { code: "NOITES_UNAVAILABLE" }));
    const t = await montar();
    expect(achar(t, "noites-sem-rota").length).toBe(1);
    expect(tudo(t)).toContain(AVISO_SEM_ROTA);
  });

  test("403 do gate: plano e comanda desligada viram aviso curto, sem botões ativos", async () => {
    backend(new (ApiError as any)("Plano", 403, { code: "NOITES_PLANO", required_plans: ["negocio"], current_plan: "essencial" }));
    let t = await montar();
    expect(achar(t, "noites-bloqueio-plano").length).toBe(1);
    expect(tudo(t)).toContain(AVISO_PLANO);
    const nova = t.root.findAll((n) => idDe(n) === "noites-nova" && (n.props as any).accessibilityState);
    expect((nova[0].props as any).accessibilityState).toEqual({ disabled: true });
    t.unmount();
    qc.clear();
    backend(new (ApiError as any)("Comanda", 403, { code: "COMANDA_DISABLED" }));
    t = await montar();
    expect(achar(t, "noites-bloqueio-comanda").length).toBe(1);
    expect(tudo(t)).toContain(AVISO_COMANDA);
  });

  test("409 NOITE_CANCELADA ao editar: texto do servidor no formulário e a lista é lida de novo", async () => {
    backend({ noites: [SEXTA] }, RESULTADO, () => Promise.reject(new (ApiError as any)("Esta noite foi cancelada.", 409, { code: "NOITE_CANCELADA" })));
    const t = await montar();
    const leiturasAntes = mockRequest.mock.calls.filter((c) => String(c[0]).includes("?de=")).length;
    await apertar(t, "noite-n1");
    await apertar(t, "noite-salvar");
    await esperar();
    expect(tudo(t)).toContain("Esta noite foi cancelada.");
    expect(mockRequest.mock.calls.filter((c) => String(c[0]).includes("?de=")).length).toBeGreaterThan(leiturasAntes);
  });

  test("resultado sem rota (404) não derruba a lista", async () => {
    backend({ noites: [PASSADA, SEXTA] }, new (ApiError as any)("x", 404, {}));
    const t = await montar();
    expect(achar(t, "noite-n1").length).toBe(1);
    expect(achar(t, "noite-resultado-falhou").length).toBe(1);
    expect(tudo(t)).toContain(AVISO_SEM_ROTA);
  });

  test("Nova noite: valida e grava com POST", async () => {
    // "19/12" é lido pelo dia de hoje (a próxima vez que cai): o teste fixa
    // o "hoje" em AGORA para não depender da data em que roda.
    const hoje = jest.spyOn(Date, "now").mockReturnValue(AGORA);
    backend({ noites: [SEXTA] });
    const t = await montar();
    await apertar(t, "noites-nova");
    expect(tudo(t)).toContain("Nova noite");
    await apertar(t, "noite-salvar");
    expect(tudo(t)).toContain("Confira a data: dia/mês, como 18/12.");
    // qa-ad-10: a data abre no calendário do navegador (type="date").
    const campoData = t.root.findAll((n) => n.type === ("input" as any) && n.props.type === "date")[0];
    await act(async () => { campoData.props.onChange({ target: { value: "2026-12-19" } }); });
    await digitar(t, "noite-campo-hora", "21h30");
    await digitar(t, "noite-campo-atracao", "Banda Quintal");
    await digitar(t, "noite-campo-couvert", "20");
    await digitar(t, "noite-campo-cache", "1.400");
    await apertar(t, "noite-salvar");
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/noites", {
      method: "POST", retry: 0,
      body: { data: "2026-12-19", hora: "21:30", atracao: "Banda Quintal", couvert: 20, cache: 1400, observacao: null, publicar_na_loja: true },
    });
    expect(mockToast.success).toHaveBeenCalledWith("Noite marcada.");
    hoje.mockRestore();
  });

  test("tocar na noite abre a edição; salvar faz PATCH e cancelar pede confirmação e faz DELETE", async () => {
    backend({ noites: [SEXTA] });
    const t = await montar();
    await apertar(t, "noite-n1");
    expect(tudo(t)).toContain("Editar noite");
    await digitar(t, "noite-campo-cache", "1000");
    await apertar(t, "noite-salvar");
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/noites/n1", expect.objectContaining({ method: "PATCH", body: expect.objectContaining({ cache: 1000, data: "2026-12-18" }) }));

    await apertar(t, "noite-n1");
    await apertar(t, "noite-cancelar");
    expect(achar(t, "noite-confirma-cancelar").length).toBe(1);
    expect(tudo(t)).toContain(CONFIRMA_CANCELAR_NOITE);
    await apertar(t, "noite-cancelar-sim");
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/noites/n1", { method: "DELETE", retry: 0 });
    expect(mockToast.success).toHaveBeenCalledWith("Noite cancelada.");
  });

  test("cancelar com comandas_sem_couvert na resposta: o toast diz quantas", async () => {
    backend({ noites: [SEXTA] }, RESULTADO, (_p, o) => Promise.resolve(o.method === "DELETE" ? { ok: true, noite: SEXTA, comandas_sem_couvert: 2 } : { noite: SEXTA }));
    const t = await montar();
    await apertar(t, "noite-n1");
    await apertar(t, "noite-cancelar");
    await apertar(t, "noite-cancelar-sim");
    await esperar();
    expect(mockToast.success).toHaveBeenCalledWith("Noite cancelada. 2 comandas ficaram sem couvert.");
  });

  test("erro do servidor ao salvar fica no formulário", async () => {
    backend({ noites: [SEXTA] }, RESULTADO, () => Promise.reject(new (ApiError as any)("Plano sem Noites", 403, {})));
    const t = await montar();
    await apertar(t, "noite-n1");
    await apertar(t, "noite-salvar");
    await esperar();
    expect(achar(t, "noite-form-erro").length).toBe(1);
    expect(tudo(t)).toContain("Plano sem Noites");
  });
});

describe("módulo próprio (regra 3)", () => {
  test("noites: Negócio, junto da permissão do PDV", () => {
    expect(MODULE_PLAN_MAP.noites).toBe("negocio");
    expect(PERM_TO_MODULES.pdv).toContain("noites");
    expect(computeVisibleModules("essencial", {}, null).has("noites")).toBe(false);
    expect(computeVisibleModules("negocio", {}, null).has("noites")).toBe(true);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { vendas: true } }).has("noites")).toBe(false);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { pdv: true } }).has("noites")).toBe(true);
  });

  test("item no NAV com mod própria e só com a comanda ligada", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
    expect(layout).toContain('{ r: "/noites", l: "Noites", ic: "moon", mod: "noites", comandaToggle: true }');
    expect(layout).toContain("if (item.comandaToggle && comandaEnabled !== true) return false;");
  });
});
