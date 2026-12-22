// ============================================================
// F1-8 — a loja liga a própria NFC-e: textos, cartão e assistente
//
// A API é trocada por um servidor de mentira com memória; nenhuma chamada
// sai do teste. Segura o que tem que ser verdade na tela:
//  · servidor sem a rota (404/503): a aba fica como era;
//  · loja que já emite vê "tudo certo" e a emissão avulsa; a que não emite,
//    o cartão e a avulsa travada;
//  · o código CSC some do campo depois de salvo e não vai para a ajuda;
//  · o assistente só liga depois do teste, com a emissão sozinha desligada;
//  · estado que a equipe liga: pedido, sem "indisponível" nem "não atendido";
//  · a linha de ajuda está em todos os passos.
// ============================================================
import React from "react";
import { Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/JanelaEmpilhada", () => ({ JanelaEmpilhada: ({ children }: any) => children }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: mockPush }) }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: (...a: any[]) => mockToast.info(...a) } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
const mockBuscarCep = jest.fn();
jest.mock("@/components/endereco/endereco", () => ({ buscarCep: (...a: any[]) => mockBuscarCep(...a) }));
const mockSwitch = jest.fn(() => Promise.resolve());
const mockAuth: any = { company: { id: "c1", name: "Loja Teste" }, availableCompanies: [{ id: "c1", name: "Loja Teste", cnpj: "11222333000181" }], switchCompany: mockSwitch };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));

import { AbaEmitirNfce } from "@/components/screens/nfe/AbaEmitirNfce";
import { CupomNasEmpresas } from "@/components/nfce/ativacao/CupomNasEmpresas";
import * as estados from "@/constants/nfceEstados";
import {
  causasDoTeste, fmtDia, fmtIe, linhaDoItem, mensagemDeAjuda, pontoDaAbaNfce, previaDaNumeracao, resumoDaEmpresa, rotaAindaNaoExiste, subtituloDoCartao,
  type ChaveDoItem, type Prontidao,
} from "@/utils/nfceAtivacao";

const CNPJ = "11222333000181";
const CODIGO = "CODIGO-DE-TESTE-0123456789-FIM7";
const CHAVES: ChaveDoItem[] = ["cnpj", "certificado", "ie", "endereco", "csc", "numeracao", "teste"];
const DADOS = { ie: "110042490114", cep: "01001000", rua: "Praça da Sé", numero: "10", complemento: null, bairro: "Sé", cidade: "São Paulo", uf: "SP", ibge: "3550308" };

function prontidao(prontos: ChaveDoItem[], extra: Partial<Prontidao> = {}): Prontidao {
  const seis = CHAVES.slice(0, 6).every((k) => prontos.includes(k));
  const motivo: Record<string, string> = { certificado: "sem_certificado", ie: "conferir", endereco: "conferir", csc: "falta", numeracao: "escolher", teste: "testar" };
  return {
    empresa: { id: "c1", nome: "Loja Teste", cnpj: CNPJ, uf: "SP", estado: "São Paulo", mei: true },
    situacao: "em_preparo", caminho: "propria",
    itens: CHAVES.map((chave) => ({ chave, pronto: prontos.includes(chave), bloqueado: chave === "teste" && !seis && !prontos.includes("teste"), motivo: prontos.includes(chave) ? null : motivo[chave] || null })),
    prontos: prontos.length, total: 7, dados: DADOS,
    certificado: prontos.includes("certificado") ? { valido_ate: "2027-03-14", dias: 84, vencido: false } : null,
    csc: prontos.includes("csc") ? { id: "000001", final: "FIM7" } : null,
    producao_liberada: false,
    numeracao: prontos.includes("numeracao") ? { modo: "nova", serie: 2, proximo_numero: 1 } : null,
    teste: null, pede_teste_novo: false, ambiente: null, emissao_automatica: false, ativada_em: null, pedido: null,
    ...extra,
  };
}

const erro = (status: number, code?: string, message = "x", data: any = {}) => Object.assign(new Error(message), { status, code: code || null, data: { code, ...data } });

function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(texto).join("");
  return texto(n.children);
}
const tela = (t: renderer.ReactTestRenderer) => texto(t.toJSON());
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props?.testID === id && typeof n.type !== "string")[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => !!porId(t, id);
async function respira(ms = 0) { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); }
async function tocar(t: renderer.ReactTestRenderer, id: string) {
  const alvo = t.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === "function")[0];
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { alvo.props.onPress(); });
  await respira();
}
async function escrever(t: renderer.ReactTestRenderer, id: string, v: string) {
  const alvo = t.root.findAll((n) => n.props?.testID === id && typeof n.props.onChangeText === "function")[0];
  await act(async () => { alvo.props.onChangeText(v); });
  await respira();
}

let montada: renderer.ReactTestRenderer | null = null;
async function abrir(el?: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: 0 } } });
  await act(async () => {
    montada = renderer.create(
      <QueryClientProvider client={qc}>
        {el || <AbaEmitirNfce companyId="c1" semCnpj={false} onIrParaCertificado={jest.fn()} onSair={jest.fn()}><Text testID="avulsa">formulário de hoje</Text></AbaEmitirNfce>}
      </QueryClientProvider>,
    );
  });
  await respira(5);
  return montada!;
}
beforeEach(() => { jest.clearAllMocks(); mockAuth.availableCompanies = [{ id: "c1", name: "Loja Teste", cnpj: CNPJ }]; });
afterEach(() => { act(() => { montada?.unmount(); }); montada = null; });

describe("a aba", () => {
  it.each([[404, undefined], [503, "ATIVACAO_INDISPONIVEL"], [500, undefined]])("servidor responde %s: a tela fica como é hoje", async (status, code) => {
    mockRequest.mockRejectedValue(erro(status, code));
    const t = await abrir();
    await respira(10);
    expect(tem(t, "avulsa")).toBe(true);
    expect(tela(t)).toBe("formulário de hoje");
  });

  it("depois de um erro, voltar à aba não troca o formulário avulso por espera", async () => {
    mockRequest.mockRejectedValue(erro(500));
    const t = await abrir();
    await respira(10);
    expect(tem(t, "avulsa")).toBe(true);
    let solta: () => void = () => {};
    mockRequest.mockImplementation(() => new Promise((_, rej) => { solta = () => rej(erro(500)); }));
    await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); });
    await respira();
    expect(tem(t, "nfce-aba-carregando")).toBe(false);
    expect(tem(t, "avulsa")).toBe(true);
    await act(async () => { solta(); });
    focusManager.setFocused(undefined);
  });

  it("loja que já emite: tudo certo, com a emissão avulsa embaixo", async () => {
    mockRequest.mockResolvedValue(prontidao(CHAVES, { situacao: "ativa", ambiente: "producao", numeracao: { modo: null, serie: 2, proximo_numero: 48 } }));
    const t = await abrir();
    expect(tela(t)).toContain("Tudo certo — suas notas já saem");
    expect(tela(t)).toContain("Série 2 · próxima nº 48");
    expect(tem(t, "avulsa")).toBe(true);
    expect(tem(t, "nfce-avulsa-travada")).toBe(false);
  });

  it("loja que a equipe configurou sem CSC nem certificado na Aura também vê tudo certo", async () => {
    mockRequest.mockResolvedValue(prontidao(CHAVES, { situacao: "ativa", csc: null, certificado: null, numeracao: null }));
    const t = await abrir();
    expect(tela(t)).toContain("7 de 7 prontos");
    await tocar(t, "nfce-ver-detalhes");
    expect(tela(t)).toContain("Cuidado pela equipe Aura.");
    expect(tela(t)).not.toMatch(/null|undefined/);
  });

  it("loja que ainda não emite: cartão, avulsa travada e linha de ajuda", async () => {
    mockRequest.mockResolvedValue(prontidao(["cnpj", "certificado"]));
    const t = await abrir();
    expect(tela(t)).toContain("Faltam 5 passos para a nota fiscal sair direto do Caixa.");
    expect(tem(t, "avulsa")).toBe(false);
    expect(tem(t, "nfce-avulsa-travada")).toBe(true);
    expect(tela(t)).toContain("Em caso de dúvidas, acione seu contador ou o suporte Aura");
  });

  it("conta sem CNPJ: explica e leva a Configurações", async () => {
    mockRequest.mockResolvedValue(prontidao([], { situacao: "sem_cnpj", caminho: null }));
    const t = await abrir();
    expect(tela(t)).toContain("A nota fiscal precisa de um CNPJ");
    await tocar(t, "nfce-informar-cnpj");
    expect(mockPush).toHaveBeenCalledWith("/configuracoes/loja?foco=cnpj-e-regime");
  });

  it("a caixinha da loja ativa muda só a emissão sozinha", async () => {
    mockRequest.mockResolvedValue(prontidao(CHAVES, { situacao: "ativa" }));
    const t = await abrir();
    await tocar(t, "nfce-automatica-ligada");
    const post = mockRequest.mock.calls.find((c) => c[1]?.method === "POST");
    expect(post[0]).toBe("/companies/c1/nfce/config");
    expect(post[1].body).toEqual({ auto_emit_nfce: true });
    expect(tela(t)).toContain("Ligado: a nota fiscal sai sozinha quando a venda termina no Caixa.");
  });
});

// Servidor de mentira: guarda o que foi salvo e responde como o contrato.
function servidor(inicio: Prontidao, opts: { dados?: any; teste?: any; ligar?: () => any } = {}) {
  const chamadas: { rota: string; metodo: string; body: any }[] = [];
  let p = inicio;
  const marcar = (novos: ChaveDoItem[], extra: Partial<Prontidao> = {}) => {
    const feitos = CHAVES.filter((k) => novos.includes(k) || p.itens.find((i) => i.chave === k)!.pronto);
    const { itens: _i, prontos: _p, csc: _c, numeracao: _n, certificado: _ce, ...resto } = p;
    p = prontidao(feitos, { ...resto, ...extra });
    return p;
  };
  mockRequest.mockImplementation(async (rota: string, o: any = {}) => {
    const metodo = o.method || "GET";
    const r = rota.replace("/companies/c1/nfce/ativacao", "") || "/";
    chamadas.push({ rota: r, metodo, body: o.body });
    if (metodo === "GET" && r === "/") return p;
    if (r === "/dados-do-cnpj") return { dados: DADOS, origem: { ie: "cnpj", endereco: "cnpj" }, consulta: "ok", ie_inativa: false, ...(opts.dados || {}) };
    if (r === "/dados") return marcar(["ie", "endereco"]);
    if (r === "/csc") return marcar(["csc"]);
    if (r === "/numeracao") return marcar(["numeracao"]);
    if (r === "/testar") {
      const resultado = opts.teste || { ok: true, motivo: null, detalhe: null, latencia_ms: 800, em: "2026-12-20T14:31:00-03:00" };
      if (resultado instanceof Error) throw resultado;
      return { resultado, prontidao: resultado.ok ? marcar(["teste"], { teste: { em: resultado.em, ok: true, valido: true, motivo: null, detalhe: null } }) : p };
    }
    if (r === "/ligar") { if (opts.ligar) return opts.ligar(); return { ligada: true, ja_estava: false, prontidao: marcar([], { situacao: "ativa", ambiente: "producao", emissao_automatica: o.body.emissao_automatica, ativada_em: "2026-12-20T14:32:00-03:00" }) }; }
    if (r === "/pedir") return { pedido: { em: "2026-12-20T14:31:00-03:00", status: "aberto" }, ja_existia: false, prontidao: marcar([], { situacao: "com_a_equipe", pedido: { em: "2026-12-20T14:31:00-03:00", status: "aberto" } }) };
    throw new Error("rota " + r);
  });
  return chamadas;
}

describe("o assistente", () => {
  it("regime diferente na Receita: avisa no passo 1 e não trava", async () => {
    const ch = servidor(prontidao(["cnpj", "certificado"]), { dados: { regime_diverge: { cadastro: "simples_nacional", receita: "mei" } } });
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    expect(tela(t)).toContain("Na Receita, a sua empresa está como MEI. Na Aura, como Simples Nacional.");
    await tocar(t, "nfce-conferi");
    await tocar(t, "nfce-continuar");
    expect(ch.some((c) => c.rota === "/dados")).toBe(true);
  });

  it("do primeiro passo até ligar: grava cada um, testa e só então liga, sem emissão sozinha", async () => {
    const ch = servidor(prontidao(["cnpj", "certificado"]));
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    expect(tela(t)).toContain("Esses dados estão certos?");
    expect(tem(t, "nfce-regime-diverge")).toBe(false);
    expect(tem(t, "nfce-ajuda")).toBe(true);

    // sem conferir não passa
    await tocar(t, "nfce-continuar");
    expect(tela(t)).toContain("Marque que conferiu os dados para seguir.");
    expect(ch.some((c) => c.rota === "/dados")).toBe(false);
    await tocar(t, "nfce-conferi");
    await tocar(t, "nfce-continuar");
    expect(ch.find((c) => c.rota === "/dados")!.body).toMatchObject({ ie: DADOS.ie, uf: "SP", confirmado: true });

    // CSC: o código some do campo depois de salvo
    expect(tela(t)).toContain("Agora, o seu CSC");
    await tocar(t, "nfce-continuar");
    expect(tela(t)).toContain("Falta o identificador.");
    await escrever(t, "nfce-csc-id", "000001");
    await escrever(t, "nfce-csc-codigo", CODIGO);
    const campo = t.root.findAll((n) => n.props?.testID === "nfce-csc-codigo" && n.props.onChangeText)[0];
    expect(campo.props.secreto ?? campo.props.secureTextEntry).toBe(true);
    await tocar(t, "nfce-continuar");
    expect(ch.find((c) => c.rota === "/csc")!.body).toEqual({ csc_id: "000001", csc_token: CODIGO });
    await tocar(t, "nfce-voltar");
    expect(tela(t)).toContain("código terminado em ••••FIM7");
    expect(JSON.stringify(t.toJSON())).not.toContain(CODIGO);
    await tocar(t, "nfce-continuar"); // código guardado: segue sem regravar
    expect(ch.filter((c) => c.rota === "/csc")).toHaveLength(1);

    // numeração
    await tocar(t, "nfce-continuar");
    expect(tela(t)).toContain("Escolha uma das opções");
    await tocar(t, "nfce-ja-emitia-sim");
    await escrever(t, "nfce-ultimo", "1284");
    expect(tela(t)).toContain("A sua próxima nota fiscal sai na série 1, com o número 1.285.");
    await tocar(t, "nfce-continuar");
    expect(ch.find((c) => c.rota === "/numeracao")!.body).toEqual({ modo: "continua", serie: 1, ultimo_numero: 1284 });

    // teste e ligação
    expect(tela(t)).toContain("Último passo: um teste com a Sefaz");
    expect(tem(t, "nfce-ligar")).toBe(false);
    await tocar(t, "nfce-testar");
    expect(tela(t)).toContain("Deu certo! A Sefaz de SP respondeu");
    await tocar(t, "nfce-ligar");
    expect(ch.find((c) => c.rota === "/ligar")!.body).toEqual({ emissao_automatica: false });
    expect(tela(t)).toContain("Pronto! As suas notas fiscais já saem.");
    expect(tela(t)).toContain("Você escolhe na hora");
    await tocar(t, "nfce-voltar-notas");
    expect(tela(t)).toContain("Tudo certo — suas notas já saem");
    expect(tem(t, "avulsa")).toBe(true);
  });

  it("IE ausente: diz que falta, mostra o caminho do estado e não deixa passar", async () => {
    const ch = servidor(prontidao(["cnpj", "certificado"]), { dados: { dados: { ...DADOS, ie: null }, origem: { ie: null, endereco: "cnpj" } } });
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    expect(tela(t)).toContain("Não achamos a sua inscrição estadual");
    expect(tela(t)).toContain("Portal do Empreendedor");
    await tocar(t, "nfce-conferi");
    await tocar(t, "nfce-continuar");
    expect(tela(t)).toContain("Falta a inscrição estadual.");
    expect(ch.some((c) => c.rota === "/dados")).toBe(false);
  });

  it("CEP novo traz rua, cidade e código do município", async () => {
    mockBuscarCep.mockResolvedValue({ cep: "13010000", rua: "Rua Nova", bairro: "Centro", cidade: "Campinas", uf: "SP", ibge: "3509502" });
    servidor(prontidao(["cnpj", "certificado"]));
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await tocar(t, "nfce-corrigir");
    await escrever(t, "nfce-cep", "13010-000");
    expect(tela(t)).toContain("Campinas / SP");
    expect(tela(t)).toContain("3509502");
  });

  it("recusa do servidor com campo aparece no campo (série de um computador do Caixa)", async () => {
    servidor(prontidao(["cnpj", "certificado", "ie", "endereco", "csc"]));
    const base = mockRequest.getMockImplementation()!;
    const frase = "Esta série já é de um computador do seu Caixa. Escolha outra, e os números não se encontram.";
    mockRequest.mockImplementation((rota: string, o: any) => (rota.endsWith("/numeracao") ? Promise.reject(erro(409, "SERIE_DE_APARELHO", frase, { campo: "serie" })) : base(rota, o)));
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await tocar(t, "nfce-ja-emitia-sim");
    await tocar(t, "nfce-ambos");
    await escrever(t, "nfce-serie-aura", "20");
    await tocar(t, "nfce-continuar");
    expect(tela(t)).toContain(frase);
    expect(tem(t, "nfce-passo3")).toBe(true);
  });

  it("teste que não deu certo: causa provável, conserto e nada ligado", async () => {
    servidor(prontidao(CHAVES.slice(0, 6)), { teste: { ok: false, motivo: "certificado_outra_empresa", cnpj_do_certificado: "11444777000161", detalhe: "Validação antes da Sefaz", em: "2026-12-20T14:31:00-03:00" } });
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await tocar(t, "nfce-testar");
    expect(tela(t)).toContain("Não conseguimos confirmar com a Sefaz desta vez");
    expect(tela(t)).toContain("11.444.777/0001-61");
    expect(tela(t)).toContain("Mais provável");
    expect(tem(t, "nfce-ligar")).toBe(false);
    expect(tem(t, "nfce-detalhe")).toBe(false); // detalhe técnico nasce fechado
    // o teste não enxerga CSC nem inscrição: não manda a loja corrigir o que pode estar certo
    expect(tem(t, "nfce-causa-csc")).toBe(false);
    expect(tem(t, "nfce-causa-ie")).toBe(false);
    expect(tem(t, "nfce-causa-certificado")).toBe(true);
  });

  it("teste que não falou com a Sefaz: só o texto fechado, sem causa que o teste não enxerga", async () => {
    servidor(prontidao(CHAVES.slice(0, 6)), { teste: { ok: false, motivo: "sefaz", detalhe: "A Sefaz não respondeu a tempo.", em: "2026-12-20T14:31:00-03:00" } });
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await tocar(t, "nfce-testar");
    const g = tela(t);
    expect(g).toContain("Fique tranquilo: nada foi emitido e nada mudou na sua conta. Não deu para conversar com a Sefaz agora. Tente de novo em alguns minutos; se continuar, fale com o suporte.");
    expect(g).not.toContain("Mais provável");
    expect(g).not.toMatch(/Sefaz instável|Veja o que pode ter acontecido|pode ser de outra empresa/);
    expect(tem(t, "nfce-causa-certificado")).toBe(false);
    expect(tem(t, "nfce-causa-csc")).toBe(false);
    expect(tem(t, "nfce-causa-ie")).toBe(false);
    expect(tem(t, "nfce-ligar")).toBe(false);
  });

  it("teste vencido na hora de ligar: mostra o motivo e volta para testar", async () => {
    const frase = "O teste vale por 15 minutos. Teste de novo antes de ligar.";
    servidor(prontidao(CHAVES, { teste: { em: "2026-12-20T14:00:00-03:00", ok: true, valido: true, motivo: null, detalhe: null } }), { ligar: () => { throw erro(409, "TESTE_NECESSARIO", frase); } });
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await tocar(t, "nfce-ligar");
    expect(tela(t)).toContain(frase);
    expect(tem(t, "nfce-testar")).toBe(true);
    expect(tem(t, "nfce-passo5")).toBe(false);
  });

  it("item que falta no passo 4: lista o que completar e trava o teste", async () => {
    servidor(prontidao(["cnpj", "ie", "endereco", "csc"]));
    const t = await abrir();
    await tocar(t, "nfce-item-numeracao-botao");
    await tocar(t, "nfce-ja-emitia-nao");
    await tocar(t, "nfce-continuar");
    expect(tem(t, "nfce-pendencias")).toBe(true);
    expect(tem(t, "nfce-pendencia-certificado")).toBe(true);
    expect(porId(t, "nfce-testar").props.disabled).toBe(true);
  });

  it("MG: guarda o CSC e espera a liberação do SIARE", async () => {
    const mg = { empresa: { id: "c1", nome: "Loja Teste", cnpj: CNPJ, uf: "MG", estado: "Minas Gerais", mei: true } };
    const ch = servidor(prontidao(["cnpj", "certificado", "ie", "endereco"], mg));
    const t = await abrir();
    await tocar(t, "nfce-comecar");
    await escrever(t, "nfce-csc-id", "1");
    await escrever(t, "nfce-csc-codigo", CODIGO);
    await tocar(t, "nfce-continuar");
    expect(ch.find((c) => c.rota === "/csc")!.body).toMatchObject({ producao_liberada: false });
    expect(tela(t)).toContain("Marque quando a liberação estiver feita.");
    expect(tem(t, "nfce-passo2")).toBe(true);
    expect(JSON.stringify(t.toJSON())).not.toContain(CODIGO);
    await tocar(t, "nfce-mg-liberada");
    await tocar(t, "nfce-continuar");
    expect(ch.filter((c) => c.rota === "/csc")[1].body).toEqual({ producao_liberada: true });
    expect(tem(t, "nfce-passo3")).toBe(true);
    expect(tela(t)).toContain("Só vale para a nota de venda do Caixa");
  });

  it("estado que a equipe liga: pede a ativação, sem teste", async () => {
    const ch = servidor(prontidao(CHAVES.slice(0, 6), { caminho: "equipe", empresa: { id: "c1", nome: "Loja Teste", cnpj: CNPJ, uf: "RO", estado: "Rondônia", mei: true } }));
    const t = await abrir();
    expect(tela(t)).toContain("Falta só pedir à equipe Aura para ligar a emissão para Rondônia.");
    await tocar(t, "nfce-comecar");
    expect(tela(t)).toContain("Em Rondônia, o governo oferece ao MEI o aplicativo Nota Fiscal Fácil. Se quiser emitir pela Aura, peça a ativação e a gente confere com a Fazenda do estado.");
    expect(tem(t, "nfce-testar")).toBe(false);
    await tocar(t, "nfce-pedir");
    expect(tela(t)).toContain("Pedido recebido. Agora é com a gente.");
    expect(ch.some((c) => c.rota === "/testar")).toBe(false);
    await tocar(t, "nfce-fechar-pedido");
    expect(tela(t)).toContain("Pedido com a equipe Aura");
  });

  it("a equipe liga por causa da empresa, não do estado: o texto não culpa o estado", async () => {
    servidor(prontidao(CHAVES.slice(0, 6), { caminho: "equipe", caminho_motivo: "regime" }));
    const t = await abrir();
    expect(tela(t)).toContain("Falta só pedir à equipe Aura para ligar a emissão para a sua empresa.");
    await tocar(t, "nfce-comecar");
    expect(tela(t)).toContain("Para a sua empresa, quem liga a emissão é a equipe Aura.");
    expect(tela(t)).not.toMatch(/emissão para São Paulo|regime|Lucro/);
  });

  it("quem não é dono vê o que falta, sem botão de mexer", async () => {
    servidor(prontidao(["cnpj", "certificado"], { pode_configurar: false }));
    const t = await abrir();
    expect(tela(t)).toContain("Só o dono da empresa pode ligar a nota fiscal.");
    expect(tem(t, "nfce-comecar")).toBe(false);
    expect(t.root.findAll((n) => /^nfce-item-.*-botao$/.test(n.props?.testID || ""))).toHaveLength(0);
  });

  it("quem não é dono, com a nota ligada: emite avulsa, sem trocar nada", async () => {
    servidor(prontidao(CHAVES, { situacao: "ativa", pode_configurar: false }));
    const t = await abrir();
    expect(tem(t, "avulsa")).toBe(true);
    expect(tem(t, "nfce-automatica-ligada")).toBe(false);
    expect(tem(t, "nfce-testar-de-novo")).toBe(false);
  });

  it("nota já ligada: a numeração aparece, mas não se troca por aqui", async () => {
    const ch = servidor(prontidao(CHAVES, { situacao: "ativa", numeracao: { modo: null, serie: 2, proximo_numero: 48 } }));
    const t = await abrir();
    await tocar(t, "nfce-ver-detalhes");
    expect(tem(t, "nfce-item-numeracao-botao")).toBe(false);
    await tocar(t, "nfce-testar-de-novo");
    await tocar(t, "nfce-voltar");
    expect(tem(t, "nfce-passo3-fixa")).toBe(true);
    expect(tem(t, "nfce-ja-emitia-sim")).toBe(false);
    await tocar(t, "nfce-continuar");
    expect(ch.some((c) => c.rota === "/numeracao")).toBe(false);
  });
});

describe("várias empresas", () => {
  it("uma leitura por empresa; a que falha não derruba as outras; abrir troca a empresa", async () => {
    mockAuth.availableCompanies = [{ id: "c1", name: "Matriz", cnpj: CNPJ }, { id: "c2", name: "Filial", cnpj: "11222333000262" }, { id: "c3", name: "Outra", cnpj: "11444777000161" }];
    mockRequest.mockImplementation(async (rota: string) => {
      if (rota.includes("/c1/")) return prontidao(CHAVES, { situacao: "ativa" });
      if (rota.includes("/c2/")) return prontidao(["cnpj", "certificado", "ie", "endereco"]);
      throw erro(500);
    });
    const t = await abrir(<CupomNasEmpresas />);
    await respira(10);
    expect(tela(t)).toContain("1 emitindo");
    expect(tela(t)).toContain("Faltam CSC, numeração e teste");
    expect(tela(t)).toContain("Não conseguimos abrir agora");
    await tocar(t, "nfce-empresa-abrir-c2");
    expect(mockSwitch).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/nfe?tab=nfce");
  });

  it("servidor sem a rota: o cartão do grupo não aparece", async () => {
    mockAuth.availableCompanies = [{ id: "c1", name: "A" }, { id: "c2", name: "B" }];
    mockRequest.mockRejectedValue(erro(404));
    const t = await abrir(<CupomNasEmpresas />);
    await respira(10);
    expect(tem(t, "nfce-empresas")).toBe(false);
  });
});

describe("textos", () => {
  it("estados: sem consulta nacional, sem 'indisponível', e quem não tem passo usa o genérico", () => {
    for (const uf of Object.keys(estados.NOME_DO_ESTADO)) {
      for (const mei of [true, false]) {
        const tudo = JSON.stringify([estados.passosDaIe(uf, mei), estados.passosDoCsc(uf, mei), estados.consultaDaIe(uf), estados.textoDaAtivacao(uf, estados.NOME_DO_ESTADO[uf], mei)]);
        expect(tudo).not.toMatch(/indispon|não atendid|não disponível|\bCCC\b|Sefaz de |undefined/i);
      }
    }
    expect(estados.passosDaIe("PI", true)[0].texto).toContain("Fazenda do seu estado ou com o seu contador");
    expect(estados.passosDaIe("SP", false)).toBe(estados.passosDaIe("PI", true)); // o passo de SP foi lido só para o MEI
    expect(estados.textoDaAtivacao("RO", "Rondônia", false)).not.toContain("Nota Fiscal Fácil");
    expect(estados.passosEmTexto("CSC", estados.passosDoCsc("SP", true).passos)).not.toMatch(/\*\*|aqui ao lado/);
  });

  it("itens: todos os motivos viram frase, sem código interno na tela", () => {
    const motivos: Record<string, string[]> = {
      cnpj: ["x"], certificado: ["sem_certificado", "vencido", "outra_empresa"], ie: ["falta_ie", "ie_invalida", "conferir", "rejeitada"], endereco: ["falta_endereco", "conferir"],
      csc: ["falta", "liberar_producao", "rejeitado", "credenciar"], numeracao: ["escolher"], teste: ["testar", "testar_de_novo", "pedir", "com_a_equipe"],
    };
    for (const chave of CHAVES) for (const motivo of motivos[chave]) {
      const p = prontidao([]);
      p.itens = p.itens.map((i) => (i.chave === chave ? { ...i, motivo } : i));
      const l = linhaDoItem(p, chave);
      expect(l.detalhe.length).toBeGreaterThan(10);
      if (chave === "csc" && motivo === "credenciar") {
        // rejeição 203 (falta de credenciamento), texto fechado da fase 1
        expect(l.detalhe).toBe("A Sefaz ainda não liberou a sua empresa para emitir. Faça o credenciamento no portal dela e teste de novo.");
      }
      expect(l.titulo + l.detalhe + (l.botao?.rotulo || "")).not.toMatch(/_|null|undefined|indispon|não atendid/i);
    }
  });

  it("formatos e pequenos cálculos", () => {
    expect(fmtIe("110042490114", "SP")).toBe("110.042.490.114");
    expect(fmtDia("2027-03-14")).toBe("14/03/2027");
    expect(previaDaNumeracao({ jaEmitia: "nao", ambos: false, serie: "1", ultimo: "", serieAura: "2" })).toEqual({ serie: "2", proximo: "1" });
    expect(previaDaNumeracao({ jaEmitia: "sim", ambos: true, serie: "1", ultimo: "", serieAura: "7" })).toEqual({ serie: "7", proximo: "1" });
    expect(subtituloDoCartao(prontidao(CHAVES.slice(0, 6)))).toBe("Falta só o teste com a Sefaz para a nota fiscal sair direto do Caixa.");
    expect(pontoDaAbaNfce(undefined)).toBeUndefined();
    expect(pontoDaAbaNfce(prontidao(CHAVES, { situacao: "ativa" }))).toBe("ok");
    expect(resumoDaEmpresa(prontidao(CHAVES.slice(0, 6), { caminho: "equipe", situacao: "com_a_equipe" })).texto).toBe("Ativação com a equipe Aura");
    expect(rotaAindaNaoExiste(erro(500))).toBe(false);
    expect(causasDoTeste(prontidao([]), { motivo: "sefaz" })).toEqual({ causas: [], provavel: null });
    expect(causasDoTeste(prontidao([], { empresa: { id: "c1", nome: "Loja", cnpj: CNPJ, uf: "MG", estado: "Minas Gerais", mei: false } }), { motivo: "sefaz" }).causas).toEqual([]);
    expect(causasDoTeste(prontidao([]), { motivo: "certificado_vencido" })).toMatchObject({ provavel: "certificado", causas: [{ chave: "certificado" }] });
  });

  it("a mensagem de ajuda leva a empresa e o passo, nunca o CSC", () => {
    const m = mensagemDeAjuda(prontidao(CHAVES), "CSC");
    expect(m).toContain("Loja Teste");
    expect(m).toContain("Parei em: CSC.");
    expect(m).not.toContain("FIM7");
    expect(m).not.toContain("000001");
  });
});
