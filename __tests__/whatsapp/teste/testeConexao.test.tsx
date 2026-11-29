// Teste do WhatsApp só com conexão (29/11/2026, Aura-backend#1177): conecta e conversa, sem envio pago.
// fase teste_conexao {liberado:true, envio_pago:false}; teste (equipe) {envio_pago:true}; teste_fechado só com override false.
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));
let mockCompany: any = null;
jest.mock("@/utils/companyAtual", () => ({ useCompanyAtual: () => mockCompany, companyAtual: () => mockCompany }));

const mockPutAuto = jest.fn((..._a: any[]) => Promise.resolve({}));
const mockEnviarAgora = jest.fn((..._a: any[]) => Promise.resolve({}));
const mockEnviarModelo = jest.fn((..._a: any[]) => Promise.resolve({}));
const mockGetAutos = jest.fn((..._a: any[]) => Promise.resolve({
  mes: "2026-12",
  novidades: { total: 0, divisao: { aniversario: 0, venda_mais: 0, crediario: 0 }, usadas: { aniversario: 0, venda_mais: 0, crediario: 0 } },
  automaticas: [{ key: "aniversario", ligada: true, livres: 0, config: {}, resumo: null }, { key: "venda_mais", ligada: true, config: {} }],
}));
const mockGetPublico = jest.fn((..._a: any[]) => Promise.resolve({ elegiveis: 1, cabem: 1, vao: [], ficam_guardados: 0, guardados: [], falta_para_todos: 0 }));
jest.mock("@/services/waConfigApi", () => {
  const actual = jest.requireActual("@/services/waConfigApi");
  return { ...actual, waConfigApi: { ...actual.waConfigApi,
    getAutomaticas: (...a: any[]) => mockGetAutos(...a), putAutomatica: (...a: any[]) => mockPutAuto(...a),
    enviarAgora: (...a: any[]) => mockEnviarAgora(...a), getPublico: (...a: any[]) => mockGetPublico(...a),
    enviarModelo: (...a: any[]) => mockEnviarModelo(...a) } };
});

import { emTesteWhatsapp } from "@/components/whatsapp/waFaseTeste";
import { testeSoConexao, envioPagoBloqueado, TEXTO_AVISO_PLANO_NEGOCIO } from "@/utils/waTeste";
import { bloqueiaEnvioPago, useAvisoPlano } from "@/stores/waPlanoNegocio";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { useWaAutomaticas } from "@/hooks/useWaAutomaticas";
import { useWaPublico } from "@/hooks/useWaAutomatica";
import { LinkPacote } from "@/components/whatsapp/configUi";

const CONEXAO = { liberado: true, fase: "teste_conexao", envio_pago: false };
const EQUIPE = { liberado: true, fase: "teste", envio_pago: true };
const co = (w: any) => ({ id: "c1", whatsapp_loja: w });
async function flush() { await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }); }
beforeEach(() => {
  mockCompany = co(CONEXAO);
  mockPutAuto.mockClear(); mockEnviarAgora.mockClear(); mockEnviarModelo.mockClear();
  useAvisoPlano.setState({ aberto: false });
});

describe("fases", () => {
  it("só conexão: teste_conexao, ou teste com envio_pago:false; envio_pago ausente = como hoje", () => {
    expect(testeSoConexao(co(CONEXAO))).toBe(true);
    expect(testeSoConexao(co({ liberado: true, fase: "teste", envio_pago: false }))).toBe(true);
    expect(testeSoConexao(co(EQUIPE))).toBe(false);
    expect(testeSoConexao(co({ liberado: true, fase: "teste" }))).toBe(false); // backend antigo
    expect(testeSoConexao(co({ liberado: true, fase: "bonus" }))).toBe(false);
    expect(testeSoConexao(co({ liberado: false, fase: "teste_fechado" }))).toBe(false);
    expect(envioPagoBloqueado(co(CONEXAO))).toBe(true);
    expect(envioPagoBloqueado(null)).toBe(false);
    expect(emTesteWhatsapp(co(CONEXAO))).toBe(true);
    expect(emTesteWhatsapp(co(EQUIPE))).toBe(true);
    expect(emTesteWhatsapp(co({ liberado: true, fase: "bonus" }))).toBe(false);
  });
  it("teste_conexao mostra o item e as conversas; teste_fechado nada", () => {
    const v = computeVisibleModules("negocio", null, null, CONEXAO);
    expect(v.has("whatsapp")).toBe(true);
    expect(v.has("hub_social")).toBe(true);
    expect(computeVisibleModules("negocio", null, null, { liberado: false, fase: "teste_fechado" }).has("whatsapp")).toBe(false);
  });
});

describe("aviso único: um ponto central", () => {
  it("a frase é a aprovada, sem bastidor", () => {
    expect(TEXTO_AVISO_PLANO_NEGOCIO).toBe("As mensagens automáticas e os avisos saem pela Aura depois da assinatura do plano Negócio. Durante o teste, você conecta o número e conversa com as clientes daqui.");
    expect(TEXTO_AVISO_PLANO_NEGOCIO).not.toMatch(/meta|template|aprova|janela|à vontade/i);
  });
  it("bloqueiaEnvioPago abre o aviso só no teste sem envio pago", () => {
    mockCompany = co(EQUIPE);
    expect(bloqueiaEnvioPago()).toBe(false);
    expect(useAvisoPlano.getState().aberto).toBe(false);
    mockCompany = co(CONEXAO);
    expect(bloqueiaEnvioPago()).toBe(true);
    expect(useAvisoPlano.getState().aberto).toBe(true);
  });
  it("ligar uma automática: abre o aviso e NÃO chama o servidor", async () => {
    let h: any;
    function T() { h = useWaAutomaticas("c1"); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    let r: any;
    await act(async () => { r = await h.ligar("aniversario", true); });
    expect(r).toEqual({ ok: false, code: "PLANO_NEGOCIO" });
    expect(mockPutAuto).not.toHaveBeenCalled();
    expect(useAvisoPlano.getState().aberto).toBe(true);
  });
  it("desligar não é tentativa de envio: segue para o servidor", async () => {
    let h: any;
    function T() { h = useWaAutomaticas("c1"); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    await act(async () => { await h.ligar("aniversario", false); });
    expect(mockPutAuto).toHaveBeenCalled();
    expect(useAvisoPlano.getState().aberto).toBe(false);
  });
  it("mandar aviso/novidade (enviar agora, Venda+ pela Aura): aviso, sem chamada", async () => {
    let h: any;
    function T() { h = useWaPublico("c1", "venda_mais" as any, undefined, 5); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    let ok: any;
    await act(async () => { ok = await h.enviarAgora(); });
    expect(ok).toBe(false);
    expect(mockEnviarAgora).not.toHaveBeenCalled();
    expect(useAvisoPlano.getState().aberto).toBe(true);
  });
  it("com envio liberado pela equipe o envio segue normal", async () => {
    mockCompany = co(EQUIPE);
    let h: any;
    function T() { h = useWaPublico("c1", "venda_mais" as any, undefined, 5); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    await act(async () => { await h.enviarAgora(); });
    expect(mockEnviarAgora).toHaveBeenCalled();
    expect(useAvisoPlano.getState().aberto).toBe(false);
  });
});

describe("automáticas no teste só com conexão", () => {
  it("as que nascem ligadas aparecem DESLIGADAS, sem gravar nada", async () => {
    let h: any;
    function T() { h = useWaAutomaticas("c1"); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    expect(h.info.autos.aniversario.ligada).toBe(false);
    expect(h.info.autos.venda_mais.ligada).toBe(false);
    expect(mockPutAuto).not.toHaveBeenCalled();
  });
  it("com o envio liberado, aparecem como o servidor mandou", async () => {
    mockCompany = co(EQUIPE);
    let h: any;
    function T() { h = useWaAutomaticas("c1"); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    expect(h.info.autos.aniversario.ligada).toBe(true);
  });
  it("salvar a config não muda o ligada real do servidor", async () => {
    let h: any;
    function T() { h = useWaAutomaticas("c1"); return null; }
    await act(async () => { renderer.create(<T />); }); await flush();
    await act(async () => { await h.salvarConfig("aniversario", { x: 1 }); });
    expect(mockPutAuto).toHaveBeenCalledWith("c1", "aniversario", { ligada: true, config: { x: 1 } });
  });
});

describe("pacotes", () => {
  it("sem 'Adicionar novidades' no teste só com conexão; com envio, aparece", () => {
    let t: any;
    act(() => { t = renderer.create(<LinkPacote companyId="c1" />); });
    expect(t.toJSON()).toBeNull();
    mockCompany = co(EQUIPE);
    act(() => { t = renderer.create(<LinkPacote companyId="c1" />); });
    expect(t.toJSON()).not.toBeNull();
  });
});
