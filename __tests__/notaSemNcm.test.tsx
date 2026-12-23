// ============================================================
// Nota pendente por falta de NCM (22/12/2026): o NCM se resolve onde a nota
// parou. Âmbar, com o produto pelo nome, nunca "Falha".
//   1. o bloco: Gerar, digitar, tabela oficial, salvar e emitir num toque;
//   2. onde ele aparece: venda concluída, faixa, lista de Notas, troca;
//   3. regras de utils/notaSemNcm.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
const mockFalta = jest.fn(); const mockConsultar = jest.fn(); const mockSalvar = jest.fn(); const mockReemitir = jest.fn();
jest.mock("@/services/ncmApi", () => ({ ncmApi: { oQueFalta: (...a: any[]) => mockFalta(...a), consultar: (...a: any[]) => mockConsultar(...a), salvar: (...a: any[]) => mockSalvar(...a) } }));
jest.mock("@/services/salesApi", () => ({ salesApi: { reemitTrocaFiscal: (...a: any[]) => mockReemitir(...a) } }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ token: "t", company: { id: "loja-a" } }) }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test" }));
const mockEmit = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { emit: (...a: any[]) => mockEmit(...a), get: jest.fn() } }));
let mockConsulta = false; let mockModulos = new Set(["estoque", "pdv"]);
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Step5Success } from "@/components/screens/pdv/troca/Step5Success";
import { NfceActions } from "@/components/screens/pdv/NfceActions";
import { FaixaDaVendaAnterior } from "@/components/screens/pdv/FaixaDaVendaAnterior";
import { EmissionRow } from "@/components/screens/nfe/shared";
import { chaveDaNotaDaVenda, estadoDaNota, tentarDeNovo, __zerarNotasParaTestes } from "@/services/emissaoDaNfce";
import { notaPrendeAFaixa, podeDispensar } from "@/utils/faixaDaVendaAnterior";
import { NotaPendente, __esquecerTabela } from "@/components/nfe55/NotaPendente";
import { avisoDoNcm, corpoDaPendente, descricaoOficial, esperaNcm, idDoCadastro, semNcmDoErro, soOQueFalta } from "@/utils/notaSemNcm";
import { toast } from "@/components/Toast";

const SALE = "0f6c1d2e-aaaa-4bbb-8ccc-000000001048"; const TENIS = "11111111-2222-4333-8444-555555555555";
const FRASE = 'A nota ficou pendente: falta o NCM de "Tênis". Preencha no cadastro do produto e emita a nota.';
const erro = (frase = FRASE, produtos: any[] = [{ product_id: TENIS, nome: "Tênis" }]) => Object.assign(new Error(frase), { data: { error: frase, code: "NFCE_PRODUTO_SEM_NCM", produtos, nfce: { id: "nota-1" } } });
const id = (n: number) => TENIS.slice(0, -1) + n;
const BASE = { companyId: "loja-a", saleId: SALE, items: [{ product_id: TENIS, product_name: "Tênis", quantity: 1, unit_price: 80 }], total: 80, chave: chaveDaNotaDaVenda(SALE) };
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }, { deep: false });
const micro = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n !== "object") return String(n);
  return Array.isArray(n) ? n.map(texto).join("") : texto(n.children);
}
async function vendaConcluida() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<NfceActions {...BASE} autoEmit />); await micro(); });
  return t;
}

const TABELA: Record<string, string> = {
  "64041100": "Calçado com sola exterior de borracha > Calçado para esporte; tênis, basquetebol",
  "42022100": "Baús para viagem, bolsas de mão > Bolsas, mesmo com tiracolo > Com a superfície exterior de couro natural ou reconstituído",
  "42022210": "Baús para viagem, bolsas de mão > Bolsas, mesmo com tiracolo > Com a superfície exterior de folhas de plástico ou de matérias têxteis > De folhas de plástico",
  "42022220": "Baús para viagem, bolsas de mão > Bolsas, mesmo com tiracolo > De matérias têxteis",
  "73181500": "Parafusos, pinos ou pernos, roscados > Outros parafusos",
};
const PARAFUSO = { product_id: null, nome: "Peça X" };
const lista = (...produtos: any[]) => mockFalta.mockImplementation(() => Promise.resolve({ nota: { id: "nota-1", status: "pendente" }, produtos }));
const AUTORIZADA = { nfce: { id: "n1", numero: 900, status: "autorizada", pdf_url: "x" }, pdf_url: "x" };

beforeEach(() => {
  jest.clearAllMocks(); __zerarNotasParaTestes(); __esquecerTabela(); mockConsulta = false; mockModulos = new Set(["estoque", "pdv"]);
  mockEmit.mockReset().mockImplementation(() => Promise.reject(erro()));
  lista({ product_id: TENIS, nome: "Tênis", material: "Tecido" });
  mockConsultar.mockReset().mockImplementation((n: string) => Promise.resolve({ ncm: n, existe: n in TABELA, descricao: TABELA[n] || null }));
  mockSalvar.mockReset().mockImplementation(() => Promise.resolve({ salvos: [], ja_tinham: [], nao_achados: [] }));
});

async function bloco(props: any = {}) {
  const onEmitir = props.onEmitir || jest.fn(() => Promise.resolve(912));
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<NotaPendente companyId="loja-a" nfceId="nota-1" saleId={SALE} {...props} onEmitir={onEmitir} />); await micro(); });
  return { t, onEmitir };
}
const tocar = (t: renderer.ReactTestRenderer, id: string, n = 0) => act(async () => { porId(t, id)[n].props.onPress(); await micro(); });
const digitar = (t: renderer.ReactTestRenderer, v: string, n = 0) => act(async () => { porId(t, "ncm-campo")[n].props.onChangeText(v); await micro(); });
const travado = (t: renderer.ReactTestRenderer) => porId(t, "nota-pendente-emitir")[0].props.disabled;

describe("o NCM se resolve no bloco", () => {
  it("nada vem preenchido; 'Gerar' mostra a descrição oficial e um toque salva e emite", async () => {
    const { t, onEmitir } = await bloco();
    expect(porId(t, "ncm-campo")[0].props.value).toBe("");
    expect(travado(t)).toBe(true);
    await tocar(t, "ncm-gerar");
    expect(porId(t, "ncm-campo")[0].props.value).toBe("64041100");
    expect(texto(t.toJSON())).toContain("Na tabela oficial:Calçado com sola exterior de borrachaCalçado para esporte; tênis, basquetebol");
    expect(mockSalvar).not.toHaveBeenCalled();
    await tocar(t, "nota-pendente-emitir");
    expect(mockSalvar).toHaveBeenCalledWith("loja-a", { sale_id: SALE, nfce_id: "nota-1", itens: [{ product_id: TENIS, ncm: "64041100", origem: "sugestao" }] });
    expect(onEmitir).toHaveBeenCalledWith({ avulsos: [], salvos: 1 });
    expect(texto(t.toJSON())).toContain("Nota fiscal #912 emitida.NCM salvo no produto. Vale para as próximas vendas.");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("bolsa: pergunta só o material, mostra as opções com o código e não escolhe por ninguém", async () => {
    lista({ product_id: TENIS, nome: "Bolsa" });
    const { t } = await bloco();
    await tocar(t, "ncm-gerar");
    expect(texto(t.toJSON())).toContain("De que material é?");
    expect(porId(t, "ncm-campo")[0].props.value).toBe("");
    expect(texto(t.toJSON())).toContain("Couro · 42022100");
    await tocar(t, "ncm-opcao-couro");
    expect(porId(t, "ncm-campo")[0].props.value).toBe("42022100");
    expect(porId(t, "ncm-opcoes")).toHaveLength(0);
  });

  it("opção que não está na tabela oficial não aparece", async () => {
    lista({ product_id: TENIS, nome: "Bolsa" });
    mockConsultar.mockImplementation((n: string) => Promise.resolve({ ncm: n, existe: n === "42022100", descricao: "a > b" }));
    const { t } = await bloco();
    await tocar(t, "ncm-gerar");
    expect(porId(t, "ncm-opcao-couro")).toHaveLength(1);
    expect(porId(t, "ncm-opcao-sintetico")).toHaveLength(0);
  });

  it("nome que não reconhece: sem 'Gerar', com onde achar o número", async () => {
    lista({ product_id: TENIS, nome: "Peça X" });
    const { t } = await bloco();
    expect(porId(t, "ncm-gerar")).toHaveLength(0);
    expect(texto(t.toJSON())).toContain("Está na nota do fornecedor, ao lado do nome do produto.");
  });

  it("digitado: conta o que falta, e código fora da tabela não passa", async () => {
    const { t, onEmitir } = await bloco();
    await digitar(t, "6404.110");
    expect(porId(t, "ncm-campo")[0].props.value).toBe("6404110");
    expect(texto(t.toJSON())).toContain("Falta 1 número.");
    await digitar(t, "99999999");
    expect(texto(t.toJSON())).toContain("Esse NCM não existe na tabela oficial. Confira na nota do fornecedor.");
    expect(travado(t)).toBe(true);
    await digitar(t, "64041100");
    await tocar(t, "nota-pendente-emitir");
    expect(mockSalvar.mock.calls[0][1].itens[0].origem).toBe("digitado");
    expect(onEmitir).toHaveBeenCalledTimes(1);
  });

  it("mexer no campo sem mudar o número não apaga o que a sugestão supôs", async () => {
    lista({ product_id: TENIS, nome: "Vestido midi" });
    mockConsultar.mockImplementation((n: string) => Promise.resolve({ ncm: n, existe: true, descricao: "Vestidos > De fibras sintéticas" }));
    const { t } = await bloco();
    await tocar(t, "ncm-gerar");
    await tocar(t, "ncm-nao-sei");
    const v = porId(t, "ncm-campo")[0].props.value;
    await digitar(t, v + "7891234567895");
    expect(texto(t.toJSON())).toContain("Supomos tecido plano e poliéster: confira antes de emitir.");
    expect(porId(t, "ncm-campo")[0].props.value).toBe(v);
  });

  it("tabela fora do ar: não emite no escuro e deixa tentar de novo", async () => {
    mockConsultar.mockImplementationOnce(() => Promise.reject(new Error("rede")));
    const { t } = await bloco();
    await digitar(t, "64041100");
    expect(texto(t.toJSON())).toContain("Não deu para conferir o NCM agora. Tente de novo.");
    expect(travado(t)).toBe(true);
    await tocar(t, "ncm-conferir-de-novo");
    expect(travado(t)).toBe(false);
  });

  it("vários: todos aparecem, o botão espera o último, e o digitado na venda vale só para a nota", async () => {
    lista(...[1, 2, 3, 4].map((n) => ({ product_id: id(n), nome: "Tênis " + n })), PARAFUSO);
    const { t, onEmitir } = await bloco();
    expect(porId(t, "nota-pendente-produto")).toHaveLength(5);
    expect(texto(t.toJSON())).toContain("Faltam 5 produtos.");
    expect(texto(t.toJSON())).toContain("Item digitado, sem cadastro: o NCM vale só para esta nota.");
    for (const n of [0, 1, 2, 3]) await digitar(t, "64041100", n);
    expect(texto(t.toJSON())).toContain("Falta 1 produto.");
    expect(travado(t)).toBe(true);
    await digitar(t, "73181500", 4);
    await tocar(t, "nota-pendente-emitir");
    expect(mockSalvar.mock.calls[0][1].itens).toHaveLength(4);
    expect(onEmitir).toHaveBeenCalledWith({ avulsos: [{ nome: "Peça X", ncm: "73181500" }], salvos: 4 });
  });

  it("a nota já não espera: o bloco sai da frente", async () => {
    mockFalta.mockImplementation(() => Promise.resolve({ nota: { id: "nota-1", status: "autorizada" }, produtos: [] }));
    const { t } = await bloco();
    expect(t.toJSON()).toBeNull();
    mockFalta.mockImplementation(() => Promise.reject(Object.assign(new Error("Nota nao encontrada"), { status: 404 })));
    expect((await bloco()).t.toJSON()).toBeNull();
  });

  it("só item digitado: nada a salvar, o botão diz 'Emitir a nota'", async () => {
    lista(PARAFUSO);
    const { t } = await bloco();
    await digitar(t, "73181500");
    expect(texto(porId(t, "nota-pendente-emitir")[0].props.children.props.children)).toBe("Emitir a nota");
    await tocar(t, "nota-pendente-emitir");
    expect(mockSalvar).not.toHaveBeenCalled();
  });

  it("não salvou: o que foi preenchido fica na tela e a nota não sai", async () => {
    mockSalvar.mockImplementation(() => Promise.reject(Object.assign(new Error("x"), { data: { code: "NCM_SEM_CONFERENCIA", error: "Não deu para conferir o NCM agora. Tente de novo." } })));
    const { t, onEmitir } = await bloco();
    await tocar(t, "ncm-gerar");
    await tocar(t, "nota-pendente-emitir");
    expect(onEmitir).not.toHaveBeenCalled();
    expect(porId(t, "ncm-campo")[0].props.value).toBe("64041100");
    expect(texto(porId(t, "ncm-erro")[0].props.children)).toContain("Não deu para conferir");
  });

  it("a lista não carregou: pede para tentar de novo, sem deixar emitir", async () => {
    mockFalta.mockImplementationOnce(() => Promise.reject(new Error("rede")));
    const { t } = await bloco();
    expect(porId(t, "nota-pendente-emitir")).toHaveLength(0);
    await tocar(t, "ncm-buscar-de-novo");
    expect(porId(t, "ncm-campo")).toHaveLength(1);
  });

  it.each([["só consulta o estoque", true, ["estoque"]], ["não tem o Estoque", false, ["pdv"]]])("quem %s também resolve, e fica dito que foi a pessoa", async (_n, consulta, modulos) => {
    mockConsulta = consulta as boolean; mockModulos = new Set(modulos as string[]);
    const { t } = await bloco();
    expect(porId(t, "ncm-fica-registrado")).toHaveLength(0);
    await tocar(t, "ncm-gerar");
    expect(porId(t, "ncm-fica-registrado")).toHaveLength(1);
    expect(travado(t)).toBe(false);
  });
});

it("venda concluída: sem 'Falha', com o campo ali mesmo, e o NCM salvo aparece junto da nota", async () => {
  const t = await vendaConcluida();
  const tela = texto(t.toJSON());
  expect(tela).toContain("Nota fiscal pendente");
  expect(tela).toContain("Falta o NCM. Preencha aqui mesmo.Tênis");
  expect(tela).not.toMatch(/Falha|Rejeitada/);
  expect(mockFalta).toHaveBeenCalledWith("loja-a", "nota-1");
  mockEmit.mockImplementation(() => Promise.resolve(AUTORIZADA));
  await tocar(t, "ncm-gerar");
  await tocar(t, "nota-pendente-emitir");
  expect(porId(t, "nota-pendente")).toHaveLength(0);
  expect(texto(t.toJSON())).toContain("NFC-e #900 autorizada");
  expect(porId(t, "nfce-ncm-salvo")).toHaveLength(1);
});

it("o NCM do item digitado acompanha toda tentativa da mesma nota", async () => {
  lista(PARAFUSO);
  const t = await vendaConcluida();
  mockEmit.mockImplementation(() => Promise.reject(new Error("CEST obrigatório")));
  await digitar(t, "73181500");
  await tocar(t, "nota-pendente-emitir");
  const avulsos = [{ nome: "Peça X", ncm: "73181500" }];
  expect(mockEmit.mock.calls.at(-1)![1].ncm_avulsos).toEqual(avulsos);
  expect(porId(t, "nota-pendente")).toHaveLength(0);
  await act(async () => { tentarDeNovo(BASE.chave); await micro(); });
  expect(mockEmit.mock.calls.at(-1)![1].ncm_avulsos).toEqual(avulsos);
});

it("faixa da venda anterior: fica até ver o que falta, e resolve ali", async () => {
  await vendaConcluida();
  expect(notaPrendeAFaixa(estadoDaNota(BASE.chave))).toBe(true);
  expect(podeDispensar(estadoDaNota(BASE.chave))).toBe(false);
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<FaixaDaVendaAnterior token="t" faixa={{ companyId: "loja-a", saleId: SALE, rotulo: "#1048", total: 80, vendaEm: 1 }} />); });
  expect(porId(t, "faixa-nota-pendente")).toHaveLength(1);
  expect(porId(t, "faixa-nota-recusada")).toHaveLength(0);
  expect(porId(t, "faixa-dispensar")).toHaveLength(0);
  await tocar(t, "faixa-ver-motivo");
  expect(porId(t, "ncm-campo")).toHaveLength(1);
  expect(texto(t.toJSON())).not.toContain("não foi aceita");
  expect(porId(t, "nota-pendente-emitir")).toHaveLength(1);
  expect(porId(t, "faixa-tentar-de-novo")).toHaveLength(0);
  expect(porId(t, "faixa-dispensar")).toHaveLength(1);
});

it("lista de notas: 'Pendente' sem número nem 2ª via, com 'Emitir a nota'", () => {
  const onReemit = jest.fn(); const onFechar = jest.fn();
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<EmissionRow emission={{ id: "n1", numero: null, serie: null, tipo: "nfce", status: "pendente", total_nfce: 80, error_message: FRASE, created_at: "2026-12-22T12:00:00Z" } as any} onCancel={jest.fn()} onView={jest.fn()} onReemit={onReemit} />); });
  const tela = texto(t.toJSON());
  expect(tela).toContain("Sem número · NFC-e");
  expect(tela).toContain("Pendente");
  expect(tela).not.toMatch(/Processando|null|2ª via|Ver/);
  act(() => porId(t, "nota-pendente-reemitir")[0].props.onPress());
  expect(onReemit).toHaveBeenCalled();
  expect(tela).toContain('Falta o NCM de "Tênis".');
  expect(tela).not.toContain("cadastro");
  act(() => { t.update(<EmissionRow emission={{ id: "n1", numero: null, serie: null, tipo: "nfce", status: "pendente", total_nfce: 80, error_message: FRASE, created_at: "2026-12-22T12:00:00Z" } as any} onCancel={jest.fn()} onView={jest.fn()} onReemit={onReemit} onFechar={onFechar} bloco={React.createElement("b", null, "BLOCO")} />); });
  expect(texto(t.toJSON())).toContain("BLOCO");
  act(() => porId(t, "nota-pendente-fechar")[0].props.onPress());
  expect(onFechar).toHaveBeenCalled();
  expect(porId(t, "nota-pendente-reemitir")).toHaveLength(0);
});

it("regras: erro, nota gravada, id do cadastro, frases e o corpo da pendente", () => {
  expect(semNcmDoErro(erro())).toEqual([{ product_id: TENIS, nome: "Tênis" }]);
  expect(semNcmDoErro(new Error("x"))).toBeNull();
  expect(esperaNcm({ status: "pendente", error_message: FRASE })).toBe(true);
  expect(esperaNcm({ status: "pendente", error_message: null })).toBe(false);
  expect(esperaNcm({ status: "erro", error_message: FRASE })).toBe(false);
  expect(idDoCadastro(TENIS + "__v1")).toBe(TENIS);
  expect(idDoCadastro("avulso-1")).toBeNull();
  expect(soOQueFalta('A nota ficou pendente: "P" foi digitado na venda, sem cadastro, e está sem NCM. Cadastre no Estoque com o NCM, troque o item na venda e emita a nota.')).toBe('"P" foi digitado na venda, sem cadastro, e está sem NCM.');
  expect(descricaoOficial("Calçado (sapato*) com sola > Outro > De couro.")).toEqual({ posicao: "Calçado com sola", folha: "Outro, de couro" });
  expect(avisoDoNcm("plano", null)).toBe("Supomos tecido plano, não malha: confira.");
  expect(avisoDoNcm("plano", "sintetico")).toBe("Supomos tecido plano e poliéster: confira antes de emitir.");
  expect(avisoDoNcm(null, null)).toBe("");
  expect(corpoDaPendente({ id: "n1", sale_id: SALE, items: [], payment_method: "pix" })).toMatchObject({ nota_pendente_id: "n1", sale_id: SALE });
  expect(corpoDaPendente({ id: "n1", items: '[{"product_id":"p"}]', payment_method: "pix" })).toMatchObject({ nota_pendente_id: "n1", items: [{ product_id: "p" }], payment_method: "pix" });
  expect(corpoDaPendente({ id: "n1", items: [], payment_method: '[{"method":"pix","value":8}]' }).payments).toEqual([{ method: "pix", value: 8 }]);
  expect(toast.error).not.toHaveBeenCalled();
});

describe("troca concluída com a devolução pendente", () => {
  const origem = (e: any = {}) => ({ origin_sale_id: SALE, strategy: "devolucao_55", status: "pendente", error: FRASE, produtos: [{ product_id: TENIS, nome: "Tênis" }], nfce_id: "nota-1", ...e });
  async function troca(per_origin: any[]) {
    let t!: renderer.ReactTestRenderer;
    await act(async () => {
      t = renderer.create(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Step5Success companyId="loja-a" selectedSales={[]} returnedValue={80} newValue={0} netAmount={-80} paymentSplits={[]} onClose={jest.fn()} onNew={jest.fn()}
            result={{ sale: { id: "s1" }, new_items: [], fiscal: { per_origin } } as any} />
        </QueryClientProvider>,
      );
      await micro();
    });
    return t;
  }

  it("resolve no aviso, pela rota que existe, e as outras origens ficam como estavam", async () => {
    mockReemitir.mockResolvedValue({ fiscal: { per_origin: [origem({ status: "autorizada", error: null })] } });
    const t = await troca([origem(), origem({ origin_sale_id: "v2", status: "autorizada", error: null })]);
    expect(texto(t.toJSON())).not.toContain("Reemitir nota");
    expect(mockFalta).toHaveBeenCalledWith("loja-a", "nota-1");
    await tocar(t, "ncm-gerar");
    await tocar(t, "nota-pendente-emitir");
    expect(mockReemitir).toHaveBeenCalledWith("loja-a", "s1", []);
    expect(porId(t, "nota-pendente")).toHaveLength(0);
    expect(texto(t.toJSON())).toContain("Fiscal origem 2");
    expect(toast.success).toHaveBeenCalledWith("NCM salvo no produto. Vale para as próximas vendas.");
  });

  it("outra nota da troca falhou: 'Reemitir nota' continua", async () => {
    const t = await troca([origem(), origem({ origin_sale_id: "v2", status: "falha", error: "x" })]);
    expect(texto(t.toJSON())).toContain("Reemitir nota");
    expect(porId(t, "nota-pendente-emitir")).toHaveLength(1);
  });
});
