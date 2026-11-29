// ============================================================
// Configurações › Papéis da loja (E5): os dois interruptores (cupom, carnê) com o texto e o motivo do servidor,
// o cartaz (A4 e A5) e a seção que some no 404. Toque de verdade (fireEvent.press no testID).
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
const mockImprimir = jest.fn();
jest.mock("@/utils/cartazWhatsapp", () => ({ ...jest.requireActual("@/utils/cartazWhatsapp"), imprimirCartaz: (...a: any[]) => mockImprimir(...a) }));

import { toast as mockToast } from "@/components/Toast";
import { PapeisDaLoja } from "@/components/screens/hub/papeis/PapeisDaLoja";
import { zerarPapeis, lerPapeis, useWaPapeisStore, secaoDosPapeisAparece, cartazDisponivel } from "@/stores/waPapeis";

const base = (): any => ({
  cupom: { ligado: true, sai: true, motivo: null },
  carne: { ligado: true, sai: true, motivo: null },
  cartaz: { disponivel: true, url: "https://wa.me/5511987650000", telefone: "5511987650000", loja: "Loja Modelo" },
});

let servidor: any;
let putResposta: (corpo: any) => Promise<any>;
const puts = () => mockRequest.mock.calls.filter((c: any[]) => c[1]?.method === "PUT");
const gets = () => mockRequest.mock.calls.filter((c: any[]) => !c[1]?.method);

let seq = 0;
async function montar(largo = true) {
  seq += 1;
  const id = "loja-" + seq;
  const t = render(<PapeisDaLoja companyId={id} largo={largo} lojaNome="Loja Modelo" crediario />);
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return t;
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const btn = (id: string) => ids(id).find((a: any) => a.props.accessibilityRole === "button")!;
const sw = (k: string) => ids(`papel-sw-${k}`).find((a: any) => a.props.accessibilityRole === "switch")!;
const ligadoNaTela = (k: string) => !!sw(k).props.accessibilityState.checked;
const tudo = () => JSON.stringify(screen.toJSON());
/** Só o texto que a lojista lê (sem estilo nem atributos). */
const textos = (n: any = screen.toJSON()): string => (n == null ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(textos).join(" ") : textos(n.children));

beforeEach(() => {
  mockRequest.mockReset(); mockImprimir.mockReset(); (mockToast.error as jest.Mock).mockReset();
  mockImprimir.mockResolvedValue("ok");
  zerarPapeis();
  servidor = base();
  putResposta = async (corpo) => {
    for (const k of Object.keys(corpo)) servidor[k] = { ...servidor[k], ligado: corpo[k] };
    return JSON.parse(JSON.stringify(servidor));
  };
  mockRequest.mockImplementation((_p: string, o: any) => (o?.method === "PUT" ? putResposta(o.body) : Promise.resolve(JSON.parse(JSON.stringify(servidor)))));
});

describe("os dois papéis", () => {
  it("mostra cupom e carnê com a frase impressa e o interruptor; tudo ligado e saindo", async () => {
    await montar();
    const t = tudo();
    expect(t).toContain("Papéis da loja");
    expect(t).toContain("QR no cupom da venda");
    expect(t).toContain("QR no carnê do crediário");
    expect(t).toContain("Aponte a câmera e receba este comprovante no seu WhatsApp");
    expect(t).toContain("Pague pelo WhatsApp: aponte a câmera e receba o Pix desta parcela");
    expect(ligadoNaTela("cupom")).toBe(true);
    expect(ligadoNaTela("carne")).toBe(true);
    expect(ids("papel-estado-cupom")[0].props.children).toBe("Está saindo no papel.");
    expect(tem("papel-motivo-cupom")).toBe(false);
    expect(gets()).toHaveLength(1);
    expect(gets()[0][0]).toMatch(/\/companies\/loja-\d+\/whatsapp\/papeis$/);
  });

  it("ligado mas sem sair: a frase do servidor ao lado (resposta desligada / sem número)", async () => {
    servidor.cupom = { ligado: true, sai: false, motivo: "Sai quando a resposta de comprovante estiver ligada." };
    servidor.carne = { ligado: true, sai: false, motivo: "Sai quando a resposta de Pix da parcela estiver ligada." };
    await montar();
    expect(ids("papel-motivo-cupom")[0].props.children).toBe("Sai quando a resposta de comprovante estiver ligada.");
    expect(ids("papel-motivo-carne")[0].props.children).toBe("Sai quando a resposta de Pix da parcela estiver ligada.");
    expect(tem("papel-estado-cupom")).toBe(false);
    expect(ligadoNaTela("cupom")).toBe(true); // o interruptor mostra o que a lojista escolheu
  });

  it("desligado: diz que o papel sai sem QR", async () => {
    servidor.cupom = { ligado: false, sai: false, motivo: null };
    await montar();
    expect(ligadoNaTela("cupom")).toBe(false);
    expect(ids("papel-estado-cupom")[0].props.children).toBe("Desligado: o papel sai como hoje.");
  });

  it("interruptor: role switch, nome, aria-checked e alvo de 44 px", async () => {
    await montar();
    const el = sw("carne");
    expect(el.props.accessibilityRole).toBe("switch");
    expect(el.props.accessibilityLabel).toBe("QR no carnê do crediário");
    expect(el.props["aria-checked"]).toBe(true);
    const estilo = ([] as any[]).concat(el.props.style).flat(3).filter(Boolean).reduce((a: any, s: any) => ({ ...a, ...s }), {});
    expect(estilo.height).toBeGreaterThanOrEqual(44);
  });

  it("sem bastidor: nada de Meta, token, template, webhook", async () => {
    await montar();
    expect(tudo()).not.toMatch(/\b(Meta|token|template|webhook|API)\b/i);
  });
});

describe("liga e desliga", () => {
  it("muda na hora e manda só o papel tocado; o servidor devolve o novo retrato", async () => {
    let solta!: (v: any) => void;
    putResposta = () => new Promise((r) => { solta = r; });
    await montar();
    fireEvent.press(sw("cupom"));
    expect(ligadoNaTela("cupom")).toBe(false); // na hora
    expect(puts()).toHaveLength(1);
    expect(puts()[0][1].body).toEqual({ cupom: false });
    expect(puts()[0][0]).toMatch(/\/companies\/loja-\d+\/whatsapp\/papeis$/);
    await act(async () => { solta({ ...servidor, cupom: { ligado: false, sai: false, motivo: null } }); });
    expect(ligadoNaTela("cupom")).toBe(false);
    expect(ligadoNaTela("carne")).toBe(true);
  });

  it("erro: o papel volta e aparece a frase do servidor", async () => {
    putResposta = () => Promise.reject({ status: 403, data: { error: "Conecte o número da loja.", code: "SEM_NUMERO" } });
    await montar();
    fireEvent.press(sw("carne"));
    expect(ligadoNaTela("carne")).toBe(false);
    await waitFor(() => expect(ligadoNaTela("carne")).toBe(true));
    expect(ids("papel-aviso-carne")[0].props.children).toBe("Conecte o número da loja.");
    expect(ids("papel-aviso-carne")[0].props.accessibilityRole).toBe("alert");
  });

  it("erro de rede: volta, com um texto humano", async () => {
    putResposta = () => Promise.reject(new Error("Network request failed"));
    await montar();
    fireEvent.press(sw("cupom"));
    await waitFor(() => expect(tem("papel-aviso-cupom")).toBe(true));
    expect(ligadoNaTela("cupom")).toBe(true);
    expect(ids("papel-aviso-cupom")[0].props.children).toBe("Não deu para mudar agora. Tente de novo em instantes.");
  });

  it("dois toques seguidos não mandam dois pedidos", async () => {
    putResposta = () => new Promise(() => {});
    await montar();
    fireEvent.press(sw("cupom"));
    fireEvent.press(sw("cupom"));
    expect(puts()).toHaveLength(1);
  });

  it("sem piscar: a releitura com o interruptor em confirmação não desfaz o toque", async () => {
    let solta!: (v: any) => void;
    putResposta = () => new Promise((r) => { solta = r; });
    await montar();
    fireEvent.press(sw("cupom"));
    const id = useWaPapeisStore.getState().companyId as string;
    await act(async () => { await lerPapeis(id, true); }); // o servidor ainda diz "ligado"
    expect(ligadoNaTela("cupom")).toBe(false);
    await act(async () => { solta({ ...servidor, cupom: { ligado: false, sai: false, motivo: null } }); });
    expect(ligadoNaTela("cupom")).toBe(false);
  });

  it("dupla montagem (PageTransition): uma leitura só", async () => {
    const id = "loja-dupla";
    const a = render(<PapeisDaLoja companyId={id} largo lojaNome="Loja Modelo" />);
    const b = render(<PapeisDaLoja companyId={id} largo lojaNome="Loja Modelo" />);
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    expect(gets()).toHaveLength(1);
    a.unmount(); b.unmount();
  });
});

describe("teclado", () => {
  const tecla = (k: string, key: string) => {
    const preventDefault = jest.fn();
    act(() => { sw(k).props.onKeyDown({ key, preventDefault, stopPropagation: jest.fn() }); });
    return preventDefault;
  };
  it("Espaço e Enter ligam e desligam; o evento não rola a página", async () => {
    await montar();
    expect(tecla("cupom", " ")).toHaveBeenCalled();
    expect(ligadoNaTela("cupom")).toBe(false);
    await waitFor(() => expect(puts()).toHaveLength(1));
    await waitFor(() => expect(useWaPapeisStore.getState().ocupadas.cupom).toBeFalsy());
    tecla("cupom", "Enter");
    expect(ligadoNaTela("cupom")).toBe(true);
  });
  it("o motivo de resposta desligada é link para a aba Respostas da Aura; 'Conecte o número' é link para a Conexão (e texto sem destino)", async () => {
    servidor.cupom = { ligado: true, sai: false, motivo: "Sai quando a resposta de comprovante estiver ligada." };
    servidor.carne = { ligado: true, sai: false, motivo: "Conecte o número da loja." };
    const abrir = jest.fn();
    const conexao = jest.fn();
    const t = render(<PapeisDaLoja companyId="loja-link" largo lojaNome="Loja Modelo" onAbrirRespostas={abrir} />);
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    const link = ids("papel-motivo-cupom").find((a: any) => a.props.accessibilityRole === "link")!;
    fireEvent.press(link);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(ids("papel-motivo-carne").some((a: any) => a.props.accessibilityRole === "link")).toBe(false);
    t.unmount();
    render(<PapeisDaLoja companyId="loja-link2" largo lojaNome="Loja Modelo" onAbrirRespostas={abrir} onAbrirConexao={conexao} />);
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    fireEvent.press(ids("papel-motivo-carne").find((a: any) => a.props.accessibilityRole === "link")!);
    expect(conexao).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledTimes(1);
  });
  it("o painel marca o foco visível (data-wa-foco)", async () => {
    await montar();
    expect(ids("papeis-da-loja")[0].props.dataSet).toEqual({ waFoco: "1" });
  });
});

describe("o cartaz", () => {
  it("A4 e A5 chamam a impressão do cartaz com os dados da loja, dentro do toque", async () => {
    await montar();
    expect(btn("cartaz-baixar-a4").props.accessibilityState.disabled).toBe(false);
    fireEvent.press(ids("cartaz-baixar-a4").find((a: any) => typeof a.props.onPress === "function")!);
    expect(mockImprimir).toHaveBeenCalledTimes(1);
    expect(mockImprimir.mock.calls[0][1]).toBe("a4");
    expect(mockImprimir.mock.calls[0][0]).toMatchObject({ loja: "Loja Modelo", telefone: "5511987650000", crediario: true });
    fireEvent.press(ids("cartaz-baixar-a5").find((a: any) => typeof a.props.onPress === "function")!);
    expect(mockImprimir.mock.calls[1][1]).toBe("a5");
  });

  it("pop-up bloqueado: avisa", async () => {
    mockImprimir.mockResolvedValue("blocked");
    await montar();
    await act(async () => { fireEvent.press(ids("cartaz-baixar-a4").find((a: any) => typeof a.props.onPress === "function")!); });
    expect(mockToast.error).toHaveBeenCalledWith("Pop-up bloqueado. Permita pop-ups para baixar o cartaz.");
  });

  it("mostra a miniatura com o título e a frase do quadro", async () => {
    await montar();
    expect(ids("cartaz-miniatura-titulo")[0].props.children).toBe("Fale com a Loja Modelo");
    expect(ids("cartaz-miniatura-frase")[0].props.children).toBe("Novidades, reservas e o seu crediário pelo WhatsApp");
  });

  it("loja sem crediário: a frase é a curta", async () => {
    servidor.cartaz.crediario = false;
    await montar();
    expect(ids("cartaz-miniatura-frase")[0].props.children).toBe("Novidades e reservas pelo WhatsApp");
  });

  it("sem número: os botões ficam desligados e a frase diz o motivo; tocar não imprime", async () => {
    servidor.cartaz = { disponivel: false, telefone: null, url: null, loja: "Loja Modelo" };
    await montar();
    expect(btn("cartaz-baixar-a4").props.accessibilityState.disabled).toBe(true);
    expect(btn("cartaz-baixar-a5").props.accessibilityState.disabled).toBe(true);
    expect(ids("cartaz-sem-numero")[0].props.children).toBe("Conecte o número da loja.");
    fireEvent.press(btn("cartaz-baixar-a4"));
    expect(mockImprimir).not.toHaveBeenCalled();
  });

  it("sem número, com o destino da Conexão: a frase vira link", async () => {
    servidor.cartaz = { disponivel: false, telefone: null, url: null, loja: "Loja Modelo" };
    const conexao = jest.fn();
    render(<PapeisDaLoja companyId="loja-cz" largo lojaNome="Loja Modelo" onAbrirConexao={conexao} />);
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    const link = ids("cartaz-sem-numero").find((a: any) => a.props.accessibilityRole === "link")!;
    fireEvent.press(link);
    expect(conexao).toHaveBeenCalledTimes(1);
  });

  it("sem número, com motivo do servidor: usa a frase dele", async () => {
    servidor.cartaz = { disponivel: false, motivo: "Conecte o número da loja em Conexão." };
    await montar();
    expect(ids("cartaz-sem-numero")[0].props.children).toBe("Conecte o número da loja em Conexão.");
  });
});

describe("estados", () => {
  it("404 ou corpo sem os papéis: a seção não existe", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 404 }));
    await montar();
    expect(useWaPapeisStore.getState().estado).toBe("inexistente");
    expect(secaoDosPapeisAparece("inexistente", null)).toBe(false);
    for (const e of ["nada", "carregando"] as const) expect(secaoDosPapeisAparece(e, null)).toBe(false);
    expect(secaoDosPapeisAparece("ok", null)).toBe(true);
    const erro = (status: number | null) => ({ status, code: null, mensagem: "x" });
    for (const s of [null, 500, 409]) expect(secaoDosPapeisAparece("erro", erro(s))).toBe(true);
    for (const s of [403, 404]) expect(secaoDosPapeisAparece("erro", erro(s))).toBe(false);
    zerarPapeis();
    mockRequest.mockImplementation(() => Promise.resolve({ ok: true }));
    await montar();
    expect(useWaPapeisStore.getState().estado).toBe("inexistente");
  });
  it("409: texto humano, com 'Tentar de novo'", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 409, data: { code: "SCHEMA_PENDENTE", error: "x" } }));
    await montar();
    expect(tudo()).toContain("Não deu para carregar os papéis da loja.");
    expect(tem("papeis-tentar-de-novo")).toBe(true);
  });
  it("403: a frase do servidor, sem tentar de novo", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 403, data: { error: "Conecte o WhatsApp da loja." } }));
    await montar();
    expect(tudo()).toContain("Conecte o WhatsApp da loja.");
    expect(tem("papeis-tentar-de-novo")).toBe(false);
  });
  it("cartazDisponivel só com o cartaz disponível", () => {
    expect(cartazDisponivel(base())).toBe(true);
    expect(cartazDisponivel({ ...base(), cartaz: { disponivel: false } })).toBe(false);
    expect(cartazDisponivel(null)).toBe(false);
  });
  it("celular: uma coluna, uma leitura", async () => {
    await montar(false);
    expect(tem("papeis-da-loja")).toBe(true);
    expect(tem("cartaz-da-vitrine")).toBe(true);
    expect(gets()).toHaveLength(1);
  });
});
