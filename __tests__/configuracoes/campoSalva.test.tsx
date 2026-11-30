// ============================================================
// CampoSalva (Configurações salvam sozinhas, 29/11/2026): acessibilidade e o que a tela não pode perder.
//
// DOM de verdade (react-dom no jsdom): rótulo ligado ao campo, a ordem do Tab (rótulo, campo e logo depois a
// ação "Desfazer", sem tabindex positivo), as regiões aria-live sempre montadas, aria-invalid e
// aria-describedby. Mais: o perfil relido não sobrescreve o campo em edição (bloco Endereço e contato).
// ============================================================
import React from "react";
import renderer, { act as actTR } from "react-test-renderer";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = () => ({ company: { id: "c1" }, token: "t", companyLogo: "", setCompanyLogo: jest.fn(), isDemo: false });
  useAuthStore.getState = () => ({ company: { id: "c1" } });
  return { useAuthStore };
});
jest.mock("@/services/api", () => ({ BASE_URL: "http://localhost", companiesApi: { updateProfile: jest.fn() } }));
jest.mock("@/components/screens/configuracoes/FrenteDaLoja", () => ({ FrenteDaLoja: () => null, nomeDaFrente: () => "" }));
jest.mock("@/components/screens/configuracoes/casca/pdv", () => ({ usePdvDaCasca: () => ({ display: {}, invalidate: jest.fn(), isLoading: false }) }));

import { CampoSalva } from "@/components/screens/configuracoes/casca/CampoSalva";
import { BlocoContato } from "@/components/screens/configuracoes/casca/loja";
import type { CampoQueSalva } from "@/hooks/useCampoQueSalva";
import { zerarSalvamentosPendentes } from "@/utils/salvamentosPendentes";

function fakeCampo(extra: Partial<CampoQueSalva> = {}): CampoQueSalva {
  return {
    valor: "Lume Moda", aoDigitar: jest.fn(), aoEntrar: jest.fn(), aoSair: jest.fn(), aoEnviar: jest.fn(), desfazer: jest.fn(), aoFocarDesfazer: jest.fn(), aoDesfocarDesfazer: jest.fn(),
    fase: "parado", mensagem: null, salvandoVisivel: false, salvoVisivel: false, voltouVisivel: false, sujo: false,
    ...extra,
  };
}

let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); zerarSalvamentosPendentes(); });
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

async function montar(el: React.ReactElement) { await act(async () => { root.render(el); }); }
const ordem = () => Array.from(host.querySelectorAll("label, input, textarea, button")).map((n) => n.tagName);

describe("CampoSalva: acessibilidade", () => {
  it("o rótulo está ligado ao campo (for e id)", async () => {
    await montar(<CampoSalva campo={fakeCampo()} id="cfg-f-nome" rotulo="Nome da loja" />);
    const label = host.querySelector("label")!;
    expect(label.textContent).toBe("Nome da loja");
    expect(label.getAttribute("for")).toBe("cfg-f-nome");
    expect(host.querySelector("#cfg-f-nome")!.tagName).toBe("INPUT");
  });

  it("Desfazer pelo teclado devolve o foco ao campo; pelo mouse, não mexe no foco", async () => {
    const campo = fakeCampo({ fase: "salvo", salvoVisivel: true });
    await montar(<CampoSalva campo={campo} id="cfg-f-nome" idTeste="campo-nome" rotulo="Nome da loja" />);
    const botao = host.querySelector("button")!;
    await act(async () => { botao.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
    expect(document.activeElement).not.toBe(host.querySelector("input"));
    await act(async () => { botao.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })); });
    expect(campo.desfazer).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(host.querySelector("input"));
  });

  it("a ordem do Tab: rótulo, campo e, logo depois, o Desfazer", async () => {
    await montar(<CampoSalva campo={fakeCampo({ fase: "salvo", salvoVisivel: true })} id="cfg-f-nome" rotulo="Nome da loja" hint="Aparece no cupom." />);
    expect(ordem()).toEqual(["LABEL", "INPUT", "BUTTON"]);
    const botao = host.querySelector("button")!;
    expect(botao.textContent).toBe("Desfazer");
    expect(host.textContent).toContain("✓ Salvo");
    // sem tabindex positivo em lugar nenhum
    const positivos = Array.from(host.querySelectorAll("[tabindex]")).filter((n) => Number(n.getAttribute("tabindex")) > 0);
    expect(positivos).toHaveLength(0);
  });

  it("o Desfazer chama campo.desfazer", async () => {
    const campo = fakeCampo({ fase: "salvo", salvoVisivel: true });
    await montar(<CampoSalva campo={campo} id="cfg-f-nome" rotulo="Nome da loja" />);
    await act(async () => { host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(campo.desfazer).toHaveBeenCalledTimes(1);
  });

  it("sem 'Salvo' não há botão para o Tab, mas as duas regiões aria-live já estão montadas", async () => {
    await montar(<CampoSalva campo={fakeCampo()} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect(host.querySelector("button")).toBeNull();
    const vivas = host.querySelectorAll('[aria-live="polite"]');
    expect(vivas.length).toBe(2);
    vivas.forEach((v) => expect(v.getAttribute("role")).toBe("status"));
  });

  it("'Voltou ao anterior' e 'Salvando…' entram na região viva, sem o botão", async () => {
    await montar(<CampoSalva campo={fakeCampo({ fase: "voltou", voltouVisivel: true })} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect(host.textContent).toContain("Voltou ao anterior");
    expect(host.querySelector("button")).toBeNull();
    await montar(<CampoSalva campo={fakeCampo({ fase: "salvando", salvandoVisivel: true })} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect(host.textContent).toContain("Salvando…");
  });

  it("erro: aria-invalid e aria-describedby apontam para a mensagem, que fica na região viva; a dica sai", async () => {
    await montar(<CampoSalva campo={fakeCampo({ fase: "erro", mensagem: "Formato inválido" })} id="cfg-f-email" rotulo="E-mail da loja" hint="Usado nas notas fiscais." />);
    const campo = host.querySelector("#cfg-f-email")!;
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    const alvo = document.getElementById(campo.getAttribute("aria-describedby")!)!;
    expect(alvo.textContent).toBe("Formato inválido");
    expect(alvo.closest('[aria-live="polite"]')).not.toBeNull();
    expect(host.textContent).not.toContain("Usado nas notas fiscais.");
  });

  it("sem erro: a dica descreve o campo e não há aria-invalid", async () => {
    await montar(<CampoSalva campo={fakeCampo()} id="cfg-f-email" rotulo="E-mail da loja" hint="Usado nas notas fiscais." />);
    const campo = host.querySelector("#cfg-f-email")!;
    expect(campo.getAttribute("aria-invalid")).toBeNull();
    expect(document.getElementById(campo.getAttribute("aria-describedby")!)!.textContent).toBe("Usado nas notas fiscais.");
  });

  it("'tentando de novo' e 'recusado' aparecem embaixo do campo", async () => {
    await montar(<CampoSalva campo={fakeCampo({ fase: "tentando", mensagem: "Não deu para salvar. Tentando de novo…" })} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect(host.textContent).toContain("Não deu para salvar. Tentando de novo…");
    await montar(<CampoSalva campo={fakeCampo({ fase: "recusado", mensagem: "Esse nome não vale." })} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect(host.querySelector("#cfg-f-nome")!.getAttribute("aria-invalid")).toBe("true");
  });

  it("endereço é de várias linhas; a unidade fica dentro do campo", async () => {
    await montar(<CampoSalva campo={fakeCampo()} id="cfg-f-end" rotulo="Endereço" multilinha />);
    expect(host.querySelector("#cfg-f-end")!.tagName).toBe("TEXTAREA");
    await montar(<CampoSalva campo={fakeCampo({ valor: "3,5" })} id="cfg-f-pct" rotulo="Crédito" unidade="%" />);
    expect(host.textContent).toContain("%");
  });

  it("enquanto 'Salvo' está na tela, o campo ganha o realce de 'mudou' (anel); sem ele, não", async () => {
    await montar(<CampoSalva campo={fakeCampo({ fase: "salvo", salvoVisivel: true })} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect((host.querySelector("#cfg-f-nome") as HTMLElement).style.boxShadow).toContain("0 0 0 3px");
    await montar(<CampoSalva campo={fakeCampo()} id="cfg-f-nome" rotulo="Nome da loja" />);
    expect((host.querySelector("#cfg-f-nome") as HTMLElement).style.boxShadow).toBe("");
  });

  it("Enter grava em campo de uma linha; em várias linhas só com enterSalva", async () => {
    const um = fakeCampo();
    await montar(<CampoSalva campo={um} id="cfg-f-a" rotulo="A" />);
    await act(async () => { host.querySelector("#cfg-f-a")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    // o submit de uma linha vem pelo onSubmitEditing do TextInput (keydown Enter no RNW)
    expect((um.aoEnviar as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(1);

    const varias = fakeCampo();
    await montar(<CampoSalva campo={varias} id="cfg-f-b" rotulo="B" multilinha enterSalva />);
    await act(async () => { host.querySelector("#cfg-f-b")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    expect((varias.aoEnviar as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(1);

    const livre = fakeCampo();
    await montar(<CampoSalva campo={livre} id="cfg-f-c" rotulo="C" multilinha />);
    await act(async () => { host.querySelector("#cfg-f-c")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    expect(livre.aoEnviar).not.toHaveBeenCalled();
  });
});

describe("o perfil relido não sobrescreve o campo em edição", () => {
  const perfil = (phone: string): any => ({ companyName: "Lume Moda", address: "Rua das Flores, 10", email: "a@b.co", phone, salvarCampo: jest.fn(async () => ({ ok: true })) });
  const telefone = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => (n.props as any).testID === "campo-telefone-da-loja" && typeof (n.props as any).onChangeText === "function")[0];

  it("telefone em edição fica; com o campo quieto, o que chega do servidor entra", () => {
    let tree!: renderer.ReactTestRenderer;
    actTR(() => { tree = renderer.create(<BlocoContato perfil={perfil("(11) 99999-0000")} />); });
    expect(telefone(tree).props.value).toBe("(11) 99999-0000");
    actTR(() => { telefone(tree).props.onFocus(); telefone(tree).props.onChangeText("11988"); });
    expect(telefone(tree).props.value).toBe("(11) 988");
    // o perfil é relido (foco voltou para a tela) com o valor antigo ou outro: não mexe no que está sendo digitado
    actTR(() => { tree.update(<BlocoContato perfil={perfil("(11) 90000-1111")} />); });
    expect(telefone(tree).props.value).toBe("(11) 988");
    tree.unmount();

    let quieto!: renderer.ReactTestRenderer;
    actTR(() => { quieto = renderer.create(<BlocoContato perfil={perfil("(11) 99999-0000")} />); });
    actTR(() => { quieto.update(<BlocoContato perfil={perfil("(11) 90000-1111")} />); });
    expect(telefone(quieto).props.value).toBe("(11) 90000-1111");
    quieto.unmount();
  });
});
