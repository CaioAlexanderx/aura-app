// ============================================================
// O editor dos textos da fila (E2b): salvar só o que mudou, restaurar (null), o 422 por campo,
// quando do aniversário e presente.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { EditorTextos } from "@/components/screens/hub/fila/EditorTextos";
import { zerarFila } from "@/stores/waFila";

const PADRAO_HOJE = "Oi, {Nome}. A parcela {Parcela} do seu crediário na {Nome da loja} vence hoje, {Vencimento}: {Valor}. Dá para pagar na loja.";
const CAMPOS_P = ["Nome", "Nome da loja", "Parcela", "Vencimento", "Valor"];
const dados = (o: any = {}) => ({
  textos: [
    { chave: "parcela_hoje_pix", titulo: "Parcela que vence hoje (loja com Pix)", texto: "Oi, {Nome}. Pix.", padrao: "Oi, {Nome}. Pix.", campos: CAMPOS_P },
    { chave: "parcela_hoje", titulo: "Parcela que vence hoje", texto: PADRAO_HOJE, padrao: PADRAO_HOJE, campos: CAMPOS_P },
    { chave: "aniversario_com", titulo: "Aniversário, com presente", texto: "Feliz aniversário, {Nome}. {Presente}.", padrao: "Feliz aniversário, {Nome}. {Presente}.", campos: ["Nome", "Nome da loja", "Presente", "Validade", "Código"] },
    { chave: "aniversario_sem", titulo: "Aniversário, sem presente", texto: "Feliz aniversário, {Nome}.", padrao: "Feliz aniversário, {Nome}.", campos: ["Nome", "Nome da loja"] },
  ],
  aniversario_quando: "dia", presente: null, tem_pix: true, ...o,
});

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const entrada = (id: string): any => ids(id).find((a: any) => typeof a.props.onChangeText === "function");
const tudo = () => JSON.stringify(screen.toJSON());
const solta = () => act(async () => { await new Promise((x) => setTimeout(x, 0)); });
let puts: any[];
let respostaPut: (body: any) => any;
const fechar = jest.fn();

async function abrir(d: any = dados()) {
  mockRequest.mockImplementation((path: string, opts: any = {}) => {
    if (opts.method === "PUT") { puts.push(opts.body); return respostaPut(opts.body); }
    if (path.endsWith("/whatsapp/fila/textos")) return Promise.resolve(d);
    return Promise.resolve({});
  });
  render(<EditorTextos companyId="loja-1" onFechar={fechar} />);
  await waitFor(() => expect(tem("fila-editor-campo")).toBe(true));
}

beforeEach(() => { puts = []; fechar.mockClear(); mockRequest.mockReset(); zerarFila(); respostaPut = () => Promise.resolve(dados()); });

describe("editor dos textos da fila", () => {
  it("lista os textos; o do Pix some se a loja não tem Pix; o do presente só com presente", async () => {
    await abrir(dados({ tem_pix: false }));
    expect(tem("fila-editor-texto-parcela_hoje_pix")).toBe(false);
    expect(tem("fila-editor-texto-parcela_hoje")).toBe(true);
    expect(tem("fila-editor-texto-aniversario_sem")).toBe(true);
    expect(tem("fila-editor-texto-aniversario_com")).toBe(false);
    tocar("fila-editor-presente-percent");
    await waitFor(() => expect(tem("fila-editor-texto-aniversario_com")).toBe(true));
    expect(tem("fila-editor-texto-aniversario_sem")).toBe(false);
  });

  it("salvar manda só o texto que mudou", async () => {
    await abrir();
    tocar("fila-editor-texto-parcela_hoje");
    fireEvent.changeText(entrada("fila-editor-campo"), "Oi, {Nome}. Sua parcela vence hoje.");
    tocar("fila-editor-salvar");
    await solta();
    expect(puts).toEqual([{ textos: { parcela_hoje: "Oi, {Nome}. Sua parcela vence hoje." } }]);
    expect(fechar).toHaveBeenCalled();
  });

  it("o campo clicável entra no texto", async () => {
    await abrir();
    tocar("fila-editor-texto-parcela_hoje");
    fireEvent.changeText(entrada("fila-editor-campo"), "Oi,");
    tocar("fila-editor-campo-Valor");
    expect(entrada("fila-editor-campo").props.value).toContain("{Valor}");
  });

  it("restaurar volta ao padrão e salva como null", async () => {
    const d = dados();
    d.textos[1].texto = "Meu texto";
    await abrir(d);
    tocar("fila-editor-texto-parcela_hoje");
    tocar("fila-editor-restaurar");
    expect(entrada("fila-editor-campo").props.value).toBe(PADRAO_HOJE);
    tocar("fila-editor-salvar");
    await solta();
    expect(puts).toEqual([{ textos: { parcela_hoje: null } }]);
  });

  it("422 por campo: a frase do servidor aparece embaixo do texto certo e a janela continua aberta", async () => {
    respostaPut = () => Promise.reject({ status: 422, data: { code: "TEXTO_INVALIDO", campo: "parcela_hoje", error: "O campo {Cor} não existe. Use só os campos da lista." } });
    await abrir();
    tocar("fila-editor-texto-parcela_hoje");
    fireEvent.changeText(entrada("fila-editor-campo"), "Oi {Cor}");
    tocar("fila-editor-salvar");
    await solta();
    await waitFor(() => expect(tem("fila-editor-erro")).toBe(true));
    expect(tudo().includes("O campo {Cor} não existe. Use só os campos da lista.")).toBe(true);
    expect(fechar).not.toHaveBeenCalled();
  });

  it("aniversário: quando (na semana) e presente em % com validade", async () => {
    await abrir();
    tocar("fila-editor-quando-semana");
    tocar("fila-editor-presente-percent");
    fireEvent.changeText(entrada("fila-editor-presente-valor"), "10");
    fireEvent.changeText(entrada("fila-editor-presente-dias"), "7");
    tocar("fila-editor-salvar");
    await solta();
    expect(puts).toEqual([{ aniversario_quando: "semana", presente: { tipo: "percent", valor: 10, validade_dias: 7 } }]);
  });

  it("422 do presente aparece embaixo do presente", async () => {
    respostaPut = () => Promise.reject({ status: 422, data: { code: "PRESENTE_INVALIDO", campo: "presente", error: "Informe o valor do presente." } });
    await abrir();
    tocar("fila-editor-presente-fixed");
    tocar("fila-editor-salvar");
    await solta();
    await waitFor(() => expect(tem("fila-editor-erro-presente")).toBe(true));
    expect(tudo().includes("Informe o valor do presente.")).toBe(true);
  });

  it("Cancelar fecha sem salvar", async () => {
    await abrir();
    tocar("fila-editor-cancelar");
    expect(fechar).toHaveBeenCalled();
    expect(puts).toHaveLength(0);
  });
});
