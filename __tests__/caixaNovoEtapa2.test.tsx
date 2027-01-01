// Caixa novo, etapa 2: as contas pequenas (foto, estoque, dias, selo, barra) e o
// menu lateral que recolhe só no Caixa estreito, sem mexer na escolha da pessoa.
import React, { useState } from "react";
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => null, { getState: () => ({}) }) }));
import { jeitoDaFoto } from "@/components/screens/pdv/novo/fotoDoProduto";
import { estoqueDoCartao } from "@/components/screens/pdv/novo/Produtos";
import { teclasDaBarra, textoDaConexao, textoDoEstado } from "@/components/screens/pdv/novo/Barra";
import { tamanhoDoTotal } from "@/components/screens/pdv/novo/tamanhoDoTotal";
import { pecasDaBarra } from "@/components/screens/pdv/BarraDeTeclas";
import { useCaixaRecolheOMenu, useMenuLateral } from "@/hooks/useMenuDoCaixa";
import { haDias } from "@/utils/caixaNovo";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

test("a proporção da foto", () => {
  expect([[1000, 1000], [1080, 1440], [1150, 1000], [1151, 1000], [1600, 900], [0, 0]].map(([w, h]) => jeitoDaFoto(w, h))).toEqual(["preenche", "preenche", "preenche", "inteira", "inteira", "preenche"]);
});

test("o estoque do cartão: pouco, nenhum, unidade, milheiro e a loja que vende sem estoque", () => {
  const e = (stock: number | null, unit = "un", matcon = false, vendeSem = false) => { const r = estoqueDoCartao({ id: "1", name: "x", price: 1, stock: stock as any, unit }, matcon, vendeSem); return r.tipo + ":" + r.texto; };
  expect([e(10), e(9), e(1), e(0), e(-2), e(null)]).toEqual(["normal:10 un", "pouco:Restam 9", "pouco:Resta 1", "sem:Sem estoque", "sem:Sem estoque", "normal:un"]);
  expect([e(40, "kg"), e(3, "kg"), e(2.5, "m")]).toEqual(["normal:40 kg", "pouco:Restam 3 kg", "pouco:Restam 2,5 m"]);
  expect(e(0, "un", false, true)).toBe("normal:0 un");
  expect(e(18.5, "mlh", true)).toContain("milheiros"); expect(e(2, "mlh", true)).toMatch(/^normal:/);
});

test("caixa aberto há mais de 24 horas conta em dias", () => {
  const agora = Date.parse("2026-12-31T12:00:00Z"); const ha = (h: number) => haDias(new Date(agora - h * 3_600_000).toISOString(), agora);
  expect([ha(23.9), ha(24), ha(47), ha(258.9), haDias(null, agora), haDias("x", agora)]).toEqual([null, "há 1 dia", "há 1 dia", "há 10 dias", null, null]);
});

test("o selo da conexão: envio e venda por enviar aparecem nele; tudo enviado dá lugar ao leitor", () => {
  const c = (x: any) => textoDaConexao({ tipo: "online", vendasGuardadas: 0, operacoesGuardadas: 0, desde: null, enviadas: 0, total: 0, voltou: false, ...x })?.texto ?? null;
  expect([c({}), c({ vendasGuardadas: 2, operacoesGuardadas: 2 }), c({ operacoesGuardadas: 1 }), c({ tipo: "enviando", enviadas: 3, total: 7 })]).toEqual([null, "2 vendas para enviar", "1 registro para enviar", "Enviando 3 de 7"]);
  const e = { lendo: true, ultimoCodigo: null, aberto: true, abrir: null, notaAutomatica: false };
  expect([textoDoEstado(e, "789").texto, textoDoEstado(e, "789", true).texto, textoDoEstado(e, null, true).texto]).toEqual(["789 · Caixa aberto", "789", "Lendo · Caixa aberto"]);
});

test("a barra da tela de hoje não muda", () => {
  const m = { tipo: "vazio" as const, comItens: true, comSelo: false, abreComEnter: true, podeFinalizar: true, comCliente: false };
  expect(pecasDaBarra(m).map((p) => p.texto)).toEqual(["quantidade do próximo", "receber", "mexer num item", "um a mais, um a menos"]);
  expect(teclasDaBarra(m).map((p) => p.texto)).toEqual(["quantidade", "receber", "mexer num item"]);
});

test("em janela baixa o total vai no máximo a 36 px", () => {
  expect([tamanhoDoTotal("129,00", false), tamanhoDoTotal("129,00", false, true), tamanhoDoTotal("1.234.567,89", false, true)]).toEqual([46, 36, 33]);
});

describe("o menu lateral", () => {
  let host: HTMLElement, root: any;
  const Casca = ({ tela }: { tela: "caixa" | "outra" | "caixa-largo" }) => { const [p, g] = useState(false); const m = useMenuLateral(p, g); return <><button onClick={m.alternar}>{m.recolhido ? "recolhido" : "aberto"}</button>{tela === "outra" ? null : <Caixa estreito={tela === "caixa"} />}</>; };
  const Caixa = ({ estreito }: { estreito: boolean }) => { useCaixaRecolheOMenu(estreito); return null; };
  const ver = async (tela: any) => { await act(async () => { root.render(<Casca tela={tela} />); }); return host.textContent; };
  const apertar = async () => { await act(async () => { host.querySelector("button")!.click(); }); return host.textContent; };
  beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
  afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

  test("recolhe no Caixa estreito e volta ao que era ao sair", async () => {
    expect(await ver("outra")).toBe("aberto"); expect(await ver("caixa")).toBe("recolhido"); expect(await ver("outra")).toBe("aberto"); expect(await ver("caixa-largo")).toBe("aberto");
  });
  test("aberto ali, fica aberto até sair do Caixa; a escolha da pessoa não muda", async () => {
    await ver("caixa"); expect(await apertar()).toBe("aberto"); expect(await ver("caixa-largo")).toBe("aberto"); expect(await ver("caixa")).toBe("aberto");
    expect(await ver("outra")).toBe("aberto"); expect(await ver("caixa")).toBe("recolhido");
  });
  test("quem já usa o menu recolhido continua com ele recolhido fora do Caixa", async () => {
    await ver("outra"); expect(await apertar()).toBe("recolhido"); await ver("caixa"); expect(await apertar()).toBe("aberto"); expect(await ver("outra")).toBe("recolhido");
  });
});
