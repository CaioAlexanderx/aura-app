// ============================================================
// A vitrine de planos depois da Fase 8b (14/09/2026).
//
// Duas decisões comerciais viraram código aqui, e as duas quebram em
// silêncio se ninguém segurar:
//
// 1. a página mostra DOIS planos. Expansão saiu da vitrine — mas não do
//    produto: quem já assinou continua no plano e precisa seguir usando
//    o app. Um `PLANS` podado no lugar de um filtro de exibição seria o
//    jeito de perder isso sem ninguém notar;
// 2. o WhatsApp oficial deixou de ser adicional pago e entrou no plano
//    Negócio, com 100 promocionais por mês e pacote extra de 100 por
//    R$ 49. Se a página continuar dizendo "WhatsApp Business com
//    templates", o cliente compra esperando outra coisa.
//
// react-test-renderer direto (não RTL): sob react-native-web tudo vira
// div e a identidade vem do testID.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { info: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));

var mockPlanoAtual = "essencial";
// pv-01: em "Todas as lojas" não há empresa atual.
var mockLojasDoGrupo: any[] | null = null;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      var state = {
        company: mockLojasDoGrupo ? null : { id: "loja-1", name: "Loja Exemplo", plan: mockPlanoAtual },
        consolidatedView: !!mockLojasDoGrupo,
        availableCompanies: mockLojasDoGrupo || [],
        token: "t",
        isDemo: false,
        // tq-43: a tela revalida /auth/me no mount.
        refreshMe: () => Promise.resolve(),
      };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));

// A página consulta o billing só para o banner do topo; aqui o banner não
// interessa e a rede, muito menos.
jest.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: null }) }));
jest.mock("@/services/api", () => ({ billingApi: { status: jest.fn() } }));

// 18/11/2026 — trava do WhatsApp oficial (utils/whatsappOficialLiberado):
// desligada, as linhas do WhatsApp oficial saem da vitrine. Os testes do
// item 2 acima ligam a trava; os de baixo seguram a vitrine desligada.
var mockLiberado = false;
// E10: as respostas da Aura só valem com o servidor dizendo que estão ligadas; sem dado, desligadas.
var mockRespostasLigadas = false;
jest.mock("@/stores/waRespostasAura", () => ({ useWaRespostasAura: () => ({ estado: mockRespostasLigadas ? "ok" : "nada", dados: null, erro: null }) }));
jest.mock("@/utils/whatsappOficialLiberado", () => {
  const real = jest.requireActual("@/utils/whatsappOficialLiberado");
  const m: any = {
    ...real,
    whatsappOficialVisivel: (s: any, u: any) => real.whatsappOficialVisivel(s, u, mockLiberado),
    whatsappOficialLiberadoPara: (u: any) => real.whatsappOficialLiberadoPara(u, mockLiberado),
  };
  // defineProperty, e não `get` no literal: o spread do babel lê o getter na hora.
  Object.defineProperty(m, "WHATSAPP_OFICIAL_LIBERADO", { get: () => mockLiberado, enumerable: true });
  return m;
});

import PlanosScreen from "@/app/(tabs)/planos";

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function temTestId(tree: any, id: string): boolean {
  return tree.root.findAllByProps({ testID: id }).length > 0;
}

/** Todo o texto renderizado da árvore, numa string só. */
function textoDe(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textoDe).join(" ");
  const filhos = node.children || (node.props && node.props.children);
  return filhos ? textoDe(filhos) : "";
}

async function montar() {
  let tree: any;
  await act(async () => { tree = renderer.create(<PlanosScreen />); });
  await flush();
  return tree;
}

describe("planos na vitrine", () => {
  beforeEach(() => { mockPlanoAtual = "essencial"; mockLiberado = false; });

  it("mostra Essencial e Negócio, e não mostra Expansão", async () => {
    const tree = await montar();
    expect(temTestId(tree, "plano-card-essencial")).toBe(true);
    expect(temTestId(tree, "plano-card-negocio")).toBe(true);
    expect(temTestId(tree, "plano-card-expansao")).toBe(false);
  });

  it("em Todas as lojas: \"Plano atual\" só se todas têm o mesmo; diferentes ou carregando, nenhum", async () => {
    const atuais = (tree: any) => ["essencial", "negocio"].filter((p) => textoDe(tree.root.findAllByProps({ testID: `plano-card-${p}` })[0]).includes("Plano atual"));
    try {
      mockLojasDoGrupo = [{ id: "a", plan: "essencial" }, { id: "b", plan: "negocio" }];
      expect(atuais(await montar())).toEqual([]);
      mockLojasDoGrupo = [{ id: "a", plan: "negocio" }, { id: "b", plan: "negocio" }];
      expect(atuais(await montar())).toEqual(["negocio"]);
      mockLojasDoGrupo = [];
      expect(atuais(await montar())).toEqual([]);
    } finally { mockLojasDoGrupo = null; }
    expect(atuais(await montar())).toEqual(["essencial"]);
  });

  it("quem já está no Expansão continua entrando na tela sem card órfão", async () => {
    mockPlanoAtual = "expansao";
    const tree = await montar();
    expect(temTestId(tree, "plano-card-expansao")).toBe(false);
    expect(temTestId(tree, "plano-card-negocio")).toBe(true);
  });

  it("trava aberta e respostas da Aura desligadas (ou sem dado): some a resposta sozinha e o QR fica só na vitrine", async () => {
    mockLiberado = true;
    mockRespostasLigadas = false;
    const tree = await montar();
    const txt = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(txt).toContain("WhatsApp da loja dentro da Aura");
    expect(txt).toContain("Fila do dia: parcelas, aniversários e quem sumiu, com o texto pronto para enviar");
    expect(txt).toContain("QR na vitrine para a cliente chamar a loja");
    expect(txt).not.toContain("A Aura responde sozinha");
    expect(txt).not.toContain("QR no cupom");
    // O limite das respostas pela tela fica sempre (não é a resposta automática).
    expect(txt).toContain("Até 1.000 respostas pela Aura por mês; pelo celular, sem limite");
  });

  it("trava aberta: o Negócio anuncia o hub do WhatsApp (conversas, respostas da Aura, fila, QR e as 1.000 respostas), sem saldo (quadro Planos de 29/11)", async () => {
    mockLiberado = true;
    mockRespostasLigadas = true;
    const tree = await montar();
    const txt = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(txt).toContain("WhatsApp da loja dentro da Aura: as conversas com a ficha de cada cliente, e produto, orçamento e Pix em um toque");
    expect(txt).toContain("A Aura responde sozinha quando a cliente pergunta das parcelas, do Pix ou do comprovante");
    expect(txt).toContain("Fila do dia: parcelas, aniversários e quem sumiu, com o texto pronto para enviar");
    expect(txt).toContain("QR no cupom, no carnê e na vitrine para a cliente chamar a loja");
    expect(txt).toContain("Até 1.000 respostas pela Aura por mês; pelo celular, sem limite");
    // Saem as linhas do antes e as dos saldos do #1430.
    for (const velho of ["Reativação automática", "Aniversariantes com cupom automático", "Cobranças automáticas pelo WhatsApp oficial", "100 mensagens promocionais", "R$ 49",
      "100 avisos e cobranças e 10 novidades", "dentro do saldo do mês", "usa as novidades do mês"]) {
      expect(txt).not.toContain(velho);
    }
    expect(txt).not.toContain("WhatsApp Business com templates");
    // O resto do Negócio fica.
    expect(txt).toContain("Crediário (fiado) por cliente");
  });

  it("trava aberta: o Essencial troca a linha manual pelo botão do celular e conta os 15 dias do WhatsApp da loja", async () => {
    mockLiberado = true;
    const tree = await montar();
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("Chamar a cliente no WhatsApp do celular, com um toque");
    expect(essencial).toContain("Ao assinar, 15 dias do WhatsApp da loja na Aura, com tudo do Negócio");
    expect(essencial).toContain("Depois dos 15 dias, fica o botão de chamar pelo celular");
    expect(essencial).not.toContain("Cobrança pelo WhatsApp: manual (wa.me)");
    expect(essencial).not.toContain("Reativação");
    expect(essencial).not.toMatch(/avisos|novidades|saldo/i);
  });

  it("trava aberta: sem saldos, pacotes, adicionais do WhatsApp nem degraus Mais e Pro", async () => {
    mockLiberado = true;
    const tree = await montar();
    const tudo = textoDe(tree.toJSON());
    for (const velho of ["Mais novidades", "Mais avisos e cobranças", "R$ 69", "Avisos e cobranças: lembrete de parcela", "Mensagens promocionais extras", "saldo"]) {
      expect(tudo).not.toContain(velho);
    }
    // Os adicionais de sempre ficam.
    expect(tudo).toContain("Acesso de funcionário adicional");
    expect(tudo).toContain("Módulo vertical extra");
    expect(temTestId(tree, "planos-nota-saldos")).toBe(false);
  });

  it("trava fechada: a vitrine de hoje (cupom de aniversário fica; nada do WhatsApp da loja, dos saldos nem dos adicionais novos)", async () => {
    const tree = await montar();
    const negocio = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(negocio).not.toContain("WhatsApp oficial");
    expect(negocio).not.toContain("Reativação automática");
    expect(negocio).not.toContain("mensagens promocionais");
    // Existe hoje: não some com a trava fechada.
    expect(negocio).toContain("Aniversariantes com cupom automático");
    for (const novo of ["WhatsApp da loja na Aura", "Aniversário com cupom e lembrete de parcela", "Venda+: chama de volta"]) expect(negocio).not.toContain(novo);
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("Cobrança pelo WhatsApp: manual (wa.me)");
    expect(essencial).not.toContain("Chamar a cliente no WhatsApp do celular");
    const tudo = textoDe(tree.toJSON());
    expect(tudo).not.toContain("Mensagens promocionais extras");
    for (const novo of ["Mais novidades", "Mais avisos e cobranças", "Avisos e cobranças: lembrete de parcela"]) expect(tudo).not.toContain(novo);
    expect(tudo).toContain("Acesso de funcionário adicional");
    // O resto do Negócio fica.
    expect(negocio).toContain("Crediário (fiado) por cliente");
  });

  it("o Essencial diz a verdade: cobrança por WhatsApp é manual (wa.me)", async () => {
    const tree = await montar();
    const txt = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(txt).toContain("Cobrança pelo WhatsApp: manual (wa.me)");
    expect(txt).not.toContain("WhatsApp oficial");
  });

  // p-106 (11/11/2026): o titular conta como um acesso; o texto diz quantos
  // de funcionário o plano inclui e o adicional tem o nome novo.
  it("acessos: 'Só o seu acesso', 'mais 2 de funcionário' e o acesso de funcionário adicional", async () => {
    const tree = await montar();
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("Só o seu acesso");
    expect(essencial).not.toContain("1 acesso de usuário");
    const negocio = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(negocio).toContain("O seu acesso e mais 2 de funcionário");
    expect(negocio).not.toContain("Até 3 usuários");
    const tudo = textoDe(tree.toJSON());
    expect(tudo).toContain("Acesso de funcionário adicional");
    expect(tudo).not.toContain("Usuário adicional");
  });

  it("o preço e o desconto anual continuam de pé", async () => {
    const tree = await montar();
    const txt = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(txt).toContain("169,00");
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("89,00");
  });
});
