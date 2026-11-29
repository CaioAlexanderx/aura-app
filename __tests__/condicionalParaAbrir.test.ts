// ============================================================
// "Ver a condicional" do aviso do Caixa (Nina, 29/11): o recado em memória que atravessa a navegação
// e o id da condicional recém-guardada.
// ============================================================
import {
  pedirParaAbrirCondicional, espiarCondicionalParaAbrir, consumirCondicionalParaAbrir, __zerarCondicionalParaAbrir,
  idDaCondicionalGuardada, VALIDADE_DO_PEDIDO_MS,
} from "@/utils/condicionalParaAbrir";

beforeEach(() => __zerarCondicionalParaAbrir());

describe("recado em memória", () => {
  it("o aviso pede, a aba consome uma vez só", () => {
    pedirParaAbrirCondicional("cond-1", "loja-1", 1000);
    expect(espiarCondicionalParaAbrir(1001)).toEqual({ id: "cond-1", loja: "loja-1" });
    expect(consumirCondicionalParaAbrir(1002)).toEqual({ id: "cond-1", loja: "loja-1" });
    expect(consumirCondicionalParaAbrir(1003)).toBeNull();
  });

  it("recado velho não abre gaveta de surpresa", () => {
    pedirParaAbrirCondicional("cond-1", "loja-1", 1000);
    expect(espiarCondicionalParaAbrir(1000 + VALIDADE_DO_PEDIDO_MS + 1)).toBeNull();
    expect(consumirCondicionalParaAbrir(1000 + VALIDADE_DO_PEDIDO_MS + 1)).toBeNull();
  });

  it("id vazio ou 'undefined' não deixa recado", () => {
    pedirParaAbrirCondicional(undefined, "loja-1");
    expect(espiarCondicionalParaAbrir()).toBeNull();
    pedirParaAbrirCondicional("undefined", "loja-1");
    expect(espiarCondicionalParaAbrir()).toBeNull();
    pedirParaAbrirCondicional("", null);
    expect(espiarCondicionalParaAbrir()).toBeNull();
  });
});

describe("idDaCondicionalGuardada", () => {
  it("lê o id de onde ele vier", () => {
    expect(idDaCondicionalGuardada({ id: "c-1" })).toBe("c-1");
    expect(idDaCondicionalGuardada({ condicional: { id: "c-2" } })).toBe("c-2");
    expect(idDaCondicionalGuardada({ condicional_id: "c-3" })).toBe("c-3");
  });
  it("sem id devolve null (nunca a palavra 'undefined')", () => {
    expect(idDaCondicionalGuardada({})).toBeNull();
    expect(idDaCondicionalGuardada(null)).toBeNull();
    expect(idDaCondicionalGuardada({ id: "undefined" })).toBeNull();
  });
});
