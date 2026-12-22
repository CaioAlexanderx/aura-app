import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("react-native", () => ({
  View: "View",
  Text: "Text",
  TextInput: "TextInput",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Switch: "Switch",
  Modal: ({ visible, children }: any) => (visible ? children : null),
  ActivityIndicator: "ActivityIndicator",
  StyleSheet: { create: (s: any) => s, absoluteFill: {} },
  Platform: { OS: "web", select: (o: any) => o.web ?? o.default },
  Dimensions: { get: () => ({ width: 375, height: 812 }) },
}));

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/constants/helpers", () => ({ IS_WIDE: false }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({
  toast: {
    success: (...a: any[]) => mockToast.success(...a),
    error: (...a: any[]) => mockToast.error(...a),
    info: (...a: any[]) => mockToast.info(...a),
  },
}));

const mockRequest = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error { data: any; constructor(m: string, _s?: number, d?: any) { super(m); this.data = d; } }
  return { request: (...a: any[]) => mockRequest(...a), ApiError };
});

let mockLista: any = { companies: [] };
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useQuery: () => ({ data: null, isLoading: false, isError: false, refetch: jest.fn() }),
  useMutation: () => ({ isPending: false, mutate: jest.fn() }),
}));

// ============================================================
// Bloco "Reforma tributária" da tela da equipe (22/12/2026): mostra quando a
// situação no Simples da NFS-e (coluna) discorda do cadastro da Receita.
// ============================================================
import { ReformaBlock, rotuloOpSimpNac } from "@/components/admin/AuraNotasAdmin";

const REFORMA: any = {
  ambiente: "producao", leiaute_102: false,
  chaves: { producao_restrita: true, producao: false, producao_sem_endereco: false, empresas: [] },
  ctribnac_padrao: null, codigos: null,
};
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id);
const textoDe = (n: any): string => (n.children || []).map((c: any) => (typeof c === "string" ? c : textoDe(c))).join("");

test("rotuloOpSimpNac", () => {
  expect(rotuloOpSimpNac(1)).toBe("não optante");
  expect(rotuloOpSimpNac(2)).toBe("MEI");
  expect(rotuloOpSimpNac(3)).toBe("ME/EPP do Simples");
  expect(rotuloOpSimpNac(null)).toBe("sem situação");
});

test("coluna em MEI e cadastro em Simples: a equipe vê a divergência", () => {
  let t: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<ReformaBlock reforma={{ ...REFORMA, regime: { coluna: 2, cadastro: "simples_nacional", do_cadastro: 3, diverge: true } }} />); });
  const linha = porId(t!, "aura-notas-reforma-regime-diverge");
  expect(linha).toHaveLength(1);
  expect(textoDe(linha[0])).toBe("A NFS-e sai como MEI, mas o cadastro da Receita diz ME/EPP do Simples. A nota não troca sozinha: confira com a loja antes de mudar a situação no Simples da NFS-e.");
});

test("sem divergência, ou servidor antigo sem o campo: nada aparece", () => {
  let t: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<ReformaBlock reforma={{ ...REFORMA, regime: { coluna: 2, cadastro: "mei", do_cadastro: 2, diverge: false } }} />); });
  expect(porId(t!, "aura-notas-reforma-regime-diverge")).toHaveLength(0);
  act(() => { t = renderer.create(<ReformaBlock reforma={REFORMA} />); });
  expect(porId(t!, "aura-notas-reforma-regime-diverge")).toHaveLength(0);
});
