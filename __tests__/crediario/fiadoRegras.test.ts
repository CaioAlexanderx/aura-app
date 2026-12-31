// Fiado (30/12/2026): o vencimento digitado, a mensagem do lembrete, a linha do
// Painel e as chaves das telas. Nomes, telefones e valores inventados.
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import {
  comoChamar, diaPorExtenso, fimDoTelefone, lerVencimento, mascararDia, mensagemDoLembrete, mesmoNome, modeloDaLoja, quando, tituloDoDia,
} from "@/components/screens/crediario/regras";
import { lerPedidoDeVencem, rotaDosQueVencem } from "@/components/screens/crediario/links";
import { pendenciasDoDia } from "@/components/painel-vidro/regras/precisaDeVoce";
import { computeVisibleModules } from "@/hooks/useVisibleModules";

const fiado = (o: any = {}) => ({
  customer_id: "c1", company_id: "l1", loja: "Loja Exemplo", nome: "Joana Exemplo", telefone: null, valor: 60, vencimento: "2027-02-10",
  parcelas: 1, parcela: "1/1", saldo: 60, confira: false, ...o,
});
const espacos = (t: string) => t.replace(/\u00a0/g, " ");

describe("vence em", () => {
  test("a máscara põe as barras, também em quem já digita com barra", () => {
    expect(["1", "10", "100", "1002", "10022027", "5/2/2027"].map(mascararDia)).toEqual(["1", "10", "10/0", "10/02", "10/02/2027", "05/02/2027"]);
  });
  test("sem ano é a próxima vez que o dia chega, também na virada do ano", () => {
    expect(lerVencimento("10/02", "2026-12-30")).toBe("2027-02-10");
    expect(lerVencimento("31/12", "2026-12-30")).toBe("2026-12-31");
    expect(lerVencimento("30/12", "2026-12-30")).toBe("2026-12-30");
    expect(lerVencimento("29/12", "2026-12-30")).toBe("2027-12-29");
    expect(lerVencimento("29/02", "2027-01-10")).toBe("2028-02-29");
  });
  test("com ano é aquele; dia que não existe não passa", () => {
    expect(lerVencimento("10/02/2026", "2026-12-30")).toBe("2026-02-10");
    expect(lerVencimento("10/02/27", "2026-12-30")).toBe("2027-02-10");
    expect(["31/02", "10", "", "00/01", "10/13", "10/02/2099"].map((t) => lerVencimento(t, "2026-12-30"))).toEqual([null, null, null, null, null, null]);
  });
  test("o dia por extenso", () => expect(diaPorExtenso("2027-02-10")).toMatch(/^quarta.*, 10 de fevereiro de 2027$/i));
});

test("mesmo nome ignora acento, maiúscula e espaço, e não aceita só um pedaço", () => {
  const lista = [{ name: "Joana  Exemplo" }, { name: "joaná exemplo" }, { name: "Joana Exemplo Dois" }];
  expect(mesmoNome(lista, " JOANA EXEMPLO ")).toEqual(lista.slice(0, 2));
  expect(fimDoTelefone("(11) 90000-1234")).toBe("final 1234");
  expect(fimDoTelefone(null)).toBe("sem telefone");
});

describe("a mensagem", () => {
  test("texto do mockup, com o tempo certo do verbo", () => {
    const de = (hoje: string) => espacos(mensagemDoLembrete(fiado(), hoje, null, null));
    expect(de("2027-02-09")).toBe("Oi, Joana! Passando para lembrar do fiado de R$ 60,00, que vence amanhã. Qualquer coisa, me chama.");
    expect(de("2027-02-10")).toContain("que vence hoje.");
    expect(de("2027-02-12")).toContain("que venceu dia 10/02.");
    expect(de("2027-02-01")).toContain("que vence dia 10/02.");
  });
  test("o tratamento vai junto do nome", () => {
    expect(["Dona Cida Exemplo", "Seu Zé", "Joana", "Dona"].map(comoChamar)).toEqual(["Dona Cida", "Seu Zé", "Joana", "Dona"]);
  });
  test("o modelo da loja vence; o pronto da Aura e o de outra situação não entram", () => {
    const base = { name: "x", is_default: false } as any;
    const dela = { ...base, id: "1", origin: "loja", situation: "a_vencer", body: "{nome}, faltam {valor} na {loja}." };
    const modelos = [{ ...base, id: "2", origin: "aura", situation: "a_vencer", body: "aura" }, { ...base, id: "3", origin: "loja", situation: "em_atraso", body: "atraso" }, dela];
    expect(modeloDaLoja(modelos, "amanha")).toBe(dela);
    expect(modeloDaLoja(modelos, "hoje")).toBeNull();
    expect(modeloDaLoja(undefined, "amanha")).toBeNull();
    expect(espacos(mensagemDoLembrete(fiado(), "2027-02-09", dela, null))).toBe("Joana, faltam R$ 60,00 na Loja Exemplo.");
  });
});

test("título do dia, inclusive virando o mês e o ano", () => {
  expect(tituloDoDia(3, "2027-02-10", "2027-02-09")).toBe("Amanhã vencem 3");
  expect(tituloDoDia(1, "2027-01-01", "2026-12-31")).toBe("Amanhã vence 1");
  expect(tituloDoDia(0, "2027-03-01", "2027-02-28")).toBe("Amanhã não vence nenhum fiado");
  expect(tituloDoDia(2, "2027-02-08", "2027-02-09")).toBe("Venceram 2 em 08/02");
  expect(quando("2027-02-09", "2027-02-09")).toBe("hoje");
});

test("o link leva o dia e a loja; dia inválido vira amanhã", () => {
  expect(rotaDosQueVencem("2027-02-10")).toBe("/crediario/vencem?dia=2027-02-10");
  expect(rotaDosQueVencem("2027-02-10", "l1")).toBe("/crediario/vencem?dia=2027-02-10&loja=l1");
  expect(lerPedidoDeVencem({ dia: "2027-02-10", loja: "l1" })).toEqual({ dia: "2027-02-10", loja: "l1" });
  expect(lerPedidoDeVencem({ dia: "2027-02-31" })).toEqual({ dia: "amanha", loja: null });
});

describe("Precisa de você", () => {
  const p = (o: any) => pendenciasDoDia({ consolidado: false, hoje: "2027-02-09", m: (t: string) => t, podeCrediario: true, ...o } as any).filter((x) => x.chave.startsWith("amanha"));
  const dia = (clientes: any[]) => ({ hoje: "2027-02-09", dia: "2027-02-10", n: clientes.length, total: 0, clientes });
  test("uma linha que leva para a lista daquele dia", () => {
    const [l, ...resto] = p({ amanha: dia([fiado(), fiado({ customer_id: "c2", nome: "Beto Exemplo", valor: 45 })]) });
    expect(resto).toHaveLength(0);
    expect(l).toMatchObject({ titulo: "Amanhã vencem 2", valor: 105, rota: "/crediario/vencem?dia=2027-02-10", tom: "atenc" });
    expect(l.sub).toContain("Joana");
  });
  test("em Todas as lojas, uma linha por loja, dizendo qual", () => {
    const l = p({ consolidado: true, amanha: dia([fiado(), fiado({ company_id: "l2", loja: "Loja Dois" })]) });
    expect(l.map((x) => x.rota)).toEqual(["/crediario/vencem?dia=2027-02-10&loja=l1", "/crediario/vencem?dia=2027-02-10&loja=l2"]);
    expect(l[1].sub).toContain("Loja Dois");
  });
  test("sem Crediário, sem resposta ou sem ninguém: sem linha", () => {
    expect([undefined, null, dia([])].map((amanha) => p({ amanha }).length)).toEqual([0, 0, 0]);
  });
});

test("as telas têm chave própria e somem junto do Crediário", () => {
  for (const mod of ["crediario.anotar", "crediario.vencem"]) {
    expect(computeVisibleModules("negocio", null, null).has(mod)).toBe(true);
    expect(computeVisibleModules("essencial", null, null).has(mod)).toBe(false);
    expect(computeVisibleModules("negocio", { crediario: false } as any, null).has(mod)).toBe(false);
  }
});
