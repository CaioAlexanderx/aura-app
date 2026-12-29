// ============================================================
// 29/12/2026 (QA qa-pf-01): o item que a cliente leva na Troca sai do
// estoque como numa venda, e entrava vencido sem aviso.
//   1. tocar e "+" que alcançam o lote vencido: o aviso do Caixa
//   2. "Não vender" deixa como estava; "no prazo" soma e não repete
//   3. "Não deixar vender": só "Entendi"
//   4. controle desligado: nenhuma chamada
//   5. o mesmo item avulso e dentro de kit soma
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children }: any) => children }));
jest.mock("@/components/VariantPickerModal", () => ({ VariantPickerModal: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "co-1", segment: null } }) }));
let mockSettings: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockSettings, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn() } }));
// GET /kits/:id: o kit leva 1 perfume.
const mockRequest = jest.fn((..._a: any[]) => Promise.resolve({ kit: { id: "k1", itens: [
  { product_id: "p1", variant_id: null, nome: "Perfume", apresentacao: null, quantidade: "1" },
] } }));
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), companiesApi: {} }));
let mockComKit = false;
const mockDoCaixa = jest.fn((..._a: any[]) => Promise.resolve({ controle: true, vencido_no_caixa: "avisa", itens: [
  ...(mockComKit ? [{ product_id: "k1", variant_id: null, antes_do_vencido: 1, lote: "H2207", validade: "2026-11-30", vencidas: 1, kit: true }] : []),
  { product_id: "p1", variant_id: null, antes_do_vencido: 1, lote: "H2207", validade: "2026-11-30", vencidas: 4 },
] }));
jest.mock("@/services/validadesApi", () => ({ validadesApi: { doCaixa: (...a: any[]) => mockDoCaixa(...a) } }));

import { Step3NewItems } from "@/components/screens/pdv/troca/Step3NewItems";
import type { NewEntry } from "@/components/screens/pdv/troca/types";

let host: HTMLDivElement;
let root: Root;
let entradas: NewEntry[] = [];
function Tela() {
  const [e, setE] = React.useState<NewEntry[]>([]);
  entradas = e;
  return (
    <Step3NewItems products={[{ id: "p1", name: "Perfume", price: 100, stock_qty: 5 }, { id: "k1", name: "Kit Dia", price: 150, stock_qty: 5 }]} newEntries={e} onChangeEntries={setE}
      returnedValue={0} newValue={0} netAmount={0} />
  );
}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockSettings = { lote_validade: true };
  mockComKit = false;
  jest.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => { await act(() => { root.unmount(); }); host.remove(); });

async function abrir() {
  await act(async () => { root.render(<Tela />); });
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}
const porTexto = (t: string) => Array.from(document.querySelectorAll("*")).filter((e) => e.children.length === 0 && e.textContent === t);
async function clicar(el: Element | null | undefined) {
  if (!el) throw new Error("não achei o que tocar");
  await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
}
const aviso = () => document.querySelector('[data-testid="aviso-vencido"]');
const botao = (id: string) => document.querySelector('[data-testid="' + id + '"]');
const qtd = () => entradas.map((e) => e.quantity);
const tocar = () => clicar(porTexto("Perfume")[0]);
const mais = () => clicar(porTexto("+")[0]);

describe("Troca: item novo vencido", () => {
  it("o + que alcança o lote vencido pergunta; Não vender deixa; no prazo soma e não repete", async () => {
    await abrir();
    await tocar();
    expect(aviso()).toBeNull();
    expect(qtd()).toEqual([1]);
    await mais();
    expect(aviso()).not.toBeNull();
    await clicar(botao("aviso-vencido-nao"));
    expect(qtd()).toEqual([1]);
    await tocar();
    expect(aviso()).not.toBeNull();
    await clicar(botao("aviso-vencido-no-prazo"));
    expect(qtd()).toEqual([2]);
    await mais();
    expect(aviso()).toBeNull();
    expect(qtd()).toEqual([3]);
  });
  it("1 avulso (o bom) e depois o kit que leva outro: pergunta e diz qual item", async () => {
    mockComKit = true;
    await abrir();
    await tocar();
    expect(aviso()).toBeNull();
    await clicar(porTexto("Kit Dia")[0]);
    expect(aviso()).not.toBeNull();
    expect(aviso()!.textContent).toContain("Kit Dia · Perfume");
    expect(qtd()).toEqual([1]);
    await clicar(botao("aviso-vencido-no-prazo"));
    expect(qtd()).toEqual([1, 1]);
  });
  it("sem kit com item vencido: nenhuma leitura de kit", async () => {
    await abrir();
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it("Não deixar vender: não passa do lote bom", async () => {
    mockSettings = { lote_validade: true, vencido_no_caixa: "trava" };
    await abrir();
    await tocar();
    await mais();
    await clicar(botao("aviso-vencido-entendi"));
    expect(qtd()).toEqual([1]);
  });
  it("controle desligado: nenhuma chamada e nenhum aviso", async () => {
    mockSettings = {};
    await abrir();
    await tocar();
    await mais();
    expect(mockDoCaixa).not.toHaveBeenCalled();
    expect(aviso()).toBeNull();
    expect(qtd()).toEqual([2]);
  });
});
