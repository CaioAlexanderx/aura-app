// ============================================================
// ap-24 (12/12/2026): Configurações › Impressão e etiquetas › Neste computador.
//
// O bloco só existe no app para PC (window.auraDesktop). Aqui ele roda com
// uma ponte de mentira (window.auraDesktop.impressao) e se confere: a lista
// com situação e uso, escolher a impressora grava só o que mudou e mostra a
// configuração que voltou, a sugestão marcada, o "Imprimir teste" com a
// frase certa (ok e cada erro), cupom (papel, cópias, ajuste), a gaveta
// (liga as duas chaves, testa, pino no Avançado), o aviso do Caixa e que no
// navegador nada disso aparece.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: (...a: any[]) => mockPush(...a) }) }));

import { toast } from "@/components/Toast";
import { BlocoNesteComputador } from "@/components/screens/configuracoes/casca/impressorasDoComputador";
import { AvisoDaImpressoraDoCupom } from "@/components/screens/pdv/AvisoDaImpressoraDoCupom";
import { AJUSTES } from "@/components/screens/configuracoes/casca/ajustes";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import {
  mesclarNaTela, retornoDaGaveta, retornoDoTeste, sugestaoPara, usosDaImpressora, ROTA_DAS_IMPRESSORAS,
} from "@/lib/impressorasDoComputador";
import type { ConfiguracaoDaImpressao, ImpressoraDoComputador } from "@/lib/impressaoDesktop";

const ELGIN: ImpressoraDoComputador = { nome: "ELGIN i9", nomeExibicao: "ELGIN i9", padrao: false, status: "pronta", ehTermica: true, ehEtiqueta: false, ehVirtual: false };
const ARGOX: ImpressoraDoComputador = { nome: "Argox OS-214", nomeExibicao: "Argox OS-214", padrao: false, status: "offline", ehTermica: false, ehEtiqueta: true, ehVirtual: false };
const HP: ImpressoraDoComputador = { nome: "HP LaserJet", nomeExibicao: "HP LaserJet", padrao: true, status: "desconhecida", ehTermica: false, ehEtiqueta: false, ehVirtual: false };
const PDF: ImpressoraDoComputador = { nome: "Microsoft Print to PDF", nomeExibicao: "Microsoft Print to PDF", padrao: false, status: "pronta", ehTermica: false, ehEtiqueta: false, ehVirtual: true };
const LISTA = [ELGIN, ARGOX, HP, PDF];

function configBase(extra: any = {}): ConfiguracaoDaImpressao {
  const c: ConfiguracaoDaImpressao = {
    versao: 1, detectada: true,
    impressoras: { cupom: "ELGIN i9", etiqueta: null, a4: "HP LaserJet" },
    cupom: { papel: 80, copias: 1, ajuste: "conteudo" },
    gaveta: { ligada: false, impressora: null, rede: null, pino: 0, abrirNaVendaEmDinheiro: false },
  };
  return mesclarNaTela(c, extra);
}

/** A ponte do preload, de mentira: grava juntando como o processo principal (só o que veio). */
function ponteFalsa(inicial: ConfiguracaoDaImpressao = configBase()) {
  let atual = inicial;
  const ponte = {
    listar: jest.fn(async () => ({ ok: true, impressoras: LISTA })),
    configuracao: jest.fn(async () => ({ ok: true, configuracao: atual })),
    salvarConfiguracao: jest.fn(async (m: any) => { atual = mesclarNaTela(atual, m); return { ok: true, configuracao: atual }; }),
    imprimir: jest.fn(async () => ({ ok: true })),
    imprimirTeste: jest.fn(async () => ({ ok: true })),
    abrirGaveta: jest.fn(async () => ({ ok: true })),
  };
  return ponte;
}

function instalar(ponte: any) {
  (window as any).auraDesktop = { ehDesktop: true, plataforma: "win32", versao: "0.1.0", impressao: ponte };
}

async function flush(vezes = 6) {
  for (let i = 0; i < vezes; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
const idDe = (n: any) => (n.props.testID || n.props["data-testid"]) as string;
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type !== "string" && idDe(n) === id)[0] || t.root.findAll((n) => idDe(n) === id)[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => idDe(n) === id).length > 0;
function textos(no: any, out: string[] = []): string[] {
  if (no == null) return out;
  if (typeof no === "string") { out.push(no); return out; }
  if (Array.isArray(no)) { no.forEach((n) => textos(n, out)); return out; }
  textos(no.children, out);
  return out;
}
function textoDe(inst: any): string {
  const out: string[] = [];
  const andar = (n: any) => { if (typeof n === "string") out.push(n); else if (n && n.children) n.children.forEach(andar); };
  andar(inst);
  return out.join(" ");
}
const todoTexto = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join(" ");
async function tocar(t: renderer.ReactTestRenderer, id: string) {
  await act(async () => { porId(t, id).props.onPress(); });
  await flush();
}

async function montar(el: React.ReactElement = <BlocoNesteComputador />) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(el); });
  await flush();
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  delete (window as any).auraDesktop;
});
afterAll(() => { delete (window as any).auraDesktop; });

describe("no navegador", () => {
  it("o bloco não existe e o ajuste some da busca e do índice", async () => {
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    const ids = AJUSTES.filter((a) => a.quando(contextoBase())).map((a) => a.id);
    expect(ids).not.toContain("impressoras-deste-computador");
    expect(secoesVisiveis("impressao", contextoBase()).map((s) => s.id)).not.toContain("computador");
  });

  it("no app para PC o ajuste aparece (primeiro no índice) e a ajuda do navegador some", () => {
    const pdv = { auto_print_receipt: true } as any;
    const ids = AJUSTES.filter((a) => a.quando(contextoBase({ desktop: true, pdv }))).map((a) => a.id);
    expect(ids).toContain("impressoras-deste-computador");
    expect(ids).not.toContain("imprimir-sem-a-janela");
    expect(AJUSTES.filter((a) => a.quando(contextoBase({ pdv }))).map((a) => a.id)).toContain("imprimir-sem-a-janela");
    expect(secoesVisiveis("impressao", contextoBase({ desktop: true }))[0].id).toBe("computador");
    // No consolidado o grupo pede a loja: nada de impressora ali.
    expect(AJUSTES.filter((a) => a.quando(contextoBase({ desktop: true, consolidado: true }))).map((a) => a.id)).not.toContain("impressoras-deste-computador");
  });
});

describe("Neste computador: lista e escolha", () => {
  it("mostra cada impressora com a situação e para que está sendo usada", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    expect(ponte.listar).toHaveBeenCalledTimes(1);
    expect(ponte.configuracao).toHaveBeenCalled();
    const t = todoTexto(tree);
    expect(t).toContain("Neste computador");
    expect(t).toContain("Vale para este computador");
    expect(t).toContain("Desligada ou desconectada");
    expect(t).toContain("padrão do computador");
    expect(t).toContain("salva em arquivo");
    const elgin = textoDe(porId(tree, "computador-impressora-ELGIN i9"));
    expect(elgin).toContain("Pronta");
    expect(elgin).toContain("Cupom");
    expect(textoDe(porId(tree, "computador-impressora-Microsoft Print to PDF"))).toContain("Sem uso");
    expect(usosDaImpressora("ELGIN i9", configBase())).toEqual(["Cupom"]);
    expect(usosDaImpressora("HP LaserJet", configBase())).toEqual(["Folha A4"]);
  });

  it("Procurar de novo pede a lista outra vez", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-procurar");
    expect(ponte.listar).toHaveBeenCalledTimes(2);
  });

  it("escolher a impressora grava só o que mudou, mostra a configuração que voltou e o Salvo", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-etiqueta-Argox OS-214");
    expect(ponte.salvarConfiguracao).toHaveBeenCalledWith({ impressoras: { etiqueta: "Argox OS-214" } });
    const radio: any = porId(tree, "computador-etiqueta-Argox OS-214");
    expect(radio.props.accessibilityState.checked).toBe(true);
    expect(todoTexto(tree)).toContain("Salvo");
    // "Nenhuma" volta para a janela de impressão: grava null.
    await tocar(tree, "computador-a4-__nenhuma");
    expect(ponte.salvarConfiguracao).toHaveBeenLastCalledWith({ impressoras: { a4: null } });
    // Lista de uso já reflete a escolha.
    expect(usosDaImpressora("Argox OS-214", await ponte.configuracao().then((r: any) => r.configuracao))).toEqual(["Etiqueta"]);
  });

  it("a sugestão automática aparece marcada e a desligada avisa", async () => {
    const ponte = ponteFalsa(configBase({ impressoras: { cupom: null } }));
    instalar(ponte);
    const tree = await montar();
    const elgin: any = porId(tree, "computador-cupom-ELGIN i9");
    expect(elgin.props.accessibilityLabel).toContain("Sugerida");
    const argox: any = porId(tree, "computador-etiqueta-Argox OS-214");
    expect(argox.props.accessibilityLabel).toContain("Sugerida");
    expect(argox.props.accessibilityLabel).toContain("Desligada");
    expect((porId(tree, "computador-cupom-__nenhuma") as any).props.accessibilityState.checked).toBe(true);
    expect(sugestaoPara("cupom", LISTA)).toBe("ELGIN i9");
    expect(sugestaoPara("etiqueta", LISTA)).toBe("Argox OS-214");
    expect(sugestaoPara("a4", LISTA)).toBe("HP LaserJet");
    expect(sugestaoPara("a4", [PDF])).toBeNull();
  });

  it("a impressora escolhida que sumiu do computador continua na lista, marcada como não encontrada", async () => {
    const ponte = ponteFalsa(configBase({ impressoras: { cupom: "Bematech MP-4200" } }));
    instalar(ponte);
    const tree = await montar();
    const some: any = porId(tree, "computador-cupom-Bematech MP-4200");
    expect(some.props.accessibilityLabel).toContain("Não encontrada");
    expect(some.props.accessibilityState.checked).toBe(true);
  });

  it("falha ao gravar: volta o valor e avisa", async () => {
    const ponte = ponteFalsa();
    ponte.salvarConfiguracao.mockResolvedValueOnce({ ok: false, codigo: "PEDIDO_INVALIDO", mensagem: "x" } as any);
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-cupom-HP LaserJet");
    expect((porId(tree, "computador-cupom-ELGIN i9") as any).props.accessibilityState.checked).toBe(true);
    expect((toast as any).error).toHaveBeenCalled();
    expect(todoTexto(tree)).not.toContain("Salvo");
  });

  it("as setas do teclado andam e escolhem no radiogroup", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    const grupo: any = tree.root.findAll((n) => (n.props as any).accessibilityLabel === "Largura do papel do cupom" && (n.props as any).accessibilityRole === "radiogroup")[0];
    await act(async () => { grupo.props.onKeyDown({ key: "ArrowRight", preventDefault: () => {} }); });
    await flush();
    expect(ponte.salvarConfiguracao).toHaveBeenCalledWith({ cupom: { papel: 58 } });
  });
});

describe("Imprimir teste", () => {
  it("deu certo: frase verde dizendo o que conferir", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-teste-cupom");
    expect(ponte.imprimirTeste).toHaveBeenCalledWith({ tipo: "cupom", nomeDaLoja: "" });
    expect(todoTexto(tree)).toContain("Confira se o cupom saiu inteiro");
  });

  it.each([
    ["IMPRESSORA_OFFLINE", "Ligue a impressora e confira o cabo USB"],
    ["IMPRESSORA_NAO_ENCONTRADA", "Procurar de novo"],
    ["TEMPO_ESGOTADO", "com papel e com a tampa fechada"],
    ["SEM_IMPRESSORA", "Escolha uma impressora acima"],
    ["FALHOU", "desligue e ligue a impressora"],
  ])("erro %s: diz o que fazer", async (codigo, trecho) => {
    const ponte = ponteFalsa();
    ponte.imprimirTeste.mockResolvedValueOnce({ ok: false, codigo, mensagem: "texto do app" } as any);
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-teste-etiqueta");
    expect(textoDe(porId(tree, "computador-retorno-etiqueta-texto"))).toContain(trecho);
  });

  it("a ponte que estoura vira FALHOU, sem derrubar a tela", async () => {
    const ponte = ponteFalsa();
    ponte.imprimirTeste.mockRejectedValueOnce(new Error("ipc caiu"));
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-teste-a4");
    expect(todoTexto(tree)).toContain("Não saiu.");
    expect(retornoDoTeste("a4", undefined).ok).toBe(false);
  });
});

describe("Cupom: cópias e ajuste", () => {
  it("cópias sobem e descem entre 1 e 5", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-copias-menos");
    expect(ponte.salvarConfiguracao).not.toHaveBeenCalled();
    await tocar(tree, "computador-copias-mais");
    expect(ponte.salvarConfiguracao).toHaveBeenCalledWith({ cupom: { copias: 2 } });
    expect(todoTexto(tree)).toContain("2 cópias");
  });

  it("o ajuste da página troca para o tamanho da impressora", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    expect(todoTexto(tree)).toContain("Se o cupom sair cortado ou com sobra");
    await tocar(tree, "computador-ajuste-impressora");
    expect(ponte.salvarConfiguracao).toHaveBeenCalledWith({ cupom: { ajuste: "impressora" } });
  });
});

describe("Gaveta de dinheiro", () => {
  function interruptor(tree: renderer.ReactTestRenderer): any {
    return tree.root.findAll((n) => n.type === "button" && (n.props as any)["data-testid"] === "toggle-gaveta-do-computador")[0];
  }

  it("desligada: só o interruptor. Ligar grava as duas chaves e abre os detalhes", async () => {
    const ponte = ponteFalsa();
    instalar(ponte);
    const tree = await montar();
    expect(interruptor(tree).props["aria-checked"]).toBe(false);
    expect(tem(tree, "computador-gaveta-detalhes")).toBe(false);
    await act(async () => { interruptor(tree).props.onClick(); });
    await flush();
    expect(ponte.salvarConfiguracao).toHaveBeenCalledWith({ gaveta: { ligada: true, abrirNaVendaEmDinheiro: true } });
    expect(interruptor(tree).props["aria-checked"]).toBe(true);
    expect(tem(tree, "computador-gaveta-detalhes")).toBe(true);
    // "A mesma do cupom" vem primeiro e já escolhida (impressora null).
    expect((porId(tree, "computador-gaveta-imp-__nenhuma") as any).props.accessibilityState.checked).toBe(true);
    expect(textos(tree.toJSON()).join(" ")).toContain("ELGIN i9");
  });

  it("testar, trocar a impressora e o pino no Avançado", async () => {
    const ponte = ponteFalsa(configBase({ gaveta: { ligada: true, abrirNaVendaEmDinheiro: true } }));
    instalar(ponte);
    const tree = await montar();
    await tocar(tree, "computador-teste-gaveta");
    expect(ponte.abrirGaveta).toHaveBeenCalledTimes(1);
    expect(todoTexto(tree)).toContain("Mandamos abrir");
    await tocar(tree, "computador-gaveta-imp-HP LaserJet");
    expect(ponte.salvarConfiguracao).toHaveBeenLastCalledWith({ gaveta: { impressora: "HP LaserJet" } });
    expect(tem(tree, "computador-gaveta-pino")).toBe(false);
    const av: any = porId(tree, "computador-gaveta-avancado");
    expect(av.props.accessibilityState.expanded).toBe(false);
    await tocar(tree, "computador-gaveta-avancado");
    expect(tem(tree, "computador-gaveta-pino")).toBe(true);
    await tocar(tree, "computador-pino-1");
    expect(ponte.salvarConfiguracao).toHaveBeenLastCalledWith({ gaveta: { pino: 1 } });
    // Uso: a HP agora é Folha A4 e Gaveta.
    const cfg = (await ponte.configuracao() as any).configuracao;
    expect(usosDaImpressora("HP LaserJet", cfg)).toEqual(["Folha A4", "Gaveta"]);
  });

  it("frases da gaveta", () => {
    expect(retornoDaGaveta({ ok: false, codigo: "IMPRESSORA_OFFLINE", mensagem: "" }).texto).toContain("Ligue a impressora e confira o cabo USB");
    expect(retornoDaGaveta({ ok: false, codigo: "FALHOU", mensagem: "" }).texto).toContain("outro pino");
    expect(retornoDaGaveta({ ok: false, codigo: "GAVETA_DESLIGADA", mensagem: "" }).texto).toContain("Ligue a opção da gaveta");
  });
});

describe("app para PC velho (sem a ponte da impressão)", () => {
  it("pede para atualizar, sem quebrar", async () => {
    (window as any).auraDesktop = { ehDesktop: true, plataforma: "win32", versao: "0.0.9" };
    const tree = await montar();
    expect(tem(tree, "computador-app-velho")).toBe(true);
  });
});

describe("aviso no Caixa: sem impressora de cupom neste computador", () => {
  it("aparece só no app para PC, com o cupom automático e sem impressora; leva às impressoras e fecha para sempre", async () => {
    const ponte = ponteFalsa(configBase({ impressoras: { cupom: null } }));
    instalar(ponte);
    let tree = await montar(<AvisoDaImpressoraDoCupom imprimeSozinho />);
    expect(tem(tree, "aviso-impressora-do-cupom")).toBe(true);
    await tocar(tree, "aviso-impressora-escolher");
    expect(mockPush).toHaveBeenCalledWith(ROTA_DAS_IMPRESSORAS);
    await tocar(tree, "aviso-impressora-fechar");
    expect(tem(tree, "aviso-impressora-do-cupom")).toBe(false);
    tree = await montar(<AvisoDaImpressoraDoCupom imprimeSozinho />);
    expect(tem(tree, "aviso-impressora-do-cupom")).toBe(false);
  });

  it("não aparece com impressora escolhida, com o automático desligado ou no navegador", async () => {
    instalar(ponteFalsa());
    expect(tem(await montar(<AvisoDaImpressoraDoCupom imprimeSozinho />), "aviso-impressora-do-cupom")).toBe(false);
    instalar(ponteFalsa(configBase({ impressoras: { cupom: null } })));
    expect(tem(await montar(<AvisoDaImpressoraDoCupom imprimeSozinho={false} />), "aviso-impressora-do-cupom")).toBe(false);
    delete (window as any).auraDesktop;
    expect(tem(await montar(<AvisoDaImpressoraDoCupom imprimeSozinho />), "aviso-impressora-do-cupom")).toBe(false);
  });
});
