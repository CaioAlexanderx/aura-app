// Relatório de notas fiscais (18/12/2026): regras puras, cliente da API e a
// janela aberta pelo botão "Relatório" da aba Documentos. Dados fictícios.
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/components/JanelaEmpilhada", () => ({ JanelaEmpilhada: ({ children }: any) => children }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
const mockRequest = jest.fn();
const mockRenovar = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any, isNetworkError = false, code: string | null = null) {
      super(message); this.status = status; this.data = data; this.isNetworkError = isNetworkError; this.code = code;
    }
  }
  return {
    BASE_URL: "http://api.test",
    ApiError,
    request: (...a: any[]) => mockRequest(...a),
    renovarToken: (...a: any[]) => mockRenovar(...a),
    valorDoXAuraApp: () => null,
  };
});
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "loja-1" }, user: { id: "u-1" }, token: "tok-1", isDemo: false };
  return {
    useAuthStore: Object.assign(
      (sel?: any) => (typeof sel === "function" ? sel(estado) : estado),
      { getState: () => estado },
    ),
  };
});
const mockSalvarBlob = jest.fn();
jest.mock("@/utils/salvarArquivo", () => ({ salvarBlob: (...a: any[]) => mockSalvarBlob(...a) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  periodoDoPreset, validarPeriodo, alternar, montarQuery, nomePadraoDoArquivo, nomeDoContentDisposition,
  avisoSemXml, avisoAcimaDoLimite, LIMITE_ZIP, diasNoPeriodo, TIPOS_PADRAO, STATUS_PADRAO, FORMATO_PADRAO, PRESET_PADRAO,
  MSG_DE_DEPOIS_DE_ATE, MSG_PERIODO_LONGO, MSG_ZERO_NOTAS, MSG_RELATORIO_GRANDE, MSG_SEM_XML,
} from "@/utils/relatorioNotas";
import { notasRelatorioApi, lerResumo } from "@/services/notasRelatorioApi";
import { RelatorioNotasModal } from "@/components/screens/nfe/RelatorioNotasModal";
import { toast } from "@/components/Toast";

const HOJE = new Date(2026, 11, 18, 10, 0, 0); // 18/12/2026

const resumoFake = (over: any = {}) => ({
  periodo: { de: "2026-12-01", ate: "2026-12-18" },
  total: { quantidade: 12, valor: 1500 },
  por_tipo: { nfce: { quantidade: 9, valor: 900 }, nfe: { quantidade: 1, valor: 300 }, nfse: { quantidade: 2, valor: 300 } },
  por_status: {
    autorizada: { quantidade: 10, valor: 1234.5 }, cancelada: { quantidade: 2, valor: 265.5 },
    rejeitada: { quantidade: 0, valor: 0 }, pendente: { quantidade: 0, valor: 0 },
  },
  sem_xml: 0,
  ...over,
});

// ── Regras puras ────────────────────────────────────────────
describe("regras do relatório", () => {
  test("padrões: este mês, os três tipos, autorizadas + canceladas, PDF", () => {
    expect(PRESET_PADRAO).toBe("este_mes");
    expect(TIPOS_PADRAO).toEqual(["nfce", "nfe", "nfse"]);
    expect(STATUS_PADRAO).toEqual(["autorizada", "cancelada"]);
    expect(FORMATO_PADRAO).toBe("pdf");
  });

  test("presets de período", () => {
    expect(periodoDoPreset("este_mes", HOJE)).toEqual({ de: "2026-12-01", ate: "2026-12-18" });
    expect(periodoDoPreset("mes_passado", HOJE)).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    // Janeiro: mês passado é dezembro do ano anterior.
    expect(periodoDoPreset("mes_passado", new Date(2027, 0, 5))).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
  });

  test("validação: de depois de até, mais de 366 dias", () => {
    expect(validarPeriodo("2026-12-01", "2026-12-18")).toBeNull();
    expect(validarPeriodo("2026-12-18", "2026-12-18")).toBeNull();
    expect(validarPeriodo("2026-12-19", "2026-12-18")).toBe(MSG_DE_DEPOIS_DE_ATE);
    expect(diasNoPeriodo("2026-01-01", "2027-01-01")).toBe(366);
    expect(validarPeriodo("2026-01-01", "2027-01-01")).toBeNull();
    expect(validarPeriodo("2026-01-01", "2027-01-02")).toBe(MSG_PERIODO_LONGO);
    expect(validarPeriodo(null, "2026-12-18")).not.toBeNull();
  });

  test("não dá para desligar o último tipo/status", () => {
    expect(alternar(["nfce", "nfe"], "nfe")).toEqual(["nfce"]);
    expect(alternar(["nfce"], "nfce")).toEqual(["nfce"]);
    expect(alternar(["autorizada"], "cancelada")).toEqual(["autorizada", "cancelada"]);
  });

  test("query string em ordem fixa, com e sem formato", () => {
    const f = { de: "2026-12-01", ate: "2026-12-18", tipos: ["nfse", "nfce"] as any, status: ["cancelada", "autorizada"] as any };
    expect(montarQuery(f)).toBe("de=2026-12-01&ate=2026-12-18&tipos=nfce,nfse&status=autorizada,cancelada");
    expect(montarQuery(f, "xml")).toBe("de=2026-12-01&ate=2026-12-18&tipos=nfce,nfse&status=autorizada,cancelada&formato=xml");
  });

  test("nome do arquivo: PDF e .zip do XML; Content-Disposition quando vem", () => {
    const p = { de: "2026-12-01", ate: "2026-12-31" };
    expect(nomePadraoDoArquivo(p, "pdf")).toBe("relatorio-notas-2026-12-01_a_2026-12-31.pdf");
    expect(nomePadraoDoArquivo(p, "xml")).toBe("relatorio-notas-2026-12-01_a_2026-12-31-xml.zip");
    expect(nomeDoContentDisposition('attachment; filename="relatorio-notas-2026-12-01_a_2026-12-31-xml.zip"'))
      .toBe("relatorio-notas-2026-12-01_a_2026-12-31-xml.zip");
    expect(nomeDoContentDisposition(null)).toBeNull();
  });

  test("aviso das notas sem XML", () => {
    expect(avisoSemXml(0)).toBeNull();
    expect(avisoSemXml(1)).toBe("1 nota sem XML guardado (pendente ou rejeitada) vai listada no LEIA-ME do pacote.");
    expect(avisoSemXml(3)).toBe("3 notas sem XML guardado (pendentes ou rejeitadas) vão listadas no LEIA-ME do pacote.");
  });
});

// ── Cliente da API ──────────────────────────────────────────
describe("notasRelatorioApi", () => {
  const filtros = { de: "2026-12-01", ate: "2026-12-18", tipos: ["nfce", "nfe", "nfse"] as any, status: ["autorizada", "cancelada"] as any };
  beforeEach(() => { mockRequest.mockReset(); mockRenovar.mockReset(); });

  test("resumo chama a rota com os filtros e normaliza (sem_xml incluso)", async () => {
    mockRequest.mockResolvedValue({ total: { quantidade: 2, valor: 10 }, sem_xml: 1 });
    const r = await notasRelatorioApi.resumo("loja-1", filtros);
    expect(mockRequest.mock.calls[0][0]).toBe(
      "/companies/loja-1/notas/relatorio/resumo?de=2026-12-01&ate=2026-12-18&tipos=nfce,nfe,nfse&status=autorizada,cancelada");
    expect(r.total.quantidade).toBe(2);
    expect(r.por_tipo.nfse).toEqual({ quantidade: 0, valor: 0 });
    expect(r.sem_xml).toBe(1);
    expect(lerResumo({}).sem_xml).toBe(0);
  });

  function resposta(status: number, corpo: any, headers: Record<string, string> = {}) {
    return {
      ok: status >= 200 && status < 300, status,
      headers: { get: (k: string) => headers[k] ?? headers[k.toLowerCase()] ?? null },
      json: async () => corpo,
      blob: async () => ({ fake: "blob" }),
    };
  }

  test("baixar xml: rota com formato=xml, Bearer, nome .zip de reserva", async () => {
    const f = jest.fn(async () => resposta(200, null));
    (global as any).fetch = f;
    const r = await notasRelatorioApi.baixar("loja-1", filtros, "xml", "tok-1");
    expect((f.mock.calls[0] as any)[0]).toBe(
      "http://api.test/companies/loja-1/notas/relatorio?de=2026-12-01&ate=2026-12-18&tipos=nfce,nfe,nfse&status=autorizada,cancelada&formato=xml");
    expect((f.mock.calls[0] as any)[1].headers.Authorization).toBe("Bearer tok-1");
    expect(r.nome).toBe("relatorio-notas-2026-12-01_a_2026-12-18-xml.zip");
  });

  test("baixar usa o nome do Content-Disposition", async () => {
    (global as any).fetch = jest.fn(async () => resposta(200, null, { "Content-Disposition": 'attachment; filename="rel-x.pdf"' }));
    const r = await notasRelatorioApi.baixar("loja-1", filtros, "pdf", "tok-1");
    expect(r.nome).toBe("rel-x.pdf");
  });

  test("401 renova o token e tenta uma vez", async () => {
    const f = jest.fn()
      .mockResolvedValueOnce(resposta(401, { error: "x" }))
      .mockResolvedValueOnce(resposta(200, null));
    (global as any).fetch = f;
    mockRenovar.mockResolvedValue({ status: "ok", token: "tok-2" });
    await notasRelatorioApi.baixar("loja-1", filtros, "pdf", "tok-1");
    expect(f.mock.calls[1][1].headers.Authorization).toBe("Bearer tok-2");
  });

  test.each([
    [422, { code: "RELATORIO_GRANDE" }, MSG_RELATORIO_GRANDE],
    [422, { code: "SEM_XML" }, MSG_SEM_XML],
    [422, { code: "SEM_XML", error: "Texto do servidor." }, "Texto do servidor."],
    [400, { code: "PERIODO_INVALIDO", error: "Período inválido." }, "Período inválido."],
  ])("erro %i %j vira ApiError com a mensagem", async (status, corpo, msg) => {
    (global as any).fetch = jest.fn(async () => resposta(status as number, corpo));
    await expect(notasRelatorioApi.baixar("loja-1", filtros, "xml", "tok-1")).rejects.toMatchObject({
      message: msg, status, code: (corpo as any).code,
    });
  });
});

// ── Janela ──────────────────────────────────────────────────
describe("RelatorioNotasModal", () => {
  let tree: renderer.ReactTestRenderer;
  const byId = (id: string) => tree.root.findAll((n) => n.props && n.props.testID === id && typeof n.type !== "string")[0];
  const existe = (id: string) => tree.root.findAll((n) => n.props && n.props.testID === id).length > 0;
  const texto = (id: string) => {
    const n = byId(id);
    const partes: string[] = [];
    const walk = (x: any) => { if (typeof x === "string") partes.push(x); else if (x && x.children) x.children.forEach(walk); };
    walk(n);
    return partes.join("");
  };
  const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
  const press = async (id: string) => { await act(async () => { byId(id).props.onPress(); }); await flush(); };
  const ultimaQuery = () => String(mockRequest.mock.calls[mockRequest.mock.calls.length - 1][0]);

  async function abrir() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={qc}>
          <RelatorioNotasModal companyId="loja-1" onFechar={jest.fn()} hoje={HOJE} />
        </QueryClientProvider>,
      );
    });
    await flush();
  }

  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockImplementation(async () => resumoFake());
    mockSalvarBlob.mockReset();
    mockSalvarBlob.mockResolvedValue("baixado");
    (toast.success as jest.Mock).mockReset();
    (toast.error as jest.Mock).mockReset();
  });
  afterEach(() => { act(() => { tree && tree.unmount(); }); });

  test("abre com os padrões e mostra o resumo", async () => {
    await abrir();
    expect(ultimaQuery()).toBe(
      "/companies/loja-1/notas/relatorio/resumo?de=2026-12-01&ate=2026-12-18&tipos=nfce,nfe,nfse&status=autorizada,cancelada");
    expect(byId("relatorio-preset-este_mes").props.accessibilityState.checked).toBe(true);
    expect(byId("relatorio-tipo-nfse").props.accessibilityState.checked).toBe(true);
    expect(byId("relatorio-status-autorizada").props.accessibilityState.checked).toBe(true);
    expect(byId("relatorio-status-rejeitada").props.accessibilityState.checked).toBe(false);
    expect(byId("relatorio-formato-pdf").props.accessibilityState.checked).toBe(true);
    expect(texto("relatorio-total")).toBe("12 notas · R$ 1.234,50 autorizados");
    expect(texto("relatorio-por-tipo")).toBe("NFC-e 9 · NF-e 1 · NFS-e 2");
    expect(byId("relatorio-baixar").props.disabled).toBe(false);
  });

  test("não deixa desligar o último tipo", async () => {
    await abrir();
    await press("relatorio-tipo-nfce");
    await press("relatorio-tipo-nfe");
    await press("relatorio-tipo-nfse"); // último: fica ligado
    expect(byId("relatorio-tipo-nfse").props.accessibilityState.checked).toBe(true);
    expect(ultimaQuery()).toContain("tipos=nfse&");
  });

  test("mês passado troca o período da consulta", async () => {
    await abrir();
    await press("relatorio-preset-mes_passado");
    expect(ultimaQuery()).toContain("de=2026-11-01&ate=2026-11-30");
  });

  test("personalizado com de > até mostra o aviso e trava o botão", async () => {
    await abrir();
    await press("relatorio-preset-personalizado");
    const de = tree.root.findAll((n) => n.props && n.props.testID === "relatorio-de" && typeof n.props.onChangeText === "function")[0];
    await act(async () => { de.props.onChangeText("20/12/2026"); });
    await flush();
    expect(texto("relatorio-erro-periodo")).toBe(MSG_DE_DEPOIS_DE_ATE);
    expect(byId("relatorio-baixar").props.disabled).toBe(true);
  });

  test("0 notas: mensagem e botão desligado", async () => {
    mockRequest.mockImplementation(async () => resumoFake({ total: { quantidade: 0, valor: 0 } }));
    await abrir();
    expect(texto("relatorio-zero")).toBe(MSG_ZERO_NOTAS);
    expect(byId("relatorio-baixar").props.disabled).toBe(true);
  });

  const total = (q: number) => resumoFake({ total: { quantidade: q, valor: 1 } });

  test("PDF com 5001 notas (limite_pdf 5000): botão travado e aviso", async () => {
    mockRequest.mockImplementation(async () => total(5001));
    await abrir();
    expect(byId("relatorio-baixar").props.disabled).toBe(true);
    expect(texto("relatorio-acima-do-limite")).toBe("Período com muitas notas para um PDF (até 5.000). Escolha um período menor.");
  });

  test("PDF com 5000 notas: botão liberado, sem aviso", async () => {
    mockRequest.mockImplementation(async () => total(5000));
    await abrir();
    expect(byId("relatorio-baixar").props.disabled).toBe(false);
    expect(existe("relatorio-acima-do-limite")).toBe(false);
  });

  test("limite_pdf do /resumo manda (e 5000 quando não vem)", async () => {
    expect(lerResumo({ limite_pdf: 200 }).limite_pdf).toBe(200);
    expect(lerResumo({}).limite_pdf).toBe(5000);
    mockRequest.mockImplementation(async () => resumoFake({ total: { quantidade: 201, valor: 1 }, limite_pdf: 200 }));
    await abrir();
    expect(byId("relatorio-baixar").props.disabled).toBe(true);
    expect(texto("relatorio-acima-do-limite")).toContain("(até 200)");
  });

  test("XML com 3001 notas: botão travado (até 3.000); 3000 passa", async () => {
    mockRequest.mockImplementation(async () => total(3001));
    await abrir();
    expect(byId("relatorio-baixar").props.disabled).toBe(false); // PDF cabe
    await press("relatorio-formato-xml");
    expect(byId("relatorio-baixar").props.disabled).toBe(true);
    expect(texto("relatorio-acima-do-limite")).toBe("Período com muitas notas para o pacote de XML (até 3.000). Escolha um período menor.");
    expect(avisoAcimaDoLimite(3000, "xml")).toBeNull();
    expect(LIMITE_ZIP).toBe(3000);
  });

  test("XML: aviso das notas sem XML só no formato XML", async () => {
    mockRequest.mockImplementation(async () => resumoFake({ sem_xml: 2 }));
    await abrir();
    expect(existe("relatorio-sem-xml")).toBe(false);
    await press("relatorio-formato-xml");
    expect(texto("relatorio-sem-xml")).toBe("2 notas sem XML guardado (pendentes ou rejeitadas) vão listadas no LEIA-ME do pacote.");
  });

  test("Baixar em XML pede formato=xml e salva o .zip", async () => {
    const f = jest.fn(async () => ({
      ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), blob: async () => ({ fake: "zip" }),
    }));
    (global as any).fetch = f;
    await abrir();
    await press("relatorio-formato-xml");
    await press("relatorio-baixar");
    expect(String((f.mock.calls[0] as any)[0])).toContain("/companies/loja-1/notas/relatorio?de=2026-12-01&ate=2026-12-18&tipos=nfce,nfe,nfse&status=autorizada,cancelada&formato=xml");
    expect(mockSalvarBlob).toHaveBeenCalledWith({ fake: "zip" }, "relatorio-notas-2026-12-01_a_2026-12-18-xml.zip");
    expect(toast.success).toHaveBeenCalled();
  });

  test("erro 422 no download vira toast com a mensagem", async () => {
    (global as any).fetch = jest.fn(async () => ({
      ok: false, status: 422, headers: { get: () => null }, json: async () => ({ code: "RELATORIO_GRANDE" }), blob: async () => null,
    }));
    await abrir();
    await press("relatorio-baixar");
    expect(toast.error).toHaveBeenCalledWith(MSG_RELATORIO_GRANDE);
    expect(mockSalvarBlob).not.toHaveBeenCalled();
  });

  test("erro no resumo: Tentar de novo refaz a consulta", async () => {
    mockRequest.mockImplementationOnce(async () => { throw new Error("Falhou o resumo."); });
    await abrir();
    expect(existe("relatorio-tentar-de-novo")).toBe(true);
    const antes = mockRequest.mock.calls.length;
    await press("relatorio-tentar-de-novo");
    expect(mockRequest.mock.calls.length).toBe(antes + 1);
    expect(texto("relatorio-total")).toContain("12 notas");
  });
});
