// ============================================================
// A tela da fila do dia (E2b): filtros, ordem, a vez que avança, o toque (janela, texto pronto ou não,
// pop-up bloqueado), "Já enviei", os estados (antes das 8h, vazia, tudo feito, erro, sem número) e a
// dupla montagem (PageTransition). Toque de verdade (fireEvent.press no testID), API de mentira.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: ({ value }: any) => { const R = require("react"); return R.createElement("div", { "data-testid": "qr-valor", value }); } }));
const mockCopiar = jest.fn(() => Promise.resolve(true));
jest.mock("@/utils/clipboard", () => ({ copyToClipboard: (...a: any[]) => (mockCopiar as any)(...a) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { FilaDoDia } from "@/components/screens/hub/fila/FilaDoDia";
import { useWaFila, useWaFilaStore, zerarFila, lerFila } from "@/stores/waFila";
import { FRASE_BLOQUEADO, urlWeb } from "@/components/screens/hub/fila/envio";

const LOJA = "loja-1";
let seq = 0;
const item = (o: any = {}) => {
  seq += 1;
  return {
    id: "it-" + seq, tipo: "parcela", estado: "pronta", nome: "Marta Lins", iniciais: "ML", customer_id: "c" + seq, telefone: "5511988887777",
    detalhe: "Parcela 2 de 4 · R$ 120,00", selo: "vence hoje", texto: "Oi, Marta. A parcela 2 de 4 vence hoje.", texto_pronto: true,
    tocada_em: null, enviada_em: null, enviada_por: null, resposta: null, resolvida_em: null, ...o,
  };
};
const fila = (itens: any[], o: any = {}) => ({
  dia: "2026-11-30", montada: true, proxima_em: "2026-12-01T08:00:00-03:00", conectado: true, itens,
  totais: { tudo: itens.length, parcela: 0, aniversario: 0, faz_tempo: 0, avulso: 0, prontas: 0, feitas: 0 },
  excedente: { parcela: 0, aniversario: 0, faz_tempo: 0 }, config: { aniversario_quando: "dia", presente: null, tem_pix: true }, ...o,
});

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const tudo = () => JSON.stringify(screen.toJSON());
const solta = () => act(async () => { await new Promise((x) => setTimeout(x, 0)); });

let servidorFila: any;
let abrirResp: (id: string) => any;
let chamadas: { m: string; p: string; body?: any }[];
function servidor() {
  chamadas = [];
  mockRequest.mockImplementation((path: string, opts: any = {}) => {
    chamadas.push({ m: opts.method || "GET", p: path, body: opts.body });
    if (path.endsWith("/whatsapp/fila")) return servidorFila instanceof Error ? Promise.reject(servidorFila) : Promise.resolve(servidorFila);
    const ab = /\/itens\/([^/]+)\/abrir$/.exec(path);
    if (ab) return abrirResp(ab[1]);
    const en = /\/itens\/([^/]+)\/enviada$/.exec(path);
    if (en) return Promise.resolve({ item: { ...(servidorFila.itens.find((i: any) => i.id === en[1]) || {}), estado: "enviada", enviada_por: "manual", enviada_em: new Date().toISOString() } });
    return Promise.resolve({});
  });
}
const aberturas = () => chamadas.filter((c) => c.p.endsWith("/abrir"));

const montar = async (largo = true) => {
  await act(async () => { await lerFila(LOJA, true); });
  return render(<FilaDoDia companyId={LOJA} largo={largo} onConectar={jest.fn()} />);
};

let janela: any;
beforeEach(() => {
  seq = 0;
  try { sessionStorage.clear(); } catch {}
  zerarFila();
  mockRequest.mockReset();
  mockCopiar.mockClear();
  janela = { location: { href: "" }, close: jest.fn() };
  (window as any).open = jest.fn(() => janela);
  abrirResp = (id) => Promise.resolve({ item: { ...(servidorFila.itens.find((i: any) => i.id === id) || {}), estado: "tocada", tocada_em: new Date().toISOString() }, texto: "x", telefone: "5511988887777" });
});

describe("filtros e ordem", () => {
  beforeEach(() => {
    servidorFila = fila([
      item({ nome: "Marta Lins" }),
      item({ nome: "João Pedro", selo: "venceu ontem" }),
      item({ tipo: "aniversario", nome: "Ana Paula", detalhe: "Cliente desde mar/2025", selo: "hoje" }),
      item({ tipo: "faz_tempo", nome: "Renata Souza", detalhe: "Última compra: vestido verde", selo: "47 dias" }),
    ]);
    servidor();
  });

  it("os rótulos trazem as contagens e a lista vem na ordem: parcelas, aniversários, faz tempo", async () => {
    await montar();
    const txt = tudo();
    expect(txt.includes("Tudo · 4")).toBe(true);
    expect(txt.includes("Parcelas · 2")).toBe(true);
    expect(txt.includes("Aniversários · 1")).toBe(true);
    expect(txt.includes("Faz tempo que não compra · 1")).toBe(true);
    expect(txt.indexOf("Parcelas do crediário")).toBeLessThan(txt.indexOf("Aniversários\""));
    expect(txt.indexOf("Marta Lins")).toBeLessThan(txt.indexOf("Ana Paula"));
    expect(txt.indexOf("Ana Paula")).toBeLessThan(txt.indexOf("Renata Souza"));
    expect(tudo().includes("4 prontas para enviar")).toBe(true);
  });

  it("filtrar por Aniversários mostra só eles e a próxima é a do filtro", async () => {
    await montar();
    tocar("fila-filtro-aniversario");
    await waitFor(() => expect(tem("fila-secao-parcela")).toBe(false));
    expect(tem("fila-secao-aniversario")).toBe(true);
    expect(tudo().includes("A próxima é Ana Paula, aniversário.")).toBe(true);
    tocar("fila-enviar-proxima");
    await solta();
    expect(aberturas()).toHaveLength(1);
    expect(aberturas()[0].p).toContain(servidorFila.itens[2].id);
  });

  it("a linha da vez diz 'A próxima'; as outras, 'Pronto para enviar'", async () => {
    await montar();
    expect(tem(`fila-estado-${servidorFila.itens[0].id}`)).toBe(true);
    const nos = (txt: string) => tudo().split(`"children":["${txt}"]`).length - 1;
    expect(nos("A próxima")).toBe(1);
    expect(nos("Pronto para enviar")).toBe(3);
  });
});

describe("o toque e a vez", () => {
  beforeEach(() => {
    servidorFila = fila([item({ nome: "Marta Lins", texto: "Oi, Marta. Tudo bem?" }), item({ nome: "João Pedro" }), item({ nome: "Cris Alves" })]);
    servidor();
  });

  it("'Enviar a próxima' abre a janela com o WhatsApp Web (síncrono), chama abrir e a vez avança na hora", async () => {
    await montar();
    tocar("fila-enviar-proxima");
    // antes de o servidor responder: a janela já abriu e a próxima já é o João
    expect((window as any).open).toHaveBeenCalledTimes(1);
    const [url, alvo, caract] = (window as any).open.mock.calls[0];
    expect(url).toBe("https://web.whatsapp.com/send?phone=5511988887777&text=" + encodeURIComponent("Oi, Marta. Tudo bem?"));
    expect(alvo).toBe("_blank");
    expect(caract).toMatch(/^popup,width=\d+,height=\d+/);
    expect(tudo().includes("A próxima é João Pedro")).toBe(true);
    await solta();
    expect(aberturas()).toHaveLength(1);
    expect(aberturas()[0].p).toBe(`/companies/${LOJA}/whatsapp/fila/itens/${servidorFila.itens[0].id}/abrir`);
    expect(tem(`fila-ja-enviei-${servidorFila.itens[0].id}`)).toBe(true);
  });

  it("toque duplo em 'Enviar a próxima' não abre duas janelas nem chama abrir duas vezes", async () => {
    await montar();
    tocar("fila-enviar-proxima");
    tocar("fila-enviar-proxima");
    await solta();
    expect((window as any).open).toHaveBeenCalledTimes(1);
    expect(aberturas()).toHaveLength(1);
  });

  it("'Enviar esta' em duas linhas: cada uma abre a sua; na mesma linha duas vezes, só uma", async () => {
    await montar();
    const botao = ids(`fila-enviar-${servidorFila.itens[2].id}`).find((a: any) => typeof a.props.onPress === "function");
    fireEvent.press(botao as any);
    fireEvent.press(botao as any);
    await solta();
    expect((window as any).open).toHaveBeenCalledTimes(1);
    expect((window as any).open.mock.calls[0][0]).toContain("5511988887777");
    expect(aberturas()).toHaveLength(1);
    expect(aberturas()[0].p).toContain(servidorFila.itens[2].id);
  });

  it("no celular abre o wa.me (sem janela ao lado)", async () => {
    const ua = jest.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile");
    await montar(false);
    try {
      tocar("fila-enviar-proxima");
      await solta();
      expect((window as any).open.mock.calls[0][0]).toBe("https://wa.me/5511988887777?text=" + encodeURIComponent("Oi, Marta. Tudo bem?"));
      expect((window as any).open.mock.calls[0][2]).toBeUndefined();
      expect(tem("fila-cartao-celular")).toBe(true);
    } finally { ua.mockRestore(); }
  });

  it("abrir falha: a vez volta e a frase do servidor aparece", async () => {
    abrirResp = () => Promise.reject({ status: 409, data: { error: "Esta cliente pediu para não receber mensagens da loja.", code: "CLIENTE_NAO_RECEBE" } });
    await montar();
    tocar("fila-enviar-proxima");
    await solta();
    await waitFor(() => expect(tem("fila-aviso")).toBe(true));
    expect(tudo().includes("Esta cliente pediu para não receber mensagens da loja.")).toBe(true);
    expect(tudo().includes("A próxima é Marta Lins")).toBe(true);
    expect(tem(`fila-ja-enviei-${servidorFila.itens[0].id}`)).toBe(false);
  });

  it("pop-up bloqueado: frase e Copiar, sem carimbar o toque; Copiar copia e carimba", async () => {
    (window as any).open = jest.fn(() => null);
    await montar();
    tocar("fila-enviar-proxima");
    await solta();
    expect(tudo().includes(FRASE_BLOQUEADO)).toBe(true);
    expect(aberturas()).toHaveLength(0);
    expect(tudo().includes("A próxima é Marta Lins")).toBe(true);
    tocar("fila-aviso-copiar");
    await solta();
    expect(mockCopiar).toHaveBeenCalledWith("Oi, Marta. Tudo bem?");
    await waitFor(() => expect(aberturas()).toHaveLength(1));
  });
});

describe("texto ainda não pronto (aniversário com presente)", () => {
  beforeEach(() => {
    servidorFila = fila([item({ tipo: "aniversario", nome: "Ana Paula", texto: "Feliz aniversário, Ana. Para comemorar, a loja te dá 10%.", texto_pronto: false })]);
    servidor();
  });

  it("abre uma janela em branco dentro do toque e navega quando o abrir responde", async () => {
    abrirResp = (id) => Promise.resolve({ item: { ...servidorFila.itens[0], estado: "tocada", texto_pronto: true }, texto: "Feliz aniversário, Ana. Seu cupom: PARABENS-ANA", telefone: "5511988887777" });
    await montar();
    tocar("fila-enviar-proxima");
    expect((window as any).open.mock.calls[0][0]).toBe("about:blank");
    await solta();
    expect(janela.location.href).toBe(urlWeb("5511988887777", "Feliz aniversário, Ana. Seu cupom: PARABENS-ANA"));
    expect(janela.close).not.toHaveBeenCalled();
  });

  it("se o abrir falhar, fecha a janela em branco e mostra a frase do servidor", async () => {
    abrirResp = () => Promise.reject({ status: 409, data: { error: "Não consegui preparar o presente agora. Tente de novo.", code: "CUPOM_INDISPONIVEL" } });
    await montar();
    tocar("fila-enviar-proxima");
    await solta();
    await waitFor(() => expect(janela.close).toHaveBeenCalled());
    expect(janela.location.href).toBe("");
    expect(tudo().includes("Não consegui preparar o presente agora. Tente de novo.")).toBe(true);
    expect(tudo().includes("A próxima é Ana Paula")).toBe(true);
  });
});

describe("Já enviei", () => {
  it("marca na hora, chama enviada e a linha passa a 'Enviada'", async () => {
    servidorFila = fila([item({ nome: "Marta Lins", estado: "tocada", tocada_em: new Date().toISOString() })]);
    servidor();
    await montar();
    expect(tudo().includes("Aberta no WhatsApp")).toBe(true);
    tocar(`fila-ja-enviei-${servidorFila.itens[0].id}`);
    expect(tudo().includes("Enviada")).toBe(true);
    await solta();
    expect(chamadas.some((c) => c.p.endsWith(`/itens/${servidorFila.itens[0].id}/enviada`) && c.m === "POST")).toBe(true);
    expect(tem(`fila-ja-enviei-${servidorFila.itens[0].id}`)).toBe(false);
  });

  it("sem número conectado: o aviso no topo leva à Conexão e o 'Já enviei' funciona", async () => {
    servidorFila = fila([item({ estado: "tocada" })], { conectado: false });
    servidor();
    const onConectar = jest.fn();
    await act(async () => { await lerFila(LOJA, true); });
    render(<FilaDoDia companyId={LOJA} largo onConectar={onConectar} />);
    expect(tudo().includes("Conecte o número para a Aura marcar sozinha o que você enviou.")).toBe(true);
    tocar("fila-conectar-numero");
    expect(onConectar).toHaveBeenCalledTimes(1);
    tocar(`fila-ja-enviei-${servidorFila.itens[0].id}`);
    await solta();
    expect(chamadas.some((c) => c.p.endsWith("/enviada"))).toBe(true);
  });
});

describe("estados da fila", () => {
  it("antes das 8h: 'A fila de hoje chega às 8h.'", async () => {
    servidorFila = fila([], { montada: false });
    servidor();
    await montar();
    expect(tem("fila-antes-das-8h")).toBe(true);
    expect(tudo().includes("A fila de hoje chega às 8h.")).toBe(true);
    expect(tem("fila-enviar-proxima")).toBe(false);
  });

  it("vazia: a frase do contrato", async () => {
    servidorFila = fila([]);
    servidor();
    await montar();
    expect(tudo().includes("Ninguém para chamar hoje.")).toBe(true);
    expect(tudo().includes("A Aura avisa aqui quando alguém tiver parcela, aniversário ou fizer tempo que não compra.")).toBe(true);
  });

  it("tudo feito: sem botão de próxima e com a fila de amanhã", async () => {
    servidorFila = fila([item({ estado: "enviada", enviada_em: new Date().toISOString() }), item({ estado: "paga", resolvida_em: new Date().toISOString() })]);
    servidor();
    await montar();
    expect(tem("fila-tudo-feito")).toBe(true);
    expect(tem("fila-enviar-proxima")).toBe(false);
    expect(tudo().includes("Tudo feito por hoje.")).toBe(true);
    expect(tudo().includes("saiu da fila sozinha")).toBe(true);
  });

  it("respondeu mostra a resposta; E mais N nesta lista vem do excedente", async () => {
    servidorFila = fila([item({ estado: "respondeu", enviada_em: new Date().toISOString(), resposta: { texto: "pago na segunda", em: new Date().toISOString() } })], { excedente: { parcela: 2, aniversario: 0, faz_tempo: 1 } });
    servidor();
    await montar();
    expect(tudo().includes("Respondeu: \\\"pago na segunda\\\"")).toBe(true);
    expect(tudo().includes("E mais 3 nesta lista · a fila de amanhã chega às 8h")).toBe(true);
  });

  it("403 WHATSAPP_INDISPONIVEL, 409 e erro de rede: texto humano; só o erro de rede tem 'Tentar de novo'", async () => {
    servidorFila = Object.assign(new Error("x"), { status: 403, data: { code: "WHATSAPP_INDISPONIVEL", error: "O WhatsApp não está disponível para esta loja." } });
    servidor();
    let r = await montar();
    expect(tudo().includes("O WhatsApp não está disponível para esta loja.")).toBe(true);
    expect(tem("fila-tentar-de-novo")).toBe(false);
    r.unmount(); zerarFila();

    servidorFila = Object.assign(new Error("x"), { status: 409, data: { code: "SCHEMA_PENDENTE", error: "Esta função ainda está sendo preparada." } });
    servidor();
    r = await montar();
    expect(tudo().includes("A fila do dia está sendo preparada. Tente de novo daqui a pouco.")).toBe(true);
    r.unmount(); zerarFila();

    servidorFila = Object.assign(new Error("x"), { status: 0, data: {} });
    servidor();
    r = await montar();
    expect(tudo().includes("Não consegui carregar a fila agora.")).toBe(true);
    servidorFila = fila([item()]);
    tocar("fila-tentar-de-novo");
    await solta();
    await waitFor(() => expect(tem("fila-bloco-proxima")).toBe(true));
  });
});

describe("dupla montagem (PageTransition)", () => {
  function Liga() { useWaFila(LOJA, true); return null; }

  it("duas montagens seguidas leem a fila uma vez só e o estado do toque sobrevive", async () => {
    servidorFila = fila([item({ nome: "Marta Lins" }), item({ nome: "João Pedro" })]);
    servidor();
    const a = render(<Liga />);
    a.unmount();
    render(<Liga />);
    await solta();
    expect(chamadas.filter((c) => c.p.endsWith("/whatsapp/fila"))).toHaveLength(1);
    expect(useWaFilaStore.getState().fila?.itens).toHaveLength(2);

    const t1 = render(<FilaDoDia companyId={LOJA} largo />);
    tocar("fila-enviar-proxima");
    await solta();
    t1.unmount();
    render(<FilaDoDia companyId={LOJA} largo />);
    expect(tudo().includes("A próxima é João Pedro")).toBe(true);
    expect(tem(`fila-ja-enviei-${servidorFila.itens[0].id}`)).toBe(true);
    expect(aberturas()).toHaveLength(1);
  });

  it("reler com a mesma fila não troca os itens (sem piscar)", async () => {
    servidorFila = fila([item(), item()]);
    servidor();
    await act(async () => { await lerFila(LOJA, true); });
    const antes = useWaFilaStore.getState().fila;
    await act(async () => { await lerFila(LOJA, true); });
    expect(useWaFilaStore.getState().fila).toBe(antes);
  });
});

describe("sem bastidor", () => {
  it("a tela da fila não fala de Meta, API, template nem janela de 24h", async () => {
    servidorFila = fila([item({ nome: "Marta Lins" }), item({ tipo: "aniversario", nome: "Ana Paula", estado: "tocada" })], { conectado: false });
    servidor();
    await montar();
    const lido = tudo().replace(/"data-testid":"[^"]*"/g, "");
    const { achadosDeBastidor } = require("../../helpers/semBastidor");
    expect(achadosDeBastidor(lido, { permitir: ["fila"] })).toEqual([]);
    expect(/\bAPI\b/.test(lido)).toBe(false);
  });
});
