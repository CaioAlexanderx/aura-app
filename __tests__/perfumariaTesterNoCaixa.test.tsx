// ============================================================
// Perfumaria, fase 0 (17/12/2026) — tester no Caixa.
//   · no seletor de variante o tester aparece desabilitado, "Tester · não vende";
//   · o preço da apresentação (price_override) é o que vale;
//   · o bipe do código de um tester avisa e não entra no carrinho;
//   · o 409 APRESENTACAO_NAO_VENDE mostra a frase do servidor.
// Variante sem `nao_vende` (as outras frentes): o seletor de sempre.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "co-1" } }),
}));
const mockToastError = jest.fn();
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: (...a: any[]) => mockToastError(...a), info: jest.fn(), warning: jest.fn() },
}));

const tam = (t: string) => ({ attribute: "Tamanho", value: t });
let mockLista: any[] = [];
const mockVariants = jest.fn((..._a: any[]) => Promise.resolve({ variants: mockLista }));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: (...a: any[]) => mockVariants(...a) },
}));

import { VariantPickerModal } from "@/components/VariantPickerModal";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { mensagemDoTester, varianteNaoVende, MSG_TESTER_NAO_VENDE } from "@/utils/testerNoCaixa";

const PERFUME = [
  { id: "vEdp", sku_suffix: "EDP100", stock_qty: "3", barcode: "7890000000011", is_active: true, price_override: "749.00", nao_vende: false, attributes: [tam("Eau de Parfum · 100 ml")] },
  { id: "vTes", sku_suffix: "TESTER", stock_qty: "1", barcode: "7890000000028", is_active: true, price_override: null, nao_vende: true, attributes: [tam("Tester · Eau de Parfum 100 ml")] },
  { id: "vEdt", sku_suffix: "EDT50", stock_qty: "6", barcode: null, is_active: true, price_override: null, attributes: [tam("Eau de Toilette · 50 ml")] },
];
const PRODUTO = { id: "p-perf", name: "Noite de Âmbar", price: 469 };

let host: HTMLDivElement;
let root: Root;
const onSelect = jest.fn();
const onClose = jest.fn();
const onTesterBipado = jest.fn();

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockLista = PERFUME;
  esquecerVariacoes("co-1", "p-perf");
  esquecerVariacoes("co-1", "p-roupa");
  onSelect.mockClear(); onClose.mockClear(); onTesterBipado.mockClear(); mockToastError.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => { root.unmount(); });
  host.remove();
});

async function abrir(props: Record<string, any> = {}) {
  await act(async () => {
    root.render(
      <VariantPickerModal visible product={PRODUTO} onSelect={onSelect} onClose={onClose} keyboard {...props} />,
    );
  });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}
const linha = (id: string) => document.querySelector(`[data-testid="variante-${id}"]`) as HTMLElement;
const marcada = () => {
  const el = document.querySelector('[data-testid^="variante-"][aria-selected="true"]');
  return el ? el.getAttribute("data-testid")!.replace("variante-", "") : null;
};

describe("seletor de variante com tester", () => {
  it("tester aparece desabilitado com \"Tester · não vende\" e não entra no carrinho", async () => {
    await abrir();
    expect(linha("vTes").textContent).toContain("Tester · não vende");
    expect(document.querySelector('[data-testid="tester-vTes"]')).toBeTruthy();
    await act(() => { linha("vTes").click(); });
    expect(onSelect).not.toHaveBeenCalled();
    // As outras apresentações vendem normalmente.
    expect(linha("vEdp").textContent).not.toContain("Tester · não vende");
  });

  it("vale o preço da apresentação (price_override); sem ele, o do produto", async () => {
    await abrir();
    expect(linha("vEdp").textContent).toContain("R$ 749,00");
    expect(linha("vEdt").textContent).toContain("R$ 469,00");
    await act(() => { linha("vEdp").click(); });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "vEdp", price: 749, label: "Eau de Parfum · 100 ml" }));
  });

  it("bipe do código de um tester avisa e o seletor fecha, sem nada no carrinho", async () => {
    await abrir({ preselectBarcode: "7890000000028", onTesterBipado });
    expect(mockToastError).toHaveBeenCalledWith(MSG_TESTER_NAO_VENDE);
    expect(onTesterBipado).toHaveBeenCalledTimes(1);
    expect(marcada()).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("bipe pelo id da variante tester (resposta do servidor) também avisa", async () => {
    await abrir({ preselectVariantId: "vTes", preselectBarcode: "7890000000028", onTesterBipado });
    expect(mockToastError).toHaveBeenCalledWith(MSG_TESTER_NAO_VENDE);
    expect(onTesterBipado).toHaveBeenCalledTimes(1);
  });

  it("bipe de apresentação que vende marca como sempre, sem aviso", async () => {
    await abrir({ preselectBarcode: "7890000000011", onTesterBipado });
    expect(marcada()).toBe("vEdp");
    expect(mockToastError).not.toHaveBeenCalled();
    expect(onTesterBipado).not.toHaveBeenCalled();
  });

  it("outras frentes (variante sem nao_vende): nada muda", async () => {
    mockLista = [
      { id: "vP", sku_suffix: "P", stock_qty: "2", barcode: "111", is_active: true, attributes: [tam("P")] },
      { id: "vM", sku_suffix: "M", stock_qty: "0", barcode: null, is_active: true, attributes: [tam("M")] },
    ];
    await act(async () => {
      root.render(<VariantPickerModal visible product={{ id: "p-roupa", name: "Vestido", price: 100 }} onSelect={onSelect} onClose={onClose} keyboard preselectBarcode="111" onTesterBipado={onTesterBipado} />);
    });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(document.body.textContent).not.toContain("Tester");
    expect(marcada()).toBe("vP");
    await act(() => { linha("vM").click(); });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "vM" }));
    expect(onTesterBipado).not.toHaveBeenCalled();
  });
});

describe("409 APRESENTACAO_NAO_VENDE", () => {
  const erro409 = {
    status: 409,
    message: "Não deu certo.",
    data: { code: "APRESENTACAO_NAO_VENDE", message: "Este item é tester e não pode ser vendido." },
  };

  it("o Caixa mostra a frase do servidor", () => {
    expect(textoDoErro(erro409, "Não deu para registrar a venda. Tente de novo.")).toBe("Este item é tester e não pode ser vendido.");
    expect(mensagemDoTester({ status: 409, data: { code: "APRESENTACAO_NAO_VENDE" } })).toBe(MSG_TESTER_NAO_VENDE);
  });

  it("os outros erros seguem a regra de antes", () => {
    expect(textoDoErro({ status: 400, data: { error: "Cupom expirado" } }, "padrão")).toBe("Cupom expirado");
    expect(textoDoErro({ status: 404, data: { error: "Rota nao encontrada" } }, "padrão")).toBe("padrão");
    expect(mensagemDoTester({ status: 409, data: { code: "GRADE_REMOCAO_COM_ESTOQUE" } })).toBeNull();
  });

  it("só nao_vende === true é tester", () => {
    expect(varianteNaoVende({ nao_vende: true })).toBe(true);
    expect(varianteNaoVende({ nao_vende: false })).toBe(false);
    expect(varianteNaoVende({})).toBe(false);
    expect(varianteNaoVende(null)).toBe(false);
  });
});
