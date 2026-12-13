// Loja única (13/12/2026): o app só desenha as páginas com token e o
// personalizador; o resto do endereço é a loja comum, do servidor.
import { saiDoAppNaLojaUnica, enderecoNaLojaDoServidor } from "@/components/studio/storefront/slugDaVitrine";

const unica = { slug: "loja", base: "/", unica: true };

describe("quando o app devolve a cliente à loja do servidor", () => {
  it("na loja única, fora das páginas do app", () => {
    expect(saiDoAppNaLojaUnica(["[slug]"], unica)).toBe(true);
    expect(saiDoAppNaLojaUnica(["[slug]#vista=todos"], unica)).toBe(true);
    expect(saiDoAppNaLojaUnica(["[slug]", "p", "[id]"], unica)).toBe(true);
    expect(saiDoAppNaLojaUnica(["[slug]", "c", "[categoria]"], unica)).toBe(true);
    expect(saiDoAppNaLojaUnica(["[slug]", "orcamento"], unica)).toBe(true);
  });

  it("as páginas com token e o personalizador ficam no app", () => {
    for (const tela of ["pedido", "acompanhar", "aprovacao", "personalizar"]) {
      expect(saiDoAppNaLojaUnica(["[slug]", tela, "[token]"], unica)).toBe(false);
    }
  });

  it("sem a marca do servidor, nada muda", () => {
    expect(saiDoAppNaLojaUnica(["[slug]"], { slug: "loja" })).toBe(false);
    expect(saiDoAppNaLojaUnica(["[slug]"], null)).toBe(false);
    expect(saiDoAppNaLojaUnica([], unica)).toBe(false);
  });
});

describe("o endereço carregado no servidor", () => {
  it("nos endereços da Aura, o próprio caminho da rota", () => {
    expect(enderecoNaLojaDoServidor("/loja", "loja", "loja.getaura.com.br")).toBe("/loja");
    expect(enderecoNaLojaDoServidor("/loja/p/1", "loja", "localhost")).toBe("/loja/p/1");
  });

  it("no domínio próprio, sem o slug", () => {
    expect(enderecoNaLojaDoServidor("/loja", "loja", "www.minhaloja.com.br")).toBe("/");
    expect(enderecoNaLojaDoServidor("/loja/p/1", "loja", "www.minhaloja.com.br")).toBe("/p/1");
    expect(enderecoNaLojaDoServidor("/loja#vista=todos", "loja", "www.minhaloja.com.br")).toBe("/#vista=todos");
    expect(enderecoNaLojaDoServidor("/p/1", "loja", "www.minhaloja.com.br")).toBe("/p/1");
  });

  it("sem caminho, a home da loja", () => {
    expect(enderecoNaLojaDoServidor("", "loja", "loja.getaura.com.br")).toBe("/loja");
  });
});
