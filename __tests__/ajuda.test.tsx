// Ajuda (/suporte; F1-Ajuda, 30/12/2026).
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockRouter = { replace: jest.fn(), push: jest.fn(), canGoBack: () => false, back: jest.fn() };
let mockParams: any = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign((sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }),
}));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockTela = jest.fn();
jest.mock("@/components/TelaDeUmaLoja", () => ({ TelaDeUmaLoja: (p: any) => { mockTela(p); return p.children; } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import AjudaScreen from "@/app/(tabs)/suporte";
import { waAura } from "@/constants/suporteAura";

const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
beforeEach(() => {
  mockParams = {}; mockTela.mockReset(); mockRequest.mockReset(); mockRouter.replace.mockReset();
  mockAuth = { token: "t", consolidatedView: false, company: { id: "loja-1" }, user: { name: "Helena Teste" } };
  mockRequest.mockResolvedValue({ tickets: [] });
});
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><AjudaScreen /></QueryClientProvider>); });
  await espera();
  return t;
}
const achar = (t: any, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false })[0];
const tocar = async (t: any, id: string) => { await act(async () => { achar(t, id).props.onPress(); }); await espera(); };
const escreve = async (t: any, id: string, v: string) => { await act(async () => { achar(t, id).props.onChangeText(v); }); };
const tela = (t: any) => JSON.stringify(t.toJSON());

test("textos do mockup e o WhatsApp de sempre", async () => {
  const t = await montar();
  for (const x of ["Oi, Helena", "Caio, da Aura", "Respondo no mesmo dia útil.", "A Aura faz por você, sem custo", "Cadastrar seus produtos a partir de fotos", "Acertar a impressão das suas etiquetas", "Trazer seus clientes do caderno ou de outro sistema", "Chamar no WhatsApp", "Prefiro escrever por aqui"]) expect(tela(t)).toContain(x);
  expect(tela(t)).not.toContain("Analista");
  expect(achar(t, "ajuda-whatsapp").props.href).toBe(waAura());
  expect(achar(t, "ajuda-conversas")).toBeUndefined();
});
test("sem nome na conta, só o Oi", async () => {
  mockAuth.user = null;
  const t = await montar();
  expect(tela(t)).toContain('"Oi"');
});
test("escrever: confere os campos, envia na loja de agora e abre a conversa", async () => {
  const t = await montar();
  await tocar(t, "ajuda-escrever");
  expect(mockTela).toHaveBeenCalledWith(expect.objectContaining({ mod: "suporte", destino: "/suporte?escrever=1" }));
  await tocar(t, "ajuda-enviar");
  expect(tela(t)).toContain("Escreva o assunto.");
  await escreve(t, "ajuda-assunto", "Etiqueta");
  await tocar(t, "ajuda-enviar");
  expect(tela(t)).toContain("Escreva a mensagem.");
  await escreve(t, "ajuda-mensagem", "A impressão sai cortada.");
  mockRequest.mockImplementation((url: string, o: any) => Promise.resolve(o?.method === "POST" ? { ticket: { id: "c1" } } : url.endsWith("/c1")
    ? { ticket: { id: "c1", subject: "Etiqueta", status: "aberto" }, messages: [{ id: "m1", sender_role: "client", message: "A impressão sai cortada.", created_at: "2026-12-30T12:00:00Z" }] } : { tickets: [] }));
  await tocar(t, "ajuda-enviar");
  expect(mockRequest).toHaveBeenCalledWith("/companies/loja-1/support/tickets", expect.objectContaining({ method: "POST", body: { subject: "Etiqueta", message: "A impressão sai cortada.", category: "suporte", metadata: {} } }));
  expect(achar(t, "tela-ajuda-conversa")).toBeTruthy();
  expect(tela(t)).toContain("A resposta aparece aqui.");
});
test("se não for, avisa e guarda o que foi escrito", async () => {
  mockParams = { escrever: "1" };
  const t = await montar();
  await escreve(t, "ajuda-assunto", "Etiqueta"); await escreve(t, "ajuda-mensagem", "Oi");
  mockRequest.mockRejectedValue(new Error("x"));
  await tocar(t, "ajuda-enviar");
  expect(tela(t)).toContain("A mensagem não foi. Confira a internet e tente de novo.");
  expect(achar(t, "ajuda-mensagem").props.value).toBe("Oi");
});
test("as conversas antigas continuam à mão, com a resposta nova marcada", async () => {
  mockRequest.mockResolvedValue({ tickets: [{ id: "c1", subject: "Etiqueta", status: "respondido", new_replies: 1 }] });
  const t = await montar();
  expect(tela(t)).toContain("1 resposta nova");
  await tocar(t, "ajuda-conversa-c1");
  expect(achar(t, "tela-ajuda-conversa")).toBeTruthy();
});
test("Todas as lojas: a Ajuda abre sem consultar loja nenhuma", async () => {
  mockAuth.consolidatedView = true; mockAuth.company = null;
  const t = await montar();
  expect(tela(t)).toContain("Caio, da Aura");
  expect(mockRequest).not.toHaveBeenCalled();
});
