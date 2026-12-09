// #1520 — peças comuns do celular: DojoPageHeader e KarateSheet.
import React from "react";
import { create, act, type ReactTestRenderer } from "react-test-renderer";

(global as any).__DEV__ = false;

let mockLargura = 375;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  const R = require("react");
  const dims = () => ({ width: mockLargura, height: 812, scale: 1, fontScale: 1 });
  const Modal = ({ visible, children }: any) => (visible ? R.createElement(R.Fragment, null, children) : null);
  return new Proxy(RN, {
    get: (alvo: any, k: string) =>
      k === "useWindowDimensions" ? dims : k === "Modal" ? Modal : alvo[k],
  });
});
jest.mock("@/components/Icon", () => ({ Icon: () => null }));

import { Text } from "react-native";
import { DojoPageHeader } from "@/components/karate/DojoPageHeader";
import { KarateSheet } from "@/components/karate/KarateSheet";

const textos = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(""));

function renderizar(el: React.ReactElement) {
  let r!: ReactTestRenderer;
  act(() => { r = create(el); });
  return r;
}

const TABS = [
  { key: "meus", label: "Meus alunos" },
  { key: "federacao", label: "Na federação", short: "Federação" },
  { key: "revisao", label: "Conferir alunos da federação", short: "Conferir", badge: 3 },
];

describe("DojoPageHeader", () => {
  it("no celular: sem eyebrow nem descrição, abas com rótulo curto", () => {
    mockLargura = 375;
    const r = renderizar(
      <DojoPageHeader eyebrow="Kondei" title="Alunos" lead="Texto longo" tabs={TABS} activeTab="meus" />,
    );
    const t = textos(r);
    expect(t).toContain("Alunos");
    expect(t).not.toContain("Kondei");
    expect(t).not.toContain("Texto longo");
    expect(t).toContain("Federação");
    expect(t).toContain("Conferir");
    expect(t).toContain("3");
  });

  it("no computador: igual ao de antes (eyebrow, descrição, rótulos completos)", () => {
    mockLargura = 1280;
    const r = renderizar(
      <DojoPageHeader eyebrow="Kondei" title="Alunos" lead="Texto longo" tabs={TABS} activeTab="meus" />,
    );
    const t = textos(r);
    expect(t).toEqual(expect.arrayContaining(["Kondei", "Alunos", "Texto longo", "Na federação", "Conferir alunos da federação"]));
  });

  it("trocar de aba chama onTabChange com a chave", () => {
    mockLargura = 375;
    const onTab = jest.fn();
    const r = renderizar(<DojoPageHeader title="Alunos" tabs={TABS} activeTab="meus" onTabChange={onTab} />);
    const aba = r.root.findAll((n) => n.props.accessibilityRole === "tab" && n.props.accessibilityLabel === "Na federação" && typeof n.props.onPress === "function")[0];
    act(() => aba.props.onPress());
    expect(onTab).toHaveBeenCalledWith("federacao");
  });
});

describe("KarateSheet", () => {
  it("mostra título, conteúdo e rodapé; o X fecha", () => {
    mockLargura = 375;
    const fechar = jest.fn();
    const r = renderizar(
      <KarateSheet visible onClose={fechar} title="Novo aluno" footer={<Text>Cadastrar aluno</Text>}>
        <Text>Nome completo</Text>
      </KarateSheet>,
    );
    expect(textos(r)).toEqual(expect.arrayContaining(["Novo aluno", "Nome completo", "Cadastrar aluno"]));
    const x = r.root.findAll((n) => n.props.accessibilityLabel === "Fechar" && typeof n.props.onPress === "function")[0];
    act(() => x.props.onPress());
    expect(fechar).toHaveBeenCalled();
  });

  it("fechada não renderiza nada", () => {
    const r = renderizar(
      <KarateSheet visible={false} onClose={() => {}} title="Novo aluno"><Text>x</Text></KarateSheet>,
    );
    expect(r.toJSON()).toBeNull();
  });
});
