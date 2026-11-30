// ============================================================
// E10 — orçamentos na conversa: lista, prévia antes de mandar, o que não sai por aqui, conversa fechada e o
// cartão da thread. O toque nunca manda direto; o erro não muda nada; o texto vem do servidor.
// ============================================================
import React from "react";
import { render, screen, fireEvent, act, configure } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: (f: any) => { const s = { company: { id: "loja", vertical_active: null } }; return f ? f(s) : s; } }));
let mockMods = new Set<string>(["personalizados.orcamentos"]);
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockMods }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { hubApi, type HubQuote } from "@/services/hubApi";
import { PainelDeOrcamentos } from "@/components/screens/hub/orcamentos/PainelDeOrcamentos";
import { ConversaFechadaNova, zerarRascunhos } from "@/components/screens/hub/fila/ConversaFechadaNova";
import { CartaoOrcamento } from "@/components/screens/hub/CartoesDaThread";
import { contador, juntar, negritos, nomeDoOrcamento, situacao } from "@/components/screens/hub/orcamentos/regras";

const EM = (h: number) => new Date(Date.now() + h * 3600000).toISOString();
const base: HubQuote = {
  id: "q1", status: "draft", total: 120, expires_at: null, customer_name: "Ana", sent_at: null, origem: "personalizados", numero: 12, versao: null,
  rascunho: true, resumo: "Camiseta (30) e mais 1", envio: "video", video: "ok", aviso: null, sinal: null,
  texto: "Ana, fiz um vídeo.\n\n*Total: R$ 120,00*", fecho: "Posso seguir com o pedido?", limite_complemento: 200, conferencia: "abc",
};
const ENVIADO = { ...base, status: "sent", rascunho: false, sent_at: EM(0), expires_at: "2026-12-07T15:00:00Z" };

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const escrever = (id: string, v: string) => act(() => { (ids(id).find((a: any) => typeof a.props.onChangeText === "function") as any).props.onChangeText(v); });
const textoDe = (n: any): string => (n == null ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(textoDe).join("") : n.children ? textoDe(n.children) : "");
const tudo = () => textoDe(screen.toJSON());
const solta = async (n = 4) => { for (let i = 0; i < n; i += 1) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };

let resposta: any;
let envios: any[];
let enviar: () => Promise<any>;
const onSent = jest.fn();

function Painel() {
  const { data, isLoading } = useQuery({ queryKey: ["hub-orcamentos", "loja", "cv"], queryFn: () => hubApi.orcamentos("loja", "cv") });
  return <PainelDeOrcamentos companyId="loja" convId="cv" nome="Ana" orcamentos={data} carregando={isLoading} onSent={onSent} compacto={false} />;
}
async function montar(el: React.ReactElement = <Painel />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
  await solta();
}

beforeEach(() => {
  mockMods = new Set(["personalizados.orcamentos"]);
  mockPush.mockClear(); onSent.mockClear(); zerarRascunhos();
  envios = [];
  resposta = { cliente: true, quotes: [base] };
  enviar = async () => ({ ok: true, wamid: "w", orcamento: ENVIADO });
  mockRequest.mockImplementation((path: string, opts: any = {}) => {
    if (/\/orcamentos\?v=2$/.test(path)) return Promise.resolve(resposta);
    if (path.endsWith("/send")) { envios.push(opts); return enviar(); }
    if (path.endsWith("/textos")) return Promise.resolve({ textos: [] });
    return Promise.reject({ status: 404 });
  });
});

describe("lista e prévia", () => {
  it("a linha diz o total, o que é, a situação e o que sai; tocar abre a prévia e NÃO manda", async () => {
    await montar();
    expect(tudo()).toContain("Orçamentos de Ana");
    expect(tudo()).toContain("Orçamento 0012 · Camiseta (30) e mais 1");
    expect(tudo()).toContain("Rascunho · ainda não enviado");
    expect(tudo()).toContain("Vídeo");
    tocar("hub-orcamento-q1");
    expect(envios).toHaveLength(0);
    expect(tudo()).toContain("É isto que Ana recebe");
    expect(tem("hub-orc-previa-video")).toBe(true);
    expect(tudo()).toContain("Total: R$ 120,00");
    expect(tudo()).not.toContain("*Total");
    tocar("hub-orc-voltar");
    expect(tem("hub-orcamento-q1")).toBe(true);
  });

  it("o que ela escreve aparece antes do fecho e vai no envio, com a conferência e sem nova tentativa automática", async () => {
    await montar();
    tocar("hub-orcamento-q1");
    escrever("hub-orc-complemento", "Qualquer dúvida me chama! ");
    expect(tudo()).toMatch(/Total: R\$ 120,00\s*Qualquer dúvida me chama!\s*Posso seguir com o pedido\?/);
    tocar("hub-orc-mandar");
    await solta();
    expect(envios).toHaveLength(1);
    expect(envios[0]).toMatchObject({ method: "POST", retry: 0, timeout: 90000, body: { type: "orcamento", quote_id: "q1", complemento: "Qualquer dúvida me chama!", conferencia: "abc" } });
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it("depois de mandar, a linha sai de Rascunho: Enviado agora e a validade nova", async () => {
    await montar();
    tocar("hub-orcamento-q1");
    resposta = { cliente: true, quotes: [ENVIADO] };
    tocar("hub-orc-mandar");
    await solta();
    expect(tudo()).toContain("Enviado agora · vence em 07/12");
    expect(tudo()).not.toContain("Rascunho");
  });

  it("recusa: a mensagem aparece, nada muda e o texto digitado fica", async () => {
    enviar = () => Promise.reject(Object.assign(new Error("O orçamento mudou agora há pouco. Confira de novo antes de mandar."), { status: 409 }));
    await montar();
    tocar("hub-orcamento-q1");
    escrever("hub-orc-complemento", "oi");
    tocar("hub-orc-mandar");
    await solta();
    expect(tudo()).toContain("O orçamento mudou agora há pouco.");
    expect(onSent).not.toHaveBeenCalled();
    expect(tudo()).toContain("oi");
    tocar("hub-orc-voltar");
    expect(tudo()).toContain("Rascunho · ainda não enviado");
  });

  it("contador só perto do limite; passou, o Mandar desliga", async () => {
    await montar();
    tocar("hub-orcamento-q1");
    escrever("hub-orc-complemento", "x".repeat(100));
    expect(tem("hub-orc-contador")).toBe(false);
    escrever("hub-orc-complemento", "x".repeat(150));
    expect(tudo()).toContain("150 de 200");
    escrever("hub-orc-complemento", "x".repeat(201));
    const botao: any = ids("hub-orc-mandar").find((a: any) => typeof a.props.onPress === "function");
    expect(botao.props.disabled).toBe(true);
  });

  it("vídeo vencido: avisa na prévia, deixa mandar só o texto e oferece abrir o orçamento", async () => {
    resposta.quotes = [{ ...base, envio: "texto", video: "vencido", aviso: "O vídeo deste orçamento não está mais guardado. Vai só o texto.", texto: "Ana, segue o seu orçamento." }];
    await montar();
    expect(tudo()).toContain("Texto");
    tocar("hub-orcamento-q1");
    expect(tudo()).toContain("O vídeo deste orçamento não está mais guardado. Vai só o texto.");
    expect(tem("hub-orc-previa-video")).toBe(false);
    tocar("hub-orc-previa-abrir");
    expect(mockPush).toHaveBeenCalledWith("/personalizados/orcamentos?orcamento=q1");
    tocar("hub-orc-mandar");
    await solta();
    expect(envios).toHaveLength(1);
  });

  it("o que não sai pela Aura diz o porquê e abre o orçamento; sem a tela, só o aviso", async () => {
    resposta.quotes = [{ ...base, envio: "abrir", video: "formato", aviso: "Este vídeo vai pelo WhatsApp do celular." }];
    await montar();
    expect(tudo()).toContain("Este vídeo vai pelo WhatsApp do celular.");
    tocar("hub-orcamento-q1");
    expect(mockPush).toHaveBeenCalledWith("/personalizados/orcamentos?orcamento=q1");
    expect(envios).toHaveLength(0);
    screen.unmount();
    mockMods = new Set();
    await montar();
    expect(tudo()).toContain("Este vídeo vai pelo WhatsApp do celular.");
    expect(tudo()).not.toContain("Abrir o orçamento");
  });

  it("lista vazia: com cadastro diz que não há; sem cadastro chama para ligar; os dois com o orçamento novo", async () => {
    resposta = { cliente: true, quotes: [] };
    await montar();
    expect(tudo()).toContain("Nenhum orçamento aberto para Ana.");
    expect(tem("hub-orcamento-novo")).toBe(true);
    screen.unmount();
    resposta = { cliente: false, quotes: [] };
    await montar();
    expect(tudo()).toContain("Ligue a conversa a uma cliente para ver os orçamentos dela.");
    expect(tem("hub-doc-ligar")).toBe(true);
    expect(tem("hub-orcamento-novo")).toBe(true);
  });
});

describe("conversa fechada", () => {
  const fechada = <ConversaFechadaNova companyId="loja" convId="cv" nome="Ana" telefone="5511977770003" />;

  it("com vídeo: vai pelo celular e abre o orçamento; sem vídeo: Usar este texto preenche e dá para desfazer, sem mandar", async () => {
    resposta.quotes = [base, { ...base, id: "q2", envio: "texto", video: "sem", origem: "matcon", texto: "*Orçamento 0003*", fecho: "Veja e aprove: https://x.test" }];
    await montar(fechada);
    expect(tudo()).toContain("Orçamentos de Ana · 2");
    expect(tudo()).not.toContain("Este vídeo vai"); // computador: recolhido
    tocar("hub-fechada-orc-abrir-lista");
    expect(tudo()).toContain("Este vídeo vai pelo WhatsApp do celular.");
    tocar("hub-fechada-orc-abrir-q1");
    expect(mockPush).toHaveBeenCalledWith("/personalizados/orcamentos?orcamento=q1");
    escrever("hub-fechada-campo", "rascunho meu");
    tocar("hub-fechada-orc-texto-q2");
    const campo: any = ids("hub-fechada-campo").find((a: any) => typeof a.props.onChangeText === "function");
    expect(campo.props.value).toBe("*Orçamento 0003*\n\nVeja e aprove: https://x.test");
    tocar("hub-fechada-desfazer");
    const volta: any = ids("hub-fechada-campo").find((a: any) => typeof a.props.onChangeText === "function");
    expect(volta.props.value).toBe("rascunho meu");
    expect(envios).toHaveLength(0);
  });

  it("sem orçamento (ou servidor antigo): o bloco não aparece", async () => {
    resposta = { quotes: [{ id: "velho", status: "sent", total: 10, expires_at: null, customer_name: null, sent_at: null }] };
    await montar(fechada);
    expect(tem("hub-fechada-orcamentos")).toBe(false);
  });
});

describe("cartão da thread", () => {
  it("Materiais: unidade e fração, desconto, validade e Ver e aprovar", () => {
    render(<CartaoOrcamento content="" cartao={{
      numero: 3, itens: [{ nome: "Areia lavada", qtd: 2.5, valor: 30, unidade: "m³", subtotal: 75 }, { nome: "Cimento", qtd: 2, valor: 12, unidade: null, subtotal: 24 }],
      mais_itens: 2, desconto: 5, total: 94, condicoes: [], validade: "2026-12-08T02:59:59.000Z", url: "https://x.test/orcamento/t",
    } as any} />);
    const t = tudo();
    expect(t).toContain("Orçamento 0003");
    expect(t).toContain("2,5 m³ Areia lavada");
    expect(t).toContain("2 × Cimento");
    expect(t).toContain("e mais 2 itens");
    expect(t).toContain("Desconto");
    expect(t).toContain("Vale até 07/12");
    expect(tem("hub-cartao-orcamento-abrir")).toBe(true);
  });

  it("Personalizados: versão, condições e o que ela escreveu; sem link não há botão", () => {
    render(<CartaoOrcamento content="" cartao={{ numero: 12, versao: 2, itens: [], total: 110, condicoes: ["No Pix: R$ 104,50 (5% de desconto)"], complemento: "Me chama!", validade: null, url: null } as any} />);
    const t = tudo();
    expect(t).toContain("Orçamento 0012 · versão 2");
    expect(t).toContain("No Pix: R$ 104,50");
    expect(t).toContain("Me chama!");
    expect(tem("hub-cartao-orcamento-abrir")).toBe(false);
  });
});

describe("regras", () => {
  it("montagem, situação, nome, negrito e contador", () => {
    expect(juntar("a", "  ", "b")).toBe("a\n\nb");
    expect(juntar("a", " x ", "b")).toBe("a\n\nx\n\nb");
    expect(situacao({ ...base, origem: "matcon", expires_at: "2026-12-05T15:00:00Z" })).toBe("Ainda não enviado · vence em 05/12");
    expect(situacao({ ...ENVIADO, sent_at: EM(-5) })).toBe("Vence em 07/12");
    expect(situacao({ ...ENVIADO, expires_at: null, sent_at: null })).toBe("Sem validade");
    expect(nomeDoOrcamento({ ...base, versao: 2 })).toBe("Orçamento 0012 · versão 2 · Camiseta (30) e mais 1");
    expect(negritos("*Total: R$ 1* ok")).toEqual([{ t: "Total: R$ 1", b: true }, { t: " ok", b: false }]);
    expect(contador("x".repeat(141), 200)).toMatchObject({ mostra: true, passou: false });
    expect(contador("x".repeat(139), 200).mostra).toBe(false);
  });
});
