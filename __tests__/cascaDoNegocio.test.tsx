// A casca aprovada em 29/12/2026: barra lateral geométrica e topo com a conta.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { CSS_DA_CASCA } from "@/components/casca/cssDaCasca";
import { CartaoDaLoja, ItemDoMenu, LogoDaLoja } from "@/components/casca/pecas";
import { TopoDaCasca, papelNaConta, primeiroNomeDe } from "@/components/casca/TopoDaCasca";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));

const cria = (el: any) => { let t!: renderer.ReactTestRenderer; act(() => { t = renderer.create(el); }); return t; };
const texto = (n: any): string => (typeof n === "string" ? n : (n?.children || []).map(texto).join(""));
const porTeste = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type === "string" && n.props["data-testid"] === id);

describe("item do menu", () => {
  test("o atual se anuncia, abre no clique e no Enter", () => {
    const abre = jest.fn();
    const t = cria(<ItemDoMenu nome="Vendas" icone="x" atual onAbrir={abre} />);
    const a = t.root.findByType("a" as any);
    expect(a.props["aria-current"]).toBe("page");
    expect(a.props.className).toContain("atual");
    act(() => { a.props.onClick({ preventDefault() {} }); a.props.onKeyDown({ key: "Enter", preventDefault() {} }); });
    expect(abre).toHaveBeenCalledTimes(2);
  });
  test("em breve não abre", () => {
    const abre = jest.fn();
    const a = cria(<ItemDoMenu nome="X" icone="x" atual={false} emBreve onAbrir={abre} />).root.findByType("a" as any);
    act(() => { a.props.onClick({ preventDefault() {} }); });
    expect(abre).not.toHaveBeenCalled();
  });
  test("plano acima do da loja: selo e explicação", () => {
    const t = cria(<ItemDoMenu nome="Crediário" icone="x" atual={false} plano="Negócio" onAbrir={() => {}} />);
    expect(t.root.findByType("a" as any).props.title).toBe("Crediário: disponível no plano Negócio");
  });
});

describe("cartão da loja", () => {
  test("com logo mostra a logo; se ela não abrir, a inicial", () => {
    const t = cria(<LogoDaLoja url="https://exemplo.test/logo.png" inicial="L" todas={false} />);
    const img = t.root.findByType("img" as any);
    act(() => { img.props.onError(); });
    expect(t.root.findAllByType("img" as any)).toHaveLength(0);
    expect(texto(t.toJSON())).toBe("L");
  });
  test("sem logo: a inicial, e o clique abre a troca", () => {
    const abre = jest.fn();
    const t = cria(<CartaoDaLoja nome="loja teste" linha="Plano Negócio" logo={null} todas={false} trocando={false} onAbrir={abre} />);
    expect(texto(t.toJSON())).toBe("Lloja testePlano Negócio");
    act(() => { porTeste(t, "casca-loja")[0].props.onClick(); });
    expect(abre).toHaveBeenCalled();
  });
});

describe("topo", () => {
  const monta = (p: any = {}) => {
    const f = { onTema: jest.fn(), onConfiguracoes: jest.fn(), onConta: jest.fn(), onSair: jest.fn() };
    return { f, t: cria(<TopoDaCasca escuro={false} nome="Marina Alves" linha="Titular · Plano Negócio" {...f} {...p}><i /></TopoDaCasca>) };
  };
  test("Sair só existe dentro do menu da conta", () => {
    const { t, f } = monta();
    expect(texto(t.toJSON())).not.toContain("Sair");
    act(() => { porTeste(t, "casca-conta")[0].props.onClick(); });
    const itens = t.root.findAll((n) => n.type === "button" && n.props.role === "menuitem");
    expect(itens.map(texto)).toEqual(["Minha conta", "Sair"]);
    act(() => { itens[1].props.onClick(); });
    expect(f.onSair).toHaveBeenCalledTimes(1);
    expect(porTeste(t, "casca-menu")).toHaveLength(0);
  });
  test("clicar fora fecha sem escolher nada", () => {
    const { t, f } = monta();
    act(() => { porTeste(t, "casca-conta")[0].props.onClick(); });
    act(() => { porTeste(t, "casca-fecha")[0].props.onClick(); });
    expect(porTeste(t, "casca-menu")).toHaveLength(0);
    expect(f.onSair).not.toHaveBeenCalled();
  });
  test("o tema diz para onde vai", () => {
    expect(monta({ escuro: true }).t.root.findAll((n) => n.type === "button" && n.props["aria-label"] === "Modo claro")).toHaveLength(1);
  });
  test("em Configurações, a engrenagem se marca; fora, não", () => {
    const engrenagem = (p?: any) => monta(p).t.root.findAll((n) => n.type === "button" && n.props["aria-label"] === "Configurações")[0];
    expect(engrenagem({ emConfiguracoes: true }).props["aria-current"]).toBe("page");
    expect(engrenagem().props["aria-current"]).toBeUndefined();
  });
  test("papel e primeiro nome", () => {
    expect([papelNaConta("owner"), papelNaConta("member"), papelNaConta("gerente"), papelNaConta(null)]).toEqual(["Titular", "Equipe", "Gerente", null]);
    expect([primeiroNomeDe("  Marina Alves "), primeiroNomeDe(null)]).toEqual(["Marina", "Conta"]);
  });
});

describe("estilo", () => {
  test("nada se mexe sem parar: a casca está em todas as telas", () => {
    expect(CSS_DA_CASCA).not.toContain("infinite");
  });
  test("o topo mantém os 46 px com que o Caixa e o Crediário contam", () => {
    expect(CSS_DA_CASCA).toMatch(/\.casca-topo\{[^}]*height:46px/);
  });
  test("contraste de seção: barra sólida acima do conteúdo, faixa no topo e nada desfocado atrás", () => {
    const regra = (nome: string) => CSS_DA_CASCA.match(new RegExp("\\n\\." + nome + "\\{[^}]*\\}"))![0];
    expect(regra("casca-barra")).toMatch(/z-index:1;.*background:linear-gradient\(180deg,#[0-9a-f]+,#[0-9a-f]+\);box-shadow:/);
    expect(regra("casca-topo")).toMatch(/background:rgba.*border-bottom:1px solid/);
    expect(regra("casca-barra") + regra("casca-topo")).not.toMatch(/backdrop-filter|radial-gradient/);
    expect(CSS_DA_CASCA).toContain(".casca-grupo-nome::after");
  });
  test("botões do topo: 36 px no desenho, 44 px no toque, também no celular", () => {
    expect(CSS_DA_CASCA).toMatch(/\.casca-topo \.casca-botao::after[^{]*\.casca-topo-celular>\[role=button\]::after\{[^}]*inset:-4px/);
  });
  test("o realce do mouse só existe para mouse", () => {
    const antes = CSS_DA_CASCA.slice(0, CSS_DA_CASCA.indexOf("@media (hover:hover)"));
    expect(antes).not.toContain(":hover");
  });
});
