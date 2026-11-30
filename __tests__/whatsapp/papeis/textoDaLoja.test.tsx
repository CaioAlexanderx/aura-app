// ============================================================
// E7 · Papéis da loja: nascem desligados e o texto ao lado do QR é da loja. Salva sozinho (PR C, 29/11/2026), otimista
// com volta e frase do servidor por campo, contador, Restaurar, teclado (Enter salva) e servidor antigo.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import { PapeisDaLoja } from "@/components/screens/hub/papeis/PapeisDaLoja";
import { zerarPapeis, lerPapeis, useWaPapeisStore } from "@/stores/waPapeis";

const PADRAO_CUPOM = "Aponte a câmera e receba este comprovante no seu WhatsApp";
const PADRAO_CARNE = "Aponte a câmera e receba no WhatsApp o Pix da próxima parcela";
const base = (): any => ({
  cupom: { ligado: false, sai: false, motivo: "Desligado: o papel sai como hoje.", texto: PADRAO_CUPOM, texto_padrao: PADRAO_CUPOM, personalizado: false },
  carne: { ligado: false, sai: false, motivo: "Desligado: o papel sai como hoje.", texto: PADRAO_CARNE, texto_padrao: PADRAO_CARNE, personalizado: false },
  cartaz: { disponivel: true, url: "https://wa.me/5511987650000", telefone: "5511987650000", loja: "Loja Modelo" },
});

let servidor: any;
let putResposta: (corpo: any) => Promise<any>;
const puts = () => mockRequest.mock.calls.filter((c: any[]) => c[1]?.method === "PUT");
let seq = 0;
async function montar() {
  seq += 1;
  const t = render(<PapeisDaLoja companyId={"loja-t" + seq} largo lojaNome="Loja Modelo" crediario />);
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return t;
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const campo = (k: string) => ids(`papel-texto-${k}`).find((a: any) => typeof a.props.onChangeText === "function")!;
const valor = (k: string) => campo(k).props.value;
const digitar = (k: string, v: string) => act(() => { campo(k).props.onChangeText(v); });
const sw = (k: string) => ids(`papel-sw-${k}`).find((a: any) => a.props.accessibilityRole === "switch")!;
const press = (id: string) => fireEvent.press(ids(id).find((a: any) => typeof a.props.onPress === "function")!);

beforeEach(() => {
  mockRequest.mockReset(); zerarPapeis();
  servidor = base();
  putResposta = async (corpo) => {
    for (const k of ["cupom", "carne"]) {
      if (k in corpo) servidor[k] = { ...servidor[k], ligado: corpo[k] };
      const tk = "texto_" + k;
      if (tk in corpo) servidor[k] = { ...servidor[k], texto: corpo[tk] === null ? servidor[k].texto_padrao : corpo[tk], personalizado: corpo[tk] !== null };
    }
    return JSON.parse(JSON.stringify(servidor));
  };
  mockRequest.mockImplementation((_p: string, o: any) => (o?.method === "PUT" ? putResposta(o.body) : Promise.resolve(JSON.parse(JSON.stringify(servidor)))));
});

describe("nasce desligado, com o texto da loja", () => {
  it("desligado: 'o papel sai como hoje', o texto padrão no campo, prévia e contador", async () => {
    await montar();
    expect(sw("cupom").props.accessibilityState.checked).toBe(false);
    expect(ids("papel-estado-cupom")[0].props.children).toBe("Desligado: o papel sai como hoje.");
    expect(valor("cupom")).toBe(PADRAO_CUPOM);
    expect(ids("papel-previa-texto-cupom")[0].props.children).toBe(PADRAO_CUPOM);
    expect(ids("papel-contador-cupom")[0].props.children).toBe("57 de 70 letras");
    // o padrão do carnê (79 letras) passa de 70: o limite vale só para o texto da loja
    expect(valor("carne")).toBe(PADRAO_CARNE);
    expect(tem("papel-restaurar-cupom")).toBe(false);
  });

  it("servidor antigo (sem `texto`): sem editor e com a frase de sempre", async () => {
    servidor.cupom = { ligado: true, sai: true, motivo: null };
    servidor.carne = { ligado: true, sai: true, motivo: null };
    await montar();
    expect(tem("papel-editor-cupom")).toBe(false);
    expect(tem("papel-texto-cupom")).toBe(false);
    expect(JSON.stringify(screen.toJSON())).toContain(PADRAO_CUPOM);
  });
});

const mensagem = (k: string) => ids(`papel-texto-${k}-mensagem`)[0]?.props.children as string | undefined;
const aoTeclar = (k: string, key: string, preventDefault = jest.fn()) => act(async () => { campo(k).props.onKeyPress({ nativeEvent: { key }, preventDefault }); });

// PR C (29/11/2026): o texto salva sozinho (ao sair do campo, no Enter e 1 s depois de parar). Sem botão "Salvar" e sem Esc.
describe("salvar o texto", () => {
  it("ao sair do campo: muda na hora, manda só o texto_cupom, sem botão Salvar", async () => {
    await montar();
    digitar("cupom", "  Escaneie  e fale com a gente ");
    expect(tem("papel-salvar-cupom")).toBe(false);
    await act(async () => { campo("cupom").props.onBlur(); });
    expect(puts()).toHaveLength(1);
    expect(puts()[0][1].body).toEqual({ texto_cupom: "Escaneie e fale com a gente" });
    await waitFor(() => expect(valor("cupom")).toBe("Escaneie e fale com a gente"));
    expect(tem("papel-restaurar-cupom")).toBe(true); // personalizado
    expect(JSON.stringify(screen.toJSON())).toContain("Salvo");
  });

  it("Enter e blur juntos mandam um pedido só", async () => {
    await montar();
    digitar("carne", "Pague o Pix da parcela pelo WhatsApp");
    await act(async () => { await aoTeclar("carne", "Enter"); campo("carne").props.onBlur(); });
    expect(puts()).toHaveLength(1);
    expect(puts()[0][1].body).toEqual({ texto_carne: "Pague o Pix da parcela pelo WhatsApp" });
  });

  it("1 s depois de parar de digitar, grava sozinho", async () => {
    await montar();
    jest.useFakeTimers();
    try {
      digitar("cupom", "Escaneie e fale com a gente");
      expect(puts()).toHaveLength(0);
      await act(async () => { jest.advanceTimersByTime(1000); });
      expect(puts()).toHaveLength(1);
      expect(puts()[0][1].body).toEqual({ texto_cupom: "Escaneie e fale com a gente" });
    } finally { jest.useRealTimers(); }
  });

  it("Esc não faz nada especial: o texto digitado continua e nada é enviado até sair do campo", async () => {
    await montar();
    digitar("cupom", "outro texto");
    await aoTeclar("cupom", "Escape");
    expect(valor("cupom")).toBe("outro texto");
    expect(puts()).toHaveLength(0);
  });

  it("contador: passou de 70 letras, avisa no campo e não envia; o texto fica", async () => {
    await montar();
    digitar("cupom", "x".repeat(71));
    expect(ids("papel-contador-cupom")[0].props.children).toBe("71 de 70 letras");
    await act(async () => { campo("cupom").props.onBlur(); });
    expect(puts()).toHaveLength(0);
    expect(mensagem("cupom")).toBe("O texto pode ter até 70 letras.");
    expect(valor("cupom")).toBe("x".repeat(71));
  });

  it("campo vazio: ao sair volta ao texto salvo e avisa, sem enviar", async () => {
    await montar();
    digitar("cupom", "   ");
    await act(async () => { campo("cupom").props.onBlur(); });
    expect(puts()).toHaveLength(0);
    expect(valor("cupom")).toBe(PADRAO_CUPOM);
    expect(mensagem("cupom")).toBe("Este campo não pode ficar vazio. Voltamos ao que estava salvo.");
  });

  it("erro do servidor (422): a frase aparece só naquele campo, o texto salvo volta na store e o digitado fica", async () => {
    putResposta = () => Promise.reject({ status: 422, data: { error: "Use só letras e números, sem símbolos.", code: "TEXTO_INVALIDO", campo: "texto_cupom" } });
    await montar();
    digitar("cupom", "Oi <b>você</b>");
    await act(async () => { campo("cupom").props.onBlur(); });
    await waitFor(() => expect(mensagem("cupom")).toBe("Use só letras e números, sem símbolos."));
    expect(valor("cupom")).toBe("Oi <b>você</b>");
    expect(useWaPapeisStore.getState().dados!.cupom!.texto).toBe(PADRAO_CUPOM);
    expect(mensagem("carne")).toBeUndefined();
    expect(puts()).toHaveLength(1); // recusa não repete
    digitar("cupom", "Oi, você"); // digitar limpa a frase
    expect(mensagem("cupom")).toBeUndefined();
  });

  it("sem rede: mantém o texto e diz que vai tentar de novo", async () => {
    putResposta = () => Promise.reject({ isNetworkError: true, message: "Failed to fetch" });
    await montar();
    digitar("cupom", "Escaneie e fale com a gente");
    await act(async () => { campo("cupom").props.onBlur(); });
    await waitFor(() => expect(mensagem("cupom")).toBe("Não deu para salvar. Tentando de novo…"));
    expect(valor("cupom")).toBe("Escaneie e fale com a gente");
  });

  it("Restaurar o texto padrão: manda null e volta ao padrão", async () => {
    servidor.cupom = { ...servidor.cupom, texto: "Texto da loja", personalizado: true };
    await montar();
    expect(valor("cupom")).toBe("Texto da loja");
    await act(async () => { press("papel-restaurar-cupom"); });
    expect(puts()[0][1].body).toEqual({ texto_cupom: null });
    await waitFor(() => expect(valor("cupom")).toBe(PADRAO_CUPOM));
    expect(tem("papel-restaurar-cupom")).toBe(false);
  });
});

describe("sair da tela com texto digitado", () => {
  it("desmontar com o texto ainda não gravado grava (a promessa segue)", async () => {
    const id = "loja-rasc";
    const a = render(<PapeisDaLoja companyId={id} largo lojaNome="Loja Modelo" />);
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    digitar("cupom", "Rascunho em andamento");
    expect(puts()).toHaveLength(0);
    await act(async () => { a.unmount(); });
    expect(puts()).toHaveLength(1);
    expect(puts()[0][1].body).toEqual({ texto_cupom: "Rascunho em andamento" });
  });
});

describe("sem bastidor", () => {
  it("o editor não cita Meta, token, template, webhook", async () => {
    await montar();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/\b(Meta|token|template|webhook|API)\b/i);
  });
});

describe("quebra de linha", () => {
  it("Enter salva sem quebrar a linha; colar com quebra vira espaço", async () => {
    await montar();
    expect(campo("cupom").props.multiline).toBe(true);
    digitar("cupom", "Linha um"+String.fromCharCode(10)+"linha dois");
    expect(valor("cupom")).toBe("Linha um linha dois");
    const preventDefault = jest.fn();
    await act(async () => { campo("cupom").props.onKeyPress({ nativeEvent: { key: "Enter" }, preventDefault }); });
    expect(preventDefault).toHaveBeenCalled();
    expect(puts()[0][1].body).toEqual({ texto_cupom: "Linha um linha dois" });
  });
});
