// Com envio_pago=false por "em_breve": o toque REAL abre a variante "em breve" (plano/bonus incluídos). Base: toqueReal.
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

const EB = (fase: string) => ({ id: "c1", whatsapp_loja: { liberado: true, fase, envio_pago: false, envio_pago_motivo: "em_breve" } });
const variante = () => useAvisoPlano.getState().variante;
const txt = (r: any) => JSON.stringify(r.toJSON()).replace(/\\"/g, "00a700a7").replace(/","/g, "").replace(/00a700a7/g, "\"");
const zero = waSaldoInfo({ ativo: true, mes: "2026-12", plano: { renova: false }, numero: { em_atencao: false }, saldos: { novidades: bk("novidades", 0, 0), avisos: bk("avisos", 0, 0), aurinha: bk("aurinha", 0, 0) } } as any, new Date(2026, 11, 1));
function Tela2({ sd, venda }: { sd: any; venda?: boolean }) {
  const auto = useWaAutomaticas("c1");
  return venda
    ? <VendaMaisConfig companyId="c1" auto={auto} saldo={sd} status={statusOk} lojaNome="Lume" />
    : <CrediarioConfig companyId="c1" auto={auto} saldo={sd} status={statusOk} lojaNome="Lume" />;
}

describe("em_breve: o toque real abre a variante em breve e não chama a API", () => {
  for (const fase of ["plano", "bonus", "teste", "teste_conexao"]) {
    it(`Automáticas (fase ${fase}): aviso em breve, nada gravado`, async () => {
      mockCompany = EB(fase);
      await monta("cartao");
      await toque(t, "wa-auto-liga-aniversario");
      expect(aviso()).toBe(true);
      expect(variante()).toBe("em_breve");
      expect(tem(t, "wa-auto-aceite")).toBe(false);
      expect(mockPut).not.toHaveBeenCalled();
      expect(tem(t, "wa-auto-divisao")).toBe(false);
      expect(txt(t)).toContain("Avisa as parcelas que vencem. Chega em breve.");
    });
  }
  it("Venda+ com totais 0: sem acabaram e sem adicional", async () => {
    mockCompany = EB("plano"); mockAceite = "2026-12-01T00:00:00Z";
    await act(async () => { t = renderer.create(<Tela2 sd={zero} venda />); });
    await flush();
    expect(txt(t)).not.toMatch(/acabaram|acabou|R\$ 29/);
    expect(tem(t, "wa-venda-gratis")).toBe(true); // o caminho grátis (celular) segue
  });
  it("Crediário: avisos sem a frase do plano, sem acabaram e sem Cobrar pelo meu WhatsApp", async () => {
    mockCompany = EB("plano");
    await act(async () => { t = renderer.create(<Tela2 sd={zero} />); });
    await flush();
    const x = txt(t);
    expect(x).toContain('A cobrança pela Aura chega em breve. Enquanto isso, use o botão "Cobrar" na parcela');
    expect(x).not.toContain("plano Negócio");
    expect(x).not.toMatch(/acabaram|esgotad|Cobrar pelo meu WhatsApp/);
  });
  it("Crediário no teste sem liberação (plano_negocio): o texto aprovado da Nina", async () => {
    mockCompany = CONEXAO;
    await act(async () => { t = renderer.create(<Tela2 sd={saldo} />); });
    await flush();
    expect(txt(t)).toContain('No teste, a cobrança pela Aura fica para depois da assinatura do plano Negócio. Enquanto isso, use o botão "Cobrar" na parcela: ele abre o WhatsApp do seu celular com a mensagem pronta, de graça.');
    expect(txt(t)).not.toContain("Se acabarem");
  });
  it("Conversas com totais 0: nada de avisos esgotados; o convite abre o aviso em breve", async () => {
    mockCompany = EB("plano");
    mockHub.convites.mockResolvedValue({
      aberta: false, conectado: true, meu_link: "https://wa.me/5511987650000",
      saldo: { ativo: true, restante: 0, total: 0, esgotado: true, renova_em: "2026-12-01", mes: "2026-11", pacote: { qty: 100, preco_centavos: 6900 } },
      auto: { nome: "Ana", loja: "Lume" },
      convites: [{ key: "chegou", titulo: "Chegou o que pediu", estado: "APPROVED", pronto: true,
        partes: ["Oi, ", { campo: "nome" }, "."], campos: [{ key: "nome", rotulo: "Nome", auto: true, exemplo: "Ana", max: 60 }] }],
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><ConversaFechada companyId="c1" convId="v1" nome="Ana" podeConfigurar onSent={() => {}} onError={() => {}} /></QueryClientProvider>); });
    await flush();
    expect(tem(t, "hub-fechada-esgotado")).toBe(false);
    expect(tem(t, "hub-fechada-pacote")).toBe(false);
    const btn = t!.root.findAllByProps({ testID: "hub-fechada-mandar" }).find((x: any) => typeof x.props.onPress === "function")!;
    await act(async () => { btn.props.onPress(); });
    await flush();
    expect(aviso()).toBe(true);
    expect(variante()).toBe("em_breve");
    expect(mockHub.mandarConvite).not.toHaveBeenCalled();
    qc.clear();
  });
});

describe("controle: envio_pago true e ausente seguem como hoje", () => {
  for (const [nome, w] of [["true", { liberado: true, fase: "plano", envio_pago: true }], ["ausente", { liberado: true, fase: "plano" }]] as const) {
    it(`envio_pago ${nome}: pergunta o aceite, sem aviso, texto de sempre`, async () => {
      mockCompany = { id: "c1", whatsapp_loja: w };
      await monta("cartao");
      expect(txt(t)).toContain("Usa os avisos do mês, não as novidades.");
      await toque(t, "wa-auto-liga-aniversario");
      expect(aviso()).toBe(false);
      expect(tem(t, "wa-auto-aceite")).toBe(true);
    });
  }
});
