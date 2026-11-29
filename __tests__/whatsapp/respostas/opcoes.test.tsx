// ============================================================
// A aba "Respostas da Aura" (E4): as quatro opções, o cartão do crediário, a conversa de exemplo, o interruptor
// otimista (com volta e a frase do servidor), a opção indisponível, o horário (texto exato e o link), o teclado.
// Toque de verdade (fireEvent.press no testID), não o handler chamado à mão.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a), back: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { RespostasDaAura } from "@/components/screens/hub/respostas/RespostasDaAura";
import { zerarRespostasAura, lerRespostas, useWaRespostasAuraStore } from "@/stores/waRespostasAura";

const HORARIO = "Oi! A Lume Moda abre seg a sex, 9h às 18h; sáb, 9h às 13h; domingo fechado. Fica na Rua Augusta, 1200.";
const base = (): any => ({
  opcoes: {
    parcelas: { ligada: false, disponivel: true, motivo: null },
    pix: { ligada: false, disponivel: true, motivo: null },
    comprovante: { ligada: false, disponivel: true, motivo: null },
    horario: { ligada: false, disponivel: true, motivo: null, detalhe: HORARIO },
  },
});

let servidor: any;
let putResposta: (corpo: any) => Promise<any>;
const puts = () => mockRequest.mock.calls.filter((c: any[]) => c[1]?.method === "PUT");
const gets = () => mockRequest.mock.calls.filter((c: any[]) => !c[1]?.method);

let seq = 0;
async function montar(largo = true, lojaNome?: string) {
  seq += 1;
  const id = "loja-" + seq;
  const t = render(<RespostasDaAura companyId={id} largo={largo} lojaNome={lojaNome} />);
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return t;
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const sw = (k: string) => ids(`resposta-sw-${k}`).find((a: any) => a.props.accessibilityRole === "switch")!;
const ligadoNaTela = (k: string) => !!sw(k).props.accessibilityState.checked;
const tudo = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockRequest.mockReset(); mockPush.mockReset();
  zerarRespostasAura();
  servidor = base();
  putResposta = async (corpo) => {
    for (const k of Object.keys(corpo)) servidor.opcoes[k] = { ...servidor.opcoes[k], ligada: corpo[k] };
    return JSON.parse(JSON.stringify(servidor));
  };
  mockRequest.mockImplementation((_path: string, o: any) => (o?.method === "PUT" ? putResposta(o.body) : Promise.resolve(JSON.parse(JSON.stringify(servidor)))));
});

describe("a conversa de exemplo usa o nome da própria loja", () => {
  it("com o nome da loja no lugar de 'Lume Moda'; sem nome, 'sua loja'", async () => {
    const a = await montar(true, "Atelier Flor");
    expect(tudo()).toContain("No seu crediário da Atelier Flor estão em aberto");
    expect(tudo()).not.toContain("da Lume Moda estão");
    a.unmount();
    await montar(true, "");
    expect(tudo()).toContain("No seu crediário da sua loja estão em aberto");
  });
});

describe("as quatro opções do quadro", () => {
  it("mostra título, exemplo e interruptor de cada uma, tudo desligado, com o cartão do crediário e a conversa de exemplo", async () => {
    await montar();
    const t = tudo();
    expect(t).toContain("O que a Aura responde sozinha");
    for (const x of ["Parcelas em aberto", "Pix da parcela", "Comprovante da compra", "Horário e endereço"]) expect(t).toContain(x);
    expect(t).toContain("\\\"quanto eu devo?\\\", \\\"minha parcela\\\" · manda as parcelas, os valores e as datas");
    expect(t).toContain("\\\"me manda o pix\\\" · manda o Pix da parcela mais antiga, com o botão de copiar");
    expect(t).toContain("\\\"meu comprovante\\\" · manda o cupom da última compra");
    expect(t).toContain("\\\"que horas abre?\\\" · manda o horário e o endereço do cadastro");
    for (const k of ["parcelas", "pix", "comprovante", "horario"]) expect(ligadoNaTela(k)).toBe(false);
    // O cartão, com o texto do contrato.
    expect(tem("respostas-cartao-crediario")).toBe(true);
    expect(t).toContain("Antes de mandar dado do crediário");
    expect(t).toContain("Só responde se o telefone for o do cadastro da cliente. Se não for, a conversa fica marcada para você.");
    // A conversa de exemplo e a frase do mês.
    expect(tem("respostas-exemplo")).toBe(true);
    expect(t).toContain("João Pedro");
    expect(t).toContain("Quer o Pix da parcela 3?");
    expect(t).toContain("Pix da parcela 3 de 5 · R$ 89,90");
    expect(t).toContain("Resposta da Aura");
    expect(t).toContain("A Aura não responde produto: essa fica com você.");
    expect(t).toContain("A conversa fica com a marca \\\"Para responder\\\".");
    expect(t).not.toContain("sobe para o topo");
    expect(ids("respostas-rodape")[0].props.children).toBe("Cada resposta da Aura conta como resposta do mês, igual às suas.");
  });

  it("sem cartão da Aurinha: nem 'em breve', nem o nome", async () => {
    await montar();
    const t = tudo();
    expect(t).not.toMatch(/Aurinha/);
    expect(t).not.toMatch(/em breve/i);
    expect(t).not.toContain("Vou chamar alguém da loja");
  });

  it("tudo ligado: os quatro interruptores aparecem ligados", async () => {
    for (const k of Object.keys(servidor.opcoes)) servidor.opcoes[k].ligada = true;
    await montar();
    for (const k of ["parcelas", "pix", "comprovante", "horario"]) expect(ligadoNaTela(k)).toBe(true);
  });

  it("interruptor: role switch, nome da opção, aria-checked e alvo de 44 px", async () => {
    servidor.opcoes.pix.ligada = true;
    await montar();
    const el = sw("pix");
    expect(el.props.accessibilityRole).toBe("switch");
    expect(el.props.accessibilityLabel).toBe("Pix da parcela");
    expect(el.props["aria-checked"]).toBe(true);
    expect(sw("parcelas").props["aria-checked"]).toBe(false);
    const estilo = ([] as any[]).concat(el.props.style).flat(3).filter(Boolean).reduce((a: any, s: any) => ({ ...a, ...s }), {});
    expect(estilo.height).toBeGreaterThanOrEqual(44);
  });
});

describe("liga e desliga", () => {
  it("muda na hora, antes de o servidor responder, e manda só a opção tocada", async () => {
    let solta!: (v: any) => void;
    putResposta = () => new Promise((r) => { solta = r; });
    await montar();
    fireEvent.press(sw("parcelas"));
    expect(ligadoNaTela("parcelas")).toBe(true); // na hora
    expect(puts()).toHaveLength(1);
    expect(puts()[0][1].body).toEqual({ parcelas: true });
    expect(puts()[0][0]).toMatch(/\/companies\/loja-\d+\/whatsapp\/respostas-aura$/);
    await act(async () => { solta({ opcoes: { ...servidor.opcoes, parcelas: { ligada: true, disponivel: true, motivo: null } } }); });
    expect(ligadoNaTela("parcelas")).toBe(true);
    // Desliga.
    putResposta = async (c) => ({ opcoes: { ...servidor.opcoes, parcelas: { ligada: c.parcelas, disponivel: true, motivo: null } } });
    fireEvent.press(sw("parcelas"));
    expect(ligadoNaTela("parcelas")).toBe(false);
    await waitFor(() => expect(puts()).toHaveLength(2));
    expect(puts()[1][1].body).toEqual({ parcelas: false });
  });

  it("erro: a opção volta e aparece a frase do servidor", async () => {
    putResposta = () => Promise.reject({ status: 422, data: { error: "Cadastre a chave Pix em Canal digital.", code: "PIX_SEM_CHAVE" } });
    await montar();
    fireEvent.press(sw("comprovante"));
    expect(ligadoNaTela("comprovante")).toBe(true);
    await waitFor(() => expect(ligadoNaTela("comprovante")).toBe(false));
    expect(ids("resposta-aviso-comprovante")[0].props.children).toBe("Cadastre a chave Pix em Canal digital.");
    expect(ids("resposta-aviso-comprovante")[0].props.accessibilityRole).toBe("alert");
    // Tocar de novo limpa o aviso.
    putResposta = async (c) => ({ opcoes: { ...servidor.opcoes, comprovante: { ligada: c.comprovante, disponivel: true, motivo: null } } });
    fireEvent.press(sw("comprovante"));
    await waitFor(() => expect(tem("resposta-aviso-comprovante")).toBe(false));
    expect(ligadoNaTela("comprovante")).toBe(true);
  });

  it("erro sem frase do servidor (rede): volta, com um texto humano", async () => {
    putResposta = () => Promise.reject(new Error("Network request failed"));
    await montar();
    fireEvent.press(sw("parcelas"));
    await waitFor(() => expect(tem("resposta-aviso-parcelas")).toBe(true));
    expect(ligadoNaTela("parcelas")).toBe(false);
    expect(ids("resposta-aviso-parcelas")[0].props.children).toBe("Não consegui mudar agora. Tente de novo.");
  });

  it("dois toques seguidos na mesma opção não mandam dois pedidos", async () => {
    putResposta = () => new Promise(() => {});
    await montar();
    fireEvent.press(sw("parcelas"));
    fireEvent.press(sw("parcelas"));
    expect(puts()).toHaveLength(1);
  });

  it("sem piscar: a releitura com o interruptor em confirmação não desfaz o toque", async () => {
    let solta!: (v: any) => void;
    putResposta = () => new Promise((r) => { solta = r; });
    await montar();
    fireEvent.press(sw("pix"));
    const id = useWaRespostasAuraStore.getState().companyId as string;
    await act(async () => { await lerRespostas(id, true); }); // o servidor ainda diz "desligado"
    expect(ligadoNaTela("pix")).toBe(true);
    await act(async () => { solta({ opcoes: { ...servidor.opcoes, pix: { ligada: true, disponivel: true, motivo: null } } }); });
    expect(ligadoNaTela("pix")).toBe(true);
  });
});

describe("opção indisponível", () => {
  it("mostra o motivo, o interruptor fica desligado e tocar não chama o servidor", async () => {
    servidor.opcoes.pix = { ligada: false, disponivel: false, motivo: "Cadastre a chave Pix em Canal digital." };
    await montar();
    const link = ids("resposta-motivo-pix").find((a: any) => typeof a.props.onPress === "function")!;
    expect(tudo()).toContain("Cadastre a chave Pix em ");
    expect(link.props.accessibilityRole).toBe("link");
    fireEvent.press(link);
    expect(mockPush).toHaveBeenCalledWith("/canal");
    const el = sw("pix");
    expect(el.props.accessibilityState.disabled).toBe(true);
    expect(el.props["aria-checked"]).toBe(false);
    fireEvent.press(el);
    expect(ligadoNaTela("pix")).toBe(false);
    expect(puts()).toHaveLength(0);
    // As outras seguem ligáveis.
    expect(sw("parcelas").props.accessibilityState.disabled).toBeFalsy();
  });

  it("indisponível com a opção gravada como ligada aparece desligada (não promete o que não faz)", async () => {
    servidor.opcoes.pix = { ligada: true, disponivel: false, motivo: "Cadastre a chave Pix em Canal digital." };
    await montar();
    expect(ligadoNaTela("pix")).toBe(false);
  });

  it("horário indisponível (sem horário gravado) some da tela, sem link nem texto", async () => {
    servidor.opcoes.horario = { ligada: false, disponivel: false, motivo: "Sem horário no Canal digital." };
    await montar();
    expect(tem("resposta-opcao-horario")).toBe(false);
    expect(tudo()).not.toContain("Horário e endereço");
    expect(tem("resposta-horario-mudar")).toBe(false);
    expect(tem("resposta-opcao-parcelas")).toBe(true);
  });
});

describe("horário", () => {
  it("mostra o texto exato que a cliente vai ler e o link 'Mudar no Canal digital'", async () => {
    await montar();
    expect(ids("resposta-horario-texto")[0].props.children).toBe(HORARIO);
    expect(tudo()).toContain("Mudar no Canal digital");
    fireEvent.press(ids("resposta-horario-mudar").find((a: any) => typeof a.props.onPress === "function")!);
    expect(mockPush).toHaveBeenCalledWith("/canal");
  });

  it("sem o texto (detalhe ausente), só o link", async () => {
    servidor.opcoes.horario = { ligada: false, disponivel: true };
    await montar();
    expect(tem("resposta-horario-texto")).toBe(false);
    expect(tem("resposta-horario-mudar")).toBe(true);
  });
});

describe("teclado (computador)", () => {
  const tecla = (k: string, key: string) => {
    const el = sw(k);
    const preventDefault = jest.fn();
    act(() => { el.props.onKeyDown({ key, preventDefault, stopPropagation: jest.fn() }); });
    return preventDefault;
  };
  it("Espaço liga e desliga; o evento não rola a página", async () => {
    await montar();
    const pd = tecla("parcelas", " ");
    expect(pd).toHaveBeenCalled();
    expect(ligadoNaTela("parcelas")).toBe(true);
    await waitFor(() => expect(puts()).toHaveLength(1));
    await waitFor(() => expect(useWaRespostasAuraStore.getState().ocupadas.parcelas).toBeFalsy());
    tecla("parcelas", " ");
    expect(ligadoNaTela("parcelas")).toBe(false);
  });
  it("Enter também liga", async () => {
    await montar();
    tecla("comprovante", "Enter");
    expect(ligadoNaTela("comprovante")).toBe(true);
    await waitFor(() => expect(puts()).toHaveLength(1));
  });
  it("indisponível: Espaço não faz nada", async () => {
    servidor.opcoes.pix = { ligada: false, disponivel: false, motivo: "Cadastre a chave Pix em Canal digital." };
    await montar();
    tecla("pix", " ");
    expect(puts()).toHaveLength(0);
  });
  it("o painel marca o foco visível (data-wa-foco) para o contorno de 2 px", async () => {
    await montar();
    const raiz = ids("respostas-aura")[0];
    expect(raiz.props.dataSet).toEqual({ waFoco: "1" });
  });
});

describe("estados da aba", () => {
  it("409: texto humano, com 'Tentar de novo'", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 409, data: { code: "SCHEMA_PENDENTE", error: "x" } }));
    await montar();
    expect(tem("respostas-erro")).toBe(true);
    expect(tudo()).toContain("As respostas da Aura estão sendo preparadas. Tente de novo daqui a pouco.");
    expect(tem("respostas-tentar-de-novo")).toBe(true);
  });
  it("403: a frase do servidor, sem tentar de novo", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 403, data: { error: "Conecte o WhatsApp da loja para ligar as respostas." } }));
    await montar();
    expect(tudo()).toContain("Conecte o WhatsApp da loja para ligar as respostas.");
    expect(tem("respostas-tentar-de-novo")).toBe(false);
  });
  it("rede: texto humano de reserva", async () => {
    mockRequest.mockImplementation(() => Promise.reject(new Error("Network request failed")));
    await montar();
    expect(tudo()).toContain("Não consegui carregar as respostas da Aura agora.");
  });
  it("celular: as duas colunas viram uma, com uma leitura só", async () => {
    await montar(false);
    expect(tem("respostas-aura")).toBe(true);
    expect(tem("respostas-exemplo")).toBe(true);
    expect(gets()).toHaveLength(1);
  });
});
