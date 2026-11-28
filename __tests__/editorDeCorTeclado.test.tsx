// ============================================================
// EditorDeCor (cadastro de produto): Esc fecha primeiro a paleta (e o "Nome desta cor"), só depois o cadastro; clique fora
// fecha a paleta (QA da Nina, 28/11, itens 15 e 17).
//
// O cadastro (ItemFormModal) ouve o Esc no `document`, em captura. O editor ouve na `window`, em captura, e segura o Esc
// com stopPropagation: o teste põe um ouvinte igual ao do cadastro no document e confere que ele NÃO recebe o Esc enquanto
// há algo aberto, e recebe depois.
// ============================================================
import React, { act } from "react";
import { createRoot } from "react-dom/client";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));

import { EditorDeCor } from "@/components/screens/estoque/item-form/EditorDeCor";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: any;
let doModal: jest.Mock;
let ouvinte: (e: any) => void;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  doModal = jest.fn();
  // o ouvinte do cadastro: Esc no document, em captura
  ouvinte = (e: any) => { if (e.key === "Escape") doModal(); };
  document.addEventListener("keydown", ouvinte, true);
});
afterEach(() => {
  document.removeEventListener("keydown", ouvinte, true);
  act(() => { root.unmount(); });
  host.remove();
});

const CORES = [{ hex: "#112233", name: "Marinho" }];
async function montar(cores: any[] = CORES) {
  await act(async () => {
    root.render(
      <div>
        <div data-testid="fora" id="fora">fora do editor</div>
        <EditorDeCor cores={cores} onCores={() => {}} />
      </div>,
    );
  });
}
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
const paleta = () => q('[data-testid="paleta-de-cores"]');
const porRotulo = (r: string) => Array.from(host.querySelectorAll("[aria-label]")).find((n) => n.getAttribute("aria-label") === r) as HTMLElement;
async function abrirPaleta() {
  const chip = porRotulo("+ Cor");
  await act(async () => { chip.click(); });
}
function esc() {
  const ev = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => { document.body.dispatchEvent(ev); });
  return ev;
}

describe("Esc fecha uma camada por vez", () => {
  it("com a paleta aberta, o Esc fecha só a paleta e o cadastro não recebe o Esc", async () => {
    await montar();
    await abrirPaleta();
    expect(paleta()).toBeTruthy();
    const ev = esc();
    expect(paleta()).toBeNull();
    expect(doModal).not.toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(true);
  });

  it("com a paleta fechada, o Esc segue para o cadastro (que pergunta 'Sair sem salvar?')", async () => {
    await montar();
    esc();
    expect(doModal).toHaveBeenCalledTimes(1);
  });

  it("paleta aberta e depois fechada: o segundo Esc é do cadastro", async () => {
    await montar();
    await abrirPaleta();
    esc();
    expect(doModal).not.toHaveBeenCalled();
    esc();
    expect(doModal).toHaveBeenCalledTimes(1);
  });

  it("o 'Nome desta cor' aberto também fecha antes do cadastro", async () => {
    await montar();
    const chip = Array.from(host.querySelectorAll("[aria-label]")).find((n) => (n.getAttribute("aria-label") || "").startsWith("Nome da cor")) as HTMLElement;
    await act(async () => { chip.click(); });
    expect(q('[data-testid="renomear-cor"]')).toBeTruthy();
    esc();
    expect(q('[data-testid="renomear-cor"]')).toBeNull();
    expect(doModal).not.toHaveBeenCalled();
  });
});

describe("clique fora fecha a paleta", () => {
  function mousedown(el: Element) {
    act(() => { el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })); });
  }

  it("clicar fora do editor fecha a paleta", async () => {
    await montar();
    await abrirPaleta();
    expect(paleta()).toBeTruthy();
    mousedown(q("#fora")!);
    expect(paleta()).toBeNull();
  });

  it("clicar dentro da paleta não fecha", async () => {
    await montar();
    await abrirPaleta();
    mousedown(paleta()!);
    expect(paleta()).toBeTruthy();
  });

  it("sem paleta aberta, clicar fora não faz nada (e os ouvintes saem junto)", async () => {
    await montar();
    const antes = jest.spyOn(window, "removeEventListener");
    await abrirPaleta();
    mousedown(q("#fora")!);
    expect(antes).toHaveBeenCalledWith("keydown", expect.any(Function), true);
    expect(antes).toHaveBeenCalledWith("mousedown", expect.any(Function), true);
    antes.mockRestore();
  });
});
