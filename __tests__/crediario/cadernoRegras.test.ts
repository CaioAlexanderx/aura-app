// Caderno de fiado por foto (30/12/2026): regras, módulos e o gravador.
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import { GravadorDoCaderno } from "@/components/screens/crediario/caderno/gravador";
import { rotaDeConferirCaderno } from "@/components/screens/crediario/links";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import {
  diaErrado, faltaNaLinha, fiadoEmBranco, fiadoNovo, fiadoParaServidor, lerValor, mascararValor, paraServidor, paraTela, resumoDoCaderno,
  textoDoLink, textoDoSalvar, textoFalta, textoFicaPronto, textoRecebemosCaderno, textoSalvos, valorParaTexto, venceParaTexto,
} from "@/utils/caderno";

const HOJE = "2026-12-30";
const lote = (o: any = {}) => ({ id: "k1", status: "recebido", fotos: 1, prazo: null, linhas: 0, salvos: 0, ...o });
const linha = (o: any = {}) => ({ id: "a", ordem: 1, nome: "Joana", valor: 60, vence: "2027-02-10", confira: false, customer_id: null, mesma_da_linha: null, outra_pessoa: false, cliente: null, parecidos: [], escolher: false, ...o });
const sp = (t: string) => t.replace(/\u00a0/g, " ");

test("o link só existe com a chave ligada, ou com caderno pronto para conferir", () => {
  expect(textoDoLink(undefined)).toBeNull();
  expect(textoDoLink({} as any)).toBeNull();
  expect(textoDoLink({ ligado: false, lotes: [], prazo_se_mandar_agora: null })).toBeNull();
  expect(textoDoLink({ ligado: true, lotes: [], prazo_se_mandar_agora: null })).toBe("Mandar foto do meu caderno de fiado");
  expect(textoDoLink({ ligado: false, lotes: [lote({ status: "pronto" })] as any, prazo_se_mandar_agora: null })).toBe("Conferir o que foi lido no meu caderno");
});

test("valor da direita para a esquerda; em branco não vira zero", () => {
  expect(["6", "6000", "R$ 1.234,56", "0", ""].map(mascararValor)).toEqual(["0,06", "60,00", "1.234,56", "", ""]);
  expect(["60,00", "1.234,56", "", "0,00"].map(lerValor)).toEqual([60, 1234.56, null, null]);
  expect([60, 45.5, null, 0].map(valorParaTexto)).toEqual(["60,00", "45,50", "", ""]);
});

test("o vencimento só mostra o ano quando não é a próxima vez daquele dia", () => {
  expect(venceParaTexto("2027-02-10", HOJE)).toBe("10/02");
  expect(venceParaTexto("2026-12-30", HOJE)).toBe("30/12");
  expect(venceParaTexto("2026-11-10", HOJE)).toBe("10/11/26");
  expect(venceParaTexto("2028-02-10", HOJE)).toBe("10/02/28");
  expect(venceParaTexto(null, HOJE)).toBe("");
});

test("ida e volta da linha não muda nada, também com dia que já passou", () => {
  for (const vence of ["2027-02-10", "2026-11-10", "2028-02-10"]) {
    expect(paraServidor(paraTela(linha({ vence }), HOJE), HOJE)).toEqual({ id: "a", nome: "Joana", valor: 60, vence, customer_id: null, mesma_da_linha: null, outra_pessoa: false });
  }
});

test("o que falta na linha, na ordem dos campos", () => {
  const t = (o: any) => faltaNaLinha(paraTela(linha(o), HOJE), HOJE)?.campo ?? null;
  expect([t({ nome: null, valor: null }), t({ valor: null }), t({ vence: null }), t({ escolher: true }), t({})]).toEqual(["nome", "valor", "vence", "pessoa", null]);
  expect(faltaNaLinha({ ...paraTela(linha(), HOJE), vence: "31/02" }, HOJE)?.campo).toBe("vence");
});

test("textos no singular e no plural", () => {
  expect([0, 1, 4].map(textoDoSalvar)).toEqual(["Fechar sem salvar", "Salvar o fiado", "Salvar os 4 fiados"]);
  expect([1, 2].map(textoFalta)).toEqual(["Falta conferir 1 linha. Nada foi salvo ainda.", "Falta conferir 2 linhas. Nada foi salvo ainda."]);
  expect([1, 3].map(textoRecebemosCaderno)).toEqual(["Recebemos 1 foto do seu caderno", "Recebemos 3 fotos do seu caderno"]);
  expect(sp(textoSalvos(4, 305))).toBe("4 fiados no Crediário, R$ 305,00 no total.");
  expect(textoSalvos(0, 0)).toBe("Caderno fechado. Nenhum fiado foi salvo.");
  expect(textoFicaPronto({ prazo: null })).toBe("A gente avisa quando estiver pronto para você conferir.");
});

test("a equipe: dúvida contada, dia impossível e linha em branco", () => {
  const f = (o: any) => ({ ...fiadoNovo(), ...o });
  const ls = [f({ nome: " Dona  Cida ", valor: "45,00", vence: "10/02" }), f({ nome: "Bete" }), f({ nome: "Marcos", valor: "120,00", vence: "10/02", confira: true }), f({})];
  expect(fiadoEmBranco(ls[3])).toBe(true);
  expect(fiadoParaServidor(ls[0], HOJE)).toEqual({ nome: "Dona Cida", valor: 45, vence: "2027-02-10", confira: false });
  expect(resumoDoCaderno(ls, HOJE)).toContain("3 linhas, 2 com dúvida.");
  expect(diaErrado(f({ vence: "31/02" }), HOJE)).toBe(true);
  expect(diaErrado(f({}), HOJE)).toBe(false);
});

test("as telas têm chave própria e somem junto do Crediário", () => {
  for (const mod of ["crediario.caderno", "crediario.conferir_caderno"]) {
    expect(computeVisibleModules("negocio", null, null).has(mod)).toBe(true);
    expect(computeVisibleModules("essencial", null, null).has(mod)).toBe(false);
    expect(computeVisibleModules("negocio", { crediario: false } as any, null).has(mod)).toBe(false);
  }
  // Quem só tem Estoque na Equipe não vê; quem tem Vendas vê.
  expect(computeVisibleModules("negocio", null, { permissions: { vendas: true } } as any).has("crediario.caderno")).toBe(true);
  expect(computeVisibleModules("negocio", null, { permissions: { estoque: true } } as any).has("crediario.caderno")).toBe(false);
  expect(rotaDeConferirCaderno("a b")).toBe("/crediario/conferir-caderno?lote=a%20b");
});

describe("o gravador", () => {
  const cria = (enviar: any) => { const ok = jest.fn(); const erro = jest.fn(); return { g: new GravadorDoCaderno(enviar, ok, erro), ok, erro }; };
  test("junta as mudanças da mesma linha numa chamada", async () => {
    const enviar = jest.fn(async () => ({ linhas: [] }));
    const { g } = cria(enviar);
    g.mudar({ id: "a", nome: "Jo" }); g.mudar({ id: "a", nome: "Joana" }); g.mudar({ id: "a", valor: 60 });
    expect(await g.descarregar()).toBe(true);
    expect(enviar.mock.calls).toEqual([[[{ id: "a", nome: "Joana", valor: 60 }]]]);
    await g.descarregar();
    expect(enviar).toHaveBeenCalledTimes(1);
  });
  test("caiu a internet: guarda, e o mais novo vence na próxima", async () => {
    let g: GravadorDoCaderno; let vez = 0;
    const enviar = jest.fn(async (_l: any) => { if (vez++ === 0) { g.mudar({ id: "a", nome: "Novo" }); throw new Error("x"); } return { linhas: [] }; });
    const c = cria(enviar); g = c.g;
    g.mudar({ id: "a", nome: "Velho", valor: 60 });
    expect(await g.descarregar()).toBe(false);
    expect(c.erro).toHaveBeenCalledTimes(1);
    expect(await g.descarregar()).toBe(true);
    expect(enviar.mock.calls[1][0]).toEqual([{ id: "a", nome: "Novo", valor: 60 }]);
  });
  test("a resposta diz quais linhas já mudaram de novo", async () => {
    let g: GravadorDoCaderno;
    const c = cria(async () => { g.mudar({ id: "a", nome: "Outro" }); return { linhas: [{ id: "a" }] }; }); g = c.g;
    g.mudar({ id: "a", nome: "Um" });
    await g.descarregar();
    expect([...c.ok.mock.calls[0][1]]).toEqual(["a"]);
    await g.esvaziar();
  });
});
