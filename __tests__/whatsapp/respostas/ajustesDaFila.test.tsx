// ============================================================
// Ajustes do QA da fila (E2b), pedidos junto da E4:
//   1. sem número conectado o bloco não diz "ou a Aura marca sozinha";
//   2. o selo da aba Fila conta só as PRONTAS (com 0, sem selo);
//   3. a prévia do editor usa o nome da própria loja e o vencimento do jeito do servidor;
//   4. presente em %: campos já preenchidos com 10 e 7; em R$: valor vazio, com a mensagem de campo.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { FilaDoDia } from "@/components/screens/hub/fila/FilaDoDia";
import { EditorTextos, exemplosDaPrevia } from "@/components/screens/hub/fila/EditorTextos";
import { CabecalhoWa } from "@/components/whatsapp/CabecalhoWa";
import { contagens } from "@/components/screens/hub/fila/envio";
import { lerFila, zerarFila } from "@/stores/waFila";

const item = (o: any = {}) => ({
  id: "it-" + Math.random(), tipo: "parcela", estado: "pronta", nome: "Marta Lins", iniciais: "ML", customer_id: "c1", telefone: "5511988887777",
  detalhe: "Parcela 2 de 4 · R$ 120,00", selo: "vence hoje", texto: "Oi, Marta.", texto_pronto: true,
  tocada_em: null, enviada_em: null, enviada_por: null, resposta: null, resolvida_em: null, ...o,
});
const fila = (itens: any[], o: any = {}) => ({
  dia: "2026-11-30", montada: true, proxima_em: "2026-12-01T08:00:00-03:00", conectado: true, itens,
  totais: { tudo: itens.length, parcela: 0, aniversario: 0, faz_tempo: 0, avulso: 0, prontas: 0, feitas: 0 },
  excedente: { parcela: 0, aniversario: 0, faz_tempo: 0 }, config: { aniversario_quando: "dia", presente: null, tem_pix: true }, ...o,
});
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const entrada = (id: string): any => ids(id).find((a: any) => typeof a.props.onChangeText === "function");
const tudo = () => JSON.stringify(screen.toJSON());

beforeEach(() => { mockRequest.mockReset(); zerarFila(); });

describe("1. bloco da fila sem número conectado", () => {
  const montar = async (conectado: boolean) => {
    const f = fila([item({ estado: "tocada" })], { conectado });
    mockRequest.mockImplementation((p: string) => Promise.resolve(p.endsWith("/whatsapp/fila") ? f : {}));
    await act(async () => { await lerFila("loja-1", true); });
    render(<FilaDoDia companyId="loja-1" largo onConectar={jest.fn()} />);
  };
  it("conectado=false: 'Falta confirmar 1 envio. Toque em \"Já enviei\" na linha.'", async () => {
    await montar(false);
    const sub = ids("fila-resumo-sub")[0].props.children;
    expect(sub).toBe("Falta confirmar 1 envio. Toque em \"Já enviei\" na linha.");
    expect(tudo()).not.toContain("a Aura marca sozinha");
  });
  it("conectado=true: segue dizendo que a Aura marca sozinha", async () => {
    await montar(true);
    expect(ids("fila-resumo-sub")[0].props.children).toBe("Falta confirmar 1 envio. Toque em \"Já enviei\" na linha, ou a Aura marca sozinha.");
  });
});

describe("2. selo da aba Fila", () => {
  const abas = (n: number) => [
    { key: "conversas", label: "Conversas", testID: "wa-varejo-aba-conversas" },
    { key: "fila", label: "Fila do dia", testID: "wa-varejo-aba-fila", contagem: n },
    { key: "config", label: "Configurações", testID: "wa-varejo-aba-config" },
  ];
  it("conta só as prontas: tocadas e enviadas não entram", () => {
    const itens = [item(), item(), item({ estado: "tocada" }), item({ estado: "enviada" }), item({ estado: "respondeu" })] as any[];
    expect(contagens(itens).prontas).toBe(2);
    expect(contagens(itens).tudo).toBe(5);
  });
  it("com 0 prontas, sem selo; com 3, o número", () => {
    const a = render(<CabecalhoWa largo lojaNome="Atelier Flor" tabs={abas(contagens([item({ estado: "enviada" })] as any[]).prontas)} ativa="conversas" titulo="x" onSelect={() => {}} onVoltar={() => {}} />);
    expect(tem("wa-varejo-aba-fila-contagem")).toBe(false);
    a.unmount();
    render(<CabecalhoWa largo lojaNome="Atelier Flor" tabs={abas(3)} ativa="conversas" titulo="x" onSelect={() => {}} onVoltar={() => {}} />);
    expect(ids("wa-varejo-aba-fila-contagem")[0].props.accessibilityLabel).toBe("3");
  });
});

const PADRAO_HOJE = "Oi, {Nome}. A parcela {Parcela} na {Nome da loja} vence hoje, {Vencimento}: {Valor}.";
const PADRAO_ATRASO = "Oi, {Nome}. A parcela {Parcela} na {Nome da loja} venceu {Vencimento}: {Valor}.";
const CAMPOS = ["Nome", "Nome da loja", "Parcela", "Vencimento", "Valor"];
const dados = (o: any = {}) => ({
  textos: [
    { chave: "parcela_hoje", titulo: "Parcela que vence hoje", texto: PADRAO_HOJE, padrao: PADRAO_HOJE, campos: CAMPOS },
    { chave: "parcela_atraso", titulo: "Parcela em atraso", texto: PADRAO_ATRASO, padrao: PADRAO_ATRASO, campos: CAMPOS },
    { chave: "aniversario_sem", titulo: "Aniversário, sem presente", texto: "Feliz aniversário, {Nome}.", padrao: "Feliz aniversário, {Nome}.", campos: ["Nome"] },
  ],
  aniversario_quando: "dia", presente: null, tem_pix: false, ...o,
});
async function abrir(d: any = dados()) {
  mockRequest.mockImplementation((path: string) => Promise.resolve(path.endsWith("/whatsapp/fila/textos") ? d : {}));
  render(<EditorTextos companyId="loja-1" lojaNome="Atelier Flor" onFechar={jest.fn()} />);
  await waitFor(() => expect(tem("fila-editor-campo")).toBe(true));
}
const previa = () => JSON.stringify(screen.toJSON());

describe("3. prévia do editor", () => {
  it("usa o nome da própria loja, não 'Lume Moda'", async () => {
    await abrir();
    expect(previa()).toContain("Atelier Flor");
    expect(previa()).not.toContain("Lume Moda");
  });
  it("vence hoje: o exemplo de {Vencimento} é só a data de hoje", async () => {
    await abrir();
    const d = new Date();
    const hoje = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    expect(previa()).toContain(`vence hoje, `);
    expect(previa()).toContain(hoje);
    expect(previa()).not.toContain("no sábado");
  });
  it("atraso: 'ontem'", async () => {
    await abrir();
    tocar("fila-editor-texto-parcela_atraso");
    await waitFor(() => expect(previa()).toContain("venceu "));
    expect(previa()).toContain("ontem");
    expect(previa()).not.toContain("no sábado");
  });
  it("exemplosDaPrevia: texto de hoje, de atraso e dos outros", () => {
    const agora = new Date(2026, 10, 29);
    expect(exemplosDaPrevia("parcela_hoje", "Atelier Flor", agora)).toEqual({ "Nome da loja": "Atelier Flor", Vencimento: "29/11" });
    expect(exemplosDaPrevia("parcela_hoje_pix", "Atelier Flor", agora).Vencimento).toBe("29/11");
    expect(exemplosDaPrevia("parcela_atraso", "Atelier Flor", agora).Vencimento).toBe("ontem");
    expect(exemplosDaPrevia("aniversario_sem", "", agora)).toEqual({ "Nome da loja": "sua loja" });
  });
});

describe("4. presente", () => {
  it("Desconto em %: os campos já vêm com 10 e 7 (valores, editáveis)", async () => {
    await abrir();
    tocar("fila-editor-presente-percent");
    await waitFor(() => expect(tem("fila-editor-presente-valor")).toBe(true));
    expect(entrada("fila-editor-presente-valor").props.value).toBe("10");
    expect(entrada("fila-editor-presente-dias").props.value).toBe("7");
    fireEvent.changeText(entrada("fila-editor-presente-valor"), "15");
    expect(entrada("fila-editor-presente-valor").props.value).toBe("15");
  });
  it("Valor em R$: valor vazio, validade 7; salvar vazio mostra a mensagem do campo que o servidor devolve", async () => {
    await abrir();
    tocar("fila-editor-presente-fixed");
    await waitFor(() => expect(tem("fila-editor-presente-valor")).toBe(true));
    expect(entrada("fila-editor-presente-valor").props.value).toBe("");
    expect(entrada("fila-editor-presente-dias").props.value).toBe("7");
    mockRequest.mockImplementation((path: string, o: any) => (o?.method === "PUT"
      ? Promise.reject({ status: 422, data: { code: "PRESENTE_INVALIDO", campo: "presente", error: "Informe o valor do presente." } })
      : Promise.resolve(dados())));
    tocar("fila-editor-salvar");
    await waitFor(() => expect(tem("fila-editor-erro-presente")).toBe(true));
    expect(ids("fila-editor-erro-presente")[0].props.children).toBe("Informe o valor do presente.");
  });
  it("presente já gravado volta com o que está gravado ao reescolher o mesmo tipo", async () => {
    await abrir(dados({ presente: { tipo: "percent", valor: 15, validade_dias: 10 } }));
    expect(entrada("fila-editor-presente-valor").props.value).toBe("15");
    tocar("fila-editor-presente-fixed");
    expect(entrada("fila-editor-presente-valor").props.value).toBe("");
    tocar("fila-editor-presente-percent");
    expect(entrada("fila-editor-presente-valor").props.value).toBe("15");
    expect(entrada("fila-editor-presente-dias").props.value).toBe("10");
  });
});
