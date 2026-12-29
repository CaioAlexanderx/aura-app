// pv-02 (28/12/2026): a janela do cupom de aniversário mostrava o marcador cru
// {{cupom_será_gerado}}. Aqui: o que a lojista lê antes de criar e o que a
// cliente recebe depois. Nomes e números inventados.
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "A", trade_name: "Loja Azul" } }) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children }: any) => children }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
const mockCriar = jest.fn(); const mockRegistrar = jest.fn(async (..._a: any[]) => ({})); const mockConfig = jest.fn();
jest.mock("@/services/api", () => ({ birthdayApi: {
  getSettings: () => mockConfig(), createCoupon: (...a: any[]) => mockCriar(...a), logSent: (...a: any[]) => mockRegistrar(...a),
} }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BirthdayCouponModal } from "@/components/BirthdayCouponModal";
import { LUGAR_DO_CODIGO, porCodigoNaMensagem, porOfertaNaMensagem, temLugarDoCodigo } from "@/utils/cupomNaMensagem";

const MODELO = "Oi, {{nome}}! 🎉\nA {{empresa}} preparou {{descricao_desconto}} usando o cupom *{{cupom}}*, válido até {{validade}}.";
const ANA: any = { id: "c1", name: "Ana Teste", phone: "5511999990000", days_until: 0, is_today: true };
const CODIGO = "ANIV-ANA-26";
const DICA = "O código entra aqui quando você criar.";

let t: renderer.ReactTestRenderer;
let abriu: jest.Mock;
async function montar(pessoa = ANA, template = MODELO) {
  mockConfig.mockResolvedValue({ defaults: { discount_type: "percent", discount_value: 10, validity_days: 7, min_order_value: 0 }, template });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><BirthdayCouponModal visible onClose={() => {}} customer={pessoa} /></QueryClientProvider>); });
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
const campo = () => t.root.findAll((n: any) => n.props?.placeholder === "Texto da mensagem..." && typeof n.props.onChangeText === "function")[0].props;
const tela = () => JSON.stringify(t.toJSON());
const comum = (s: string) => s.replace(/\u00A0/g, " ");
async function criarEEnviar() {
  const botao = t.root.findAll((n: any) => typeof n.props?.onPress === "function" && n.findAll((x: any) => x.props?.children === "Criar e enviar").length > 0).pop()!;
  await act(async () => { await botao.props.onPress(); });
}
const mensagemEnviada = () => new URL(abriu.mock.calls[0][0]).searchParams.get("text")!;

beforeEach(() => {
  jest.clearAllMocks();
  mockCriar.mockResolvedValue({ coupon: { id: "k1", code: CODIGO, discount_type: "percent", discount_value: 10, expires_at: null } });
  abriu = jest.fn(() => ({}));
  window.open = abriu as any;
});
afterEach(() => { act(() => t?.unmount()); });

test("antes de criar: texto de gente, a linha embaixo e nenhum marcador", async () => {
  await montar();
  expect(comum(campo().value)).toContain("usando o cupom *o código do cupom*, válido");
  expect(tela()).toContain(DICA);
  expect(tela()).not.toMatch(/\{\{|gerado/);
});

test("cabeçalho sem emoji; o da mensagem fica", async () => {
  await montar();
  const linha = t.root.findAll((n: any) => typeof n.props?.children === "string" && n.props.children.includes("Faz aniversário hoje"))[0];
  expect(linha.props.children).toBe("Faz aniversário hoje");
  expect(campo().value).toContain("🎉");
});

test("telefone com a máscara do app; o envio segue com os dígitos", async () => {
  await montar();
  expect(tela()).toContain("Vai abrir WhatsApp para (11) 99999-0000");
  await criarEEnviar();
  expect(abriu.mock.calls[0][0]).toContain("https://wa.me/5511999990000?text=");
});

test("criado o cupom, a cliente recebe o código de verdade, e é isso que fica registrado", async () => {
  await montar();
  await criarEEnviar();
  expect(mensagemEnviada()).toContain("usando o cupom *" + CODIGO + "*, válido");
  expect(comum(mensagemEnviada())).not.toContain("o código do cupom");
  expect(mockRegistrar.mock.calls[0][1]).toMatchObject({ coupon_id: "k1", message: mensagemEnviada() });
});

test("texto editado pela lojista: o código entra no mesmo lugar", async () => {
  await montar();
  const texto = campo().value;
  await act(async () => { campo().onChangeText("Parabéns! " + texto + " Beijos."); });
  await criarEEnviar();
  expect(mensagemEnviada()).toMatch(/^Parabéns! .*\*ANIV-ANA-26\*.* Beijos\.$/s);
});

test("apagou o lugar do código: a linha some e nada é inventado na mensagem", async () => {
  await montar();
  await act(async () => { campo().onChangeText("Feliz aniversário!"); });
  expect(tela()).not.toContain(DICA);
  await criarEEnviar();
  expect(mensagemEnviada()).toBe("Feliz aniversário!");
});

test("modelo da loja que já diz \"o código do cupom\": só o lugar do código muda", async () => {
  await montar(ANA, "Use o código do cupom {{cupom}} na loja.");
  await criarEEnviar();
  expect(mensagemEnviada()).toBe("Use o código do cupom " + CODIGO + " na loja.");
});

const doCampo = (dica: string) => t.root.findAll((n: any) => n.props?.placeholder === dica && typeof n.props.onChangeText === "function")[0].props;

test("mudou o desconto e a validade: a mensagem diz o que o cupom vale", async () => {
  await montar();
  const antes = campo().value.match(/até (\d\d\/\d\d)/)![1];
  await act(async () => { doCampo("10").onChangeText(""); });
  expect(campo().value).toContain("10% de desconto");
  await act(async () => { doCampo("10").onChangeText("15"); });
  await act(async () => { doCampo("7").onChangeText("20"); });
  expect(campo().value).toContain("15% de desconto");
  expect(campo().value).not.toContain("10%");
  expect(campo().value).not.toContain("até " + antes);
  await criarEEnviar();
  expect(mockCriar.mock.calls[0][1]).toMatchObject({ discount_value: 15, validity_days: 20 });
  expect(mensagemEnviada()).toContain("15% de desconto usando o cupom *" + CODIGO + "*");
});

test("WhatsApp em outra aba: a da Aura fica onde está", async () => {
  const aba: any = { opener: window };
  await montar();
  abriu.mockReturnValue(aba);
  await criarEEnviar();
  expect(abriu.mock.calls[0]).toHaveLength(2); // com "noopener" o navegador devolve null mesmo abrindo
  expect(aba.opener).toBeNull();
});

test("porOfertaNaMensagem: o que a lojista reescreveu fica", () => {
  const antes = { desconto: "10% de desconto", validade: "04/01" }, agora = { desconto: "R$ 20,00 de desconto", validade: "11/01" };
  expect(porOfertaNaMensagem("10% de desconto até 04/01", antes, agora)).toBe("R$ 20,00 de desconto até 11/01");
  expect(porOfertaNaMensagem("um mimo até 04/01", antes, agora)).toBe("um mimo até 11/01");
});

test("porCodigoNaMensagem: frase reescrita à mão e código com cifrão", () => {
  expect(porCodigoNaMensagem("Cupom: o código do cupom", "A$&B")).toBe("Cupom: A$&B");
  expect(porCodigoNaMensagem(LUGAR_DO_CODIGO + " e " + LUGAR_DO_CODIGO, "X1")).toBe("X1 e X1");
  expect(temLugarDoCodigo("sem nada")).toBe(false);
});
