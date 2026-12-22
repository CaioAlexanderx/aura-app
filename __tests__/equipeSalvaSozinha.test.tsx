// ============================================================
// Equipe: o interruptor grava na hora (hotfix 22/12/2026)
//
// Uma loja desligou o Painel de uma funcionária, saiu da tela sem tocar em
// "Salvar permissões" e ela continuou vendo o Painel. O que este teste segura:
//   a. tocar no interruptor já grava, sem botão no fim da lista;
//   b. função e lojas só vão no pedido quando mudaram;
//   c. toques rápidos: um pedido por vez, e o último valor é o que fica;
//   d. se gravar falha, o interruptor volta;
//   e. a última loja não desliga por ali;
//   f. o Painel não aparece antes de as permissões responderem.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ loadAsync: jest.fn(), isLoaded: () => true, useFonts: () => [true, null] }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
jest.mock("@/components/ContratarAcessoBotao", () => ({ ContratarAcessoBotao: () => null }));
jest.mock("@/hooks/useMemberAudit", () => ({ useMemberAudit: () => ({ data: null }), AUDIT_LABELS: {} }));
jest.mock("@/hooks/useMemberTemplates", () => ({ useMemberTemplates: () => ({ customTemplates: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false }) }));
jest.mock("@/hooks/usePersonalizadosLiberado", () => ({ usePersonalizadosLiberado: () => true }));
jest.mock("@/stores/auth", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({
    company: { id: "A", plan: "negocio", module_overrides: {} }, consolidatedView: false,
    user: { id: "dono" }, token: "t", refreshMe: () => Promise.resolve(),
  })) };
});

const mockUpdate = jest.fn();
let mockMembro: any;
const mockLojas = [{ id: "A", name: "Loja A", is_primary: true }, { id: "B", name: "Loja B", is_primary: false }];
jest.mock("@/hooks/useMembers", () => ({
  useMembers: () => ({ members: [mockMembro], siblings: mockLojas, active: 1, pending: 0, monthlyCost: 0, isLoading: false, updateMember: (...a: any[]) => mockUpdate(...a) }),
}));

import { MembersSection } from "@/components/MembersSection";
import { painelPodeAparecer } from "@/utils/portaDoPainel";

const PERMS = { pdv: true, painel: true, clientes: true };
let r: renderer.ReactTestRenderer;

const texto = (n: any): string => (typeof n === "string" ? n : (n?.children || []).map(texto).join(""));
/** O interruptor de um rótulo: o primeiro ancestral do texto que tem um só. */
function chave(rotulo: string) {
  const ehChave = (n: any) => typeof n.props.onValueChange === "function";
  for (const alvo of r.root.findAll((n) => n.props.children === rotulo)) {
    let p: any = alvo.parent;
    while (p) {
      const achados = p.findAll(ehChave, { deep: false });
      if (achados.length === 1) return achados[0];
      if (achados.length > 1) break;
      p = p.parent;
    }
  }
  throw new Error("sem interruptor " + rotulo);
}
async function abrir() {
  await act(async () => { r = renderer.create(<MembersSection />); });
  const linha = r.root.findAll((n) => typeof n.props.onPress === "function" && texto(n).includes("Funcionária"))[0];
  await act(async () => { linha.props.onPress(); });
}
const tocar = (rotulo: string, v: boolean) => act(async () => { chave(rotulo).props.onValueChange(v); });

beforeEach(() => {
  mockUpdate.mockReset().mockResolvedValue({});
  mockMembro = {
    id: "m1", user_id: "u1", name: "Funcionária", email: "f@example.test", role_label: "gerente", status: "active", is_active: true,
    permissions: PERMS,
    companies: [{ company_id: "A", company_name: "Loja A", is_primary: true, member_id: "m1" }, { company_id: "B", company_name: "Loja B", is_primary: false, member_id: "m2" }],
  };
});
afterEach(() => { act(() => r.unmount()); });

test("desligar o Painel grava na hora, só com as permissões", async () => {
  await abrir();
  expect(texto(r.root)).not.toContain("Salvar permissões");
  await tocar("Painel", false);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockUpdate).toHaveBeenCalledWith("m1", { permissions: { ...PERMS, painel: false } });
  expect(chave("Painel").props.value).toBe(false);
});

test("toques rápidos: um pedido por vez e o último valor fica", async () => {
  let soltar!: () => void;
  mockUpdate.mockImplementationOnce(() => new Promise<void>((ok) => { soltar = ok; }));
  await abrir();
  await tocar("Painel", false);
  await tocar("Clientes", false);
  await tocar("Painel", true);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  await act(async () => { soltar(); });
  expect(mockUpdate).toHaveBeenCalledTimes(2);
  expect(mockUpdate.mock.calls[1][1].permissions).toMatchObject({ painel: true, clientes: false });
});

test("falhou ao gravar: o interruptor volta", async () => {
  mockUpdate.mockRejectedValueOnce(new Error("sem conexão"));
  await abrir();
  await tocar("Painel", false);
  expect(chave("Painel").props.value).toBe(true);
});

test("lojas vão só quando mudam, e a última não desliga", async () => {
  await abrir();
  await tocar("Loja B", false);
  expect(mockUpdate).toHaveBeenCalledWith("m1", { permissions: PERMS, company_ids: ["A"] });
  expect(chave("Loja A").props.disabled).toBe(true);
  await tocar("Loja B", true);
  expect(mockUpdate).toHaveBeenLastCalledWith("m1", { permissions: PERMS, company_ids: ["A", "B"] });
});

test("o Painel espera as permissões; sem internet segue como antes", () => {
  const base = { isDemo: false, prontos: true, online: true, redirecionando: false, visiveis: new Set(["painel", "pdv"]) };
  expect(painelPodeAparecer(base)).toBe(true);
  expect(painelPodeAparecer({ ...base, prontos: false })).toBe(false);
  expect(painelPodeAparecer({ ...base, prontos: false, online: false })).toBe(true);
  expect(painelPodeAparecer({ ...base, visiveis: new Set(["pdv"]) })).toBe(false);
  expect(painelPodeAparecer({ ...base, redirecionando: true })).toBe(false);
});
