// ============================================================
// A conversa fechada na tela nova (E2b, quadro Fechada): os 4 textos, os trechos editáveis, "Abrir no WhatsApp
// Web", QR, Copiar, "Pôr na fila do dia" e a volta ao botão simples quando o servidor não tem os textos.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
const mockCopiar = jest.fn(() => Promise.resolve(true));
jest.mock("@/utils/clipboard", () => ({ copyToClipboard: (...a: any[]) => (mockCopiar as any)(...a) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { ConversaFechadaNova, montarTexto } from "@/components/screens/hub/fila/ConversaFechadaNova";
import { zerarFila } from "@/stores/waFila";

const campo = (key: string, rotulo: string, auto = false, valor = "", exemplo = "") => ({ key, rotulo, auto, valor, exemplo });
const TEXTOS = [
  { key: "chegou", titulo: "Chegou o que pediu", partes: ["Oi, ", { campo: "nome" }, ". Chegou ", { campo: "produto" }, " que você perguntou. Guardo um até ", { campo: "dia" }, "?"],
    campos: [campo("nome", "Nome", true, "Bia"), campo("produto", "Produto", false, "", "o cinto de couro em preto"), campo("dia", "Dia", false, "", "sábado")] },
  { key: "orcamento", titulo: "Orçamento pronto", partes: ["Oi, ", { campo: "nome" }, ". Seu orçamento está pronto."], campos: [campo("nome", "Nome", true, "Bia")] },
  { key: "retirada", titulo: "Pedido pronto para retirar", partes: ["Oi, ", { campo: "nome" }, ". Seu pedido está pronto."], campos: [campo("nome", "Nome", true, "Bia")] },
  { key: "pagamento", titulo: "Lembrete de pagamento", partes: ["Oi, ", { campo: "nome" }, ". Lembrete do pagamento."], campos: [campo("nome", "Nome", true, "Bia")] },
];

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
let chamadas: any[];
let textosOk = true;

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ConversaFechadaNova companyId="loja-1" convId="cv-bia" nome="Bia" telefone="5511977770003" /></QueryClientProvider>);
}

beforeEach(() => {
  zerarFila();
  mockCopiar.mockClear();
  chamadas = [];
  textosOk = true;
  (window as any).open = jest.fn(() => ({ location: { href: "" }, close: jest.fn() }));
  mockRequest.mockImplementation((path: string, opts: any = {}) => {
    chamadas.push({ m: opts.method || "GET", p: path, body: opts.body });
    if (path.endsWith("/hub/conversations/cv-bia/textos")) return textosOk ? Promise.resolve({ textos: TEXTOS }) : Promise.reject({ status: 404 });
    if (path.endsWith("/whatsapp/fila/itens")) return Promise.resolve({ item: { id: "novo" } });
    if (path.endsWith("/whatsapp/fila")) return Promise.reject({ status: 404 });
    return Promise.resolve({});
  });
});

describe("conversa fechada (tela nova)", () => {
  it("mostra os 4 textos; os trechos marcados pedem preenchimento; sem convite pago nem avisos do mês", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-nova")).toBe(true));
    for (const k of ["chegou", "orcamento", "retirada", "pagamento"]) expect(tem(`hub-texto-${k}`)).toBe(true);
    expect(tudo().includes("Preencha os trechos marcados para continuar.")).toBe(true);
    expect(tudo().includes("prévia · você muda os trechos marcados")).toBe(true);
    expect(tudo().includes("Mandar convite")).toBe(false);
    expect(tudo().includes("avisos")).toBe(false);
  });

  it("montarTexto junta as partes com os valores", () => {
    expect(montarTexto(TEXTOS[0] as any, { "chegou.produto": "o cinto", "chegou.dia": "sábado" })).toBe("Oi, Bia. Chegou o cinto que você perguntou. Guardo um até sábado?");
  });

  it("preenchido, 'Abrir no WhatsApp Web' abre a janela com o texto pronto, sem chamar o servidor", async () => {
    montar();
    await waitFor(() => expect(tem("hub-texto-campo-produto")).toBe(true));
    fireEvent.changeText(entrada("hub-texto-campo-produto"), "o cinto de couro em preto");
    fireEvent.changeText(entrada("hub-texto-campo-dia"), "sábado");
    expect(tem("hub-texto-falta")).toBe(false);
    tocar("hub-abrir-no-whatsapp-web");
    const [url, alvo, caract] = (window as any).open.mock.calls[0];
    const texto = "Oi, Bia. Chegou o cinto de couro em preto que você perguntou. Guardo um até sábado?";
    expect(url).toBe("https://web.whatsapp.com/send?phone=5511977770003&text=" + encodeURIComponent(texto));
    expect(alvo).toBe("_blank");
    expect(caract).toMatch(/^popup,/);
  });

  it("sem preencher o botão não abre nada; com o pop-up bloqueado, a frase aparece", async () => {
    (window as any).open = jest.fn(() => null);
    montar();
    await waitFor(() => expect(tem("hub-texto-campo-produto")).toBe(true));
    tocar("hub-abrir-no-whatsapp-web");
    expect((window as any).open).not.toHaveBeenCalled();
    fireEvent.changeText(entrada("hub-texto-campo-produto"), "x");
    fireEvent.changeText(entrada("hub-texto-campo-dia"), "y");
    tocar("hub-abrir-no-whatsapp-web");
    expect(tudo().includes("O navegador bloqueou a janela do WhatsApp.")).toBe(true);
  });

  it("Copiar copia o texto e 'Pôr na fila do dia' manda o avulso", async () => {
    montar();
    await waitFor(() => expect(tem("hub-texto-orcamento")).toBe(true));
    tocar("hub-texto-orcamento");
    expect(tem("hub-texto-campo-produto")).toBe(false);
    tocar("hub-texto-copiar");
    await solta();
    expect(mockCopiar).toHaveBeenCalledWith("Oi, Bia. Seu orçamento está pronto.");
    tocar("hub-texto-fila");
    await solta();
    const post = chamadas.find((c) => c.m === "POST" && c.p.endsWith("/whatsapp/fila/itens"));
    expect(post.body).toEqual({ conversation_id: "cv-bia", texto: "Oi, Bia. Seu orçamento está pronto." });
    expect(tudo().includes("está na fila do dia")).toBe(true);
  });

  it("'Pôr na fila' com erro mostra a frase do servidor", async () => {
    mockRequest.mockImplementation((path: string) => {
      if (path.endsWith("/textos")) return Promise.resolve({ textos: TEXTOS });
      if (path.endsWith("/whatsapp/fila/itens")) return Promise.reject({ status: 409, data: { error: "Esta cliente pediu para não receber mensagens da loja." } });
      return Promise.resolve({});
    });
    montar();
    await waitFor(() => expect(tem("hub-texto-orcamento")).toBe(true));
    tocar("hub-texto-orcamento");
    tocar("hub-texto-fila");
    await solta();
    expect(tudo().includes("Esta cliente pediu para não receber mensagens da loja.")).toBe(true);
  });

  it("o QR abre a janela com o link do celular e fecha", async () => {
    montar();
    await waitFor(() => expect(tem("hub-texto-orcamento")).toBe(true));
    tocar("hub-texto-orcamento");
    tocar("hub-texto-qr");
    await waitFor(() => expect(tem("fila-janela-qr")).toBe(true));
    expect(tudo().includes("Aponte a câmera do celular da loja")).toBe(true);
    tocar("fila-qr-ok");
    expect(tem("fila-janela-qr")).toBe(false);
  });

  it("servidor sem a rota dos textos: cai no botão simples do celular", async () => {
    textosOk = false;
    montar();
    await waitFor(() => expect(tem("hub-abrir-no-celular")).toBe(true));
    expect(tem("hub-fechada-nova")).toBe(false);
  });
});
