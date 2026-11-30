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
// O bloco "Orçamentos de" tem teste próprio (__tests__/whatsapp/orcamentos).
jest.mock("@/components/screens/hub/orcamentos/useRotaDoOrcamento", () => ({ useRotaDoOrcamento: () => null }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { ConversaFechadaNova, textoInicial, zerarRascunhos } from "@/components/screens/hub/fila/ConversaFechadaNova";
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
  zerarRascunhos();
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

const DIGITA = "Oi, Bia. Passa aqui quando puder.";
const usar = (k: string) => { tocar("hub-fechada-usar-texto"); tocar(`hub-texto-${k}`); };
const campoLivre = () => entrada("hub-fechada-campo");

describe("conversa fechada (tela nova)", () => {
  it("abre com a faixa, o campo vazio e os botões desligados; sem convite pago nem avisos", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    expect(tudo().includes("Faz mais de 24 horas que Bia escreveu")).toBe(true);
    expect(tudo().includes("Chame pelo WhatsApp da loja. Quando Bia responder, a conversa volta para cá.")).toBe(true);
    expect(campoLivre().props.value).toBe("");
    expect(campoLivre().props.placeholder).toBe("Escreva a mensagem para Bia…");
    expect(tudo().includes("Escreva a mensagem ou escolha um texto pronto.")).toBe(true);
    expect(tem("hub-texto-chegou")).toBe(false);
    tocar("hub-fechada-usar-texto");
    expect(tem("hub-fechada-menu")).toBe(true);
    for (const k of ["chegou", "orcamento", "retirada", "pagamento"]) expect(tem(`hub-texto-${k}`)).toBe(true);
    tocar("hub-texto-pagamento");
    expect(tem("hub-fechada-menu")).toBe(false);
    fireEvent.changeText(campoLivre(), "");
    tocar("hub-abrir-no-whatsapp-web");
    expect((window as any).open).not.toHaveBeenCalled();
    expect(tudo().includes("Mandar convite")).toBe(false);
    expect(tudo().includes("Meta")).toBe(false);
  });

  it("textoInicial põe o nome e deixa o que muda entre colchetes", () => {
    expect(textoInicial(TEXTOS[0] as any)).toBe("Oi, Bia. Chegou [produto] que você perguntou. Guardo um até [dia]?");
  });

  it("o chip preenche o campo; com colchete os botões ficam desligados e a frase aparece", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    usar("chegou");
    expect(campoLivre().props.value).toBe("Oi, Bia. Chegou [produto] que você perguntou. Guardo um até [dia]?");
    expect(tudo().includes("Troque o que está entre colchetes antes de enviar.")).toBe(true);
    tocar("hub-abrir-no-whatsapp-web");
    expect((window as any).open).not.toHaveBeenCalled();
    fireEvent.changeText(campoLivre(), "Oi, Bia. Chegou o cinto que você perguntou. Guardo um até sábado?");
    expect(tudo().includes("Troque o que está entre colchetes")).toBe(false);
    tocar("hub-abrir-no-whatsapp-web");
    const [url, alvo, caract] = (window as any).open.mock.calls[0];
    expect(url).toBe("https://web.whatsapp.com/send?phone=5511977770003&text=" + encodeURIComponent("Oi, Bia. Chegou o cinto que você perguntou. Guardo um até sábado?"));
    expect(alvo).toBe("_blank");
    expect(caract).toMatch(/^popup,/);
  });

  it("texto livre digitado abre direto; trocar de chip com texto editado oferece Desfazer", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    fireEvent.changeText(campoLivre(), DIGITA);
    usar("orcamento");
    expect(campoLivre().props.value).toBe("Oi, Bia. Seu orçamento está pronto.");
    expect(tem("hub-fechada-desfazer")).toBe(true);
    tocar("hub-fechada-desfazer");
    expect(campoLivre().props.value).toBe(DIGITA);
    expect(tem("hub-fechada-desfazer")).toBe(false);
  });

  it("Só abrir a conversa funciona com o campo vazio, só com o telefone", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-so-abrir")).toBe(true));
    tocar("hub-fechada-so-abrir");
    const [url] = (window as any).open.mock.calls[0];
    expect(url).toBe("https://web.whatsapp.com/send?phone=5511977770003");
  });

  it("pop-up bloqueado mostra a frase", async () => {
    (window as any).open = jest.fn(() => null);
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    fireEvent.changeText(campoLivre(), DIGITA);
    tocar("hub-abrir-no-whatsapp-web");
    expect(tudo().includes("O navegador bloqueou a janela do WhatsApp.")).toBe(true);
  });

  it("Copiar copia o texto do campo e Pôr na fila do dia manda o avulso", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    usar("orcamento");
    tocar("hub-texto-copiar");
    await solta();
    expect(mockCopiar).toHaveBeenCalledWith("Oi, Bia. Seu orçamento está pronto.");
    tocar("hub-texto-fila");
    await solta();
    const post = chamadas.find((c) => c.m === "POST" && c.p.endsWith("/whatsapp/fila/itens"));
    expect(post.body).toEqual({ conversation_id: "cv-bia", texto: "Oi, Bia. Seu orçamento está pronto." });
    expect(tudo().includes("está na fila do dia")).toBe(true);
  });

  it("Pôr na fila com erro mostra a frase do servidor", async () => {
    mockRequest.mockImplementation((path: string) => {
      if (path.endsWith("/textos")) return Promise.resolve({ textos: TEXTOS });
      if (path.endsWith("/whatsapp/fila/itens")) return Promise.reject({ status: 409, data: { error: "Esta cliente pediu para não receber mensagens da loja." } });
      return Promise.resolve({});
    });
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    fireEvent.changeText(campoLivre(), DIGITA);
    tocar("hub-texto-fila");
    await solta();
    expect(tudo().includes("Esta cliente pediu para não receber mensagens da loja.")).toBe(true);
  });

  it("o QR abre a janela com o link do celular e fecha", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    usar("orcamento");
    tocar("hub-texto-qr");
    await waitFor(() => expect(tem("fila-janela-qr")).toBe(true));
    expect(tudo().includes("Aponte a câmera do celular da loja")).toBe(true);
    tocar("fila-qr-ok");
    expect(tem("fila-janela-qr")).toBe(false);
  });

  it("acima de 1000 letras desliga os botões", async () => {
    montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    fireEvent.changeText(campoLivre(), "a".repeat(1001));
    tocar("hub-abrir-no-whatsapp-web");
    expect((window as any).open).not.toHaveBeenCalled();
    expect(tudo().includes("1001 de 1000")).toBe(true);
  });

  it("sem os textos do servidor o campo livre continua valendo; sem nome, este contato", async () => {
    textosOk = false;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><ConversaFechadaNova companyId="loja-1" convId="cv-bia" nome="o cliente" telefone="5511977770003" /></QueryClientProvider>);
    await waitFor(() => expect(tem("hub-fechada-campo")).toBe(true));
    expect(tem("hub-texto-chegou")).toBe(false);
    expect(tudo().includes("Faz mais de 24 horas que este contato escreveu")).toBe(true);
    expect(campoLivre().props.placeholder).toBe("Escreva a mensagem para este contato…");
    fireEvent.changeText(campoLivre(), "Oi!");
    tocar("hub-abrir-no-whatsapp-web");
    expect((window as any).open).toHaveBeenCalled();
  });

  it("o rascunho não se perde ao desmontar e voltar", async () => {
    const a = montar();
    await waitFor(() => expect(tem("hub-fechada-usar-texto")).toBe(true));
    fireEvent.changeText(campoLivre(), DIGITA);
    await solta();
    a.unmount();
    montar();
    await waitFor(() => expect(tem("hub-fechada-campo")).toBe(true));
    expect(campoLivre().props.value).toBe(DIGITA);
  });
});
