// ============================================================
// F1-4 — Limite de 150 notas do Essencial (mockup v2, 21/12/2026)
//
// Segura o que tem que ser verdade:
//  · o servidor decide: `limite: null` (Negócio, teste, equipe) ou erro =
//    nada na tela; o app nunca olha o plano do login;
//  · os textos N1 a N8, com o singular "1 nota neste mês";
//  · dentro = só o contador; perto = N2; passou = faixa N3; dois meses =
//    convite N4 no lugar da N3; "Como contamos" abre o N5;
//  · "Agora não": faixa 7 dias, convite 14 dias e volta no máximo uma vez
//    por mês; por empresa; o contador nunca some;
//  · Painel: uma faixa fiscal por vez (MEI a/b/c > este aviso > MEI d);
//  · "Todas as lojas": uma linha por CNPJ do Essencial, nada somado (N6);
//  · Planos: linha do Essencial N7; selo N8 no Negócio só para a loja do
//    Essencial que passou.
// Valores de exemplo; nenhuma loja real.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a), back: jest.fn() },
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/nfse/nfseAcoes", () => ({ abrirLink: jest.fn() }));
jest.mock("@/stores/waRespostasAura", () => ({ useWaRespostasAura: () => ({ estado: "nada", dados: null, erro: null }) }));

// Servidor de mentira.
let mockLimite: any = null;
let mockLojas: any = null;
let mockProntidao: any = null;
const mockRequest = jest.fn(async (rota: string, _o?: any): Promise<any> => {
  if (rota === "/me/notas/limite") {
    if (mockLojas instanceof Error) throw mockLojas;
    return mockLojas;
  }
  if (rota.endsWith("/notas/limite")) {
    if (mockLimite instanceof Error) throw mockLimite;
    return typeof mockLimite === "function" ? mockLimite(rota) : mockLimite;
  }
  if (rota.endsWith("/nfce/ativacao")) return mockProntidao;
  if (rota.endsWith("/nfce/config")) return { config: {} };
  return null;
});
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => (mockRequest as any)(...a),
  billingApi: { status: async () => null, invoices: async () => ({ invoices: [] }) },
}));

let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) { return typeof selector === "function" ? selector(mockAuth) : mockAuth; },
    { getState: () => mockAuth },
  ),
}));

import { ContadorDeNotas, LimiteDeNotasDaLoja, LimiteDasLojas, AvisoDoLimite } from "@/components/screens/nfe/LimiteDeNotas";
import { FaixaNotaFiscalMei } from "@/components/screens/dashboard/FaixaNotaFiscalMei";
import { useAvisoDoLimiteNoPainel } from "@/hooks/useLimiteDeNotas";
import { PRECO_MENSAL, precoPorMes } from "@/constants/precoDosPlanos";
import PlanosScreen from "@/app/(tabs)/planos";
import {
  ITENS_DO_CONVITE, LINHA_DO_ESSENCIAL, SELO_DO_NEGOCIO, TEXTO_COMO_CONTAMOS, TEXTO_TODAS_AS_LOJAS,
  adiarAviso, avisoAdiado, chaveDoAgoraNao, limiteValido, textoDoContador,
} from "@/utils/limiteDeNotas";

// ── dados ─────────────────────────────────────────────────────
const AGORA = new Date("2027-01-10T10:00:00-03:00");
const DIA = 86400000;
const N1 = (n: number) => `${n} notas neste mês · o Essencial inclui 150`;
const N2 = (n: number) => `Você já emitiu ${n} das 150 notas incluídas no Essencial. Se passar, as notas continuam saindo normalmente.`;
const N3_T = (n: number) => `Sua loja já emitiu ${n} notas neste mês`;
const N3_C = "O Essencial inclui 150 notas por mês. As suas continuam saindo normalmente: nada trava. Esse volume já é de plano Negócio, que não tem limite de notas.";
const N4_T = "Há dois meses sua loja passa de 150 notas";
const N4_C = "Com esse volume, o plano Negócio costuma fazer mais sentido para a loja. Trocar leva um minuto, em Planos. Nada muda sozinho: a troca e a cobrança só acontecem se você escolher.";
const N5 = "Contamos as notas fiscais autorizadas no mês, de venda e de serviço juntas. Nota cancelada depois continua contando; nota rejeitada não conta. A contagem recomeça no dia 1º de cada mês.";
const N6 = "Cada CNPJ tem a sua conta; os números não se somam. Só aparecem as lojas do plano Essencial.";
const N7 = "Notas fiscais: 150 por mês. Se passar, as notas continuam saindo";
const N8 = "Para o volume da sua loja";

function resposta(usadas: number, estado: string | null, over: any = {}) {
  return { limite: 150, usadas, estado, mes: "2027-01", mes_anterior: 10, ...over };
}
const NEUTRA = { limite: null, usadas: 0, estado: null, mes: "2027-01", mes_anterior: null };

const CHAVES = ["cnpj", "certificado", "ie", "endereco", "csc", "numeracao", "teste"];
function prontidao(over: any = {}) {
  return {
    empresa: { id: "loja-1", nome: "Loja de Exemplo", cnpj: null, uf: "SP", estado: "São Paulo", mei: true },
    situacao: "em_preparo", caminho: "propria", pode_configurar: true,
    itens: CHAVES.map((chave) => ({ chave, pronto: chave === "ie", bloqueado: false, motivo: null })),
    prontos: 0, total: 7, dados: {}, certificado: null, csc: null, producao_liberada: false, numeracao: null,
    teste: null, pede_teste_novo: false, ambiente: null, emissao_automatica: false, ativada_em: null, pedido: null,
    ...over,
  };
}

// ── ajudantes de tela ─────────────────────────────────────────
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(texto).join("");
  return texto(n.children);
}
const tela = (t: renderer.ReactTestRenderer) => texto(t.toJSON());
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props?.testID === id && typeof n.type !== "string")[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => !!porId(t, id);
const textoDe = (t: renderer.ReactTestRenderer, id: string) => {
  const n = porId(t, id);
  return n ? texto(n) : "";
};
const respira = () => new Promise((r) => setTimeout(r, 0));
async function tocar(t: renderer.ReactTestRenderer, id: string) {
  const alvo = t.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === "function")[0];
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { alvo.props.onPress(); });
  await act(async () => { await respira(); });
}
async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  for (let i = 0; i < 4; i++) await act(async () => { await respira(); });
  return t;
}
const loja = (agora: Date = AGORA, companyId = "loja-1") => montar(<LimiteDeNotasDaLoja companyId={companyId} agora={agora} />);

beforeEach(() => {
  mockPush.mockReset();
  mockRequest.mockClear();
  mockLimite = resposta(38, "dentro");
  mockLojas = { mes: "2027-01", lojas: [] };
  mockProntidao = prontidao();
  mockAuth = { company: { id: "loja-1", name: "Loja de Exemplo", plan: "essencial" }, token: "t", isDemo: false, consolidatedView: false, refreshMe: async () => { }, user: { id: "u1" } };
  try { localStorage.clear(); } catch { /* sem storage */ }
});

// ── 1. textos de cada estado ───────────────────────────────────
describe("tela de Notas: estados e textos", () => {
  test("dentro: só o contador (N1), sem faixa", async () => {
    const t = await loja();
    expect(textoDe(t, "contador-notas")).toBe(N1(38));
    expect(tem(t, "contador-notas-perto")).toBe(false);
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    expect(tem(t, "convite-limite-notas")).toBe(false);
    expect(mockRequest).toHaveBeenCalledWith("/companies/loja-1/notas/limite", expect.anything());
  });

  test("1 nota no singular; 0 no plural", () => {
    expect(textoDoContador(1, 150)).toBe("1 nota neste mês · o Essencial inclui 150");
    expect(textoDoContador(0, 150)).toBe("0 notas neste mês · o Essencial inclui 150");
  });

  test("\"Como contamos\" abre e fecha o N5", async () => {
    const t = await loja();
    expect(tem(t, "contador-notas-como")).toBe(false);
    await tocar(t, "contador-notas-como-contamos");
    expect(textoDe(t, "contador-notas-como")).toBe(N5);
    expect(TEXTO_COMO_CONTAMOS).toBe(N5);
    await tocar(t, "contador-notas-como-contamos");
    expect(tem(t, "contador-notas-como")).toBe(false);
  });

  test("perto: contador e o N2 abaixo", async () => {
    mockLimite = resposta(128, "perto");
    const t = await loja();
    expect(textoDe(t, "contador-notas")).toBe(N1(128));
    expect(textoDe(t, "contador-notas-perto")).toBe(N2(128));
    expect(tem(t, "aviso-limite-notas")).toBe(false);
  });

  test("passou: contador e a faixa N3; o botão leva a Planos", async () => {
    mockLimite = resposta(163, "passou");
    const t = await loja();
    expect(textoDe(t, "contador-notas")).toBe(N1(163));
    const faixa = texto(porId(t, "aviso-limite-notas"));
    expect(faixa).toContain(N3_T(163));
    expect(faixa).toContain(N3_C);
    expect(faixa).toContain("Ver o plano Negócio");
    expect(faixa).toContain("Agora não");
    expect(tem(t, "convite-limite-notas")).toBe(false);
    await tocar(t, "aviso-limite-notas-planos");
    expect(mockPush).toHaveBeenCalledWith("/planos");
  });

  test("dois meses: convite N4 no lugar da N3, com os itens validados e os preços da vitrine", async () => {
    mockLimite = resposta(171, "passou_dois_meses", { mes_anterior: 160 });
    const t = await loja();
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    const convite = texto(porId(t, "convite-limite-notas"));
    expect(convite).toContain(N4_T);
    expect(convite).toContain(N4_C);
    expect(ITENS_DO_CONVITE).toEqual(["Notas fiscais sem limite", "Crediário (fiado) por cliente"]);
    for (const i of ITENS_DO_CONVITE) expect(convite).toContain(i);
    expect(convite).not.toContain("Equipe com perfis de acesso");
    expect(convite).toContain("Conhecer o plano Negócio");
    // Lado a lado: preço de tabela vem do mesmo lugar da tela de Planos.
    const comparar = texto(porId(t, "convite-limite-notas-comparar"));
    expect(comparar).toContain(precoPorMes("essencial"));
    expect(comparar).toContain(precoPorMes("negocio"));
    expect(comparar).toContain("Sem limite de notas");
    await tocar(t, "convite-limite-notas-planos");
    expect(mockPush).toHaveBeenCalledWith("/planos");
  });
});

// ── 2. limite null e erro: nada ───────────────────────────────
describe("o servidor decide quem vê", () => {
  test("limite null (Negócio, teste, equipe): nada na tela, mesmo com plano essencial no login", async () => {
    mockAuth.company.plan = "essencial";
    mockLimite = NEUTRA;
    const t = await loja();
    expect(t.toJSON()).toBeNull();
  });

  test("erro ou rota antiga: nada", async () => {
    mockLimite = Object.assign(new Error("404"), { status: 404 });
    const t = await loja();
    expect(t.toJSON()).toBeNull();
  });

  test("resposta sem estado conhecido: nada", () => {
    expect(limiteValido({ limite: 150, usadas: 10, estado: "outro" as any, mes: "2027-01", mes_anterior: 0 })).toBeNull();
    expect(limiteValido(null)).toBeNull();
  });
});

// ── 3. "Agora não" ─────────────────────────────────────────────
describe("Agora não", () => {
  test("faixa do mês: some por 7 dias, por empresa; o contador fica", async () => {
    mockLimite = resposta(163, "passou");
    const t = await loja();
    await tocar(t, "aviso-limite-notas-agora-nao");
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    expect(textoDe(t, "contador-notas")).toBe(N1(163));
    expect(localStorage.getItem(chaveDoAgoraNao("loja-1", "passou"))).toBeTruthy();

    const seis = await loja(new Date(AGORA.getTime() + 6 * DIA));
    expect(tem(seis, "aviso-limite-notas")).toBe(false);
    expect(tem(seis, "contador-notas")).toBe(true);
    const oito = await loja(new Date(AGORA.getTime() + 8 * DIA));
    expect(tem(oito, "aviso-limite-notas")).toBe(true);
    const outra = await loja(AGORA, "loja-2");
    expect(tem(outra, "aviso-limite-notas")).toBe(true);
  });

  test("convite firme: some por 14 dias, por empresa", async () => {
    mockLimite = resposta(171, "passou_dois_meses", { mes_anterior: 160 });
    const t = await loja();
    await tocar(t, "convite-limite-notas-agora-nao");
    expect(tem(t, "convite-limite-notas")).toBe(false);
    expect(tem(t, "contador-notas")).toBe(true);

    const treze = await loja(new Date(AGORA.getTime() + 13 * DIA));
    expect(tem(treze, "convite-limite-notas")).toBe(false);
    const quinze = await loja(new Date(AGORA.getTime() + 15 * DIA));
    expect(tem(quinze, "convite-limite-notas")).toBe(true);
    const outra = await loja(AGORA, "loja-2");
    expect(tem(outra, "convite-limite-notas")).toBe(true);
  });

  test("convite firme volta no máximo uma vez por mês", () => {
    const d1 = new Date("2027-01-01T10:00:00-03:00");
    adiarAviso("loja-1", "passou_dois_meses", "2027-01", d1);
    const volta = new Date(d1.getTime() + 14 * DIA + 3600000); // 15/01: voltou (a vez do mês)
    expect(avisoAdiado("loja-1", "passou_dois_meses", "2027-01", volta)).toBe(false);
    adiarAviso("loja-1", "passou_dois_meses", "2027-01", volta);
    // 14 dias depois (30/01) ainda é janeiro: não volta de novo no mesmo mês
    expect(avisoAdiado("loja-1", "passou_dois_meses", "2027-01", new Date("2027-01-30T12:00:00-03:00"))).toBe(true);
    // virou o mês: volta
    expect(avisoAdiado("loja-1", "passou_dois_meses", "2027-02", new Date("2027-02-01T08:00:00-03:00"))).toBe(false);
  });

  test("a faixa do mês não esconde o convite firme (chaves separadas)", () => {
    adiarAviso("loja-1", "passou", "2027-01", AGORA);
    expect(avisoAdiado("loja-1", "passou", "2027-01", AGORA)).toBe(true);
    expect(avisoAdiado("loja-1", "passou_dois_meses", "2027-01", AGORA)).toBe(false);
  });
});

// ── 4. Painel: uma faixa fiscal por vez ────────────────────────
function PainelDeTeste({ ehMei, agora }: { ehMei: boolean; agora: Date }) {
  const a = useAvisoDoLimiteNoPainel("loja-1", ehMei, agora);
  return (
    <>
      {a.dados && a.aviso ? <AvisoDoLimite dados={a.dados} aviso={a.aviso} onAgoraNao={a.agoraNao} /> : null}
      {ehMei ? <FaixaNotaFiscalMei companyId="loja-1" agora={agora} semOfertaDaAutomatica={!!a.aviso} /> : null}
    </>
  );
}

describe("Painel: uma faixa fiscal por vez", () => {
  test("loja MEI com a nota ligada (d) e passou: o aviso aparece e o d não", async () => {
    mockLimite = resposta(163, "passou");
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: false });
    const t = await montar(<PainelDeTeste ehMei agora={AGORA} />);
    expect(tem(t, "aviso-limite-notas")).toBe(true);
    expect(tem(t, "faixa-nota-mei")).toBe(false);
  });

  test("dentro ou perto: o Painel não mostra aviso e o d volta", async () => {
    mockLimite = resposta(128, "perto");
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: false });
    const t = await montar(<PainelDeTeste ehMei agora={AGORA} />);
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    expect(tem(t, "contador-notas")).toBe(false);
    expect(tem(t, "faixa-nota-mei-automatica")).toBe(true);
  });

  test("\"Agora não\" no aviso: o d volta a aparecer", async () => {
    mockLimite = resposta(163, "passou");
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: false });
    const t = await montar(<PainelDeTeste ehMei agora={AGORA} />);
    await tocar(t, "aviso-limite-notas-agora-nao");
    for (let i = 0; i < 3; i++) await act(async () => { await respira(); });
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    expect(tem(t, "faixa-nota-mei-automatica")).toBe(true);
  });

  test("faixa do MEI em a/b/c tem prioridade: o aviso espera", async () => {
    mockLimite = resposta(171, "passou_dois_meses");
    mockProntidao = prontidao(); // em preparo: estado a
    const t = await montar(<PainelDeTeste ehMei agora={AGORA} />);
    expect(tem(t, "faixa-nota-mei")).toBe(true);
    expect(tem(t, "convite-limite-notas")).toBe(false);
  });

  test("loja fora do MEI: o aviso aparece sozinho", async () => {
    mockLimite = resposta(171, "passou_dois_meses");
    const t = await montar(<PainelDeTeste ehMei={false} agora={AGORA} />);
    expect(tem(t, "convite-limite-notas")).toBe(true);
  });

  test("limite null: nada no Painel", async () => {
    mockLimite = NEUTRA;
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: false });
    const t = await montar(<PainelDeTeste ehMei agora={AGORA} />);
    expect(tem(t, "aviso-limite-notas")).toBe(false);
    expect(tem(t, "convite-limite-notas")).toBe(false);
    expect(tem(t, "faixa-nota-mei-automatica")).toBe(true);
  });

  test("o Painel liga o aviso e a prop da faixa do MEI", () => {
    const fs = require("fs");
    const path = require("path");
    const src = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "index.tsx"), "utf8");
    expect(src).toContain("useAvisoDoLimiteNoPainel(");
    expect(src).toContain("semOfertaDaAutomatica={!!avisoLimite.aviso}");
    expect(src.indexOf("<AvisoDoLimite")).toBeLessThan(src.indexOf("<PrimeirosPassosCard />"));
  });
});

// ── 5. Todas as lojas ──────────────────────────────────────────
describe("Todas as lojas", () => {
  test("uma linha por CNPJ do Essencial, \"usadas / 150\", sem soma, com o N6", async () => {
    mockLojas = {
      mes: "2027-01",
      lojas: [
        { company_id: "a", nome: "Loja A de Exemplo", ...resposta(163, "passou") },
        { company_id: "b", nome: "Loja B de Exemplo", ...resposta(38, "dentro") },
      ],
    };
    const t = await montar(<LimiteDasLojas />);
    expect(texto(porId(t, "limite-notas-loja-a"))).toContain("163 / 150");
    expect(texto(porId(t, "limite-notas-loja-b"))).toContain("38 / 150");
    const tudo = tela(t);
    expect(tudo).toContain(N6);
    expect(TEXTO_TODAS_AS_LOJAS).toBe(N6);
    expect(tudo).not.toContain("201");
    expect(mockRequest).toHaveBeenCalledWith("/me/notas/limite", expect.anything());
  });

  test("nenhuma loja do Essencial ou erro: nada", async () => {
    const vazio = await montar(<LimiteDasLojas />);
    expect(vazio.toJSON()).toBeNull();
    mockLojas = new Error("falha");
    const erro = await montar(<LimiteDasLojas />);
    expect(erro.toJSON()).toBeNull();
  });
});

// ── 6. Planos ──────────────────────────────────────────────────
describe("Planos", () => {
  test("a linha do Essencial é o N7", async () => {
    expect(LINHA_DO_ESSENCIAL).toBe(N7);
    const t = await montar(<PlanosScreen />);
    expect(texto(porId(t, "plano-card-essencial"))).toContain(N7);
    expect(tela(t)).not.toContain("até 150 por mês");
  });

  test.each(["passou", "passou_dois_meses"])("loja do Essencial em %s: selo N8 no Negócio", async (estado) => {
    mockLimite = resposta(163, estado);
    const t = await montar(<PlanosScreen />);
    expect(SELO_DO_NEGOCIO).toBe(N8);
    expect(texto(porId(t, "plano-card-negocio"))).toContain(N8);
    expect(texto(porId(t, "plano-card-essencial"))).not.toContain(N8);
  });

  test.each([["dentro", resposta(38, "dentro")], ["perto", resposta(128, "perto")], ["limite null", NEUTRA]])(
    "%s: sem selo, o Negócio segue \"Mais popular\"",
    async (_r, r) => {
      mockLimite = r;
      const t = await montar(<PlanosScreen />);
      expect(tela(t)).not.toContain(N8);
      expect(texto(porId(t, "plano-card-negocio"))).toContain("Mais popular");
    },
  );

  test("preços da vitrine saem do mesmo lugar do convite", async () => {
    const t = await montar(<PlanosScreen />);
    expect(texto(porId(t, "plano-card-essencial"))).toContain("R$ " + PRECO_MENSAL.essencial.toFixed(2).replace(".", ","));
    expect(texto(porId(t, "plano-card-negocio"))).toContain("R$ " + PRECO_MENSAL.negocio.toFixed(2).replace(".", ","));
  });
});

// Contador isolado (sem rede): o número vem do servidor como está.
test("ContadorDeNotas desenha o que o servidor manda", async () => {
  const t = await montar(<ContadorDeNotas dados={resposta(1, "dentro") as any} />);
  expect(textoDe(t, "contador-notas")).toBe("1 nota neste mês · o Essencial inclui 150");
});
