// O cartão fidelidade no Caixa (31/12/2026): a linha, a entrega com confirmação,
// a releitura depois da venda e o silêncio quando falha. Nomes inventados.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/stores/auth", () => { const e: any = { company: { id: "L1" }, isDemo: false }; const u: any = (s?: any) => (typeof s === "function" ? s(e) : e); u.getState = () => e; return { useAuthStore: u }; });
const mockChamadas: string[] = [];
let mockServidor: any;
jest.mock("@/services/api", () => ({ request: jest.fn(async (rota: string, o: any = {}) => {
  mockChamadas.push(`${o.method || "GET"} ${rota}`);
  const r = await mockServidor(rota, o.method || "GET");
  if (r instanceof Error) throw r;
  return r;
}) }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
let mockOnline = true;
jest.mock("@/hooks/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOnline: mockOnline }) }));
jest.mock("@/components/desktop/FaixaDeConexao", () => ({ useConexaoDoCaixa: () => null }));

import { CartaoNoCaixa } from "@/components/fidelidade/CartaoNoCaixa";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const num = (compras: number, de = 6) => ({ compras, de, faltam: Math.max(de - compras, 0), completou: compras >= de, texto: `${Math.min(compras, de)} de ${de}` });
const situacao = (compras: number) => ({ ligada: true, customer_id: "c1", cartao: num(compras), premio: "Uma ecobag da loja", ultima_entrega: null });
const entrega = (repetido: boolean) => ({ repetido, entrega: { id: "e1", premio: "Uma ecobag da loja", entregue_em: "2026-12-31T12:00:00Z", entregue_por: { id: "u1", nome: null } }, cartao: num(0) });
const erro = (status: number, t: string) => Object.assign(new Error(t), { status, data: status ? { error: t } : null });

let root: any, host: HTMLElement, qc: QueryClient;
const onJanela = jest.fn();
const espera = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 25)); }); };
const linha = (p: any = {}) => <QueryClientProvider client={qc}><CartaoNoCaixa key={p.venda || "caixa"} loja="L1" cliente="c1" nome="Lívia Exemplo" onJanela={onJanela} {...p} /></QueryClientProvider>;
async function montar(p: any = {}) {
  qc = new QueryClient();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(linha(p)); });
  await espera();
}
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as any;
const tocar = async (t: string) => { await act(async () => { id(t).click(); }); await espera(); };
const janela = () => onJanela.mock.calls[onJanela.mock.calls.length - 1][0];
beforeEach(() => { mockChamadas.length = 0; mockOnline = true; onJanela.mockClear(); Object.values(mockToast).forEach((m) => m.mockClear()); mockServidor = () => situacao(4); });
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); });

test("uma linha discreta, sem botão, e uma consulta só", async () => {
  await montar();
  expect(id("cartao-no-caixa").textContent).toBe("Lívia · 4 de 6. Faltam 2 para o mimo.");
  expect(id("entregar-mimo")).toBeNull();
  expect(mockChamadas).toEqual(["GET /companies/L1/fidelidade/clientes/c1"]);
});

test("enquanto não chega, falhou, cartão desligado ou sem internet: nada, sem aviso de erro", async () => {
  for (const s of [() => new Promise(() => {}), () => erro(500, "x"), () => erro(403, "x"), () => ({ ligada: false, cartao: null })]) {
    mockServidor = s; await montar();
    expect(host.textContent).toBe("");
    await act(async () => { root.unmount(); }); host.remove();
  }
  mockChamadas.length = 0; mockOnline = false; mockServidor = () => situacao(6);
  await montar();
  expect(host.textContent).toBe(""); expect(mockChamadas).toEqual([]);
  expect(mockToast.error).not.toHaveBeenCalled();
});

test("a internet cai com a linha na tela: ela some, e a janela junto", async () => {
  mockServidor = () => situacao(6);
  await montar(); await tocar("entregar-mimo"); expect(janela()).toBe(true);
  mockOnline = false; await act(async () => { root.render(linha()); }); await espera();
  expect(host.textContent).toBe(""); expect(id("entregar-o-mimo")).toBeNull(); expect(janela()).toBe(false);
});

test("completou: o prêmio, a confirmação e a entrega; o cartão recomeça", async () => {
  mockServidor = (_r: string, m: string) => (m === "POST" ? entrega(false) : situacao(7));
  await montar();
  expect(id("cartao-no-caixa").textContent).toContain("Lívia completou o cartão.");
  expect(id("cartao-premio").textContent).toBe("Uma ecobag da loja");
  await tocar("entregar-mimo");
  // Um toque só não entrega. Aberta, segura o leitor e os atalhos.
  expect(mockChamadas).toHaveLength(1); expect(janela()).toBe(true);
  expect(id("entregar-o-mimo").textContent).toContain("Entregar o mimo para Lívia?");
  await tocar("mimo-agora-nao"); expect(id("entregar-o-mimo")).toBeNull(); expect(janela()).toBe(false); expect(mockChamadas).toHaveLength(1);
  await tocar("entregar-mimo"); await tocar("mimo-confirmar");
  expect(mockChamadas[1]).toBe("POST /companies/L1/fidelidade/clientes/c1/entregar");
  expect(mockToast.success).toHaveBeenCalledWith("Mimo entregue");
  expect(id("cartao-no-caixa").textContent).toBe("Lívia · 0 de 6. Faltam 6 para o mimo.");
  expect(janela()).toBe(false);
});

test("dois toques seguidos em confirmar mandam um pedido só", async () => {
  let soltar: any; mockServidor = (_r: string, m: string) => (m === "POST" ? new Promise((r) => { soltar = r; }) : situacao(6));
  await montar(); await tocar("entregar-mimo");
  await act(async () => { id("mimo-confirmar").click(); id("mimo-confirmar").click(); }); await tocar("mimo-confirmar");
  expect(mockChamadas.filter((c) => c.startsWith("POST"))).toHaveLength(1);
  await act(async () => { soltar(entrega(false)); }); await espera();
  expect(id("entregar-o-mimo")).toBeNull();
});

test("a resposta se perdeu: a janela fica, e tentar de novo reconhece a entrega já feita", async () => {
  let vez = 0; mockServidor = (_r: string, m: string) => (m === "POST" ? (vez++ ? entrega(true) : erro(0, "sem conexão")) : situacao(6));
  await montar(); await tocar("entregar-mimo"); await tocar("mimo-confirmar");
  expect(id("mimo-erro").textContent).toBe("Não deu certo agora. Tente de novo.");
  await tocar("mimo-confirmar");
  expect(mockToast.info).toHaveBeenCalledWith("Este mimo já tinha sido entregue agora há pouco");
  expect(id("entregar-o-mimo")).toBeNull();
});

test("recusa do servidor: diz o motivo, fecha e lê a linha de novo", async () => {
  let compras = 6; mockServidor = (_r: string, m: string) => { if (m === "POST") { compras = 5; return erro(409, "Este cartão ainda não está completo."); } return situacao(compras); };
  await montar(); await tocar("entregar-mimo"); await tocar("mimo-confirmar");
  expect(mockToast.error).toHaveBeenCalledWith("Este cartão ainda não está completo.");
  expect(id("cartao-no-caixa").textContent).toBe("Lívia · 5 de 6. Falta 1 para o mimo.");
});

test("depois da venda lê de novo, sem mostrar o número antigo antes", async () => {
  await montar();
  let soltar: any; mockServidor = () => new Promise((r) => { soltar = r; });
  await act(async () => { root.render(linha({ venda: "v1" })); }); await espera();
  expect(host.textContent).toBe(""); expect(mockChamadas).toHaveLength(2);
  await act(async () => { soltar(situacao(5)); }); await espera();
  expect(id("cartao-no-caixa").textContent).toBe("Lívia · 5 de 6. Falta 1 para o mimo.");
});
