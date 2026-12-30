// Avisar quando chegar (30/12/2026): as portas. O botão na linha do Estoque, no
// seletor de tamanhos (que o Caixa usa) e a linha das preferências de aviso.
import React from "react";
const { createRoot } = require("react-dom/client");

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S }; });
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({ company: { id: "L1" } }), { getState: () => ({ company: { id: "L1" } }) }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn(async () => ({})) } }));
let mockVariantes: any[] = [];
let mockResponde: (url: string) => any = () => ({});
jest.mock("@/services/api", () => ({
  ApiError: class extends Error {}, BASE_URL: "http://x", companiesApi: { variants: async () => ({ variants: mockVariantes }) }, request: jest.fn(async (u: string) => mockResponde(u)),
}));

import { NotificationPrefs } from "@/components/NotificationPrefs";
import { PREF_ROWS, allMuted, defaultPrefs, rotaDoEvento, visualForEvent } from "@/components/notificationEventModel";
import { VariantPickerModal } from "@/components/VariantPickerModal";
import { ProductGridWeb } from "@/components/screens/estoque/ProductGridWeb";
import { ProductRow } from "@/components/screens/estoque/ProductRow";
import { ProductTableWeb } from "@/components/screens/estoque/ProductTableWeb";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
const espera = async (n = 6) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(el: any) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(el); });
  await espera();
}
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const toca = async (e: HTMLElement | null) => { if (!e) throw new Error("ausente"); await act(async () => { e.click(); }); await espera(3); };

const P: any = { id: "P1", name: "Vestido midi floral", code: "V1", barcode: "", category: "Vestidos", price: 100, cost: 40, stock: 0, minStock: 0, unit: "un", brand: "", notes: "", color: "", size: "", has_variants: false };
const COM = { ...P, id: "P2", stock: 6 };

describe("Estoque", () => {
  const comum: any = { bulkMode: false, bulkSelected: new Set(), onSelect: jest.fn(), canLink: false };
  test.each([["tabela", ProductTableWeb], ["grade", ProductGridWeb]])("%s: só no produto sem peça, e sem abrir o cadastro", async (_n, Lista: any) => {
    const onEdit = jest.fn(); const abrir = jest.fn();
    await montar(<Lista items={[P, COM]} {...comum} onEdit={onEdit} onAvisarChegada={abrir} />);
    expect(id("estoque-avisar-chegada-P2")).toBeNull();
    expect(id("estoque-avisar-chegada-P1")!.getAttribute("aria-label")).toBe("Avisar quando chegar: Vestido midi floral");
    await toca(id("estoque-avisar-chegada-P1"));
    expect(abrir).toHaveBeenCalledWith(P);
    expect(onEdit).not.toHaveBeenCalled();
  });
  test.each([["tabela", ProductTableWeb], ["grade", ProductGridWeb]])("%s: sem a porta, a lista de sempre", async (_n, Lista: any) => {
    await montar(<Lista items={[P]} {...comum} />);
    expect(id("estoque-avisar-chegada-P1")).toBeNull();
  });
  test("celular: na linha aberta", async () => {
    const abrir = jest.fn();
    await montar(<ProductRow product={P} onAvisarChegada={abrir} />);
    await toca(Array.from(document.querySelectorAll("div")).find((d) => d.tabIndex === 0) as any);
    expect(id("estoque-avisar-chegada-P1")!.textContent).toBe("Avisar quando chegar");
    await toca(id("estoque-avisar-chegada-P1"));
    expect(abrir).toHaveBeenCalledWith(P);
  });
});

describe("o seletor de tamanhos", () => {
  const V = (t: string, n: string) => ({ id: "v" + t, sku_suffix: t, stock_qty: n, is_active: true });
  test("com um tamanho sem peça, e só para quem passa a porta", async () => {
    const abrir = jest.fn();
    mockVariantes = [V("40", "2"), V("42", "0")];
    await montar(<VariantPickerModal visible product={{ id: "P1", name: "Calça", price: 10 }} onSelect={jest.fn()} onClose={jest.fn()} onAvisarChegada={abrir} />);
    await toca(id("seletor-avisar-chegada"));
    expect(abrir).toHaveBeenCalledWith({ id: "P1" });
    await act(async () => { root.render(<VariantPickerModal visible product={{ id: "P1", name: "Calça", price: 10 }} onSelect={jest.fn()} onClose={jest.fn()} />); });
    expect(id("seletor-avisar-chegada")).toBeNull();
  });
  test("com peça em todos, não aparece", async () => {
    mockVariantes = [V("40", "2"), V("42", "1")];
    await montar(<VariantPickerModal visible product={{ id: "P1", name: "Calça", price: 10 }} onSelect={jest.fn()} onClose={jest.fn()} onAvisarChegada={jest.fn()} />);
    expect(id("seletor-avisar-chegada")).toBeNull();
  });
});

describe("o aviso", () => {
  const TIPO = "loja_chegou_o_que_esperavam";
  test("abre a entrada que o servidor mandou; sem link, quem esperava", () => {
    expect(visualForEvent({ type: TIPO } as any)).toMatchObject({ ctaLabel: "Ver quem esperava", severity: "atencao" });
    expect(rotaDoEvento({ type: TIPO, cta_route: "/estoque/quem-esperava?aviso=a&loja=b" } as any)).toBe("/estoque/quem-esperava?aviso=a&loja=b");
    expect(rotaDoEvento({ type: TIPO } as any)).toBe("/estoque/quem-esperava");
  });
  test("a preferência só aparece com o recurso no ar para quem recebe; escondida, não conta em 'tudo desligado'", async () => {
    const texto = "Chegou o que clientes esperavam";
    mockResponde = (u) => (u.endsWith("/situacao") ? { ligado: true, ver: true, anotar: true } : {});
    await montar(<NotificationPrefs companyId="L1" prefs={defaultPrefs()} onChange={jest.fn()} />);
    expect(document.body.textContent).toContain(texto);
    await act(async () => { root.unmount(); }); host.remove();
    mockResponde = () => { throw Object.assign(new Error("x"), { status: 404 }); };
    await montar(<NotificationPrefs companyId="L1" prefs={defaultPrefs()} onChange={jest.fn()} />);
    expect(document.body.textContent).not.toContain(texto);
    const tudo = Object.fromEntries(PREF_ROWS.map((r) => [r.type, r.type === TIPO]));
    expect(allMuted(tudo)).toBe(true);
  });
});
