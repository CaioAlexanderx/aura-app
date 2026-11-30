// ============================================================
// useCampoQueSalva (Configurações salvam sozinhas, 29/11/2026).
//
// Todas as regras do campo, com relógio falso: grava ao sair, no Enter, 1 s depois de parar e ao
// desmontar; só se mudou; um save por vez e o último digitado vence (sem reordenar); a resposta não
// sobrescreve o que a pessoa continuou digitando; validação, vazio, rede com retry e "online", recusa
// (4xx), Desfazer (inclusive para vazio) e o registro de pendências (troca de loja e fechar a aba).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

const mockToastError = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: (...a: any[]) => mockToastError(...a), info: jest.fn() } }));

import {
  AVISO_VISIVEL_MS, TEXTO_TENTANDO, TEXTO_VAZIO, resultadoDoErro, useCampoQueSalva,
  type CampoQueSalva, type OpcoesDoCampo, type Resultado,
} from "@/hooks/useCampoQueSalva";
import { esperarSalvamentos, haSalvamentoPendente, zerarSalvamentosPendentes } from "@/utils/salvamentosPendentes";

const OK: Resultado = { ok: true };
const REDE: Resultado = { ok: false, tipo: "rede", mensagem: "sem rede" };
const RECUSA: Resultado = { ok: false, tipo: "servidor", mensagem: "Esse nome não vale." };

/** Um salvar que fica no ar até o teste responder, uma chamada por vez. */
function salvarControlado() {
  const chamadas: Array<{ valor: string; responder: (r: Resultado) => void }> = [];
  const salvar = jest.fn((valor: string) => new Promise<Resultado>((resolve) => { chamadas.push({ valor, responder: resolve }); }));
  return { salvar, chamadas };
}

function montar(inicial: Partial<OpcoesDoCampo> & { valorSalvo: string; salvar: OpcoesDoCampo["salvar"] }) {
  let atual!: CampoQueSalva;
  let opcoes: OpcoesDoCampo = { ...inicial } as OpcoesDoCampo;
  function Harness({ o }: { o: OpcoesDoCampo }) { atual = useCampoQueSalva(o); return null; }
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness o={opcoes} />); });
  return {
    get c() { return atual; },
    atualizar(extra: Partial<OpcoesDoCampo>) { opcoes = { ...opcoes, ...extra }; act(() => { tree.update(<Harness o={opcoes} />); }); },
    desmontar() { act(() => { tree.unmount(); }); },
  };
}

/** Avança o relógio e deixa as promessas andarem. */
async function passar(ms = 0) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}
async function responder(chamada: { responder: (r: Resultado) => void }, r: Resultado) {
  await act(async () => { chamada.responder(r); for (let i = 0; i < 6; i++) await Promise.resolve(); });
}
const digitar = (h: ReturnType<typeof montar>, t: string) => act(() => { h.c.aoDigitar(t); });

beforeEach(() => {
  jest.useFakeTimers();
  mockToastError.mockClear();
  zerarSalvamentosPendentes();
});
afterEach(() => { jest.useRealTimers(); });

describe("quando grava", () => {
  it("ao sair do campo: grava o valor sem as pontas e mostra 'Salvo' por 5 s", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "  Lume Moda ");
    expect(salvar).not.toHaveBeenCalled();
    act(() => { h.c.aoSair(); });
    await passar();
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith("Lume Moda");
    expect(h.c.salvoVisivel).toBe(true);
    expect(h.c.fase).toBe("salvo");
    await passar(AVISO_VISIVEL_MS - 1);
    expect(h.c.salvoVisivel).toBe(true);
    await passar(1);
    expect(h.c.salvoVisivel).toBe(false);
    expect(h.c.fase).toBe("parado");
    h.desmontar();
  });

  it("no Enter (campo de uma linha)", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "a@b.co", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "novo@b.co");
    act(() => { h.c.aoEnviar(); });
    await passar();
    expect(salvar).toHaveBeenCalledWith("novo@b.co");
    h.desmontar();
  });

  it("1 s depois de parar de digitar; cada tecla reinicia a espera", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "R");
    await passar(900);
    await digitar(h, "Rua");
    await passar(900);
    expect(salvar).not.toHaveBeenCalled();
    await passar(100);
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith("Rua");
    h.desmontar();
  });

  it("o atraso é configurável", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "", salvar, atrasoMs: 300 });
    await digitar(h, "x");
    await passar(299);
    expect(salvar).not.toHaveBeenCalled();
    await passar(1);
    expect(salvar).toHaveBeenCalledTimes(1);
    h.desmontar();
  });

  it("só grava se mudou: sair sem mexer, ou digitar o mesmo valor, não chama nada", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); h.c.aoSair(); });
    await passar(2000);
    await digitar(h, "Lume ");
    act(() => { h.c.aoSair(); });
    await passar(2000);
    expect(salvar).not.toHaveBeenCalled();
    expect(h.c.fase).toBe("parado");
    h.desmontar();
  });

  it("ao desmontar com algo pendente, grava; sem pendência, não", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    await digitar(h, "Lume Nova");
    h.desmontar();
    await passar();
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith("Lume Nova");

    const salvar2 = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const limpo = montar({ valorSalvo: "Lume", salvar: salvar2 });
    limpo.desmontar();
    await passar();
    expect(salvar2).not.toHaveBeenCalled();
  });

  it("nunca tira o foco: os estados trocam sem remontar o hook (o valor digitado fica)", async () => {
    const { salvar, chamadas } = salvarControlado();
    const h = montar({ valorSalvo: "a", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "ab");
    await passar(1000);
    expect(h.c.fase).toBe("salvando");
    await responder(chamadas[0], OK);
    expect(h.c.valor).toBe("ab");
    h.desmontar();
  });
});

describe("um save por vez, o último digitado vence", () => {
  it("o segundo save só sai depois do primeiro voltar, com o texto mais novo", async () => {
    const { salvar, chamadas } = salvarControlado();
    const h = montar({ valorSalvo: "", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "A");
    await passar(1000);
    expect(salvar).toHaveBeenCalledTimes(1);
    await digitar(h, "AB");
    await digitar(h, "ABC");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(salvar).toHaveBeenCalledTimes(1); // um por vez
    await responder(chamadas[0], OK);
    expect(salvar).toHaveBeenCalledTimes(2);
    expect(chamadas[1].valor).toBe("ABC");
    await responder(chamadas[1], OK);
    expect(h.c.valor).toBe("ABC");
    h.desmontar();
  });

  it("PUT fora de ordem: mesmo que o primeiro demore mais, a resposta velha não vira o valor", async () => {
    const { salvar, chamadas } = salvarControlado();
    const h = montar({ valorSalvo: "", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "um");
    act(() => { h.c.aoSair(); });
    await passar();
    await digitar(h, "dois");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(chamadas).toHaveLength(1);
    await responder(chamadas[0], OK);
    expect(chamadas).toHaveLength(2);
    expect(chamadas.map((c) => c.valor)).toEqual(["um", "dois"]);
    await responder(chamadas[1], OK);
    expect(h.c.valor).toBe("dois");
    expect(h.c.sujo).toBe(false);
    h.desmontar();
  });

  it("a resposta do save não sobrescreve o que a pessoa continuou digitando, nem o valor salvo que chega depois", async () => {
    const { salvar, chamadas } = salvarControlado();
    const h = montar({ valorSalvo: "(11) 9", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "(11) 98888");
    await passar(1000);
    await digitar(h, "(11) 98888-77");
    // o servidor devolve o telefone normalizado, enquanto a pessoa ainda digita
    h.atualizar({ valorSalvo: "(11) 98888" });
    await responder(chamadas[0], OK);
    expect(h.c.valor).toBe("(11) 98888-77");
    h.atualizar({ valorSalvo: "(11) 98888" });
    expect(h.c.valor).toBe("(11) 98888-77");
    h.desmontar();
  });
});

describe("o valor salvo que chega de fora (perfil relido)", () => {
  it("não sobrescreve o campo em edição nem o pendente", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume Mod");
    h.atualizar({ valorSalvo: "Lume (relido)" });
    expect(h.c.valor).toBe("Lume Mod");
    h.desmontar();
  });

  it("com o campo quieto entra, e o telefone que o servidor normalizou aparece ao sair", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "(11) 9", salvar });
    h.atualizar({ valorSalvo: "(11) 99999-0000" });
    expect(h.c.valor).toBe("(11) 99999-0000");

    act(() => { h.c.aoEntrar(); });
    await digitar(h, "(11) 98888-7777");
    act(() => { h.c.aoSair(); });
    await passar();
    h.atualizar({ valorSalvo: "(11) 98888-7777" });
    expect(h.c.valor).toBe("(11) 98888-7777");
    h.desmontar();
  });
});

describe("erro de validação", () => {
  const validar = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : "Formato inválido");

  it("só aparece depois de sair do campo ou de 1 s parado; não grava; some ao corrigir", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "a@b.co", salvar, validar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "a@");
    expect(h.c.mensagem).toBeNull();
    await passar(999);
    expect(h.c.mensagem).toBeNull();
    await passar(1);
    expect(h.c.fase).toBe("erro");
    expect(h.c.mensagem).toBe("Formato inválido");
    expect(salvar).not.toHaveBeenCalled();
    await digitar(h, "a@b.com");
    expect(h.c.mensagem).toBeNull();
    expect(h.c.fase).toBe("parado");
    await passar(1000);
    expect(salvar).toHaveBeenCalledWith("a@b.com");
    h.desmontar();
  });

  it("ao sair com valor inválido: erro na hora, o valor salvo continua o anterior e nada é enviado", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "a@b.co", salvar, validar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "sem-arroba");
    act(() => { h.c.aoSair(); });
    await passar(5000);
    expect(h.c.fase).toBe("erro");
    expect(h.c.valor).toBe("sem-arroba");
    expect(salvar).not.toHaveBeenCalled();
    h.desmontar();
    await passar();
    expect(salvar).not.toHaveBeenCalled(); // desmontar com erro de validação também não grava
  });
});

describe("campo vazio", () => {
  it("ao sair volta ao valor salvo e avisa por 5 s; nada é enviado", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume Moda", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "");
    await passar(1000); // parado, sem sair: ainda não mexe
    expect(h.c.valor).toBe("");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(h.c.valor).toBe("Lume Moda");
    expect(h.c.fase).toBe("vazio");
    expect(h.c.mensagem).toBe(TEXTO_VAZIO);
    expect(salvar).not.toHaveBeenCalled();
    await passar(AVISO_VISIVEL_MS);
    expect(h.c.mensagem).toBeNull();
    h.desmontar();
  });

  it("se o salvo já era vazio, nada acontece", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "   ");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(h.c.fase).toBe("parado");
    expect(h.c.mensagem).toBeNull();
    expect(salvar).not.toHaveBeenCalled();
    h.desmontar();
  });

  it("vazioNaoSalva: false grava o vazio (a taxa da maquininha vira 0)", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "3,5", salvar, vazioNaoSalva: false });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(salvar).toHaveBeenCalledWith("");
    h.desmontar();
  });
});

describe("sem rede ou 5xx: tenta de novo", () => {
  it("mantém o texto, avisa e repete em 2, 5, 10 e 30 s, e depois a cada 30 s", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => REDE);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume Moda");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(h.c.fase).toBe("tentando");
    expect(h.c.mensagem).toBe(TEXTO_TENTANDO);
    expect(h.c.valor).toBe("Lume Moda");

    const esperas = [2000, 5000, 10000, 30000, 30000];
    let chamadas = 1;
    for (const ms of esperas) {
      await passar(ms - 1);
      expect(salvar).toHaveBeenCalledTimes(chamadas);
      await passar(1);
      chamadas += 1;
      expect(salvar).toHaveBeenCalledTimes(chamadas);
      expect(h.c.valor).toBe("Lume Moda");
    }
    h.desmontar();
  });

  it("quando a rede volta (evento online), tenta na hora e, dando certo, mostra 'Salvo'", async () => {
    const salvar = jest.fn<Promise<Resultado>, [string]>(async () => REDE);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume Moda");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(salvar).toHaveBeenCalledTimes(1);
    salvar.mockImplementation(async () => OK);
    await act(async () => { window.dispatchEvent(new Event("online")); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(salvar).toHaveBeenCalledTimes(2);
    expect(h.c.salvoVisivel).toBe(true);
    expect(h.c.mensagem).toBeNull();
    h.desmontar();
  });

  it("digitar de novo troca o valor da tentativa", async () => {
    const salvar = jest.fn<Promise<Resultado>, [string]>(async () => REDE);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume M");
    act(() => { h.c.aoSair(); });
    await passar();
    await digitar(h, "Lume Moda");
    await passar(1000);
    expect(salvar.mock.calls.map((c) => c[0])).toEqual(["Lume M", "Lume Moda"]);
    salvar.mockImplementation(async () => OK);
    await passar(2000);
    expect(salvar.mock.calls[salvar.mock.calls.length - 1][0]).toBe("Lume Moda");
    expect(h.c.fase).toBe("salvo");
    h.desmontar();
  });

  it("desmontar com falha de rede avisa uma vez (toast), sem mexer em estado desmontado", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => REDE);
    const h = montar({ valorSalvo: "Lume", salvar });
    await digitar(h, "Lume Moda");
    h.desmontar();
    await passar();
    await passar(60000);
    expect(salvar).toHaveBeenCalledTimes(1); // não insiste depois de desmontar
    expect(mockToastError).toHaveBeenCalledTimes(1);
  });

  it("um erro lançado vira 'tentando', como a rede", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => { throw new Error("falhou"); });
    const h = montar({ valorSalvo: "a", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "ab");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(h.c.fase).toBe("tentando");
    h.desmontar();
  });
});

describe("recusado (4xx)", () => {
  it("mostra a frase do servidor, mantém o texto e não repete", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => RECUSA);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Nome ruim");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(h.c.fase).toBe("recusado");
    expect(h.c.mensagem).toBe("Esse nome não vale.");
    expect(h.c.valor).toBe("Nome ruim");
    await passar(120000);
    expect(salvar).toHaveBeenCalledTimes(1);
    // digitar de novo limpa a frase e tenta com o texto novo
    await digitar(h, "Nome bom");
    expect(h.c.mensagem).toBeNull();
    await passar(1000);
    expect(salvar).toHaveBeenCalledTimes(2);
    h.desmontar();
  });

  it("resultadoDoErro: 4xx recusa com a frase do servidor; rede e 5xx tentam de novo", () => {
    expect(resultadoDoErro({ status: 422, data: { error: "Frase do servidor." } }, "x")).toEqual({ ok: false, tipo: "servidor", mensagem: "Frase do servidor." });
    expect(resultadoDoErro({ status: 400, message: "Pedido ruim" }, "x")).toEqual({ ok: false, tipo: "servidor", mensagem: "Pedido ruim" });
    expect(resultadoDoErro({ status: 503 }, "x").ok === false && (resultadoDoErro({ status: 503 }, "x") as any).tipo).toBe("rede");
    expect((resultadoDoErro({ isNetworkError: true, status: 0 }, "x") as any).tipo).toBe("rede");
    expect((resultadoDoErro(new Error("boom"), "x") as any).tipo).toBe("rede");
  });
});

describe("Desfazer", () => {
  it("volta ao valor de quando a pessoa entrou no campo, grava e mostra 'Voltou ao anterior'", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume Moda");
    act(() => { h.c.aoSair(); });
    await passar();
    expect(h.c.salvoVisivel).toBe(true);
    act(() => { h.c.desfazer(); });
    await passar();
    expect(h.c.valor).toBe("Lume");
    expect(salvar.mock.calls.map((c) => c[0])).toEqual(["Lume Moda", "Lume"]);
    expect(h.c.voltouVisivel).toBe(true);
    expect(h.c.salvoVisivel).toBe(false);
    await passar(AVISO_VISIVEL_MS);
    expect(h.c.voltouVisivel).toBe(false);
    h.desmontar();
  });

  it("vale a sessão inteira: várias gravações seguidas voltam ao valor da entrada", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume M");
    await passar(1000);
    await digitar(h, "Lume Moda");
    await passar(1000);
    act(() => { h.c.desfazer(); });
    await passar();
    expect(salvar.mock.calls.map((c) => c[0])).toEqual(["Lume M", "Lume Moda", "Lume"]);
    h.desmontar();
  });

  it("se o campo era vazio, Desfazer grava vazio", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "(11) 99999-0000");
    act(() => { h.c.aoSair(); });
    await passar();
    act(() => { h.c.desfazer(); });
    await passar();
    expect(salvar.mock.calls.map((c) => c[0])).toEqual(["(11) 99999-0000", ""]);
    expect(h.c.valor).toBe("");
    expect(h.c.voltouVisivel).toBe(true);
    h.desmontar();
  });

  it("Esc não faz nada especial: o hook nem tem tratamento de tecla", () => {
    const h = montar({ valorSalvo: "a", salvar: jest.fn(async (_v: string): Promise<Resultado> => OK) });
    expect(Object.keys(h.c)).not.toContain("aoEscape");
    h.desmontar();
  });
});

describe("pendências: troca de loja e fechar a aba", () => {
  it("esperarSalvamentos faz o flush do que está digitado e espera o save voltar", async () => {
    const { salvar, chamadas } = salvarControlado();
    const h = montar({ valorSalvo: "Lume", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "Lume Moda");
    expect(haSalvamentoPendente()).toBe(true);
    let terminou = false;
    const p = esperarSalvamentos().then(() => { terminou = true; });
    await passar();
    expect(salvar).toHaveBeenCalledWith("Lume Moda"); // grava na hora, sem esperar o 1 s
    expect(terminou).toBe(false);
    await responder(chamadas[0], OK);
    await p;
    expect(terminou).toBe(true);
    expect(haSalvamentoPendente()).toBe(false);
    h.desmontar();
  });

  it("sem pendência, volta na hora", async () => {
    const h = montar({ valorSalvo: "Lume", salvar: jest.fn(async (_v: string): Promise<Resultado> => OK) });
    expect(haSalvamentoPendente()).toBe(false);
    await expect(esperarSalvamentos()).resolves.toBeUndefined();
    h.desmontar();
  });

  it("não espera para sempre: depois de 8 s a troca segue", async () => {
    const { salvar } = salvarControlado();
    const h = montar({ valorSalvo: "Lume", salvar });
    await digitar(h, "Lume Moda");
    let terminou = false;
    const p = esperarSalvamentos().then(() => { terminou = true; });
    await passar(7999);
    expect(terminou).toBe(false);
    await passar(1);
    await p;
    expect(terminou).toBe(true);
    h.desmontar();
  });

  it("fechar a aba com algo pendente: o navegador pergunta; sem pendência, não", async () => {
    const h = montar({ valorSalvo: "Lume", salvar: jest.fn(async (_v: string): Promise<Resultado> => OK) });
    const semPendencia = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(semPendencia);
    expect(semPendencia.defaultPrevented).toBe(false);

    await digitar(h, "Lume Moda");
    const comPendencia = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(comPendencia);
    expect(comPendencia.defaultPrevented).toBe(true);
    h.desmontar();
  });
});

describe("Salvo · Desfazer com o foco (QA da Nina, 30/11)", () => {
  it("fica enquanto o foco está no campo ou no Desfazer; some 5 s depois de sair dos dois", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "A", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "B");
    await passar(1000);
    expect(h.c.salvoVisivel).toBe(true);
    await passar(AVISO_VISIVEL_MS * 3); // parada no campo
    expect(h.c.salvoVisivel).toBe(true);
    act(() => { h.c.aoSair(); h.c.aoFocarDesfazer(); });
    await passar(AVISO_VISIVEL_MS * 3); // parada no botão
    expect(h.c.salvoVisivel).toBe(true);
    act(() => { h.c.aoDesfocarDesfazer(); });
    await passar(AVISO_VISIVEL_MS - 1);
    expect(h.c.salvoVisivel).toBe(true);
    await passar(1);
    expect(h.c.salvoVisivel).toBe(false);
  });

  it("Desfazer com o foco de volta ao campo: grava o anterior e a próxima edição parte dele", async () => {
    const salvar = jest.fn(async (_v: string): Promise<Resultado> => OK);
    const h = montar({ valorSalvo: "A", salvar });
    act(() => { h.c.aoEntrar(); });
    await digitar(h, "B");
    await passar(1000);
    act(() => { h.c.aoSair(); h.c.aoFocarDesfazer(); h.c.desfazer(); h.c.aoDesfocarDesfazer(); h.c.aoEntrar(); });
    await passar();
    expect(salvar).toHaveBeenLastCalledWith("A");
    await digitar(h, "C");
    await passar(1000);
    act(() => { h.c.desfazer(); });
    await passar();
    expect(salvar).toHaveBeenLastCalledWith("A");
  });
});
