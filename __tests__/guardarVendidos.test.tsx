// ============================================================
// Guardar os vendidos (2.3, 30/12/2026): a lista, guardar um, guardar sem um
// deles, a partir da venda, e quem não mexe no Estoque.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockPush = jest.fn(); const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: mockPush, replace: mockReplace, canGoBack: () => false }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
let mockConsulta = false; let mockModulos: Set<string>;
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));
let mockConfig: any;
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockConfig }) }));
const mockListar = jest.fn(); const mockGuardar = jest.fn(); const mockAtualizar = jest.fn();
jest.mock("@/services/semCadastroApi", () => ({ semCadastroApi: { listar: (...a: any[]) => mockListar(...a), guardar: (...a: any[]) => mockGuardar(...a) } }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { updateProduct: (...a: any[]) => mockAtualizar(...a) } }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ children }: any) => children }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TelaDosVendidos } from "@/components/vendidos/TelaDosVendidos";
import { GuardarDepoisDaVenda, GuardarDoDetalhe } from "@/components/vendidos/ConviteDeGuardar";
import { LinkDosVendidos } from "@/components/vendidos/LinkDosVendidos";
import { LinhaVendasSemCadastro } from "@/components/vendidos/LinhaVendasSemCadastro";
import { MOD_VENDIDOS, quandoFoi } from "@/utils/vendidosSemCadastro";
import { toast } from "@/components/Toast";

const AGORA = new Date("2027-01-07T15:00:00-03:00");
const V = (n: number, em: string) => ({ sale_id: "venda-" + n, item_id: "item-" + n, em });
const GRUPOS = [
  { chave: "vestido|129", nome: "vestido", preco: 129, vezes: 3, vendas: [V(1, "2027-01-07T09:00:00-03:00"), V(2, "2027-01-06T16:30:00-03:00"), V(3, "2027-01-06T11:05:00-03:00")] },
  { chave: "|45", nome: null, preco: 45, vezes: 1, vendas: [V(4, "2027-01-06T10:00:00-03:00")] },
  { chave: "cinto|60", nome: "cinto", preco: 60, vezes: 1, vendas: [V(5, "2027-01-05T10:00:00-03:00")] },
];

let host: HTMLDivElement; let root: any;
const um = (id: string) => host.querySelector(`[data-testid="${id}"]`) as any;
const todos = (id: string) => Array.from(host.querySelectorAll(`[data-testid="${id}"]`)) as any[];
const espera = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const clicar = async (no: any) => { await act(async () => { no.click(); }); await espera(); };
const escrever = (id: string, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(um(id), v);
  um(id).dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAuth = { company: { id: "loja-a" }, isDemo: false, consolidatedView: false };
  mockConsulta = false; mockModulos = new Set(["pdv", "estoque", MOD_VENDIDOS]); mockConfig = { venda_sem_cadastro: true };
  mockListar.mockResolvedValue({ total_vendas: 5, grupos: GRUPOS });
  mockGuardar.mockResolvedValue({ product_id: "produto-1", ligadas: 3 });
  mockAtualizar.mockResolvedValue({});
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("quando foi: por dia, do mais novo para o mais antigo", () => {
  expect(quandoFoi(GRUPOS[0].vendas.map((v) => v.em), AGORA)).toBe("hoje, 9h · ontem, 11h05 e 16h30");
  expect(quandoFoi(["2027-01-04T10:00:00-03:00"], AGORA)).toBe("seg, 4 de jan, 10h");
});

describe("a lista", () => {
  const tela = <TelaDosVendidos companyId="loja-a" loja="Loja" />;

  test("a repetida em destaque, a sem nome só com o valor", async () => {
    await montar(tela);
    expect(um("vendidos-titulo").textContent).toBe("5 vendas sem cadastro.");
    expect(host.textContent).toContain("Guarde cada uma como produto. Nome e preço você acerta depois.");
    expect(um("vendido-repetido").textContent).toContain("vendida 3 vezes");
    expect(um("vendido-repetido").textContent).toContain("Guardar no estoque");
    expect(todos("vendido")[1].textContent).toContain("R$ 45,00");
    expect(todos("vendido")[1].textContent).toContain("sem descrição");
  });

  test("um toque guarda com o nome da venda, liga as três e tira da lista", async () => {
    await montar(tela);
    mockListar.mockResolvedValue({ total_vendas: 2, grupos: GRUPOS.slice(1) });
    await clicar(todos("vendido-guardar")[0]);
    expect(mockGuardar).toHaveBeenCalledWith("loja-a", { item_ids: ["item-1", "item-2", "item-3"], nome: "vestido" });
    expect(mockAtualizar).not.toHaveBeenCalled();
    expect(um("vendidos-titulo").textContent).toBe("2 vendas sem cadastro.");
    expect(toast.success).toHaveBeenCalledWith('"vestido" guardado no Estoque.');
  });

  test("tirar uma das vendas, mudar nome e preço, pôr a quantidade", async () => {
    await montar(tela);
    await clicar(todos("vendido-abrir")[0]);
    expect(um("guardar-preco").value).toBe("129,00");
    await clicar(um("guardar-venda-item-3"));
    await escrever("guardar-nome", "vestido azul");
    await escrever("guardar-preco", "139,90");
    await escrever("guardar-quantidade", "4");
    await clicar(um("guardar-confirmar"));
    expect(mockGuardar).toHaveBeenCalledWith("loja-a", { item_ids: ["item-1", "item-2"], nome: "vestido azul", preco: 139.9 });
    expect(mockAtualizar).toHaveBeenCalledWith("loja-a", "produto-1", { stock_qty: 4 });
    expect(um("folha-guardar")).toBeNull();
  });

  test("sem nome: abre para a pessoa dar um, e não guarda sem ele", async () => {
    await montar(tela);
    await clicar(todos("vendido-guardar")[1]);
    expect(mockGuardar).not.toHaveBeenCalled();
    expect(um("guardar-nome").value).toBe("");
    await clicar(um("guardar-confirmar"));
    expect(um("guardar-nome-erro").textContent).toBe("Dê um nome ao produto.");
    expect(mockGuardar).not.toHaveBeenCalled();
  });

  test("nenhuma venda marcada: não guarda", async () => {
    await montar(tela);
    await clicar(todos("vendido-abrir")[0]);
    for (const n of [1, 2, 3]) await clicar(um("guardar-venda-item-" + n));
    await clicar(um("guardar-confirmar"));
    expect(um("guardar-erro").textContent).toBe("Escolha ao menos uma venda.");
    expect(mockGuardar).not.toHaveBeenCalled();
  });

  test("o servidor recusa: a frase dele, e nada some", async () => {
    mockGuardar.mockRejectedValue(Object.assign(new Error("x"), { data: { code: "X", error: "Essa venda já foi guardada em outro produto." } }));
    await montar(tela);
    await clicar(todos("vendido-guardar")[0]);
    expect(toast.error).toHaveBeenCalledWith("Essa venda já foi guardada em outro produto.");
    expect(um("vendidos-titulo").textContent).toBe("5 vendas sem cadastro.");
  });

  test("quantidade que falhou: o produto existe, e a pessoa fica sabendo", async () => {
    mockAtualizar.mockRejectedValue(new Error("x"));
    await montar(tela);
    await clicar(todos("vendido-abrir")[2]);
    await escrever("guardar-quantidade", "2");
    await clicar(um("guardar-confirmar"));
    expect(toast.info).toHaveBeenCalledWith('"cinto" foi guardado, mas a quantidade não. Acerte no Estoque.');
  });

  test("vazia e sem internet", async () => {
    mockListar.mockResolvedValue({ total_vendas: 0, grupos: [] });
    await montar(tela);
    expect(um("vendidos-titulo").textContent).toBe("Nenhuma venda sem cadastro.");
    await act(async () => { root.unmount(); }); root = createRoot(host);
    mockListar.mockRejectedValue(new Error("rede"));
    await montar(tela);
    expect(um("vendidos-falhou")).toBeTruthy();
  });
});

describe("a partir da venda", () => {
  const item = (nome: string | null, itemId?: string, price = 129) => ({ semCadastro: { nome }, itemId, price });
  const convite = (itens: any[]) => <GuardarDepoisDaVenda companyId="loja-a" saleId="venda-1" itens={itens} />;

  test("depois da venda: guarda num toque e o convite some", async () => {
    await montar(convite([item("vestido", "item-1"), { price: 10 }]));
    expect(todos("guardar-da-venda")).toHaveLength(1);
    expect(um("guardar-da-venda").textContent).toContain('Guardar "vestido, R$ 129,00" como produto');
    await clicar(um("guardar-da-venda"));
    expect(mockGuardar).toHaveBeenCalledWith("loja-a", { item_ids: ["item-1"], nome: "vestido" });
    expect(um("guardar-da-venda")).toBeNull();
  });

  test("ainda só no computador (sem a linha gravada): não convida", async () => {
    await montar(convite([item("vestido")]));
    expect(host.textContent).toBe("");
  });

  test("detalhe da venda: só na linha sem cadastro que ainda não virou produto", async () => {
    const d = (extra: any) => <GuardarDoDetalhe companyId="loja-a" saleId="venda-1" item={{ id: "item-1", product_id: null, sem_cadastro: true, nome: null, preco: 45, em: "2027-01-06T10:00:00-03:00", ...extra }} />;
    await montar(d({}));
    await clicar(um("detalhe-guardar"));
    expect(um("folha-guardar")).toBeTruthy();
    for (const extra of [{ product_id: "p1" }, { sem_cadastro: undefined }]) {
      await act(async () => { root.unmount(); }); root = createRoot(host);
      await montar(d(extra));
      expect(um("detalhe-guardar")).toBeNull();
    }
  });
});

describe("quem não mexe no Estoque não vê 'Guardar'", () => {
  const cenas: [string, () => void][] = [
    ["sem a permissão", () => { mockModulos = new Set(["pdv"]); }],
    ["só consulta", () => { mockConsulta = true; }],
    ["demonstração", () => { mockAuth = { ...mockAuth, isDemo: true }; }],
  ];
  for (const [nome, preparar] of cenas) {
    test(nome, async () => {
      preparar();
      await montar(<>
        <GuardarDepoisDaVenda companyId="loja-a" saleId="venda-1" itens={[{ semCadastro: { nome: "vestido" }, itemId: "item-1", price: 129 }]} />
        <GuardarDoDetalhe companyId="loja-a" saleId="venda-1" item={{ id: "item-1", product_id: null, sem_cadastro: true, nome: "vestido", preco: 129, em: "" }} />
        <LinkDosVendidos />
      </>);
      expect(host.textContent).toBe("");
      expect(mockListar).not.toHaveBeenCalled();
    });
  }
});

describe("o caminho no Estoque", () => {
  test("com alguma, leva à lista; chave desligada nem pergunta ao servidor", async () => {
    await montar(<LinkDosVendidos />);
    expect(host.textContent).toContain("5 vendas sem cadastro");
    await clicar(um("estoque-vendidos"));
    expect(mockPush).toHaveBeenCalledWith("/estoque/vendidos-sem-cadastro");
    await act(async () => { root.unmount(); }); root = createRoot(host);
    mockListar.mockClear(); mockConfig = {};
    await montar(<LinkDosVendidos />);
    expect(host.textContent).toBe("");
    expect(mockListar).not.toHaveBeenCalled();
  });
});

describe("a linha nos relatórios", () => {
  const dados = { nome: "Vendas sem cadastro", vendas: 5, valor: 492, itens: [{ nome: "vestido", preco: 129, vendas: 3, valor: 387 }, { nome: null, preco: 45, vendas: 1, valor: 45 }] };
  test("conta vendas, abre o que foi digitado e leva para guardar", async () => {
    await montar(<LinhaVendasSemCadastro dados={dados} />);
    expect(host.textContent).toBe("Vendas sem cadastro5 vendasR$ 492,00");
    await clicar(um("relatorio-sem-cadastro-abrir"));
    expect(host.textContent).toContain("vestido, R$ 129,003 vendasR$ 387,00");
    expect(host.textContent).toContain("R$ 45,00 · sem descrição1 venda");
    await clicar(um("relatorio-sem-cadastro-guardar"));
    expect(mockPush).toHaveBeenCalledWith("/estoque/vendidos-sem-cadastro");
  });
  test("nenhuma, ou servidor antigo: nada aparece", async () => {
    for (const d of [undefined, null, { vendas: 0, valor: 0 }]) {
      await montar(<LinhaVendasSemCadastro dados={d as any} />);
      expect(host.textContent).toBe("");
    }
  });
});
