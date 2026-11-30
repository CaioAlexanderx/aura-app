// ============================================================
// Hub do WhatsApp (E1b): o contador das 1.000 respostas pela Aura e o freio em 980.
//
// Segura, com o servidor de mentira só na camada de rede (o hubApi e o store são os de verdade):
//   1. as peças puras (números, barra, textos) e o store (normalizar, 409, 200 com `respostas`);
//   2. a conversa no celular mostra "312 de 1.000" no cabeçalho, no lugar dos avisos;
//   3. no limite o campo vira "Responder pelo celular": abre o wa.me da cliente com o texto digitado,
//      e produto, Pix etc. somem;
//   4. o 409 LIMITE_RESPOSTAS troca o campo na hora, sem perder o texto;
//   5. o `respostas` do 200 de um envio atualiza o contador;
//   6. fora da tela nova (nada ativado) a conversa é a de sempre, sem contador e sem freio.
// Toque de verdade (fireEvent.press no elemento achado pelo testID), não o handler chamado à mão.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Linking } from "react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

let mockWide = false;
jest.mock("@/constants/helpers", () => {
  const m: any = { ...jest.requireActual("@/constants/helpers") };
  Object.defineProperty(m, "IS_WIDE", { get: () => mockWide, enumerable: true });
  return m;
});

const mockAuth: any = { company: { id: "loja-1", member_role: "owner" }, isStaff: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));

const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { HubView } from "@/components/screens/hub/HubView";
import {
  comRespostas, normalizarRespostas, nomeDoMes, useWaRespostasStore, CODE_LIMITE_RESPOSTAS,
} from "@/stores/waRespostas";
import {
  milhar, textoDoContador, fracaoDoContador, textoPertoDoLimite, chaveDaFaixa,
} from "@/components/screens/hub/ContadorRespostas";
import { linkDoCelular, digitosDoTelefone } from "@/components/screens/hub/ChamarPeloCelular";

const LOJA = "loja-1";
const resp = (usadas: number, extra: any = {}) => ({
  conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas, limite: 1000, freio: 980,
  restantes: Math.max(0, 980 - usadas), nivel: usadas >= 980 ? "limite" : usadas >= 900 ? "perto" : "normal", volta_em: "2026-12-01", ...extra,
});

describe("peças puras", () => {
  it("milhar e o texto do contador", () => {
    expect(milhar(312)).toBe("312");
    expect(milhar(1000)).toBe("1.000");
    expect(textoDoContador(normalizarRespostas(resp(312))!)).toBe("312 de 1.000");
    expect(textoDoContador(normalizarRespostas(resp(980))!)).toBe("limite do mês");
  });
  it("a barra enche no freio (980), não nas 1.000", () => {
    expect(fracaoDoContador(normalizarRespostas(resp(490))!)).toBeCloseTo(0.5, 2);
    expect(fracaoDoContador(normalizarRespostas(resp(980))!)).toBe(1);
    expect(fracaoDoContador(normalizarRespostas(resp(1200))!)).toBe(1);
  });
  it("a faixa de 900 a 979 diz quantas faltam e o mês", () => {
    expect(textoPertoDoLimite(normalizarRespostas(resp(892))!)).toBe("Faltam 88 respostas pela Aura em novembro. Depois delas, responda pelo WhatsApp do celular até o dia 1º.");
    expect(textoPertoDoLimite(normalizarRespostas(resp(979))!)).toBe("Falta 1 resposta pela Aura em novembro. Depois delas, responda pelo WhatsApp do celular até o dia 1º.");
  });
  it("a chave da faixa é por loja e mês", () => {
    expect(chaveDaFaixa("loja-1", normalizarRespostas(resp(912))!)).toBe("respostas:loja-1:2026-11-01");
  });
  it("normalizar aceita só o contrato e deriva o que falta", () => {
    expect(normalizarRespostas(null)).toBeNull();
    expect(normalizarRespostas({ nivel: "xis", usadas: 3 })).toBeNull();
    expect(normalizarRespostas({ nivel: "normal" })).toBeNull();
    const r = normalizarRespostas({ nivel: "normal", usadas: 10, mes: "2026-03-01" })!;
    expect(r.mes_nome).toBe("março");
    expect(r.limite).toBe(1000);
    expect(r.freio).toBe(980);
    expect(r.restantes).toBe(970);
    expect(nomeDoMes("2026-11-01")).toBe("novembro");
  });
  it("o wa.me leva só dígitos, o 55 e o texto digitado", () => {
    expect(digitosDoTelefone("(11) 98877-7766")).toBe("5511988777766");
    expect(digitosDoTelefone("5511988887777")).toBe("5511988887777");
    expect(linkDoCelular("5511988887777", "Oi, Ana! Tudo bem?")).toBe("https://wa.me/5511988887777?text=Oi%2C%20Ana!%20Tudo%20bem%3F");
    expect(linkDoCelular("5511988887777", "  ")).toBe("https://wa.me/5511988887777");
    expect(linkDoCelular("", "oi")).toBeNull();
  });
});

describe("store e as chamadas de envio", () => {
  const st = () => useWaRespostasStore.getState();
  beforeEach(() => { while (st().usos > 0) st().desativar(); });

  it("fora da tela nova (nada ativado) o store ignora tudo", async () => {
    await comRespostas(LOJA, Promise.resolve({ ok: true, respostas: resp(312) }));
    expect(st().dados).toBeNull();
    await expect(comRespostas(LOJA, Promise.reject({ data: { code: CODE_LIMITE_RESPOSTAS } }))).rejects.toBeTruthy();
    expect(st().dados).toBeNull();
  });
  it("o 200 com `respostas` atualiza o contador; sem ele, nada muda", async () => {
    st().ativar(LOJA);
    await comRespostas(LOJA, Promise.resolve({ ok: true, respostas: resp(312) }));
    expect(st().dados?.usadas).toBe(312);
    await comRespostas(LOJA, Promise.resolve({ ok: true }));
    expect(st().dados?.usadas).toBe(312);
  });
  it("o 409 LIMITE_RESPOSTAS vira o estado de limite, com ou sem o retrato no corpo", async () => {
    st().ativar(LOJA);
    st().definir(LOJA, normalizarRespostas(resp(975)));
    await expect(comRespostas(LOJA, Promise.reject({ status: 409, data: { code: CODE_LIMITE_RESPOSTAS, error: "x" } }))).rejects.toBeTruthy();
    expect(st().dados?.nivel).toBe("limite");
    expect(st().dados?.mes_nome).toBe("novembro");
    st().definir(LOJA, normalizarRespostas(resp(10)));
    await expect(comRespostas(LOJA, Promise.reject({ status: 409, data: { code: CODE_LIMITE_RESPOSTAS, respostas: resp(980) } }))).rejects.toBeTruthy();
    expect(st().dados?.usadas).toBe(980);
  });
  it("outro erro não mexe no contador", async () => {
    st().ativar(LOJA);
    st().definir(LOJA, normalizarRespostas(resp(10)));
    await expect(comRespostas(LOJA, Promise.reject({ status: 500, data: { code: "OUTRO" } }))).rejects.toBeTruthy();
    expect(st().dados?.nivel).toBe("normal");
  });
  it("duas montagens da tela: a segunda ativa antes ou depois da primeira soltar, e a loja continua ativa", () => {
    st().ativar(LOJA); st().ativar(LOJA);
    st().definir(LOJA, normalizarRespostas(resp(5)));
    st().desativar();
    expect(st().dados?.usadas).toBe(5);
    st().desativar();
    expect(st().dados).toBeNull();
  });
});

// ── A conversa de verdade ──────────────────────────────────
const horasAtras = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
const CONV = (lastInbound: string) => ({
  id: "conv-1", channel: "whatsapp", external_id: "5511988887777", customer_id: null, customer_name: "Ana Paula",
  status: "humano", category: null, handoff_reason: null, last_inbound_at: lastInbound,
  last_message_at: lastInbound, last_message_preview: "Quero sim", pending_approvals: 0,
});
const MSGS = [{ id: "m1", direction: "inbound", content: "Quero sim", author: "cliente", source_type: null, created_at: "2026-11-26T12:00:00Z" }];

let qc: QueryClient;
let abrirUrl: jest.SpyInstance;
let replyImpl: () => Promise<any>;

function servidor(lastInbound: string) {
  mockRequest.mockImplementation((path: string) => {
    if (path.endsWith("/hub/settings")) return Promise.resolve({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
    if (/\/hub\/conversations$/.test(path)) return Promise.resolve({ conversations: [CONV(lastInbound)], counts: [] });
    if (path.endsWith("/messages")) return Promise.resolve({ conversation: CONV(lastInbound), messages: MSGS, pending_approvals: [] });
    if (path.endsWith("/hub/etiquetas")) return Promise.resolve({ labels: [] });
    if (path.endsWith("/cliente")) return Promise.resolve({ cliente: null, sugestao: null });
    if (path.endsWith("/reply")) return replyImpl();
    if (path.endsWith("/whatsapp/saldo")) return Promise.resolve({ ativo: true, saldos: { avisos: { restante: 72, total: 100 } } });
    if (path.includes("/hub/catalogo")) return Promise.resolve({ products: [] });
    if (path.endsWith("/orcamentos")) return Promise.resolve({ quotes: [] });
    return Promise.resolve({});
  });
}

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const esperar = (id: string) => waitFor(() => expect(tem(id)).toBe(true), { timeout: 3000 });
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const digitar = (id: string, texto: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onChangeText === "function");
  if (!el) throw new Error("sem campo com testID " + id);
  fireEvent.changeText(el, texto);
};
const rotulo = (id: string) => String(ids(id)[0]?.props.accessibilityLabel ?? "");
const textoDaTela = () => JSON.stringify(screen.toJSON());

async function abrirConversa() {
  render(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>);
  await esperar("hub-conv-conv-1");
  tocar("hub-conv-conv-1");
  await esperar("hub-thread-regiao");
}

beforeEach(() => {
  mockRequest.mockReset();
  mockWide = false;
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  abrirUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
  replyImpl = () => Promise.resolve({ ok: true, outbox_id: "o1", status: "queued", respostas: resp(313) });
});
afterEach(() => { qc.clear(); abrirUrl.mockRestore(); });

describe("a conversa no celular (tela nova)", () => {
  it("o cabeçalho mostra '312 de 1.000' no lugar dos avisos", async () => {
    servidor(horasAtras(2));
    useWaRespostasStore.getState().ativar(LOJA);
    useWaRespostasStore.getState().definir(LOJA, normalizarRespostas(resp(312)));
    await abrirConversa();
    await esperar("hub-contador-compacto");
    expect(rotulo("hub-contador-compacto")).toContain("312 de 1.000 respostas em novembro");
    expect(tem("hub-thread-avisos-bloco")).toBe(false);
    expect(mockRequest.mock.calls.some((c2: any[]) => String(c2[0]).endsWith("/whatsapp/saldo"))).toBe(false);
  });

  it("no limite o campo vira 'Responder pelo celular' e produto, Pix etc. somem", async () => {
    servidor(horasAtras(2));
    useWaRespostasStore.getState().ativar(LOJA);
    useWaRespostasStore.getState().definir(LOJA, normalizarRespostas(resp(980)));
    render(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>);
    await esperar("hub-conv-conv-1");
    tocar("hub-conv-conv-1");
    await esperar("hub-responder-pelo-celular");
    expect(tem("hub-campo-mensagem")).toBe(false);
    expect(textoDaTela()).toContain("Você chegou ao limite de respostas pela Aura em novembro.");
    expect(textoDaTela()).toContain("Volta no dia 1º.");
    expect(rotulo("hub-contador-compacto")).toContain("limite do mês");
    expect(textoDaTela()).toContain("limite do mês");
    expect(textoDaTela()).not.toContain("980 de 1.000");
    expect(tem("hub-envio-produto")).toBe(false);
    expect(tem("hub-envio-pix")).toBe(false);
    expect(tem("hub-envio-barra")).toBe(false);
    tocar("hub-responder-pelo-celular");
    expect(abrirUrl).toHaveBeenCalledWith("https://wa.me/5511988887777");
  });

  it("o 409 troca o campo na hora e o texto digitado vai no wa.me", async () => {
    servidor(horasAtras(2));
    replyImpl = () => Promise.reject(Object.assign(new Error("Você chegou ao limite de respostas pela Aura em novembro."), { status: 409, data: { code: CODE_LIMITE_RESPOSTAS, error: "Você chegou ao limite de respostas pela Aura em novembro.", respostas: resp(980) } }));
    useWaRespostasStore.getState().ativar(LOJA);
    useWaRespostasStore.getState().definir(LOJA, normalizarRespostas(resp(975)));
    await abrirConversa();
    await esperar("hub-campo-mensagem");
    digitar("hub-campo-mensagem", "Oi Ana, a saia chegou");
    fireEvent.press(await screen.findByText("Enviar"));
    await esperar("hub-responder-pelo-celular");
    expect(tem("hub-campo-mensagem")).toBe(false);
    expect(tem("hub-limite-texto-junto")).toBe(true);
    tocar("hub-responder-pelo-celular");
    expect(abrirUrl).toHaveBeenCalledWith("https://wa.me/5511988887777?text=Oi%20Ana%2C%20a%20saia%20chegou");
    expect(useWaRespostasStore.getState().dados?.nivel).toBe("limite");
  });

  it("o `respostas` do 200 de um envio atualiza o contador", async () => {
    servidor(horasAtras(2));
    useWaRespostasStore.getState().ativar(LOJA);
    useWaRespostasStore.getState().definir(LOJA, normalizarRespostas(resp(312)));
    await abrirConversa();
    await esperar("hub-campo-mensagem");
    digitar("hub-campo-mensagem", "Oi");
    fireEvent.press(await screen.findByText("Enviar"));
    await waitFor(() => expect(useWaRespostasStore.getState().dados?.usadas).toBe(313));
    await waitFor(() => expect(rotulo("hub-contador-compacto")).toContain("313 de 1.000"));
  });

  it("conversa fechada na tela nova: falar primeiro é pelo celular (sem convite pago)", async () => {
    const ua = jest.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone)");
    servidor(horasAtras(30));
    useWaRespostasStore.getState().ativar(LOJA);
    useWaRespostasStore.getState().definir(LOJA, normalizarRespostas(resp(312)));
    render(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>);
    await esperar("hub-conv-conv-1");
    tocar("hub-conv-conv-1");
    await esperar("hub-abrir-no-celular");
    expect(tem("hub-fechada-mandar")).toBe(false);
    tocar("hub-fechada-so-abrir");
    expect(abrirUrl).toHaveBeenCalledWith("https://wa.me/5511988887777");
    ua.mockRestore();
  });
});

describe("fora da tela nova", () => {
  it("sem a tela montada a conversa é a de sempre: avisos no celular, campo normal, sem freio", async () => {
    servidor(horasAtras(2));
    // nada ativado: um 409 que apareça não trava nada
    useWaRespostasStore.getState().limiteAtingido(LOJA, null);
    await abrirConversa();
    expect(tem("hub-contador-compacto")).toBe(false);
    expect(tem("hub-responder-pelo-celular")).toBe(false);
    await esperar("hub-campo-mensagem");
  });
});
