// ============================================================
// Perfumaria, fase 4: do que o cliente gosta.
//   1. Caixa (GostoDoClienteBox): "já levou 3 amadeirados" (mockup tela 5),
//      famílias de que gosta (tocar filtra a grade), o que não gosta e o
//      tamanho; "Editar" abre o editor e o Salvar grava; sem nada anotado,
//      o convite para anotar
//   2. Editar cliente (AddCustomerForm): com a perfumaria, o bloco "Perfume
//      que gosta" aparece na edição e grava só se mexido; sem a perfumaria
//      ou no cadastro novo, nada aparece e nada é lido
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
// O Modal do RN Web usa portal: no renderer de teste, aberto = os filhos na árvore.
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  return { ...rn, Modal: ({ visible, children }: any) => (visible ? children : null) };
});
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));

const mockRespostas: Record<string, any> = {};
const mockErro = { valor: false };
const mockRecarregar = jest.fn();
const mockLeituras: Array<{ chave: string; enabled: boolean }> = [];
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    const chave = (o.queryKey || []).join("|");
    const enabled = o.enabled !== false;
    mockLeituras.push({ chave, enabled });
    if (!enabled) return { data: undefined, isLoading: false, isError: false, refetch: mockRecarregar };
    // Sem resposta = leitura pausada (sem internet): isLoading false e sem data.
    const erro = mockErro.valor;
    return { data: erro ? undefined : mockRespostas[o.queryKey[0]], isLoading: false, isError: erro, refetch: mockRecarregar };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }),
}));
const mockGravarCliente = jest.fn();
jest.mock("@/services/olfativoApi", () => ({
  olfativoApi: { cliente: jest.fn(), gravarCliente: (...a: any[]) => mockGravarCliente(...a) },
}));
jest.mock("@/hooks/useDocumentosDoCliente", () => ({ useDocumentosDoCliente: () => ({ estado: "inteiros", cpf: "", rg: "" }) }));
jest.mock("@/components/endereco/SecaoEndereco", () => ({ SecaoEndereco: () => null }));

import { GostoDoClienteBox, primeiroNome } from "@/components/screens/pdv/GostoDoClienteBox";
import { AddCustomerForm } from "@/components/screens/clientes/AddCustomerForm";
import { DICA_SEM_SAUDE, PreferenciasOlfativasEditor } from "@/components/olfativo/PreferenciasOlfativas";

function textoDe(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
}
function botao(raiz: any, rotulo: string): any {
  return raiz.findAll((n: any) => n.type === Pressable && textoDe(n).indexOf(rotulo) >= 0)[0];
}
async function montar(el: React.ReactElement) {
  let tree: any;
  await act(async () => { tree = renderer.create(el); });
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return tree;
}

const PREF = {
  gosta_familias: ["amadeirado", "oriental"], evita_familias: ["gourmand"],
  gosta_notas: ["Cedro", "Âmbar"], evita_notas: ["Baunilha"], tamanho_ml: 100, observacao: "Compra para presente",
};

beforeEach(() => {
  for (const k of Object.keys(mockRespostas)) delete mockRespostas[k];
  mockLeituras.length = 0;
  mockErro.valor = false;
  mockRecarregar.mockReset();
  mockGravarCliente.mockReset().mockResolvedValue({ preferencias: PREF });
});

describe("Caixa: do que o cliente gosta", () => {
  test("primeiro nome", () => {
    expect(primeiroNome("Marcos Vinícius Souza")).toBe("Marcos");
    expect(primeiroNome("")).toBe("este cliente");
  });

  test("já levou, famílias, notas, o que não gosta e o tamanho", async () => {
    mockRespostas["olfativo-cliente"] = { preferencias: PREF, levou: [{ familia: "amadeirado", quantidade: 3 }] };
    const filtrar = jest.fn();
    const tree = await montar(<GostoDoClienteBox companyId="co-1" customerId="cli-1" customerName="Marcos Souza" onFiltrarFamilia={filtrar} />);
    const txt = textoDe(tree.root);
    expect(txt).toContain("Do que Marcos gosta");
    expect(textoDe(porId(tree, "gosto-levou")[0])).toBe("já levou 3 amadeirados");
    expect(txt).toContain("Amadeirado");
    expect(txt).toContain("Oriental");
    expect(txt).toContain("Notas: Cedro, Âmbar");
    expect(txt).toContain("Não gosta: Gourmand, Baunilha");
    expect(txt).toContain("Prefere 100 ml");
    expect(txt).toContain("Compra para presente");
    act(() => { porId(tree, "gosto-familia-oriental")[0].props.onPress(); });
    expect(filtrar).toHaveBeenCalledWith("oriental");
    tree.unmount();
  });

  test("sem nada anotado: o convite e o botão Anotar", async () => {
    mockRespostas["olfativo-cliente"] = { preferencias: null, levou: [] };
    const tree = await montar(<GostoDoClienteBox companyId="co-1" customerId="cli-1" customerName="Ana" />);
    const txt = textoDe(tree.root);
    expect(txt).toContain("Ainda não anotamos do que Ana gosta. Pergunte e anote: na próxima visita aparece aqui.");
    expect(textoDe(porId(tree, "gosto-editar")[0])).toBe("Anotar");
    expect(porId(tree, "gosto-levou")).toHaveLength(0);
    tree.unmount();
  });

  test("Editar abre o editor e o Salvar grava o que foi marcado", async () => {
    mockRespostas["olfativo-cliente"] = { preferencias: null, levou: [] };
    const tree = await montar(<GostoDoClienteBox companyId="co-1" customerId="cli-1" customerName="Ana" />);
    act(() => { porId(tree, "gosto-editar")[0].props.onPress(); });
    const editor = tree.root.findByType(PreferenciasOlfativasEditor);
    act(() => { editor.props.onChange({ ...editor.props.value, gosta_familias: ["floral"], tamanho_ml: 50 }); });
    await act(async () => { await porId(tree, "gosto-salvar")[0].props.onPress(); });
    expect(mockGravarCliente).toHaveBeenCalledTimes(1);
    const [empresa, cliente, corpo] = mockGravarCliente.mock.calls[0];
    expect(empresa).toBe("co-1");
    expect(cliente).toBe("cli-1");
    expect(corpo).toEqual({ gosta_familias: ["floral"], evita_familias: [], gosta_notas: [], evita_notas: [], tamanho_ml: 50, observacao: null });
    expect(porId(tree, "gosto-modal")).toHaveLength(0);
    tree.unmount();
  });

  test("no editor, gostar tira do não gosta (e o contrário)", async () => {
    let valor: any = { gosta_familias: [], evita_familias: ["floral"], gosta_notas: [], evita_notas: [], tamanho_ml: null, observacao: null };
    const tree = await montar(<PreferenciasOlfativasEditor value={valor} onChange={(v) => { valor = v; }} testID="ed" />);
    const gosta = porId(tree, "ed-gosta")[0];
    act(() => { botao(gosta, "Floral").props.onPress(); });
    expect(valor.gosta_familias).toEqual(["floral"]);
    expect(valor.evita_familias).toEqual([]);
    tree.unmount();
  });
});

describe("Editar cliente: Perfume que gosta", () => {
  const CLIENTE: any = { id: "cli-1", name: "Marcos Souza", phone: "", email: "", instagram: "", birthday: "", notes: "", company_id: "co-2" };

  test("perfumaria, edição: o bloco abre com o que está gravado e grava só se mexido", async () => {
    mockRespostas["olfativo-cliente"] = { preferencias: PREF, levou: [] };
    const onSave = jest.fn();
    const tree = await montar(<AddCustomerForm initialData={CLIENTE} onSave={onSave} onCancel={jest.fn()} olfativo={{ companyId: "co-2" }} />);
    expect(porId(tree, "cliente-perfume")).toHaveLength(1);
    expect(textoDe(porId(tree, "cliente-perfume")[0])).toContain("Perfume que gosta");
    const editor = tree.root.findByType(PreferenciasOlfativasEditor);
    expect(editor.props.value.gosta_familias).toEqual(["amadeirado", "oriental"]);
    // salvar sem mexer: nada de PUT
    act(() => { botao(tree.root, "Salvar alterações").props.onPress(); });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(mockGravarCliente).not.toHaveBeenCalled();
    // mexer e salvar: o PUT na loja do cadastro
    act(() => { editor.props.onChange({ ...editor.props.value, tamanho_ml: 50 }); });
    await act(async () => { botao(tree.root, "Salvar alterações").props.onPress(); await Promise.resolve(); });
    expect(mockGravarCliente).toHaveBeenCalledTimes(1);
    expect(mockGravarCliente.mock.calls[0][0]).toBe("co-2");
    expect(mockGravarCliente.mock.calls[0][1]).toBe("cli-1");
    expect(mockGravarCliente.mock.calls[0][2].tamanho_ml).toBe(50);
    tree.unmount();
  });

  test("sem perfumaria: sem bloco e sem leitura", async () => {
    const tree = await montar(<AddCustomerForm initialData={CLIENTE} onSave={jest.fn()} onCancel={jest.fn()} />);
    expect(porId(tree, "cliente-perfume")).toHaveLength(0);
    expect(mockLeituras.filter((l) => l.chave.startsWith("olfativo") && l.enabled)).toHaveLength(0);
    tree.unmount();
  });

  test("cadastro novo: sem bloco (o cliente ainda não existe)", async () => {
    const tree = await montar(<AddCustomerForm onSave={jest.fn()} onCancel={jest.fn()} olfativo={{ companyId: "co-1" }} />);
    expect(porId(tree, "cliente-perfume")).toHaveLength(0);
    // qa-pf-04: o exemplo de Observações não pede dado de saúde.
    const exemplos = tree.root.findAll((n: any) => !!n.props?.onChangeText).map((n: any) => String(n.props.placeholder));
    expect(exemplos).toContain("Ex.: prefere falar pelo WhatsApp");
    expect(exemplos.join(" ")).not.toContain("alergias");
    expect(mockLeituras.filter((l) => l.chave.startsWith("olfativo") && l.enabled)).toHaveLength(0);
    tree.unmount();
  });
});

// Revisão do #1584: leitura pausada (sem internet) não conta como carregada,
// e a observação avisa para não anotar dado de saúde.
describe("sem os dados ainda", () => {
  test("Caixa: leitura pausada não diz 'Ainda não anotamos' nem deixa editar", async () => {
    const tree = await montar(<GostoDoClienteBox companyId="co-1" customerId="cli-1" customerName="Ana" />);
    expect(textoDe(tree.root)).not.toContain("Ainda não anotamos");
    expect(porId(tree, "gosto-editar")[0].props.disabled).toBe(true);
    tree.unmount();
  });

  test("Editar cliente: leitura pausada mostra Carregando e não o editor", async () => {
    const tree = await montar(<AddCustomerForm initialData={{ id: "cli-1", name: "Ana" } as any} onSave={jest.fn()} onCancel={jest.fn()} olfativo={{ companyId: "co-1" }} />);
    expect(textoDe(porId(tree, "cliente-perfume")[0])).toContain("Carregando…");
    expect(tree.root.findAllByType(PreferenciasOlfativasEditor)).toHaveLength(0);
    tree.unmount();
  });

  test("Editar cliente: erro mostra o aviso e Tentar de novo relê", async () => {
    mockErro.valor = true;
    const tree = await montar(<AddCustomerForm initialData={{ id: "cli-1", name: "Ana" } as any} onSave={jest.fn()} onCancel={jest.fn()} olfativo={{ companyId: "co-1" }} />);
    expect(textoDe(porId(tree, "cliente-perfume")[0])).toContain("Não deu para abrir o perfume que gosta agora.");
    expect(tree.root.findAllByType(PreferenciasOlfativasEditor)).toHaveLength(0);
    act(() => { porId(tree, "cliente-perfume-tentar")[0].props.onPress(); });
    expect(mockRecarregar).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  test("observação: dica para não anotar dado de saúde", async () => {
    const tree = await montar(<PreferenciasOlfativasEditor value={{ gosta_familias: [], evita_familias: [], gosta_notas: [], evita_notas: [], tamanho_ml: null, observacao: null }} onChange={jest.fn()} testID="ed" />);
    expect(textoDe(porId(tree, "ed-dica-saude")[0])).toBe(DICA_SEM_SAUDE);
    expect(DICA_SEM_SAUDE).toBe("Não anote dados de saúde, como alergias ou remédios.");
    tree.unmount();
  });
});
