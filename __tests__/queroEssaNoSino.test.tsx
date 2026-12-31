// "Quero essa" (31/12/2026): a preferência "Reserva nova" na engrenagem do sino e
// o toque no aviso, com a gaveta de verdade.
import React from "react";
const { createRoot } = require("react-dom/client");

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({ company: { id: "L1" } }), { getState: () => ({ company: { id: "L1" } }) }) }));
jest.mock("@/services/api", () => ({ ApiError: class extends Error {}, BASE_URL: "http://x", companiesApi: {}, request: jest.fn(async () => ({})) }));

import { NotificationDrawer } from "@/components/NotificationDrawer";
import { NotificationPrefs } from "@/components/NotificationPrefs";
import { buildFeed, defaultPrefs, prefsDoServidor } from "@/components/notificationEventModel";

const act = (React as any).act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
async function montar(el: any) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(el); }); await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
}
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); mockPush.mockClear(); });
const TIPO = "loja_reserva_nova";
const linha = () => [...document.querySelectorAll('[role="switch"]')].find((e) => e.getAttribute("aria-label") === "Reserva nova") as HTMLElement | undefined;

test("a linha aparece como as outras quando a função existe, e desliga só ela", async () => {
  const mudou = jest.fn();
  await montar(<NotificationPrefs prefs={prefsDoServidor({ preferences: { [TIPO]: true }, catalog: [{ type: TIPO }] })} onChange={mudou} companyId="L1" />);
  expect(linha()!.getAttribute("aria-checked")).toBe("true");
  expect(linha()!.textContent).toContain("Quando alguém reserva pelo link Quero essa.");
  await act(async () => { linha()!.click(); });
  expect(mudou.mock.calls[0][0]).toEqual({ ...defaultPrefs(), [TIPO]: false });
});

test("função desligada no servidor: a linha não existe", async () => {
  await montar(<NotificationPrefs prefs={prefsDoServidor({ preferences: { [TIPO]: true }, catalog: [] })} onChange={jest.fn()} companyId="L1" />);
  expect(linha()).toBeUndefined();
});

test("tocar no aviso abre o Caixa da loja aberta, sem deixar a loja no endereço", async () => {
  const lido = jest.fn(); const fechar = jest.fn();
  const feed = buildFeed([{ id: "n1", type: TIPO, title: "Reserva nova", body: "Ana reservou Vestido M.", severity: "atencao", cta_route: "/pdv?empresa=L1", created_at: new Date().toISOString() }]);
  await montar(<NotificationDrawer onClose={fechar} companyId="L1" feed={feed} banners={[]} prefs={{}} prefsAllMuted={false} markEventRead={lido} markBannerRead={jest.fn()} markAllRead={jest.fn()} savePrefs={jest.fn()} />);
  const cartao = [...document.querySelectorAll("button")].find((b) => b.textContent!.includes("Ana reservou"))!;
  expect(cartao.textContent).toContain("Abrir o Caixa");
  await act(async () => { cartao.click(); });
  expect(mockPush).toHaveBeenCalledWith("/pdv"); expect(lido).toHaveBeenCalledWith("n1");
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); }); // a gaveta desliza antes de sair
  expect(fechar).toHaveBeenCalled();
});
