// ============================================================
// Configurações em grupos (PR A, 29/11/2026): "Avisos no celular" muda de grupo.
//
// O cartão Aplicativo (Plano e conta) ganha a prop `semAviso`: sem a prop é o
// de hoje (a linha dos avisos dentro dele, só com o app instalado e com suporte);
// com ela a linha sai, e vai para E-mails e avisos (LinhaDoAviso exportada).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "c1" } }) }));
let mockInstalado = true;
jest.mock("@/hooks/useInstalarApp", () => ({
  useInstalarApp: () => ({ instalado: mockInstalado, podeInstalar: false, ehIphone: false, instalar: jest.fn(), enderecoDoPainel: "app.exemplo.com.br" }),
}));
jest.mock("@/hooks/useAtualizarApp", () => ({
  useAtualizarApp: () => ({ estado: "atualizado", atualizar: jest.fn(), ocupado: false }),
  detalheDaAtualizacao: () => "Você está na versão mais nova.",
  rotuloDaAtualizacao: () => "Atualizado",
}));
jest.mock("@/hooks/useAvisoDeCongelamento", () => ({ useAvisoDeCongelamento: () => null }));
jest.mock("@/components/GuiaInstalarIphone", () => ({ GuiaInstalarIphone: () => null }));
let mockEstado = "inativo";
jest.mock("@/services/webPush", () => ({
  estadoDoAviso: () => Promise.resolve(mockEstado),
  ativarAviso: jest.fn(), desativarAviso: jest.fn(),
}));

import { AuraNoCelularCard, LinhaDoAviso } from "@/components/screens/configuracoes/AuraNoCelularCard";

async function montar(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(el); });
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
}
const texto = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());

beforeEach(() => { mockInstalado = true; mockEstado = "inativo"; });

describe("cartão Aplicativo", () => {
  test("sem a prop: instalado e com suporte, a linha 'Avisos no celular' fica dentro (como hoje)", async () => {
    const tree = await montar(<AuraNoCelularCard />);
    expect(texto(tree)).toContain("Avisos no celular");
    expect(texto(tree)).toContain("Instalada neste aparelho");
    expect(texto(tree)).toContain("Versão do app");
    tree.unmount();
  });

  test("semAviso: a linha sai, o resto do cartão fica", async () => {
    const tree = await montar(<AuraNoCelularCard semAviso />);
    const t = texto(tree);
    expect(t).not.toContain("Avisos no celular");
    expect(t).toContain("Instalada neste aparelho");
    expect(t).toContain("Instalar em outro aparelho");
    expect(t).toContain("Versão do app");
    tree.unmount();
  });

  test("não instalado: o cartão não tinha a linha antes e continua sem", async () => {
    mockInstalado = false;
    const tree = await montar(<AuraNoCelularCard />);
    expect(texto(tree)).not.toContain("Avisos no celular");
    tree.unmount();
  });
});

describe("LinhaDoAviso exportada", () => {
  test("ligar e desligar mostram o estado; sem suporte do navegador some", async () => {
    let tree = await montar(<LinhaDoAviso companyId="c1" />);
    expect(texto(tree)).toContain("Avisos no celular");
    expect(texto(tree)).toContain("Ligar");
    tree.unmount();
    mockEstado = "ativo";
    tree = await montar(<LinhaDoAviso companyId="c1" />);
    expect(texto(tree)).toContain("Ligado");
    tree.unmount();
    mockEstado = "bloqueado";
    tree = await montar(<LinhaDoAviso companyId="c1" />);
    expect(texto(tree)).toContain("Bloqueado");
    tree.unmount();
    mockEstado = "indisponivel";
    tree = await montar(<LinhaDoAviso companyId="c1" />);
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });
});
