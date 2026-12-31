// Tela de Indicação (6.2, mockup F6-Indicacao, 30/12/2026). Dados inventados.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockRouter = { replace: jest.fn(), push: jest.fn(), canGoBack: () => false, back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter, router: { push: (...a: any[]) => mockRouter.push(...a) },
  Redirect: ({ href }: any) => { const { View } = require("react-native"); return <View testID={"vai-para-" + href} />; },
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign((sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }),
}));
let mockModulos: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ ...jest.requireActual("@/hooks/useVisibleModules"), useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/ReferralCard", () => ({ ReferralCard: () => { const { View } = require("react-native"); return <View testID="cartao-de-hoje" />; } }));
jest.mock("@/components/screens/blackfriday/AtalhoAssento", () => ({ AtalhoAssento: () => null }));
jest.mock("@/components/screens/configuracoes/AuraNoCelularCard", () => ({ AuraNoCelularCard: () => null }));
const mockRequest = jest.fn();
const mockGerar = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), referralsApi: { generate: () => mockGerar() }, authApi: {}, companiesApi: {} }));
const mockCopiar = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyText: (...a: any[]) => mockCopiar(...a), copyToClipboard: jest.fn() }));

import IndicacaoScreen from "@/app/(tabs)/indicacao";
import { BlocoIndique } from "@/components/screens/configuracoes/casca/conta";
import { MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import type { AndamentoDaIndicacao, IdDoPasso } from "@/services/indicacaoApi";
import { TEXTOS_INDICACAO as T, diaPorExtenso, linhasDaIndicacao } from "@/utils/indicacao";

const LINK = "https://getaura.com.br/r/REF-FIXTURE1";
const ORDEM: IdDoPasso[] = ["criou_conta", "primeira_mensalidade", "primeiro_mes", "terceira_mensalidade", "segundo_mes"];
const loja = (nome: string, feitos: number, abriu = false) => ({
  loja: nome, passos: [...(abriu ? [{ id: "abriu_convite" as const, feito: true }] : []), ...ORDEM.map((id, i) => ({ id, feito: i < feitos }))],
});
const dados = (m: Partial<AndamentoDaIndicacao> = {}): AndamentoDaIndicacao => ({
  promocao: { ate: "2027-01-31", ativa: true }, convite: { codigo: "REF-FIXTURE1", link: LINK, esgotado: false, limite: 5 }, convites_abertos: null, indicacoes: [], ...m,
});
const falha = (status: number) => Object.assign(new Error("x"), { status });
const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
let arvore: any;
async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  await act(async () => { arvore = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const tem = (id: string) => arvore.root.findAll((n: any) => n.props.testID === id).length > 0;
const um = (id: string) => arvore.root.findAll((n: any) => n.props.testID === id)[0];
const escrito = () => { const s: string[] = []; const anda = (n: any) => { if (typeof n === "string") s.push(n); else if (Array.isArray(n)) n.forEach(anda); else if (n?.children) anda(n.children); }; anda(arvore.toJSON()); return s.join(" "); };
const toca = async (id: string) => { await act(async () => { um(id).props.onPress(); }); await espera(); };

beforeEach(() => {
  [mockRequest, mockGerar, mockCopiar, mockRouter.push, mockRouter.replace].forEach((m) => m.mockReset());
  mockModulos = new Set(["indicacao", "configuracoes"]);
  mockAuth = { token: "t", isDemo: false, user: { id: "u1", email_verified: true }, company: { id: "c1", plan: "essencial" }, refreshMe: jest.fn(async () => {}) };
  mockRequest.mockResolvedValue(dados());
});
afterEach(async () => { await act(async () => { arvore?.unmount(); }); });

describe("a tela", () => {
  test("refaz o /auth/me antes de perguntar ao servidor", async () => {
    let solta: any; mockAuth.refreshMe = jest.fn(() => new Promise((r) => { solta = r; }));
    await montar(<IndicacaoScreen />);
    expect(mockRequest).not.toHaveBeenCalled();
    await act(async () => { solta(); }); await espera();
    expect(mockRequest).toHaveBeenCalledWith("/referrals/andamento");
    expect(tem("tela-indicacao")).toBe(true);
  });

  test("sem indicação: os textos do mockup, a data e o que vai aparecer ali", async () => {
    await montar(<IndicacaoScreen />);
    const s = escrito();
    for (const t of [T.titulo, T.oferta, "até 31/01/2027", T.convite, T.mensagem, T.mandar, T.suas, T.nenhuma, T.rodape]) expect(s).toContain(t);
    expect(s).not.toMatch(/convites? abertos?/);
    expect(mockGerar).not.toHaveBeenCalled();
  });

  test("o botão é um link wa.me com a mensagem e o link do convite; copiar leva o mesmo texto", async () => {
    await montar(<IndicacaoScreen />);
    const completo = T.mensagem + "\n\n" + LINK;
    expect(um("indicacao-mandar").props.href).toBe("https://wa.me/?text=" + encodeURIComponent(completo));
    await toca("indicacao-copiar");
    expect(mockCopiar).toHaveBeenCalledWith(completo, T.copiado);
  });

  test("editar muda o que vai; o link não some; mensagem vazia não manda", async () => {
    await montar(<IndicacaoScreen />);
    await toca("indicacao-editar");
    await act(async () => { um("indicacao-mensagem").props.onChangeText("  Texto meu & só meu  "); });
    expect(um("indicacao-mandar").props.href).toBe("https://wa.me/?text=" + encodeURIComponent("Texto meu & só meu\n\n" + LINK));
    await act(async () => { um("indicacao-mensagem").props.onChangeText("   "); });
    expect([tem("indicacao-mandar"), tem("indicacao-copiar"), tem("indicacao-sem-mensagem")]).toEqual([false, false, true]);
    await toca("indicacao-sugestao"); await toca("indicacao-editar");
    expect(um("indicacao-balao").props.children).toBe(T.mensagem);
  });

  test("várias: só o passo medido aparece, com os meses grátis", async () => {
    mockRequest.mockResolvedValue(dados({ indicacoes: [loja("Loja Fixture A", 3, true), loja("Loja Fixture B", 1)] }));
    await montar(<IndicacaoScreen />);
    const s = escrito();
    expect(s).toContain("Loja Fixture A"); expect(s).toContain("Loja Fixture B");
    expect(s.match(/Abriu o convite/g)).toHaveLength(1);
    expect(s.match(/1º mês grátis/g)).toHaveLength(2);
    const rotulos = arvore.root.findAll((n: any) => n.props.testID === "passo-primeira_mensalidade" && !!n.props.accessibilityLabel).map((n: any) => n.props.accessibilityLabel);
    expect([...new Set(rotulos)]).toEqual(["1ª mensalidade paga, feito. 1º mês grátis, recebido", "1ª mensalidade paga, ainda não. 1º mês grátis"]);
  });

  test("número de convites abertos só quando o servidor mandar um número", async () => {
    mockRequest.mockResolvedValue(dados({ convites_abertos: 1 }));
    await montar(<IndicacaoScreen />);
    expect(escrito()).toContain("1 convite aberto");
  });

  test("encerrada: o convite some e as indicações ficam", async () => {
    mockRequest.mockResolvedValue(dados({ promocao: { ate: "2027-01-31", ativa: false }, convite: null, indicacoes: [loja("Loja Fixture A", 5)] }));
    await montar(<IndicacaoScreen />);
    const s = escrito();
    expect(s).toContain("A promoção terminou em 31/01/2027."); expect(s).toContain("Loja Fixture A");
    expect(s).not.toContain(T.titulo); expect(s).not.toContain(T.rodape);
    expect(tem("indicacao-convite")).toBe(false);
    expect(mockGerar).not.toHaveBeenCalled();
  });

  test("sem código ou vencido: pede um e mostra; se falhar, dá para tentar de novo", async () => {
    mockRequest.mockResolvedValue(dados({ convite: null }));
    mockGerar.mockRejectedValueOnce(falha(500)).mockResolvedValueOnce({ code: "REF-NOVA1", existing: false });
    await montar(<IndicacaoScreen />);
    expect(tem("indicacao-sem-convite")).toBe(true);
    await toca("indicacao-tentar-convite");
    expect(um("indicacao-mandar").props.href).toContain(encodeURIComponent("https://getaura.com.br/r/REF-NOVA1"));
    expect(mockGerar).toHaveBeenCalledTimes(2);
  });

  test("e-mail por verificar não pede código; convite no limite não manda ninguém", async () => {
    mockRequest.mockResolvedValue(dados({ convite: null })); mockAuth.user.email_verified = false;
    await montar(<IndicacaoScreen />);
    expect(tem("indicacao-verificar")).toBe(true); expect(mockGerar).not.toHaveBeenCalled();
    await act(async () => { arvore.unmount(); });
    mockRequest.mockResolvedValue(dados({ convite: { codigo: "REF-FIXTURE1", link: LINK, esgotado: true, limite: 5 } }));
    await montar(<IndicacaoScreen />);
    expect([tem("indicacao-esgotado"), tem("indicacao-equipe"), tem("indicacao-mandar")]).toEqual([true, true, false]);
  });

  test("falhou: tentar de novo abre", async () => {
    mockRequest.mockRejectedValueOnce(falha(500));
    await montar(<IndicacaoScreen />);
    expect(escrito()).toContain(T.naoAbriu);
    await toca("indicacao-recarregar");
    expect(escrito()).toContain(T.titulo);
  });

  test.each([404, 403])("servidor responde %s (desligada, antigo ou sem ser dono): volta ao Painel", async (st) => {
    mockRequest.mockRejectedValue(falha(st));
    await montar(<IndicacaoScreen />);
    expect([tem("vai-para-/"), tem("tela-indicacao")]).toEqual([true, false]);
  });

  test("sem o módulo, ou na demonstração, nem pergunta", async () => {
    mockModulos = new Set();
    await montar(<IndicacaoScreen />);
    expect(tem("vai-para-/")).toBe(true);
    await act(async () => { arvore.unmount(); });
    mockModulos = new Set(["indicacao"]); mockAuth.isDemo = true;
    await montar(<IndicacaoScreen />);
    expect(tem("vai-para-/")).toBe(true);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("a entrada em Plano e conta", () => {
  test("ligada: leva para a tela e não repete a promessa antiga", async () => {
    await montar(<BlocoIndique />);
    expect([tem("conta-indicacao"), tem("cartao-de-hoje")]).toEqual([true, false]);
    expect(escrito()).toContain("até 2 meses grátis"); expect(escrito()).toContain("A promoção vai até 31/01/2027.");
    await toca("conta-abrir-indicacao");
    expect(mockRouter.push).toHaveBeenCalledWith("/indicacao");
  });
  test.each([["404", () => mockRequest.mockRejectedValue(falha(404))], ["sem conexão", () => mockRequest.mockRejectedValue(falha(0))],
    ["encerrada sem indicação", () => mockRequest.mockResolvedValue(dados({ promocao: { ate: "2027-01-31", ativa: false }, convite: null }))]] as [string, () => void][],
  )("%s: o cartão de hoje, sem link novo", async (_n, prepara) => {
    prepara();
    await montar(<BlocoIndique />);
    expect([tem("cartao-de-hoje"), tem("conta-indicacao"), tem("conta-ver-indicacoes")]).toEqual([true, false, false]);
  });
  test("encerrada com indicações: o cartão de hoje e a porta para elas", async () => {
    mockRequest.mockResolvedValue(dados({ promocao: { ate: "2027-01-31", ativa: false }, convite: null, indicacoes: [loja("Loja Fixture A", 2)] }));
    await montar(<BlocoIndique />);
    expect([tem("cartao-de-hoje"), tem("conta-ver-indicacoes")]).toEqual([true, true]);
  });
});

describe("regras", () => {
  test("módulo próprio, no Essencial, com a permissão de Configurações", () => {
    expect(MODULE_PLAN_MAP.indicacao).toBe("essencial");
    expect(Object.keys(PERM_TO_MODULES).filter((k) => PERM_TO_MODULES[k].includes("indicacao"))).toEqual(["configuracoes"]);
  });
  test("passo que não veio não vira linha; a data não passa por fuso", () => {
    expect(linhasDaIndicacao({ loja: "x", passos: [{ id: "criou_conta", feito: true }] }).map((l) => l.id)).toEqual(["criou_conta"]);
    expect(diaPorExtenso("2027-01-31")).toBe("31/01/2027");
  });
  test("textos sem jargão, sem travessão e sem gênero para quem lê", () => {
    expect(Object.values(T).join(" ")).not.toMatch(/—|\b(lojista|link de indicação|cadastrado|bem-vindo|obrigado|API|servidor)\b/i);
  });
});
