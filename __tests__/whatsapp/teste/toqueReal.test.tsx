// O toque REAL (componente de verdade + hooks de verdade, sem chamar ligar à mão) em teste_conexao:
// abre o aviso "Disponível no plano Negócio" e NÃO chama a API. Vale para o interruptor das Automáticas,
// o das Cobranças do crediário, o do Aniversário, o do Venda+, o "Mandar agora" e o convite fora da janela.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/hooks/useClientesPrevia", () => ({ useClientesPrevia: () => [] }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));
let mockCompany: any = null;
jest.mock("@/utils/companyAtual", () => ({ useCompanyAtual: () => mockCompany, companyAtual: () => mockCompany }));

const mockPut = jest.fn((..._a: any[]) => Promise.resolve({}));
const mockEnviar = jest.fn((..._a: any[]) => Promise.resolve({ enfileiradas: 1 }));
let mockAceite: string | null = null;
const resposta = () => ({
  mes: "2026-12", aceite_novidades_em: mockAceite,
  novidades: { total: 10, livres: 10, divisao: { aniversario: 4, venda_mais: 4, crediario: 2 }, usadas: { aniversario: 0, venda_mais: 0, crediario: 0 }, sem_dono: 0 },
  automaticas: [
    { key: "aniversario", ligada: false, livres: 4, config: { tom: "carinhoso", presente: { tipo: "percent", valor: 10 }, quando: "no_dia" } },
    { key: "venda_mais", ligada: false, livres: 4, config: { segmento: "sumindo", presente: { tipo: "fixed", valor: 20 }, automatico: false } },
    { key: "crediario_cobrar", ligada: false, config: { pontos: { antes3: true, dia: true, depois1: true, depois7: false, depois15: false } } },
    { key: "crediario_vender", ligada: false, livres: 2, config: { dia_do_mes: 10, presente: null } },
  ],
});
const publico = { elegiveis: 2, cabem: 2, vao: [{ nome: "Ana Souza", detalhe: "", ultima_peca: "o vestido", ultima_compra: "2026-08-12" }, { nome: "Bia Lima", detalhe: "", ultima_peca: "a blusa", ultima_compra: "2026-08-12" }], ficam_guardados: 0, guardados: [], falta_para_todos: 0 };
jest.mock("@/services/waConfigApi", () => {
  const actual = jest.requireActual("@/services/waConfigApi");
  return { ...actual, waConfigApi: { ...actual.waConfigApi,
    getAutomaticas: () => Promise.resolve(resposta()),
    putAutomatica: (...a: any[]) => mockPut(...a),
    getPublico: () => Promise.resolve(publico),
    enviarAgora: (...a: any[]) => mockEnviar(...a),
    getModelos: () => Promise.resolve({ data: [] }) } };
});
const mockHub: Record<string, jest.Mock> = { convites: jest.fn(), mandarConvite: jest.fn(), prepararConvites: jest.fn(), pedirPacoteDeAvisos: jest.fn() };
jest.mock("@/services/hubApi", () => ({ hubApi: new Proxy({}, { get: (_t, k: string) => (...a: any[]) => (mockHub as any)[k](...a) }) }));

import { useWaAutomaticas } from "@/hooks/useWaAutomaticas";
import { AutomaticasCard } from "@/components/whatsapp/AutomaticasCard";
import { CrediarioConfig } from "@/components/whatsapp/CrediarioConfig";
import { AniversarioConfig } from "@/components/whatsapp/AniversarioConfig";
import { VendaMaisConfig } from "@/components/whatsapp/VendaMaisConfig";
import { ConversaFechada } from "@/components/screens/hub/ConversaFechada";
import { useAvisoPlano } from "@/stores/waPlanoNegocio";
import { waSaldoInfo } from "@/components/whatsapp/waSaldo";

const bk = (bucket: string, total: number, usado: number) => ({ bucket, total, usado, restante: total - usado, renova_em: "2027-01-01", baixo: false, esgotado: total === usado });
const saldo = waSaldoInfo({ ativo: true, mes: "2026-12", plano: { renova: true }, numero: { em_atencao: false }, saldos: { novidades: bk("novidades", 10, 0), avisos: bk("avisos", 100, 0), aurinha: bk("aurinha", 80, 0) } } as any, new Date(2026, 11, 1));
const statusOk: any = { connected: true, marketing_consent_at: "2026-12-01", quality_rating: "GREEN" };
const CONEXAO = { id: "c1", whatsapp_loja: { liberado: true, fase: "teste_conexao", envio_pago: false } };
const EQUIPE = { id: "c1", whatsapp_loja: { liberado: true, fase: "teste", envio_pago: true } };

const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };
const tem = (t: any, id: string) => t.root.findAllByProps({ testID: id }).length > 0;
const toque = async (t: any, id: string) => {
  const els = t.root.findAllByProps({ testID: id });
  const e = els.find((x: any) => typeof x.props.onPress === "function") || els.find((x: any) => typeof x.props.onToggle === "function");
  expect(e).toBeTruthy();
  await act(async () => { (e.props.onPress || e.props.onToggle)(); });
  await flush();
};
const aviso = () => useAvisoPlano.getState().aberto;
let t: renderer.ReactTestRenderer | null = null;

function Tela({ qual }: { qual: "cartao" | "cred" | "aniv" | "venda" }) {
  const auto = useWaAutomaticas("c1");
  if (qual === "cartao") return <AutomaticasCard auto={auto} companyId="c1" />;
  if (qual === "cred") return <CrediarioConfig companyId="c1" auto={auto} saldo={saldo} status={statusOk} lojaNome="Lume" />;
  if (qual === "aniv") return <AniversarioConfig companyId="c1" auto={auto} lojaNome="Lume" />;
  return <VendaMaisConfig companyId="c1" auto={auto} saldo={saldo} status={statusOk} lojaNome="Lume" />;
}
async function monta(qual: "cartao" | "cred" | "aniv" | "venda") {
  await act(async () => { t = renderer.create(<Tela qual={qual} />); });
  await flush();
}

beforeEach(() => {
  mockCompany = CONEXAO; mockAceite = null;
  mockPut.mockClear(); mockEnviar.mockClear();
  Object.values(mockHub).forEach((f) => f.mockReset());
  act(() => { useAvisoPlano.setState({ aberto: false }); });
});
afterEach(() => { if (t) act(() => { t!.unmount(); }); t = null; });

describe("teste_conexao: o toque real abre o aviso e não chama a API", () => {
  for (const k of ["aniversario", "venda_mais", "crediario_vender", "crediario_cobrar"]) {
    it(`interruptor das Automáticas (${k}): aviso, sem pergunta de aceite, sem PUT`, async () => {
      await monta("cartao");
      expect(tem(t, `wa-auto-liga-${k}`)).toBe(true);
      await toque(t, `wa-auto-liga-${k}`);
      expect(aviso()).toBe(true);
      expect(tem(t, "wa-auto-aceite")).toBe(false); // nada de perguntar o que o servidor vai recusar
      expect(mockPut).not.toHaveBeenCalled();
    });
  }

  it("Cobranças do crediário (interruptor da tela do Crediário): o mesmo caminho, o mesmo aviso", async () => {
    await monta("cred");
    await toque(t, "wa-cred-cobrar-liga");
    expect(aviso()).toBe(true);
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("oferta do Crediário (interruptor) e 'Mandar agora' da oferta", async () => {
    mockAceite = "2026-12-01T00:00:00Z";
    await monta("cred");
    await toque(t, "wa-cred-vender-liga");
    expect(aviso()).toBe(true);
    expect(mockPut).not.toHaveBeenCalled();
    act(() => { useAvisoPlano.setState({ aberto: false }); });
    await toque(t, "wa-cred-enviar");
    expect(aviso()).toBe(true);
    expect(mockEnviar).not.toHaveBeenCalled();
  });

  it("Ligar o aniversário", async () => {
    await monta("aniv");
    await toque(t, "wa-aniv-liga");
    expect(aviso()).toBe(true);
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("Venda+: 'Mandar agora' pela Aura", async () => {
    mockAceite = "2026-12-01T00:00:00Z";
    await monta("venda");
    await toque(t, "wa-venda-enviar");
    expect(aviso()).toBe(true);
    expect(mockEnviar).not.toHaveBeenCalled();
  });

  it("convite fora da janela (Conversas): aviso e nenhum convite sai", async () => {
    mockHub.convites.mockResolvedValue({
      aberta: false, conectado: true, meu_link: "https://wa.me/5511987650000",
      saldo: { ativo: true, restante: 72, total: 100, esgotado: false, renova_em: "2026-12-01", mes: "2026-11", pacote: null },
      auto: { nome: "Ana", loja: "Lume" },
      convites: [{ key: "chegou", titulo: "Chegou o que pediu", estado: "APPROVED", pronto: true,
        partes: ["Oi, ", { campo: "nome" }, ", aqui é a ", { campo: "loja" }, "."],
        campos: [{ key: "nome", rotulo: "Nome", auto: true, exemplo: "Ana", max: 60 }, { key: "loja", rotulo: "Nome da loja", auto: true, exemplo: "Lume", max: 60 }] }],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><ConversaFechada companyId="c1" convId="v1" nome="Ana" podeConfigurar onSent={() => {}} onError={() => {}} /></QueryClientProvider>); });
    await flush();
    expect(tem(t, "hub-fechada-mandar")).toBe(true);
    const btn = t!.root.findAllByProps({ testID: "hub-fechada-mandar" }).find((x: any) => typeof x.props.onPress === "function")!;
    await act(async () => { btn.props.onPress(); });
    await flush();
    expect(aviso()).toBe(true);
    expect(mockHub.mandarConvite).not.toHaveBeenCalled();
    qc.clear();
  });
});

describe("linha das Cobranças do crediário", () => {
  const txt = (r: any) => JSON.stringify(r.toJSON()).replace(/","/g, "");
  it("teste só com conexão: a frase do plano Negócio, sem a promessa do WhatsApp do celular", async () => {
    await monta("cartao");
    expect(txt(t)).toContain("Avisa as parcelas que vencem. Sai pela Aura depois da assinatura do plano Negócio.");
    expect(txt(t)).not.toContain("Se os avisos acabarem");
    expect(txt(t)).not.toContain("Usa os avisos do mês");
  });
  it("com o envio liberado, o texto de sempre", async () => {
    mockCompany = EQUIPE;
    await monta("cartao");
    expect(txt(t)).toContain("Usa os avisos do mês, não as novidades.");
    expect(txt(t)).not.toContain("Sai pela Aura depois da assinatura");
  });
});

describe("com o envio liberado pela equipe, o mesmo toque segue como sempre", () => {
  it("o interruptor liga (pergunta o aceite quando falta) e o aviso não abre", async () => {
    mockCompany = EQUIPE;
    await monta("cartao");
    await toque(t, "wa-auto-liga-aniversario");
    expect(aviso()).toBe(false);
    expect(tem(t, "wa-auto-aceite")).toBe(true); // a pergunta de sempre
  });
});
