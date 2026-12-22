// ============================================================
// Configurações em grupos (PR B, 29/11/2026): os blocos de pdv_settings.
//
// O PdvSettingsCard foi dividido em Caixa e vendas, Funções da loja e Impressão
// e etiquetas, no desenho novo, lendo UM estado (casca/pdv.tsx). Nenhum
// comportamento mudou (a tabela de paridade confere campo e valor); aqui se
// trava o que é novo: o interruptor (button role=switch, nunca travado), o
// "Salvo", os cartões por perfil, o Restaurante só na frente Food, o Cartão
// (taxa ligada abre os campos; "Cobro mais" só com Materiais), o atalho do QR,
// o foco por linha e a fila de gravação por empresa.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: (...a: any[]) => mockPush(...a) }) }));

let mockAuth: any = {};
let mockAuthSegmento: string | null = null;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockAcessoCondicional = true;
jest.mock("@/hooks/useAbaCondicionais", () => ({ useCondicionalAcesso: () => ({ visivel: mockAcessoCondicional }) }));
jest.mock("@/services/api", () => ({
  pdvSettingsApi: { get: jest.fn(), save: jest.fn() },
  companiesApi: { products: jest.fn(() => Promise.resolve({ products: [] })) },
}));
jest.mock("@/components/screens/configuracoes/WarrantyTermsEditor", () => ({
  WarrantyTermsEditor: (p: any) => require("react").createElement("View", { testID: "marca-garantia", "data-como-link": String(!!p.comoLink) }),
}));
jest.mock("@/components/screens/configuracoes/MiniaturaDesenhoEtiqueta", () => ({ MiniaturaDesenhoEtiqueta: () => null }));
jest.mock("@/components/screens/configuracoes/AjudaImprimirSemJanela", () => ({ AjudaImprimirSemJanela: () => null }));

import { pdvSettingsApi } from "@/services/api";
import { PdvSettingsProvider } from "@/components/screens/configuracoes/casca/pdv";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase, type ContextoDeAcesso } from "@/components/screens/configuracoes/casca/contexto";
import { BlocoCartao, BlocoCupons, BlocoEmTodaVenda, BlocoNoFechamento, BlocoRestaurante, BlocoTurno } from "@/components/screens/configuracoes/casca/caixa";
import { FuncoesDaLoja } from "@/components/screens/configuracoes/casca/funcoes";
import { BlocoCupom, BlocoDesenhoEtiqueta } from "@/components/screens/configuracoes/casca/impressao";
import { Interruptor, Salvo, SALVO_VISIVEL_MS, useSalvos } from "@/components/screens/configuracoes/casca/pecas";
import { useSalvarPdvSettings } from "@/hooks/useSalvarPdvSettings";

const api = pdvSettingsApi as unknown as Record<string, jest.Mock>;
jest.setTimeout(40000);

const LOJA = "loja-lume-1";

async function flush(vezes = 5) {
  for (let i = 0; i < vezes; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
const idDe = (n: any) => (n.props.testID || n.props["data-testid"]) as string;
const ids = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => typeof n.type === "string" && !!idDe(n)).map(idDe);
const tem = (t: renderer.ReactTestRenderer, id: string) => ids(t).indexOf(id) >= 0;
function textos(no: any, out: string[] = []): string[] {
  if (no == null) return out;
  if (typeof no === "string") { out.push(no); return out; }
  if (Array.isArray(no)) { no.forEach((n) => textos(n, out)); return out; }
  textos(no.children, out);
  return out;
}
const todoTexto = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join(" ");
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }, { deep: false });
const marcadores = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => typeof n.type === "string" && !!(n.props as any)["data-tour"]).map((n) => (n.props as any)["data-tour"]);
const hrefs = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => n.type === "a").map((n) => (n.props as any).href);

type Opcoes = { food?: boolean; staff?: boolean; papel?: string; acesso?: boolean; modulos?: string[]; qr?: boolean; celular?: boolean; segmento?: string };

async function montar(blocos: React.ReactElement, settings: any = {}, o: Opcoes = {}) {
  mockAuth = {
    token: "t", isStaff: !!o.staff, isDemo: false, consolidatedView: false, user: { id: "u1" },
    company: { id: LOJA, name: "Lume Moda", trade_name: "Lume Moda", member_role: o.papel || "owner", vertical_active: o.food ? "food" : null, ...((o.segmento || mockAuthSegmento) ? { segment: o.segmento || mockAuthSegmento } : {}) },
  };
  mockAcessoCondicional = o.acesso !== false;
  api.get.mockResolvedValue({ settings });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ctx: ContextoDeAcesso = contextoBase({ modulos: new Set(o.modulos || []), qrNoCupom: !!o.qr, staff: !!o.staff });
  const valor = { ctx, empresasDoDono: [], largura: o.celular ? 390 : 1300, modo: (o.celular ? "celular" : "largo") as any, nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/caixa" };
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <QueryClientProvider client={qc}><CascaProvider valor={valor}><PdvSettingsProvider>{blocos}</PdvSettingsProvider></CascaProvider></QueryClientProvider>,
    );
  });
  await flush();
  return tree;
}

const CAIXA = (
  <>
    <BlocoEmTodaVenda /><BlocoNoFechamento /><BlocoRestaurante /><BlocoTurno /><BlocoCartao /><BlocoCupons />
  </>
);

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  api.save.mockImplementation(async (_id: string, s: any) => ({ settings: s }));
});

// ── O interruptor ────────────────────────────────────────────────────
describe("Interruptor: button role=switch, sem travar durante o save", () => {
  function botao(tree: renderer.ReactTestRenderer) {
    return tree.root.findAll((n) => n.type === "button" && (n.props as any).role === "switch")[0];
  }

  it("no web é um <button type=button role=switch> com aria-checked e o rótulo: Tab foca, Espaço e Enter ligam pelo navegador", () => {
    const aoMudar = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Interruptor value={false} onValueChange={aoMudar} label="Calculadora de troco" testID="x" />); });
    const b: any = botao(tree);
    expect(b.props.type).toBe("button");
    expect(b.props["aria-checked"]).toBe(false);
    expect(b.props["aria-label"]).toBe("Calculadora de troco");
    expect(b.props.disabled).toBeUndefined();
    act(() => { b.props.onClick(); });
    expect(aoMudar).toHaveBeenCalledWith(true);
    act(() => { tree.update(<Interruptor value onValueChange={aoMudar} label="Calculadora de troco" testID="x" />); });
    expect(botao(tree).props["aria-checked"]).toBe(true);
    act(() => { botao(tree).props.onClick(); });
    expect(aoMudar).toHaveBeenLastCalledWith(false);
  });

  it("a tela inteira: todos os interruptores são switch com nome e nenhum fica disabled com um PUT no ar", async () => {
    let solta: () => void = () => {};
    api.save.mockImplementation((_id: string, s: any) => new Promise((res) => { solta = () => res({ settings: s }); }));
    const tree = await montar(CAIXA, { require_customer: false, cash_tender_modal_enabled: true });
    const botoes = tree.root.findAll((n) => n.type === "button" && (n.props as any).role === "switch");
    expect(botoes.length).toBeGreaterThanOrEqual(6);
    botoes.forEach((b: any) => expect(String(b.props["aria-label"] || "").length).toBeGreaterThan(2));
    await act(async () => { porId(tree, "toggle-identificar-cliente")[0].props.onValueChange(true); });
    // PUT no ar: o interruptor mostra o valor novo e nenhum botão ganhou disabled
    const depois = tree.root.findAll((n) => n.type === "button" && (n.props as any).role === "switch");
    expect(depois.every((b: any) => b.props.disabled === undefined)).toBe(true);
    expect(depois.some((b: any) => b.props["aria-checked"] === true)).toBe(true);
    await act(async () => { solta(); });
    await flush();
    tree.unmount();
  });
});

// ── O "Salvo" ────────────────────────────────────────────────────────
describe("Salvo: 2 s depois da Promise true, nada em false", () => {
  function Harness({ promessa, saida }: { promessa: Promise<boolean>; saida: { marcar?: any; salvo?: any } }) {
    const s = useSalvos();
    saida.marcar = s.marcar; saida.salvo = s.salvo;
    return <Salvo visivel={s.salvo("campo")} />;
  }
  afterEach(() => { jest.useRealTimers(); });

  it("aparece com true, some em 2 s, é região aria-live polite", async () => {
    jest.useFakeTimers();
    const saida: any = {};
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Harness promessa={Promise.resolve(true)} saida={saida} />); });
    const regiao = () => tree.root.findAll((n) => typeof n.type === "string" && (n.props as any)["aria-live"] === "polite");
    expect(regiao().length).toBe(1);
    expect(textos(tree.toJSON())).not.toContain("Salvo");
    await act(async () => { await saida.marcar("campo", Promise.resolve(true)); });
    expect(textos(tree.toJSON())).toContain("Salvo");
    await act(async () => { jest.advanceTimersByTime(SALVO_VISIVEL_MS - 1); });
    expect(textos(tree.toJSON())).toContain("Salvo");
    await act(async () => { jest.advanceTimersByTime(2); });
    expect(textos(tree.toJSON())).not.toContain("Salvo");
    tree.unmount();
  });

  it("com false (o toast de erro é o de hoje) nada aparece", async () => {
    const saida: any = {};
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Harness promessa={Promise.resolve(false)} saida={saida} />); });
    await act(async () => { await saida.marcar("campo", Promise.resolve(false)); });
    expect(textos(tree.toJSON())).not.toContain("Salvo");
    tree.unmount();
  });

  it("na tela: ligar o troco grava e mostra Salvo ao lado da linha", async () => {
    const tree = await montar(<BlocoNoFechamento />, { cash_tender_modal_enabled: true });
    expect(todoTexto(tree)).not.toContain("Salvo");
    await act(async () => { porId(tree, "toggle-calculadora-de-troco")[0].props.onValueChange(false); });
    await flush();
    expect(api.save.mock.calls[0][1]).toMatchObject({ cash_tender_modal_enabled: false });
    expect(todoTexto(tree)).toContain("Salvo");
    tree.unmount();
  });

  it("na tela: falha ao gravar não mostra Salvo", async () => {
    api.save.mockRejectedValue({ data: { error: "Sem permissão" } });
    const tree = await montar(<BlocoNoFechamento />, { cash_tender_modal_enabled: true });
    await act(async () => { porId(tree, "toggle-calculadora-de-troco")[0].props.onValueChange(false); });
    await flush();
    expect(todoTexto(tree)).not.toContain("Salvo");
    tree.unmount();
  });
});

// ── Caixa e vendas ───────────────────────────────────────────────────
describe("Caixa e vendas", () => {
  it("os blocos do quadro, na ordem, com os textos e os interruptores", async () => {
    const tree = await montar(CAIXA, { require_customer: true, caixa_enabled: true });
    const t = todoTexto(tree);
    ["Em toda venda", "No fechamento", "Cartão", "Cupons de desconto", "Identificar a cliente", "Identificar a vendedora", "Calculadora de troco", "Vender sem estoque", "Vale-troca no cupom", "Abrir e fechar o caixa por turno", "Taxa da maquininha"].forEach((x) => expect(t).toContain(x));
    ["venda", "fechamento", "turno", "cartao", "cupons"].forEach((b) => expect(tem(tree, "cfg-bloco-" + b)).toBe(true));
    // sem Food, sem Materiais, sem número de cupons
    expect(tem(tree, "cfg-bloco-restaurante")).toBe(false);
    expect(t).not.toContain("Cobro mais no cartão");
    expect(t).not.toMatch(/\d+ cupons/);
    expect(t).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    tree.unmount();
  });

  it("Restaurante: só a frente Food, depois de No fechamento, sem emoji, com o aviso fora do web", async () => {
    const sem = await montar(CAIXA, {});
    expect(tem(sem, "cfg-bloco-restaurante")).toBe(false);
    sem.unmount();
    const tree = await montar(CAIXA, { food_comanda_print_enabled: true }, { food: true });
    expect(tem(tree, "cfg-bloco-restaurante")).toBe(true);
    const ordem = ids(tree).filter((i) => ["cfg-bloco-fechamento", "cfg-bloco-restaurante", "cfg-bloco-turno"].indexOf(i) >= 0);
    expect(Array.from(new Set(ordem))).toEqual(["cfg-bloco-fechamento", "cfg-bloco-restaurante", "cfg-bloco-turno"]);
    const t = todoTexto(tree);
    expect(t).toContain("Restaurante");
    expect(t).not.toContain("RESTAURANTE");
    expect(t).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    // no web (o jest), o aviso do iPad/celular não aparece
    expect(t).not.toContain("Auto-impressão só funciona");
    tree.unmount();
  });

  it("Restaurante: a taxa de serviço usa parsePercent 0 a 30 e grava food_service_fee_pct ao sair do campo", async () => {
    const tree = await montar(CAIXA, { food_service_fee_pct: 0 }, { food: true });
    const campo = porId(tree, "food-service-fee")[0];
    await act(async () => { campo.props.onChangeText("45"); });
    await act(async () => { porId(tree, "food-service-fee")[0].props.onBlur(); });
    await flush();
    expect(api.save.mock.calls[0][1]).toMatchObject({ food_service_fee_pct: 30 });
    tree.unmount();
  });

  it("Caixa por turno: o link 'Ver os caixas' (para /caixa) só com o interruptor ligado", async () => {
    const desligado = await montar(<BlocoTurno />, { caixa_enabled: false });
    expect(hrefs(desligado)).not.toContain("/caixa");
    desligado.unmount();
    const ligado = await montar(<BlocoTurno />, { caixa_enabled: true });
    expect(hrefs(ligado)).toContain("/caixa");
    expect(todoTexto(ligado)).toContain("Ver os caixas");
    ligado.unmount();
  });

  it("Cartão: a taxa desligada mostra só a linha; ligada abre Crédito, Débito e Pix, e com tudo em 0% o aviso", async () => {
    const off = await montar(<BlocoCartao />, { card_fee_enabled: false });
    expect(tem(off, "toggle-taxa-maquininha")).toBe(true);
    expect(tem(off, "card-fee-credit")).toBe(false);
    off.unmount();
    const on = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 0, card_fee_debit_pct: 0, card_fee_pix_pct: 0 });
    ["card-fee-credit", "card-fee-debit", "card-fee-pix", "card-fee-aviso-zero"].forEach((id) => expect(tem(on, id)).toBe(true));
    expect(todoTexto(on)).toContain("Se o Pix cai direto na chave da loja, deixe 0.");
    on.unmount();
    const comTaxa = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 3.49 });
    expect(tem(comTaxa, "card-fee-aviso-zero")).toBe(false);
    comTaxa.unmount();
  });

  it("Cartão: 'Cobro mais no cartão' só com Materiais de construção ligado", async () => {
    const sem = await montar(<BlocoCartao />, { card_price_enabled: true, card_price_pct: 4 });
    expect(tem(sem, "pdv-settings-card-price")).toBe(false);
    sem.unmount();
    const com = await montar(<BlocoCartao />, { matcon_enabled: true, card_price_enabled: true, card_price_pct: 4 });
    expect(tem(com, "pdv-settings-card-price")).toBe(true);
    expect(todoTexto(com)).toContain("Um produto de R$ 100,00 sai a R$ 104,00 no cartão");
    com.unmount();
  });

  it("Cupons: uma pílula para /cupons e nenhum número", async () => {
    const tree = await montar(<BlocoCupons />);
    expect(hrefs(tree)).toContain("/cupons");
    expect(todoTexto(tree)).toContain("Abrir os cupons");
    expect(todoTexto(tree)).not.toMatch(/\d/);
    tree.unmount();
  });

  it("celular: o bloco continua inteiro (390)", async () => {
    const tree = await montar(CAIXA, { card_fee_enabled: true }, { celular: true });
    expect(tem(tree, "card-fee-pix")).toBe(true);
    expect(tem(tree, "cfg-bloco-venda")).toBe(true);
    tree.unmount();
  });
});

// ── Perfumaria, fase 1 (18/12/2026): "Controlar lote e validade" ──────
describe("Funções da loja: Controlar lote e validade", () => {
  const interruptor = (t: renderer.ReactTestRenderer) => porId(t, "toggle-lote-validade")[0];

  it("fora da perfumaria vem desligado, sem a escolha do Caixa; ligar grava lote_validade", async () => {
    const tree = await montar(<FuncoesDaLoja />, { crediario_enabled: true });
    expect(interruptor(tree).props.value).toBe(false);
    expect(tem(tree, "cfg-vencido-no-caixa")).toBe(false);
    expect(todoTexto(tree)).toContain("Desligar não apaga nada: os lotes já lançados ficam guardados.");
    await act(async () => { interruptor(tree).props.onValueChange(true); });
    await flush();
    expect(api.save).toHaveBeenCalled();
    expect(api.save.mock.calls[api.save.mock.calls.length - 1][1]).toMatchObject({ lote_validade: true });
    tree.unmount();
  });

  it("na perfumaria, sem a chave, vem ligado com Só avisar; Não deixar vender grava vencido_no_caixa=trava; o texto da Célia aparece", async () => {
    const tree = await montar(<FuncoesDaLoja />, {}, { segmento: "perfumaria", modulos: ["validades"] });
    expect(interruptor(tree).props.value).toBe(true);
    expect(tem(tree, "cfg-vencido-no-caixa")).toBe(true);
    const t = todoTexto(tree);
    expect(t).toContain("Produto vencido no Caixa");
    expect(t).toContain("A Aura estima o lote de cada venda. Vale a data impressa na embalagem.");
    expect(porId(tree, "vencido-no-caixa-avisa")[0].props.ligada).toBe(true);
    expect(tem(tree, "link-ver-validades")).toBe(true);
    await act(async () => { porId(tree, "vencido-no-caixa-trava")[0].props.onPress(); });
    await flush();
    expect(api.save.mock.calls[api.save.mock.calls.length - 1][1]).toMatchObject({ vencido_no_caixa: "trava" });
    tree.unmount();
  });

  it("perfumaria com lote_validade=false: desligado (o valor salvo vale mais que a frente)", async () => {
    const tree = await montar(<FuncoesDaLoja />, { lote_validade: false }, { segmento: "perfumaria" });
    expect(interruptor(tree).props.value).toBe(false);
    expect(tem(tree, "cfg-vencido-no-caixa")).toBe(false);
    tree.unmount();
  });
});

// ── Funções da loja: cartões por perfil ──────────────────────────────
describe("Funções da loja: cartões por perfil", () => {
  const cartoes = (t: renderer.ReactTestRenderer) => ids(t).filter((i) => i.indexOf("cartao-") === 0);

  it("dono de loja comum: Crediário, Venda condicional, Frete, Comandas e Vender kits; sem Ótica, Materiais ou OS", async () => {
    const tree = await montar(<FuncoesDaLoja />, { crediario_enabled: true });
    // 18/12/2026 (perfumaria, fase 1): "Controlar lote e validade" vale para qualquer frente (contrato, item 5): desligado, nada muda.
    expect(cartoes(tree)).toEqual(["cartao-toggle-crediario", "cartao-toggle-condicional", "cartao-toggle-frete", "cartao-toggle-comandas", "cartao-toggle-lote-validade", "cartao-toggle-kits"]);
    expect(tem(tree, "politica-condicional")).toBe(true);
    const t = todoTexto(tree);
    expect(t).not.toContain("Materiais de construção");
    expect(t).not.toMatch(/\d+ (clientes|condicionais)/);
    tree.unmount();
  });

  it("dono: a Ordem de serviço desligada mostra 'Ligar em Frente da loja' (para Sua loja) e nenhum interruptor", async () => {
    const tree = await montar(<FuncoesDaLoja />, { os_enabled: false });
    expect(tem(tree, "pdv-settings-os")).toBe(false);
    expect(todoTexto(tree)).toContain("Ligar em Frente da loja");
    expect(hrefs(tree)).toContain("/configuracoes/loja?foco=frente-da-loja");
    tree.unmount();
  });

  it("funcionário que não troca a frente, com a OS desligada: o cartão da OS não aparece", async () => {
    const tree = await montar(<FuncoesDaLoja />, { os_enabled: false }, { papel: "funcionario" });
    expect(todoTexto(tree)).not.toContain("Ordem de serviço");
    tree.unmount();
  });

  it("OS ligada: 'Ver ordens de serviço' (/os) e os Termos da garantia como link, sem interruptor para o dono", async () => {
    const tree = await montar(<FuncoesDaLoja />, { os_enabled: true });
    expect(hrefs(tree)).toContain("/os");
    expect(tem(tree, "marca-garantia")).toBe(true);
    expect(porId(tree, "marca-garantia")[0].props["data-como-link"]).toBe("true");
    expect(tem(tree, "pdv-settings-os")).toBe(false);
    expect(marcadores(tree)).toContain("configuracoes.termos-da-garantia");
    tree.unmount();
  });

  it("equipe Aura: o interruptor da OS, da Ótica e dos Materiais, mesmo desligados", async () => {
    const tree = await montar(<FuncoesDaLoja />, {}, { staff: true });
    ["pdv-settings-os", "pdv-settings-otica", "pdv-settings-matcon"].forEach((id) => expect(tem(tree, id)).toBe(true));
    tree.unmount();
  });

  it("Ótica e Materiais ligadas para o dono: cartão sem interruptor, com os links de hoje", async () => {
    const tree = await montar(<FuncoesDaLoja />, { otica_enabled: true, matcon_enabled: true });
    expect(tem(tree, "pdv-settings-otica")).toBe(false);
    expect(tem(tree, "pdv-settings-matcon")).toBe(false);
    expect(hrefs(tree)).toEqual(expect.arrayContaining(["/otica", "/otica/config", "/matcon/config"]));
    tree.unmount();
  });

  it("Crediário: 'Ver clientes com saldo' sempre ligado; 'Ajustar' só com o módulo crediario.config; desligado, o texto do quadro", async () => {
    const sem = await montar(<FuncoesDaLoja />, { crediario_enabled: true });
    expect(hrefs(sem)).toContain("/clientes?tab=crediario");
    expect(hrefs(sem)).not.toContain("/crediario/settings");
    sem.unmount();
    const com = await montar(<FuncoesDaLoja />, { crediario_enabled: true }, { modulos: ["crediario.config"] });
    expect(hrefs(com)).toContain("/crediario/settings");
    com.unmount();
    const off = await montar(<FuncoesDaLoja />, { crediario_enabled: false });
    expect(todoTexto(off)).toContain("Desligar não apaga nada: as parcelas em aberto continuam na ficha de cada cliente.");
    expect(hrefs(off)).not.toContain("/clientes?tab=crediario");
    off.unmount();
  });

  it("Venda condicional: só com o acesso (trava + módulo)", async () => {
    const sem = await montar(<FuncoesDaLoja />, {}, { acesso: false });
    expect(tem(sem, "politica-condicional")).toBe(false);
    expect(todoTexto(sem)).not.toContain("Venda condicional");
    sem.unmount();
  });

  // 18/12/2026 (Perfumaria, fase 2): Vender kits (pdv_settings.kits).
  it("Vender kits: ausente, ligado só na perfumaria; o interruptor grava `kits`", async () => {
    const comum = await montar(<FuncoesDaLoja />, {});
    const chave = () => comum.root.findAll((n) => n.type === "button" && (n.props as any)["data-testid"] === "toggle-kits")[0];
    expect((chave().props as any)["aria-checked"]).toBe(false);
    expect(todoTexto(comum)).toContain("Desligar só tira o menu Kits. Os kits já criados continuam vendendo no Caixa.");
    await act(async () => { (chave().props as any).onClick(); });
    await flush();
    expect(api.save).toHaveBeenCalledWith(LOJA, expect.objectContaining({ kits: true }));
    comum.unmount();

    mockAuthSegmento = "perfumaria";
    const perf = await montar(<FuncoesDaLoja />, {}, { modulos: ["kits"] });
    const chaveP = perf.root.findAll((n) => n.type === "button" && (n.props as any)["data-testid"] === "toggle-kits")[0];
    expect((chaveP.props as any)["aria-checked"]).toBe(true);
    expect(hrefs(perf)).toContain("/kits");
    perf.unmount();

    const desligada = await montar(<FuncoesDaLoja />, { kits: false });
    expect(hrefs(desligada)).not.toContain("/kits");
    desligada.unmount();
    mockAuthSegmento = null;
  });

  it("Comandas usa os rótulos reais do Caixa", async () => {
    const tree = await montar(<FuncoesDaLoja />, {});
    expect(todoTexto(tree)).toContain("“Adicionar à comanda” e “Comandas”");
    expect(todoTexto(tree)).not.toContain("Fechar comanda");
    tree.unmount();
  });

  it("cada cartão leva o marcador de foco do ajuste dele", async () => {
    const tree = await montar(<FuncoesDaLoja />, { os_enabled: true, crediario_enabled: true });
    expect(marcadores(tree)).toEqual(expect.arrayContaining([
      "configuracoes.crediario", "configuracoes.venda-condicional", "configuracoes.frete-e-entrega", "configuracoes.comandas", "configuracoes.ordem-de-servico",
    ]));
    tree.unmount();
  });
});

// ── Impressão e etiquetas ────────────────────────────────────────────
describe("Impressão e etiquetas", () => {
  const IMPRESSAO = <><BlocoCupom /><BlocoDesenhoEtiqueta /></>;

  it("Cupom: duas linhas, cada uma com o alcance dela (a loja; este computador, só com o cupom automático ligado)", async () => {
    const off = await montar(IMPRESSAO, { auto_print_receipt: false });
    expect(todoTexto(off)).toContain("Vale para Lume Moda");
    expect(tem(off, "impressao-neste-aparelho")).toBe(false);
    off.unmount();
    const on = await montar(IMPRESSAO, { auto_print_receipt: true });
    expect(tem(on, "impressao-neste-aparelho")).toBe(true);
    expect(todoTexto(on)).toMatch(/Vale para este (computador|celular)/);
    expect(marcadores(on)).toEqual(expect.arrayContaining(["configuracoes.imprimir-o-cupom-ao-finalizar", "configuracoes.imprimir-sem-a-janela"]));
    on.unmount();
  });

  it("Desenho da etiqueta: radiogroup com as duas opções, o alvo antigo e o link para as etiquetas", async () => {
    const tree = await montar(IMPRESSAO, { label_design: "editorial", label_size: "99x21" });
    const grupo = tree.root.findAll((n) => (n.props as any).accessibilityRole === "radiogroup");
    expect(grupo.length).toBeGreaterThan(0);
    const radios = ["classico", "editorial"].map((d) => porId(tree, "desenho-etiqueta-" + d)[0]);
    expect(radios.map((r) => r.props.accessibilityRole)).toEqual(["radio", "radio"]);
    expect(radios.map((r) => r.props.accessibilityState.selected)).toEqual([false, true]);
    expect(marcadores(tree)).toContain("configuracoes.desenho-etiqueta");
    expect(hrefs(tree)).toContain("/estoque?aba=etiquetas");
    tree.unmount();
  });

  it("setas do teclado andam entre os desenhos e escolhem (o do fim volta ao começo)", async () => {
    const tree = await montar(IMPRESSAO, { label_design: "classico", label_size: "99x21" });
    const grupo: any = tree.root.findAll((n) => (n.props as any).accessibilityRole === "radiogroup" && typeof (n.props as any).onKeyDown === "function")[0];
    expect(grupo).toBeTruthy();
    const e = { key: "ArrowRight", preventDefault: jest.fn() };
    await act(async () => { grupo.props.onKeyDown(e); });
    await flush();
    expect(e.preventDefault).toHaveBeenCalled();
    expect(api.save.mock.calls[0][1]).toMatchObject({ label_design: "editorial" });
    // outra tecla qualquer não faz nada
    api.save.mockClear();
    await act(async () => { grupo.props.onKeyDown({ key: "a", preventDefault: jest.fn() }); });
    await flush();
    expect(api.save).not.toHaveBeenCalled();
    tree.unmount();
  });

  it("atalho 'QR no cupom e no carnê': só quando o WhatsApp aparece e os papéis existem, e guarda a seção antes de abrir", async () => {
    const sem = await montar(IMPRESSAO, {});
    expect(todoTexto(sem)).not.toContain("QR no cupom e no carnê");
    sem.unmount();
    const tree = await montar(IMPRESSAO, {}, { qr: true });
    expect(todoTexto(tree)).toContain("QR no cupom e no carnê");
    expect(hrefs(tree)).toContain("/whatsapp");
    expect(marcadores(tree)).toContain("configuracoes.qr-no-cupom");
    const link: any = tree.root.findAll((n) => n.type === "a" && (n.props as any).href === "/whatsapp")[0];
    await act(async () => { link.props.onClick({ button: 0, preventDefault: jest.fn() }); });
    const guardado = JSON.parse(window.sessionStorage.getItem("aura:wa-escolhas:v1") || "{}");
    expect(guardado["wa-aba"]).toBe("config");
    expect(guardado["wa-secao"]).toBe("papeis");
    expect(mockPush).toHaveBeenCalledWith("/whatsapp");
    tree.unmount();
  });
});

// ── Foco por linha ───────────────────────────────────────────────────
describe("foco (?foco=): cada LINHA leva o marcador do ajuste", () => {
  it("Caixa e vendas: um marcador por linha visível, nenhum no bloco", async () => {
    const tree = await montar(CAIXA, { caixa_enabled: true, card_fee_enabled: true });
    const m = marcadores(tree);
    ["identificar-a-cliente", "identificar-a-vendedora", "calculadora-de-troco", "vender-sem-estoque", "vale-troca", "vale-presente", "caixa-por-turno", "taxa-da-maquininha", "cupons-de-desconto"]
      .forEach((a) => expect(m).toContain("configuracoes." + a));
    expect(m).not.toContain("configuracoes.cobrar-mais-no-cartao");
    // cada marcador uma vez só
    expect(new Set(m).size).toBe(m.length);
    tree.unmount();
    const comMatcon = await montar(CAIXA, { matcon_enabled: true });
    expect(marcadores(comMatcon)).toContain("configuracoes.cobrar-mais-no-cartao");
    comMatcon.unmount();
  });
});

// ── A fila de gravação é por empresa ─────────────────────────────────
describe("fila de pdv_settings por empresa (módulo)", () => {
  function Harness({ saida, chave }: { saida: any; chave: string }) {
    saida[chave] = useSalvarPdvSettings();
    return null;
  }

  async function dois() {
    mockAuth = { token: "t", isStaff: false, isDemo: false, user: { id: "u1" }, company: { id: LOJA } };
    api.get.mockResolvedValue({ settings: { require_customer: false, require_seller: false } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const saida: any = {};
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<QueryClientProvider client={qc}><Harness saida={saida} chave="a" /><Harness saida={saida} chave="b" /></QueryClientProvider>);
    });
    await flush();
    return { saida, tree, qc };
  }

  it("dois PUTs da mesma empresa de duas instâncias nunca correm em paralelo, e o segundo parte do cache do primeiro", async () => {
    const soltar: Array<() => void> = [];
    api.save.mockImplementation((_id: string, s: any) => new Promise((res) => { soltar.push(() => res({ settings: s })); }));
    const { saida, tree } = await dois();
    let p1!: Promise<boolean>; let p2!: Promise<boolean>;
    await act(async () => {
      p1 = saida.a.salvar("require_customer", true);
      p2 = saida.b.salvar("require_seller", true);
    });
    await flush();
    // só o primeiro está no ar
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.save.mock.calls[0][1]).toMatchObject({ require_customer: true });
    await act(async () => { soltar[0](); });
    await flush();
    expect(api.save).toHaveBeenCalledTimes(2);
    // o segundo corpo leva o que o primeiro gravou (cache já atualizado), mais a mudança dele
    expect(api.save.mock.calls[1][1]).toMatchObject({ require_customer: true, require_seller: true });
    await act(async () => { soltar[1](); });
    await expect(p1).resolves.toBe(true);
    await expect(p2).resolves.toBe(true);
    tree.unmount();
  });

  it("o otimista continua por instância (a outra só vê depois do PUT) e salvar segue devolvendo Promise<boolean>", async () => {
    const { saida, tree } = await dois();
    let ok!: boolean;
    await act(async () => { ok = await saida.a.salvar("require_customer", true); });
    await flush();
    expect(ok).toBe(true);
    expect(saida.a.display.require_customer).toBe(true);
    expect(saida.b.display.require_customer).toBe(true); // veio pelo cache compartilhado depois do PUT
    api.save.mockRejectedValueOnce({ data: { error: "Erro" } });
    await act(async () => { ok = await saida.b.salvar("require_seller", true); });
    expect(ok).toBe(false);
    tree.unmount();
  });

  it("um PUT que falha não trava a fila da empresa: o próximo parte normal", async () => {
    const { saida, tree } = await dois();
    api.save.mockRejectedValueOnce({ data: { error: "Erro" } });
    await act(async () => { await saida.a.salvar("require_customer", true); });
    await act(async () => { await saida.b.salvar("require_seller", true); });
    await flush();
    expect(api.save).toHaveBeenCalledTimes(2);
    tree.unmount();
  });
});

// ── PR C (29/11/2026): os campos de número do Caixa salvam sozinhos ──
describe("Caixa: % e prazo salvam sozinhos, com o mesmo parsePercent e os mesmos limites", () => {
  const toast = () => require("@/components/Toast").toast;
  // O Desfazer é um <button> de verdade no web: o testID vai como data-testid.
  const desfazerDe = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAll((n) => n.type === "button" && (n.props as any)["data-testid"] === id)[0].props.onClick();
  const digitarESair = async (tree: renderer.ReactTestRenderer, id: string, texto: string) => {
    await act(async () => { porId(tree, id)[0].props.onChangeText(texto); });
    await act(async () => { porId(tree, id)[0].props.onBlur(); });
    await flush();
  };

  it("alíquotas da maquininha: vírgula vale, grava ao sair e mostra 'Salvo'; só se mudou", async () => {
    const tree = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 2, card_fee_debit_pct: 1 });
    await digitarESair(tree, "card-fee-debit", "1"); // igual ao salvo
    expect(api.save).not.toHaveBeenCalled();
    await digitarESair(tree, "card-fee-credit", "3,5");
    expect(api.save.mock.calls[0][1]).toMatchObject({ card_fee_credit_pct: 3.5, card_fee_debit_pct: 1 });
    expect(todoTexto(tree)).toContain("Salvo");
    expect(tem(tree, "card-fee-credit-desfazer")).toBe(true);
    tree.unmount();
  });

  it("alíquota vazia vale 0, como sempre valeu na maquininha (grava 0)", async () => {
    const tree = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 2 });
    await digitarESair(tree, "card-fee-credit", "");
    expect(api.save.mock.calls[0][1]).toMatchObject({ card_fee_credit_pct: 0 });
    tree.unmount();
  });

  it("Desfazer volta a alíquota ao valor de quando entrou no campo e grava", async () => {
    const tree = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 2, card_fee_debit_pct: 1 });
    await act(async () => { porId(tree, "card-fee-credit")[0].props.onFocus(); });
    await digitarESair(tree, "card-fee-credit", "3,5");
    await act(async () => { desfazerDe(tree, "card-fee-credit-desfazer"); });
    await flush();
    const corpos = api.save.mock.calls.map((c) => c[1]);
    expect(corpos[corpos.length - 1]).toMatchObject({ card_fee_credit_pct: 2 });
    expect(todoTexto(tree)).toContain("Voltou ao anterior");
    tree.unmount();
  });

  it("o save que falha não mostra toast: o texto fica e o campo diz que vai tentar de novo", async () => {
    api.save.mockRejectedValue({ isNetworkError: true, message: "sem rede" });
    const tree = await montar(<BlocoCartao />, { card_fee_enabled: true, card_fee_credit_pct: 2 });
    await digitarESair(tree, "card-fee-credit", "4");
    expect(toast().error).not.toHaveBeenCalled();
    expect(porId(tree, "card-fee-credit")[0].props.value).toBe("4");
    expect(todoTexto(tree)).toContain("Não deu para salvar. Tentando de novo…");
    await act(async () => { tree.unmount(); });
    await flush();
  });

  it("'No cartão, cobro': grava o % ao sair, mostra o aviso das etiquetas e vazio não grava", async () => {
    const tree = await montar(<BlocoCartao />, { matcon_enabled: true, card_price_enabled: true, card_price_pct: 4 });
    await digitarESair(tree, "pdv-settings-card-price-pct", "12");
    expect(api.save.mock.calls[0][1]).toMatchObject({ card_price_pct: 12 });
    expect(tem(tree, "pdv-settings-card-price-aviso")).toBe(true);
    api.save.mockClear();
    await digitarESair(tree, "pdv-settings-card-price-pct", "");
    expect(api.save).not.toHaveBeenCalled();
    expect(todoTexto(tree)).toContain("Este campo não pode ficar vazio. Voltamos ao que estava salvo.");
    expect(porId(tree, "pdv-settings-card-price-pct")[0].props.value).toBe("12");
    tree.unmount();
  });

  it("taxa de serviço (food): vazio vale 0", async () => {
    const tree = await montar(<BlocoRestaurante />, { food_service_fee_pct: 10 }, { food: true });
    await digitarESair(tree, "food-service-fee", "");
    expect(api.save.mock.calls[0][1]).toMatchObject({ food_service_fee_pct: 0 });
    tree.unmount();
  });

  it("prazo do vale-troca: os atalhos gravam na hora; o campo livre salva sozinho e o Desfazer volta ao prazo de antes", async () => {
    const tree = await montar(<BlocoNoFechamento />, { vale_troca_enabled: true, vale_troca_prazo_dias: 30 });
    await act(async () => { porId(tree, "vale-troca-prazo-atalho-15")[0].props.onPress(); });
    await flush();
    expect(api.save.mock.calls[0][1]).toMatchObject({ vale_troca_prazo_dias: 15 });
    api.save.mockClear();
    await act(async () => { porId(tree, "vale-troca-prazo-livre")[0].props.onFocus(); });
    await digitarESair(tree, "vale-troca-prazo-livre", "45");
    expect(api.save.mock.calls[0][1]).toMatchObject({ vale_troca_prazo_dias: 45 });
    expect(tem(tree, "vale-troca-prazo-livre-desfazer")).toBe(true);
    await act(async () => { desfazerDe(tree, "vale-troca-prazo-livre-desfazer"); });
    await flush();
    const corpos = api.save.mock.calls.map((c) => c[1]);
    expect(corpos[corpos.length - 1]).toMatchObject({ vale_troca_prazo_dias: 15 });
    tree.unmount();
  });

  it("prazo do vale-troca fora de 1 a 365 não grava e diz o limite", async () => {
    const tree = await montar(<BlocoNoFechamento />, { vale_troca_enabled: true, vale_troca_prazo_dias: 30 });
    await digitarESair(tree, "vale-troca-prazo-livre", "400");
    expect(api.save).not.toHaveBeenCalled();
    expect(todoTexto(tree)).toContain("Use um número de 1 a 365 dias.");
    tree.unmount();
  });

  it("vale-presente nasce ligado com 12 meses; desligar grava na hora e tira a validade", async () => {
    const tree = await montar(<BlocoNoFechamento />, {});
    expect(porId(tree, "toggle-vale-presente")[0].props.value).toBe(true);
    expect(porId(tree, "vale-presente-validade-12")[0].props.accessibilityState.selected).toBe(true);
    expect(todoTexto(tree)).toContain("Vender e receber vale-presente no Caixa");
    expect(todoTexto(tree)).toContain("O vale-presente pode ser usado por 12 meses depois da venda. Salva sozinho.");
    await act(async () => { porId(tree, "toggle-vale-presente")[0].props.onValueChange(false); });
    await flush();
    expect(api.save.mock.calls[0][1]).toMatchObject({ vale_presente_enabled: false });
    expect(tem(tree, "vale-presente-validade")).toBe(false);
    expect(todoTexto(tree)).toContain("A loja para de vender. Quem já tem vale-presente continua usando.");
    tree.unmount();
  });

  it("validade do vale-presente: atalho grava na hora; \"Outro\" salva sozinho, com Desfazer; fora de 1 a 60 não grava", async () => {
    const tree = await montar(<BlocoNoFechamento />, { vale_presente_enabled: true, vale_presente_validade_meses: 12 });
    await act(async () => { porId(tree, "vale-presente-validade-6")[0].props.onPress(); });
    await flush();
    expect(api.save.mock.calls[0][1]).toMatchObject({ vale_presente_validade_meses: 6 });
    api.save.mockClear();
    await act(async () => { porId(tree, "vale-presente-validade-livre")[0].props.onFocus(); });
    await digitarESair(tree, "vale-presente-validade-livre", "18");
    expect(api.save.mock.calls[0][1]).toMatchObject({ vale_presente_validade_meses: 18 });
    expect(todoTexto(tree)).toContain("O vale-presente pode ser usado por 18 meses depois da venda. Salva sozinho.");
    await act(async () => { desfazerDe(tree, "vale-presente-validade-livre-desfazer"); });
    await flush();
    const corpos = api.save.mock.calls.map((c) => c[1]);
    expect(corpos[corpos.length - 1]).toMatchObject({ vale_presente_validade_meses: 6 });
    api.save.mockClear();
    await digitarESair(tree, "vale-presente-validade-livre", "61");
    expect(api.save).not.toHaveBeenCalled();
    expect(todoTexto(tree)).toContain("Escolha de 1 a 60 meses.");
    tree.unmount();
  });
});

describe("useSalvarPdvSettings: salvar em silêncio e salvarDetalhado", () => {
  function Sonda({ saida }: { saida: { atual?: ReturnType<typeof useSalvarPdvSettings> } }) { saida.atual = useSalvarPdvSettings(); return null; }
  async function montarSonda() {
    mockAuth = { token: "t", isStaff: false, isDemo: false, consolidatedView: false, user: { id: "u1" }, company: { id: LOJA, name: "Lume Moda" } };
    api.get.mockResolvedValue({ settings: {} });
    const saida: { atual?: ReturnType<typeof useSalvarPdvSettings> } = {};
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><Sonda saida={saida} /></QueryClientProvider>); });
    await flush();
    return { saida, tree };
  }

  it("salvar com {silencioso:true} não mostra toast no erro (e devolve false)", async () => {
    const { saida, tree } = await montarSonda();
    api.save.mockRejectedValueOnce({ data: { error: "Recusado" }, status: 422 });
    let ok = true;
    await act(async () => { ok = await saida.atual!.salvar("require_customer", true, { silencioso: true }); });
    expect(ok).toBe(false);
    expect(require("@/components/Toast").toast.error).not.toHaveBeenCalled();
    // sem a opção, o toast de sempre
    api.save.mockRejectedValueOnce({ data: { error: "Recusado" }, status: 422 });
    await act(async () => { await saida.atual!.salvar("require_customer", true); });
    expect(require("@/components/Toast").toast.error).toHaveBeenCalledWith("Recusado");
    tree.unmount();
  });

  it("salvarDetalhado: ok, recusa (4xx, com a frase do servidor) e rede/5xx (tentar de novo)", async () => {
    const { saida, tree } = await montarSonda();
    let r: any;
    await act(async () => { r = await saida.atual!.salvarDetalhado("require_customer", true); });
    expect(r).toEqual({ ok: true });
    api.save.mockRejectedValueOnce({ status: 422, data: { error: "Alíquota inválida." } });
    await act(async () => { r = await saida.atual!.salvarDetalhado("card_fee_credit_pct", 500); });
    expect(r).toEqual({ ok: false, tipo: "servidor", mensagem: "Alíquota inválida." });
    api.save.mockRejectedValueOnce({ status: 503, data: {} });
    await act(async () => { r = await saida.atual!.salvarDetalhado("card_fee_credit_pct", 5); });
    expect(r.ok).toBe(false);
    expect(r.tipo).toBe("rede");
    expect(require("@/components/Toast").toast.error).not.toHaveBeenCalled();
    tree.unmount();
  });
});
