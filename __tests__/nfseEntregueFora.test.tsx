// ============================================================
// "Serviço entregue fora da loja" (F2-1 entrega B, 22/12/2026) e os códigos
// da reforma só para a equipe.
//
// Mockup reforma-2027/f2-1-entrega-b-mockup (Nina), estados:
//   1. desligada (padrão): o toque é o de antes (sem entregue_fora);
//   2. ligada, cliente com endereço: "Vamos usar o endereço de ..." +
//      "Trocar o endereço" + "Emitir NFS-e" (entregue_fora: true);
//   3. ligada, sem endereço: CEP, número, complemento; "Completar e
//      emitir" travado com o motivo em palavras; o endereço vai só na nota;
//   4. celular: só a primeira frase, botão na linha toda.
// Completar o cliente: pendência só de endereço não pede CPF/CNPJ.
// Equipe: CST, cClassTrib e cIndOp em leitura; a lojista não vê.
// ============================================================
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
let mockStaff = false;
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "loja-1", name: "Loja Centro" }, token: "t", isDemo: false, companyCount: 1, isStaff: mockStaff }),
}));
const mockSituacao = jest.fn();
const mockEmitir = jest.fn();
const mockCompletar = jest.fn();
jest.mock("@/services/nfseAutomaticaApi", () => ({
  nfseAutomaticaApi: {
    situacao: (...a: any[]) => mockSituacao(...a),
    emitir: (...a: any[]) => mockEmitir(...a),
    tentarDeNovo: jest.fn(),
    completar: (...a: any[]) => mockCompletar(...a),
    config: jest.fn(),
    pdfPath: () => "/x.pdf",
  },
}));
const mockBuscarCep = jest.fn();
jest.mock("@/components/endereco/endereco", () => {
  const actual = jest.requireActual("@/components/endereco/endereco");
  return { ...actual, buscarCep: (...a: any[]) => mockBuscarCep(...a) };
});

import React from "react";
import { StyleSheet } from "react-native";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NfseDaOrigem } from "@/components/nfse/NfseDaOrigem";
import { CompletarTomador } from "@/components/nfse/CompletarTomador";
import { CodigosDaReforma } from "@/components/nfse/CodigosDaReforma";
import { useCodigosDaEquipe } from "@/components/screens/estoque/item-form/SecaoNfse";
import {
  ENDERECO_DIGITADO_VAZIO, enderecoParaNota, enderecoPronto, fraseDoEnderecoDoCliente, linhaDoCepAchado, motivoDoEnderecoTravado,
} from "@/utils/nfseEntregueFora";
import { faltaTomador, faltaSoOEndereco } from "@/utils/nfseAutomatica";

const CLIENTE_COM_END = {
  nome: "Maria Souza", tem_documento: true, endereco_completo: true,
  endereco: { logradouro: "Rua das Flores", numero: "120", complemento: null, bairro: "Centro", cidade: "Campinas", uf: "SP", cep: "13015000" },
};
const CLIENTE_SEM_END = { nome: "Maria Souza", tem_documento: true, endereco_completo: false, endereco: null };
const CEP_ACHADO = { cep: "13015000", rua: "Rua das Flores", bairro: "Centro", cidade: "Campinas", uf: "SP", ibge: "3509502" };

function sit(estado: string, acao: string, notas: any[] = [], extra: any = {}) {
  return { origem: { tipo: "venda", id: "v1" }, estado, acao, tem_nota: estado === "emitida", notas, ...extra };
}
const nenhuma = (cliente: any, leiaute_102 = true) => sit("nenhuma", "emitir", [], { emite: true, tem_servico: true, pode_emitir: true, cliente, leiaute_102 });
const emitida = () => sit("emitida", "imprimir_2a_via", [{ id: "r1", estado: "emitida", nfse_id: "n1", nfse_number: "9", motivo: null, motivo_codigo: null }]);

let tree: renderer.ReactTestRenderer;
const qc = new QueryClient();
async function render(el: React.ReactElement) {
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await act(async () => { await Promise.resolve(); });
}
// o componente que recebe testID (ex.: CaixinhaEntregueFora) também casa: fica o primeiro que é de React Native
const tem = (id: string) => tree.root.findAll((n) => n.props.testID === id).length > 0;
const achar = (id: string) => {
  const cands = tree.root.findAll((n) => n.props.testID === id);
  return cands.find((n) => typeof n.props.onPress === "function" || typeof n.props.onChangeText === "function" || typeof n.props.onLayout === "function")
    || cands.find((n) => typeof n.type === "string") || cands[0];
};
const texto = (id: string) => {
  const n = achar(id);
  const junta = (c: any): string => (typeof c === "string" ? c : Array.isArray(c) ? c.map(junta).join("") : c && c.props ? junta(c.props.children) : "");
  return junta(n.props.children);
};
const textoDaTela = () => JSON.stringify(tree.toJSON());
async function tocar(id: string) { await act(async () => { await achar(id).props.onPress(); }); }
async function digitar(id: string, v: string) { await act(async () => { await achar(id).props.onChangeText(v); }); await act(async () => { await Promise.resolve(); }); }
async function largura(id: string, w: number) { await act(async () => { achar(id).props.onLayout({ nativeEvent: { layout: { width: w, height: 300, x: 0, y: 0 } } }); }); }
const travado = (id: string) => !!achar(id).props.disabled;
const alturaMin = (id: string) => StyleSheet.flatten(achar(id).props.style).minHeight;

beforeEach(() => {
  [mockSituacao, mockEmitir, mockCompletar, mockBuscarCep].forEach((m) => m.mockReset());
  mockStaff = false;
});
afterEach(() => { act(() => { tree && tree.unmount(); }); });

describe("regras puras", () => {
  test("motivo do botão travado, na ordem: CEP, CEP não achado, número", () => {
    expect(motivoDoEnderecoTravado(ENDERECO_DIGITADO_VAZIO)).toBe("Falta o CEP.");
    expect(motivoDoEnderecoTravado({ ...ENDERECO_DIGITADO_VAZIO, cep: "13015-000", fase: "nao_achou" })).toBe("O CEP não foi encontrado. Confira os números.");
    expect(motivoDoEnderecoTravado({ ...ENDERECO_DIGITADO_VAZIO, cep: "13015-000", fase: "achou" })).toBe("Falta o número.");
    expect(motivoDoEnderecoTravado({ ...ENDERECO_DIGITADO_VAZIO, cep: "13015-000", numero: "45", fase: "achou" })).toBeNull();
  });

  test("pronto só com o CEP achado (ou a busca falhou e o servidor tenta) e o número", () => {
    const e = { ...ENDERECO_DIGITADO_VAZIO, cep: "13015-000", numero: "45" };
    expect(enderecoPronto({ ...e, fase: "buscando" })).toBe(false);
    expect(enderecoPronto({ ...e, fase: "achou" })).toBe(true);
    expect(enderecoPronto({ ...e, fase: "falhou" })).toBe(true);
  });

  test("frase do cliente com endereço, palavra por palavra do mockup", () => {
    expect(fraseDoEnderecoDoCliente(CLIENTE_COM_END as any)).toBe("Vamos usar o endereço de Maria Souza: Rua das Flores, 120, Centro, Campinas.");
  });

  test("linha do CEP achado e corpo do endereço para a nota", () => {
    const e = { cep: "13015-000", numero: "45", complemento: "Apto 3", fase: "achou" as const, achado: { rua: "Rua das Flores", bairro: "Centro", cidade: "Campinas", uf: "SP", ibge: "3509502" } };
    expect(linhaDoCepAchado(e)).toBe("Rua das Flores, Centro, Campinas - SP");
    expect(enderecoParaNota(e)).toEqual({
      cep: "13015000", numero: "45", complemento: "Apto 3", logradouro: "Rua das Flores", bairro: "Centro", cidade: "Campinas", uf: "SP", cMun: "3509502",
    });
  });

  test("pendência de endereço abre o Completar o cliente", () => {
    const s = sit("pendente_dados", "completar_dados", [{ estado: "pendente_dados", motivo_codigo: "SEM_ENDERECO" }]) as any;
    expect(faltaTomador(s)).toBe(true);
    expect(faltaSoOEndereco(s)).toBe(true);
    expect(faltaSoOEndereco(sit("pendente_dados", "completar_dados", [{ estado: "pendente_dados", motivo_codigo: "SEM_DOCUMENTO_E_ENDERECO" }]) as any)).toBe(false);
  });
});

describe("NfseDaOrigem: a caixinha no \"ainda não tem NFS-e\"", () => {
  test("1. desligada por padrão: o toque é o de antes (sem entregue_fora)", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_COM_END));
    mockEmitir.mockResolvedValue(emitida());
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    expect(texto("o-sem-nota")).toBe("Esta venda ainda não tem NFS-e.");
    expect(tem("o-fora-desligada")).toBe(true);
    expect(textoDaTela()).toContain("Serviço entregue fora da loja");
    expect(textoDaTela()).toContain("Por exemplo, na casa ou na empresa do cliente.");
    expect(achar("o-fora").props.accessibilityRole).toBe("switch");
    expect(alturaMin("o-fora")).toBeGreaterThanOrEqual(44);
    await tocar("o-emitir");
    expect(mockEmitir).toHaveBeenCalledWith("loja-2", "venda", "v1", null);
  });

  test("2. ligada com o endereço do cliente: frase, Trocar o endereço e Emitir com entregue_fora", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_COM_END));
    mockEmitir.mockResolvedValue(emitida());
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await tocar("o-fora");
    expect(tem("o-fora-ligada")).toBe(true);
    expect(tem("o-sem-nota")).toBe(true);
    expect(textoDaTela()).toContain("Vamos usar o endereço de Maria Souza: Rua das Flores, 120, Centro, Campinas.");
    expect(textoDaTela()).toContain("Quer outro? Toque em \\\"Trocar o endereço\\\".");
    expect(tem("o-trocar")).toBe(true);
    expect(texto("o-emitir")).toContain("Emitir NFS-e");
    expect(alturaMin("o-emitir")).toBeGreaterThanOrEqual(44);
    await tocar("o-emitir");
    expect(mockEmitir).toHaveBeenCalledWith("loja-2", "venda", "v1", null, { entregueFora: true });
  });

  test("3. ligada sem endereço: pede CEP, número e complemento; botão travado com o motivo; endereço só na nota", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_SEM_END));
    mockEmitir.mockResolvedValue(emitida());
    mockBuscarCep.mockResolvedValue(CEP_ACHADO);
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await largura("o", 600);
    await tocar("o-fora");
    expect(tem("o-sem-nota")).toBe(false);
    expect(texto("o-fora-end-texto")).toBe("Para a nota sair certinha, precisamos saber onde o serviço foi feito. Preencha o CEP e a Aura completa o resto.");
    expect(texto("o-emitir")).toContain("Completar e emitir");
    expect(travado("o-emitir")).toBe(true);
    expect(texto("o-fora-end-motivo")).toBe("Falta o CEP.");
    expect(tem("o-voltar")).toBe(true);
    expect(achar("o-fora-end-cep").props.keyboardType).toBe("number-pad");
    expect(achar("o-fora-end-numero").props.placeholder).toBe("Ex.: 120");
    expect(achar("o-fora-end-complemento").props.placeholder).toBe("Apto, bloco…");
    expect(alturaMin("o-fora-end-cep")).toBeGreaterThanOrEqual(44);

    await digitar("o-fora-end-cep", "13015000");
    expect(mockBuscarCep).toHaveBeenCalledWith("13015000");
    expect(achar("o-fora-end-cep").props.value).toBe("13015-000");
    expect(texto("o-fora-end-achado")).toBe("Rua das Flores, Centro, Campinas - SP");
    expect(texto("o-fora-end-motivo")).toBe("Falta o número.");
    expect(travado("o-emitir")).toBe(true);

    await digitar("o-fora-end-numero", "45");
    await digitar("o-fora-end-complemento", "Apto 3");
    expect(tem("o-fora-end-motivo")).toBe(false);
    expect(travado("o-emitir")).toBe(false);
    await tocar("o-emitir");
    expect(mockEmitir).toHaveBeenCalledWith("loja-2", "venda", "v1", {
      endereco: { cep: "13015000", numero: "45", complemento: "Apto 3", logradouro: "Rua das Flores", bairro: "Centro", cidade: "Campinas", uf: "SP", cMun: "3509502" },
    }, { entregueFora: true });
    // nada de código fiscal na tela da lojista
    expect(textoDaTela()).not.toMatch(/CST|cClassTrib|cIndOp|E0239/);
  });

  test("CEP que não existe: motivo em palavras", async () => {
    mockSituacao.mockResolvedValue(nenhuma(null));
    mockBuscarCep.mockResolvedValue(null);
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await tocar("o-fora");
    await digitar("o-fora-end-cep", "99999999");
    expect(texto("o-fora-end-motivo")).toBe("O CEP não foi encontrado. Confira os números.");
    expect(travado("o-emitir")).toBe(true);
  });

  test("Trocar o endereço abre o pedido; Voltar volta ao endereço do cliente; desligar volta ao começo", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_COM_END));
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await largura("o", 600);
    await tocar("o-fora");
    await tocar("o-trocar");
    expect(tem("o-fora-end")).toBe(true);
    await tocar("o-voltar");
    expect(tem("o-fora-end")).toBe(false);
    expect(tem("o-fora-cliente")).toBe(true);
    await tocar("o-fora");
    expect(tem("o-fora-cliente")).toBe(false);
    expect(tem("o-fora-desligada")).toBe(true);
  });

  test("4. no celular: só a primeira frase, campos na linha toda, botão na largura toda", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_SEM_END));
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await largura("o", 360);
    await tocar("o-fora");
    expect(texto("o-fora-end-texto")).toBe("Para a nota sair certinha, precisamos saber onde o serviço foi feito.");
    expect(tem("o-voltar")).toBe(false);
    expect(StyleSheet.flatten(achar("o-emitir").props.style).flex).toBe(1);
  });

  test("Emitir com entregue fora que volta pendente de documento abre o Completar com a caixinha ligada", async () => {
    mockSituacao.mockResolvedValue(nenhuma(null));
    mockBuscarCep.mockResolvedValue(CEP_ACHADO);
    mockEmitir.mockResolvedValue(sit("pendente_dados", "completar_dados", [{ id: "r1", estado: "pendente_dados", motivo_codigo: "SEM_DOCUMENTO", motivo: "Falta o CPF ou CNPJ do cliente para essa nota. Complete os dados dele e tente de novo." }], { entregue_fora: true, leiaute_102: true }));
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    await tocar("o-fora");
    await digitar("o-fora-end-cep", "13015000");
    await digitar("o-fora-end-numero", "45");
    await tocar("o-emitir");
    expect(tem("nfse-completar")).toBe(true);
    expect(tem("nfse-completar-doc")).toBe(true);
    expect(tem("nfse-completar-fora-ligada")).toBe(true);
    // o endereço digitado segue para o completar
    expect(achar("nfse-completar-end-numero").props.value).toBe("45");
  });
});

describe("loja no 1.01: a tela de sempre, sem a caixinha", () => {
  test("ainda não tem NFS-e: sem caixinha; Emitir NFS-e manda o pedido de antes", async () => {
    mockSituacao.mockResolvedValue(nenhuma(CLIENTE_COM_END, false));
    mockEmitir.mockResolvedValue(emitida());
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    expect(texto("o-sem-nota")).toBe("Esta venda ainda não tem NFS-e.");
    expect(tem("o-fora")).toBe(false);
    expect(tem("o-fora-desligada")).toBe(false);
    expect(textoDaTela()).not.toContain("Serviço entregue fora da loja");
    expect(texto("o-emitir")).toContain("Emitir NFS-e");
    await tocar("o-emitir");
    expect(mockEmitir).toHaveBeenCalledWith("loja-2", "venda", "v1", null);
  });

  test("backend anterior (sem leiaute_102): também sem caixinha", async () => {
    const s0: any = nenhuma(CLIENTE_COM_END);
    delete s0.leiaute_102;
    mockSituacao.mockResolvedValue(s0);
    await render(<NfseDaOrigem companyId="loja-2" tipo="venda" id="v1" testID="o" />);
    expect(tem("o-fora")).toBe(false);
  });

  test("Completar o cliente no 1.01: só CPF/CNPJ e nome, sem caixinha, sem entregue_fora (mesmo com tentativa anterior marcada)", async () => {
    mockCompletar.mockResolvedValue(emitida());
    await render(<CompletarTomador companyId="loja-2" tipo="venda" id="v1" entregueForaInicial onFeito={() => {}} />);
    expect(tem("nfse-completar-fora")).toBe(false);
    expect(textoDaTela()).not.toContain("Serviço entregue fora da loja");
    await digitar("nfse-completar-doc", "52998224725");
    await digitar("nfse-completar-nome", "Maria Souza");
    await tocar("nfse-completar-enviar");
    expect(mockCompletar).toHaveBeenCalledWith("loja-2", "venda", "v1", { doc: "52998224725", nome: "Maria Souza" });
  });
});

describe("Completar o cliente", () => {
  test("pendência só de endereço: sem CPF/CNPJ, caixinha ligada, manda só o endereço", async () => {
    mockBuscarCep.mockResolvedValue(CEP_ACHADO);
    mockCompletar.mockResolvedValue(emitida());
    const feito = jest.fn();
    await render(<CompletarTomador companyId="loja-2" tipo="os" id="o1" pedeDocumento={false} entregueForaInicial leiaute102 cliente={CLIENTE_SEM_END as any} onFeito={feito} onCancelar={() => {}} />);
    expect(tem("nfse-completar-doc")).toBe(false);
    expect(tem("nfse-completar-fora-ligada")).toBe(true);
    expect(travado("nfse-completar-enviar")).toBe(true);
    expect(alturaMin("nfse-completar-enviar")).toBeGreaterThanOrEqual(44);
    expect(alturaMin("nfse-completar-cancelar")).toBeGreaterThanOrEqual(44);
    await digitar("nfse-completar-end-cep", "13015-000");
    await digitar("nfse-completar-end-numero", "45");
    await tocar("nfse-completar-enviar");
    expect(mockCompletar).toHaveBeenCalledWith("loja-2", "os", "o1", {
      endereco: { cep: "13015000", numero: "45", complemento: null, logradouro: "Rua das Flores", bairro: "Centro", cidade: "Campinas", uf: "SP", cMun: "3509502" },
    }, { entregueFora: true });
    expect(feito).toHaveBeenCalled();
  });

  test("sem a caixinha: o pedido de sempre (CPF/CNPJ e nome, sem entregue_fora)", async () => {
    mockCompletar.mockResolvedValue(emitida());
    await render(<CompletarTomador companyId="loja-2" tipo="venda" id="v1" leiaute102 onFeito={() => {}} />);
    expect(tem("nfse-completar-fora-desligada")).toBe(true);
    await digitar("nfse-completar-doc", "52998224725");
    await digitar("nfse-completar-nome", "Maria Souza");
    await tocar("nfse-completar-enviar");
    expect(mockCompletar).toHaveBeenCalledWith("loja-2", "venda", "v1", { doc: "52998224725", nome: "Maria Souza" });
  });
});

describe("códigos da reforma: só a equipe", () => {
  const COD = {
    CST: "000", cClassTrib: "000001", cIndOp: "050101", cIndOp_entregue_fora: "100301",
    nome_cclasstrib: "Situações tributadas integralmente pelo IBS e CBS.", origem: { CST: "padrao", cClassTrib: "padrao", cIndOp: "balcao" },
  };
  const CAMPOS = { ctribnac: "130501", descricao: "", cnbs: "", aliquotaIss: "", cst: "", cclasstrib: "", cindop: "100501" } as any;
  const { request } = jest.requireMock("@/services/api");
  function Harness() {
    const c = useCodigosDaEquipe(CAMPOS);
    return <CodigosDaReforma codigos={c} testID="c" />;
  }

  test("equipe: busca no servidor e mostra CST, cClassTrib e cIndOp em leitura", async () => {
    mockStaff = true;
    request.mockReset();
    request.mockResolvedValue(COD);
    await render(<Harness />);
    await act(async () => { await Promise.resolve(); });
    expect(request).toHaveBeenCalledWith("/companies/loja-1/nfse/ibscbs/codigos?ctribnac=130501&cindop=100501", { retry: 0 });
    expect(tem("c")).toBe(true);
    const t = textoDaTela();
    expect(t).toContain("000001");
    expect(t).toContain("050101");
    expect(t).toContain("100301");
    expect(tree.root.findAll((n) => n.type === ("TextInput" as any)).length).toBe(0);
  });

  test("lojista: nem busca, nada aparece", async () => {
    mockStaff = false;
    request.mockReset();
    await render(<Harness />);
    expect(request).not.toHaveBeenCalled();
    expect(tree.toJSON()).toBeNull();
  });
});
