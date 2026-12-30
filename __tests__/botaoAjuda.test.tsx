// O botão Ajuda do topo: a palavra aparece nos dois tamanhos, sem mexer na altura da barra.
import React from "react";
import { StyleSheet } from "react-native";
import renderer, { act } from "react-test-renderer";

const mockPush = jest.fn();
let mockMods = new Set(["suporte"]);
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockMods }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));

import { SuporteButton } from "@/components/SuporteButton";

const montar = (compact: boolean) => { let t: any; act(() => { t = renderer.create(<SuporteButton compact={compact} />); }); return t; };
beforeEach(() => { mockPush.mockClear(); mockMods = new Set(["suporte"]); });

test.each([true, false])("diz Ajuda (compact: %s)", (compact) => {
  const t = montar(compact);
  expect(JSON.stringify(t.toJSON())).toContain("Ajuda");
  expect(JSON.stringify(t.toJSON())).not.toContain("Suporte");
});
test("no celular tem a altura do sino, 36 px, e leva à Ajuda", () => {
  const b = montar(true).root.find((n: any) => n.props.testID === "suporte-button" && n.props.onPress);
  expect(StyleSheet.flatten(b.props.style).height).toBe(36);
  expect(b.props.accessibilityLabel).toBe("Ajuda");
  act(() => b.props.onPress());
  expect(mockPush).toHaveBeenCalledWith("/suporte");
});
test("sem o módulo, não aparece", () => {
  mockMods = new Set();
  expect(montar(true).toJSON()).toBeNull();
});
