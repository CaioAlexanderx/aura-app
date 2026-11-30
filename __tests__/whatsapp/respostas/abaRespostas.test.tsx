// ============================================================
// A aba "Respostas da Aura" na tela do WhatsApp (E4): aparece entre Fila do dia e Configurações, some no 404 e
// no corpo sem `opcoes`, mostra texto humano no 403/409/rede, não lê nada no consolidado nem fora da tela nova
// (loja real, com a trava WHATSAPP_OFICIAL_LIBERADO=false), sobrevive ao remonte (PageTransition) sem ler duas
// vezes; no celular os rótulos são curtos, a engrenagem e o Guias ficam fixos e a fila rola com a aba ativa à vista.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Redirect: ({ href }: any) => { const R = require("react"); return R.createElement("Redirect", { testID: "redirect", href }); },
}));
jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set<string>(["hub_social"]) }));
jest.mock("@/components/screens/hub/HubView", () => ({ HubView: () => { const R = require("react"); return R.createElement("div", { "data-testid": "hubview" }); } }));
jest.mock("@/hooks/useWhatsApp", () => ({
  useWhatsApp: () => ({
    conversations: [], messages: [], automations: [], campaigns: [], unreadCount: 0, openCount: 0, activeAutomations: 0, totalSent: 0,
    isConnected: false, isDemo: false, isLoading: false, toggleAutomation: jest.fn(), sendMessage: jest.fn(),
  }),
}));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: () => Promise.resolve({ trade_name: "Lume Moda" }) } }));

const mockStatus: any = { connected: true, phone_display: "5511987650000", queue: {}, schema_pending: false, usage: { month_sent: 0 }, coexistence: true };
jest.mock("@/hooks/useWaVarejo", () => ({
  useWaVarejo: () => ({
    status: mockStatus, statusLoading: false, templates: [], templatesLoading: false, templatesNotConnected: false, templatesError: null,
    outbox: [], outboxLoading: false, outboxNotConnected: false, outboxError: null,
    reloadStatus: jest.fn(), reloadTemplates: jest.fn(), reloadOutbox: jest.fn(), reloadAll: jest.fn(),
  }),
}));

let mockEstado: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    (selector?: any) => (typeof selector === "function" ? selector(mockEstado) : mockEstado),
    { getState: () => ({ token: "t", refreshMe: () => Promise.resolve() }) },
  ),
}));

const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

// A trava do WhatsApp oficial, simulada FECHADA (desde a virada a constante é true): estes testes cobrem o mecanismo
// (equipe Aura e sandbox à frente da loja comum). A loja comum com a trava aberta está em varejo/viradaLojaComum.test.tsx.
jest.mock("@/utils/whatsappOficialLiberado", () => require("../../helpers/travaSimulada").moduloComTrava(jest.requireActual("@/utils/whatsappOficialLiberado")));
import { setTrava } from "../../helpers/travaSimulada";
import WhatsAppScreen from "@/app/(tabs)/whatsapp";
import { CabecalhoWa } from "@/components/whatsapp/CabecalhoWa";
import { useWaGuias } from "@/stores/waGuias";
import { useWaRespostasStore } from "@/stores/waRespostas";
import { zerarFila } from "@/stores/waFila";
import { zerarRespostasAura } from "@/stores/waRespostasAura";

const FILA = {
  dia: "2026-11-30", montada: true, proxima_em: "2026-12-01T08:00:00-03:00", conectado: true,
  itens: [
    { id: "i1", tipo: "parcela", estado: "pronta", nome: "Marta Lins", iniciais: "ML", customer_id: "c1", telefone: "5511988887777", detalhe: "Parcela 2 de 4 · R$ 120,00", selo: "vence hoje", texto: "Oi, Marta.", texto_pronto: true, tocada_em: null, enviada_em: null, enviada_por: null, resposta: null, resolvida_em: null },
  ],
  totais: { tudo: 1, parcela: 1, aniversario: 0, faz_tempo: 0, avulso: 0, prontas: 1, feitas: 0 },
  excedente: { parcela: 0, aniversario: 0, faz_tempo: 0 }, config: { aniversario_quando: "dia", presente: null, tem_pix: true },
};
const RESP = { conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas: 312, limite: 1000, freio: 980, restantes: 668, nivel: "normal", volta_em: "2026-12-01" };
const OPCOES = {
  opcoes: {
    parcelas: { ligada: false, disponivel: true, motivo: null }, pix: { ligada: false, disponivel: true, motivo: null },
    comprovante: { ligada: false, disponivel: true, motivo: null }, horario: { ligada: false, disponivel: true, motivo: null, detalhe: "Oi! A Lume Moda abre seg a sex, 9h às 18h." },
  },
};

let seq = 0;
function sessao(extra: any = {}) {
  seq += 1;
  mockEstado = {
    user: { id: "u-" + seq, is_staff: true }, company: { id: "loja-" + seq, name: "Lume Moda", trade_name: "Lume Moda" },
    token: "t", isDemo: false, consolidatedView: false, ...extra,
  };
}
let respostasAura: () => Promise<any>;
function servidor() {
  mockRequest.mockImplementation((path: string) => {
    if (path.endsWith("/whatsapp/respostas-aura")) return respostasAura();
    if (path.endsWith("/whatsapp/respostas")) return Promise.resolve(RESP);
    if (path.endsWith("/whatsapp/fila")) return Promise.resolve(FILA);
    return Promise.resolve({});
  });
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const tudo = () => JSON.stringify(screen.toJSON());
const montar = async () => { const t = render(<WhatsAppScreen />); await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); return t; };
const leituras = () => mockRequest.mock.calls.filter((c: any[]) => String(c[0]).endsWith("/whatsapp/respostas-aura")).length;

beforeEach(() => {
  setTrava(false);
  mockRequest.mockReset();
  try { sessionStorage.clear(); } catch { /* ok */ }
  zerarFila(); zerarRespostasAura();
  respostasAura = () => Promise.resolve(OPCOES);
  useWaGuias.setState({ vistos: {}, userId: null, aberto: null } as any);
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

describe("a aba Respostas da Aura", () => {
  it("aparece entre Fila do dia e Configurações, com o nome inteiro no computador", async () => {
    sessao(); servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-respostas")).toBe(true));
    const t = tudo();
    expect(t).toContain('"children":["Fila do dia"]');
    expect(t).toContain('"children":["Respostas da Aura"]');
    expect(t).not.toContain('"children":["Respostas"]');
    expect(t.indexOf('"children":["Fila do dia"]')).toBeLessThan(t.indexOf('"children":["Respostas da Aura"]'));
    expect(t.indexOf('"children":["Respostas da Aura"]')).toBeLessThan(t.indexOf('"children":["Configurações"]'));
  });

  it("tocar na aba abre as opções, com o título e a frase do quadro", async () => {
    sessao(); servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-respostas")).toBe(true));
    tocar("wa-varejo-aba-respostas");
    await waitFor(() => expect(tem("respostas-aura")).toBe(true));
    const t = tudo();
    expect(t).toContain("A cliente pergunta, a Aura responde");
    expect(t).toContain("Quando a cliente escreve, a Aura responde na hora o que está no sistema: parcelas, Pix, comprovante e horário. O resto fica para você. Tudo dentro da conversa que ela abriu.");
    expect(t).toContain("respostas na conversa");
    expect(tem("wa-varejo-bloco-conexao")).toBe(false);
    expect(tem("fila-do-dia")).toBe(false);
  });

  it("404 (servidor sem as respostas): a aba não aparece", async () => {
    sessao();
    respostasAura = () => Promise.reject({ status: 404 });
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBe(1));
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
    expect(tem("wa-varejo-aba-conversas")).toBe(true);
    expect(tem("wa-varejo-aba-fila")).toBe(true);
  });

  it("corpo sem `opcoes` (servidor antigo devolvendo {}): a aba não aparece", async () => {
    sessao();
    respostasAura = () => Promise.resolve({});
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBe(1));
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
  });

  it("a escolha guardada de 'Respostas' cai nas Conversas quando o servidor não tem a aba", async () => {
    sessao();
    try { sessionStorage.setItem("aura:wa-escolhas:v1", JSON.stringify({ "wa-aba": "respostas" })); } catch { /* ok */ }
    respostasAura = () => Promise.reject({ status: 404 });
    servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-conversas")).toBe(true));
    expect(tem("respostas-aura")).toBe(false);
  });

  // E10: a aba só existe com a trava do servidor ligada (leitura com sucesso). Erro de qualquer tipo = escondida, sem mensagem.
  it("409 (trava desligada ou servidor preparando): a aba não aparece e nada de erro na tela", async () => {
    sessao();
    respostasAura = () => Promise.reject({ status: 409, data: { code: "SCHEMA_PENDENTE", error: "x" } });
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
    expect(tem("respostas-erro")).toBe(false);
    expect(tudo()).not.toContain("Respostas da Aura");
  });

  it("rede: a aba não aparece (sem cartão que pisca e some)", async () => {
    sessao();
    respostasAura = () => Promise.reject(new Error("Network request failed"));
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
    expect(tudo()).not.toContain("Não consegui carregar as respostas da Aura");
  });

  it("404 da trava (RESPOSTAS_AURA_INDISPONIVEIS): a aba não aparece, sem erro e sem toast", async () => {
    sessao();
    respostasAura = () => Promise.reject({ status: 404, data: { code: "RESPOSTAS_AURA_INDISPONIVEIS" } });
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
    expect(tem("respostas-erro")).toBe(false);
    expect(tudo()).not.toContain("Respostas da Aura");
  });

  it("E11: a faixa de fase de testes aparece na tela nova (lista de conversas) e no consolidado", async () => {
    sessao();
    servidor();
    await montar();
    expect(tem("wa-faixa-em-testes")).toBe(true);
  });

  it("consolidado: 'Escolha uma loja' e nenhuma chamada das respostas", async () => {
    sessao({ consolidatedView: true, company: null });
    servidor();
    await montar();
    expect(tem("wa-varejo-escolha-loja")).toBe(true);
    expect(tudo()).toContain("Escolha uma loja para ver o WhatsApp dela.");
    expect(leituras()).toBe(0);
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
  });

  it("loja real (trava WHATSAPP_OFICIAL_LIBERADO fechada): nada das respostas, nenhuma chamada", async () => {
    sessao({ user: { id: "u-real", is_staff: false } });
    servidor();
    await montar();
    expect(leituras()).toBe(0);
    expect(tem("wa-varejo-aba-respostas")).toBe(false);
    expect(tudo()).not.toContain("Respostas da Aura");
  });

  it("a aba escolhida sobrevive ao remonte (PageTransition, troca de tema) e as respostas não são lidas duas vezes", async () => {
    sessao(); servidor();
    const a = await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-respostas")).toBe(true));
    tocar("wa-varejo-aba-respostas");
    await waitFor(() => expect(tem("respostas-aura")).toBe(true));
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("respostas-aura")).toBe(true));
    expect(leituras()).toBe(1);
  });

  it("Configurações segue funcionando (a conexão não some com a aba nova)", async () => {
    sessao(); servidor();
    await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    expect(tem("respostas-aura")).toBe(false);
  });
});

describe("abas no celular", () => {
  const abas = [
    { key: "conversas", label: "Conversas", curto: "Conversas", testID: "wa-varejo-aba-conversas" },
    { key: "fila", label: "Fila do dia", curto: "Fila", testID: "wa-varejo-aba-fila", contagem: 9 },
    { key: "respostas", label: "Respostas da Aura", curto: "Respostas", testID: "wa-varejo-aba-respostas" },
    { key: "config", label: "Configurações", testID: "wa-varejo-aba-config" },
  ];
  const mont = (ativa = "respostas") => render(
    <CabecalhoWa largo={false} lojaNome="Lume Moda" tabs={abas} ativa={ativa} titulo="x" onSelect={() => {}} onVoltar={() => {}} onGuias={() => {}} />,
  );
  const rotuloDe = (id: string) => ids(id).map((e: any) => e.props.accessibilityLabel ?? e.props["aria-label"]).find(Boolean);

  it("rótulos curtos no celular, com o nome inteiro para o leitor de tela", () => {
    mont();
    const t = tudo();
    expect(t).toContain('"children":["Conversas"]');
    expect(t).toContain('"children":["Fila"]');
    expect(t).toContain('"children":["Respostas"]');
    expect(t).not.toContain('"children":["Fila do dia"]');
    expect(t).not.toContain('"children":["Respostas da Aura"]');
    expect(rotuloDe("wa-varejo-aba-fila")).toBe("Fila do dia");
    expect(rotuloDe("wa-varejo-aba-respostas")).toBe("Respostas da Aura");
    expect(rotuloDe("wa-varejo-aba-config")).toBe("Configurações");
    expect(rotuloDe("wa-varejo-guias")).toBe("Guias");
  });

  it("engrenagem e Guias ficam fora da rolagem; as três abas rolam", () => {
    mont();
    const rolagem = ids("wa-varejo-abas-rolagem")[0];
    expect(rolagem).toBeTruthy();
    const dentro = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id }).some((e: any) => {
      let p = e.parent; while (p) { if (p === rolagem) return true; p = p.parent; } return false;
    });
    expect(dentro("wa-varejo-aba-respostas")).toBe(true);
    expect(dentro("wa-varejo-aba-fila")).toBe(true);
    expect(dentro("wa-varejo-aba-conversas")).toBe(true);
    expect(dentro("wa-varejo-aba-config")).toBe(false);
    expect(dentro("wa-varejo-guias")).toBe(false);
  });

  it("não cabendo, esmaece só a borda que tem mais abas e traz a ativa inteira para o centro", () => {
    const rolou = jest.fn();
    (Element.prototype as any).scrollTo = rolou;
    mont("respostas");
    const rolagem = ids("wa-varejo-abas-rolagem").find((e: any) => typeof e.props.onLayout === "function")!;
    const mascara = () => {
      const el = ids("wa-varejo-abas-rolagem").find((e: any) => typeof e.props.onLayout === "function")!;
      const est = ([] as any[]).concat(el.props.style).flat(3).filter(Boolean).reduce((a: any, s: any) => ({ ...a, ...s }), {});
      return est.maskImage || est.WebkitMaskImage || null;
    };
    expect(mascara()).toBeNull(); // antes de medir
    // 375 px: sobram 229 px para as três abas (285 px): não cabe.
    act(() => { rolagem.props.onLayout({ nativeEvent: { layout: { width: 229, height: 44 } } }); rolagem.props.onContentSizeChange(285, 44); });
    expect(mascara()).toBe("linear-gradient(90deg,#000 calc(100% - 28px),transparent 100%)"); // no começo: esmaece só a direita
    act(() => { rolagem.props.onScroll({ nativeEvent: { contentOffset: { x: 56 } } }); });
    expect(mascara()).toBe("linear-gradient(90deg,transparent 0,#000 28px)"); // no fim: só a esquerda
    act(() => { rolagem.props.onScroll({ nativeEvent: { contentOffset: { x: 20 } } }); });
    expect(mascara()).toBe("linear-gradient(90deg,transparent 0,#000 28px,#000 calc(100% - 28px),transparent 100%)");
  });

  it("a aba ativa no meio, centralizada: esmaece nas DUAS bordas (sem corte seco)", () => {
    (Element.prototype as any).scrollTo = jest.fn();
    mont("fila");
    const rolagem = () => ids("wa-varejo-abas-rolagem").find((e: any) => typeof e.props.onLayout === "function")!;
    act(() => { rolagem().props.onLayout({ nativeEvent: { layout: { width: 229, height: 44 } } }); rolagem().props.onContentSizeChange(285, 44); });
    let p: any = ids("wa-varejo-aba-fila")[0];
    while (p && typeof p.props.onLayout !== "function") p = p.parent;
    act(() => { p.props.onLayout({ nativeEvent: { layout: { x: 100, y: 0, width: 80, height: 44 } } }); });
    const est = ([] as any[]).concat(rolagem().props.style).flat(3).filter(Boolean).reduce((a: any, s: any) => ({ ...a, ...s }), {});
    expect(est.maskImage).toBe("linear-gradient(90deg,transparent 0,#000 28px,#000 calc(100% - 28px),transparent 100%)");
  });

  it("cabendo (só Conversas e Fila), nada esmaece", () => {
    mont("fila");
    const rolagem = ids("wa-varejo-abas-rolagem").find((e: any) => typeof e.props.onLayout === "function")!;
    act(() => { rolagem.props.onLayout({ nativeEvent: { layout: { width: 229, height: 44 } } }); rolagem.props.onContentSizeChange(180, 44); });
    const novo = ids("wa-varejo-abas-rolagem").find((e: any) => typeof e.props.onLayout === "function")!;
    const est = ([] as any[]).concat(novo.props.style).flat(3).filter(Boolean).reduce((a: any, s: any) => ({ ...a, ...s }), {});
    expect(est.maskImage || est.WebkitMaskImage || null).toBeNull();
  });
});
