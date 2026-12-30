// Manda foto (Fase 1, 30/12/2026): as frases, quais peças vão, o preço e a
// quantidade digitados, e a leitura dos tamanhos na tela da equipe.
import {
  TEXTOS_CONFERIR, VENDER_SEM_CONTAR_VEM_LIGADO, emMontagem, esperaALoja, falhaDoEnvio, lerPreco, lerQuantidade, lotesAbertos, precoParaTexto,
  prazoEmPalavras, quantidadeParaTexto, semPreco, semQuantidade, textoDaEspera, textoDasOutras, textoDoGuardar, textoFicamAqui, textoFicamProntos,
  textoRecebemos, tituloFalta, tituloProntas,
} from "@/utils/mandaFoto";
import { doServidor, emBranco, lerTamanhos, paraServidor, pecaNova, pendencias, resumoParaLiberar, tamanhosParaTexto, tempoAteOPrazo } from "@/utils/mandaFotoEquipe";

const nbsp = (s: string) => s.replace(/\u00a0/g, " ");
const lote = (x: any = {}) => ({ id: "l1", origem: "foto", status: "recebido", fotos: 14, miniaturas: [], prazo: null, pecas_prontas: 0, faltam_preco: 0, ...x }) as any;

test("prazo no horário de Brasília: hoje, amanhã, a data, e nada quando está escondido ou já passou", () => {
  const agora = new Date("2026-12-30T17:20:00Z");
  expect(prazoEmPalavras("2026-12-31T13:00:00Z", agora)).toBe("amanhã, 10h");
  expect(prazoEmPalavras("2026-12-30T21:30:00Z", agora)).toBe("hoje, 18h30");
  expect(prazoEmPalavras("2027-01-02T13:00:00Z", agora)).toBe("02/01, 10h");
  // 23h30 em Brasília já é o dia seguinte em UTC.
  expect(prazoEmPalavras("2026-12-31T13:00:00Z", new Date("2026-12-31T02:30:00Z"))).toBe("amanhã, 10h");
  expect(prazoEmPalavras("2026-12-31T13:00:00Z", new Date("2026-12-31T03:30:00Z"))).toBe("hoje, 10h");
  expect(prazoEmPalavras("2026-12-30T13:00:00Z", agora)).toBeNull();
  expect(prazoEmPalavras(null, agora)).toBeNull();
  expect(prazoEmPalavras("x", agora)).toBeNull();
  expect(textoFicamProntos({ prazo: "2026-12-31T13:00:00Z" }, agora)).toBe("Seus produtos ficam prontos até amanhã, 10h.");
  expect(textoFicamProntos({ prazo: null }, agora)).not.toContain("até");
});

test("Fotos recebidas: singular, plural e lista", () => {
  expect(textoRecebemos({ origem: "foto", fotos: 14 })).toBe("Recebemos 14 fotos");
  expect(textoRecebemos({ origem: "foto", fotos: 1 })).toBe("Recebemos 1 foto");
  expect(textoRecebemos({ origem: "lista", fotos: 0 })).toBe("Recebemos sua lista");
});

test("lotes: servidor com um só, com vários e os fechados fora", () => {
  expect(lotesAbertos(undefined)).toEqual([]);
  expect(lotesAbertos({ ligado: true, lote: null })).toEqual([]);
  expect(lotesAbertos({ ligado: true, lote: lote() })).toHaveLength(1);
  expect(lotesAbertos({ ligado: true, lote: lote(), lotes: [lote(), lote({ id: "l2", status: "pronto" }), lote({ id: "l3", status: "guardado" })] }).map((l) => l.id)).toEqual(["l1", "l2"]);
  expect(emMontagem(lote({ status: "montando" }))).toBe(true);
  expect(esperaALoja(lote({ status: "pronto", pecas_prontas: 0 }))).toBe(false);
  expect(textoDaEspera(lote({ status: "pronto", pecas_prontas: 2, faltam_preco: 2 }))).toBe("2 peças esperando o preço");
  expect(textoDaEspera(lote({ status: "pronto", pecas_prontas: 1, faltam_preco: 1 }))).toBe("1 peça esperando o preço");
  expect(textoDaEspera(lote({ status: "pronto", pecas_prontas: 9, faltam_preco: 2 }))).toBe("9 peças prontas para conferir");
});

test("Conferir: singular e plural do botão, do rodapé e dos títulos", () => {
  expect(tituloProntas(9)).toBe("9 peças prontas para conferir");
  expect(tituloProntas(1)).toBe("1 peça pronta para conferir");
  expect(textoDoGuardar(7, 9)).toBe("Guardar 7 peças");
  expect(textoDoGuardar(1, 9)).toBe("Guardar 1 peça");
  expect(textoDoGuardar(9, 9)).toBe("Guardar as 9 peças");
  expect(textoDoGuardar(1, 1)).toBe("Guardar a peça");
  expect(textoDoGuardar(0, 2)).toBe("Guardar as 2 peças");
  expect(textoFicamAqui(2)).toBe("2 peças sem preço ficam aqui até você preencher.");
  expect(textoFicamAqui(1)).toBe("1 peça sem preço fica aqui até você preencher.");
  expect(textoFicamAqui(0)).toBeNull();
  expect(tituloFalta(2)).toBe("Falta o preço de 2 peças");
  expect(tituloFalta(1)).toBe("Falta o preço de 1 peça");
  expect(textoDasOutras(7, true)).toBe("As outras 7 já estão no Caixa.");
  expect(textoDasOutras(7, false)).toBe("As outras 7 já estão no Estoque.");
  expect(textoDasOutras(1, true)).toBe("A outra já está no Caixa.");
  expect(textoDasOutras(0, true)).toBeNull();
  expect(TEXTOS_CONFERIR.maisAbaixo(6)).toBe("Mais 6 peças abaixo. Dá para mudar tudo depois.");
  expect(TEXTOS_CONFERIR.maisAbaixo(1)).toBe("Mais 1 peça abaixo. Dá para mudar tudo depois.");
  expect(TEXTOS_CONFERIR.maisAbaixo(0)).toBe("Dá para mudar tudo depois.");
  expect(TEXTOS_CONFERIR.semPreco("lista")).toBe("sem preço na lista");
  expect(VENDER_SEM_CONTAR_VEM_LIGADO).toBe(true);
});

test("só o preço em branco segura a peça; quantidade em branco não é zero", () => {
  const p = (preco: any, tamanhos: any[] = [], quantidade: any = null) => ({ preco, tamanhos, quantidade });
  expect(semPreco(p(0))).toBe(false);
  expect(semPreco(p(null))).toBe(true);
  expect(semQuantidade(p(1))).toBe(true);
  expect(semQuantidade(p(1, [], 0))).toBe(false);
  expect(semQuantidade(p(1, [{ tamanho: "P", quantidade: 2 }, { tamanho: "M", quantidade: null }]))).toBe(true);
  expect(lerQuantidade("")).toBeNull();
  expect(lerQuantidade("0")).toBe(0);
  expect(lerQuantidade("12x")).toBe(12);
  expect(quantidadeParaTexto(null)).toBe("");
  expect(quantidadeParaTexto(0)).toBe("0");
});

test("preço: digita da direita para a esquerda, zero vale e apagar deixa em branco", () => {
  let campo = "";
  let v: number | null = null;
  for (const d of "18990") { v = lerPreco(campo + d, campo); campo = precoParaTexto(v); }
  expect(v).toBe(189.9);
  expect(nbsp(campo)).toBe("R$ 189,90");
  expect(lerPreco("0", "")).toBe(0);
  const zero = precoParaTexto(0);
  expect(nbsp(zero)).toBe("R$ 0,00");
  expect(lerPreco(zero.slice(0, -1), zero)).toBeNull();
  const nove = precoParaTexto(0.09);
  expect(lerPreco(nove.slice(0, -1), nove)).toBeNull();
  expect(lerPreco("", "R$ 1,00")).toBeNull();
});

test("falha do envio: o que repete, o que não adianta e o que para tudo", () => {
  expect(falhaDoEnvio({ isNetworkError: true })).toMatchObject({ repete: true, paraTudo: false });
  expect(falhaDoEnvio({ status: 502, data: { code: "FOTO_FALHOU" } })).toMatchObject({ repete: true, paraTudo: false });
  expect(falhaDoEnvio({ status: 409, data: { code: "LOTE_CHEIO" } })).toMatchObject({ repete: false, paraTudo: true, texto: expect.stringContaining("60 fotos") });
  expect(falhaDoEnvio({ status: 415, data: { code: "FOTO_FORMATO" } })).toMatchObject({ repete: false, paraTudo: false });
  expect(falhaDoEnvio({ status: 410, data: { code: "LINK_VENCIDO" } })).toMatchObject({ paraTudo: true });
});

describe("a equipe", () => {
  test("tamanhos: com e sem quantidade, repetido, errado e com espaço", () => {
    expect(lerTamanhos("P:2 M:2 G")).toEqual({ erro: null, tamanhos: [{ tamanho: "P", quantidade: 2 }, { tamanho: "M", quantidade: 2 }, { tamanho: "G", quantidade: null }] });
    expect(lerTamanhos("35:1 36=0").tamanhos).toEqual([{ tamanho: "35", quantidade: 1 }, { tamanho: "36", quantidade: 0 }]);
    expect(lerTamanhos("P p").erro).toContain("repetido");
    expect(lerTamanhos("P:dois").erro).toBeTruthy();
    expect(lerTamanhos("Tamanho único:3, Plus").tamanhos).toEqual([{ tamanho: "Tamanho único", quantidade: 3 }, { tamanho: "Plus", quantidade: null }]);
    for (const t of ["P:2 M G:0", "Tamanho único:3,", "Um, Dois três:1"]) expect(lerTamanhos(tamanhosParaTexto(lerTamanhos(t).tamanhos)).tamanhos).toEqual(lerTamanhos(t).tamanhos);
    expect(lerTamanhos("")).toEqual({ tamanhos: [], erro: null });
  });

  test("vai e volta do servidor sem inventar valor", () => {
    const doBanco: any = { id: "x", nome: "Blusa", tamanhos: [{ tamanho: "M", quantidade: null }], cor: null, quantidade: null, quantidade_na_lista: 4, preco: null, confira: false, foto_id: "f1", foto_da_peca: true };
    const p = doServidor(doBanco);
    expect(p.semPrecoNaFoto).toBe(true);
    expect(paraServidor(p)).toEqual(doBanco);
    // Com tamanho, a quantidade solta não vai.
    expect(paraServidor({ ...p, quantidade: "9" }).quantidade).toBeNull();
    expect(paraServidor({ ...p, tamanhos: "", quantidade: "0", preco: precoParaTexto(0) })).toMatchObject({ quantidade: 0, preco: 0, tamanhos: [] });
  });

  test("liberar pede nome e a decisão sobre o preço; a linha vazia não conta", () => {
    const vazia = pecaNova(null);
    const semNome = { ...pecaNova(null), cor: "Azul", semPrecoNaFoto: true };
    const semDecisao = { ...pecaNova(null), nome: "Blusa" };
    expect(emBranco(vazia)).toBe(true);
    expect(pendencias([vazia], true)).toEqual([]);
    expect(pendencias([vazia, semNome], false)).toEqual([expect.objectContaining({ campo: "nome", texto: "Peça 2: falta o nome." })]);
    expect(pendencias([semDecisao], false)).toEqual([]);
    expect(pendencias([semDecisao], true)).toEqual([expect.objectContaining({ campo: "preco" })]);
    expect(pendencias([{ ...semDecisao, semPrecoNaFoto: true }], true)).toEqual([]);
    expect(resumoParaLiberar([{ ...semDecisao, semPrecoNaFoto: true }, vazia])).toContain("1 peça, 1 sem preço, 1 sem quantidade.");
  });

  test("tempo que falta", () => {
    const agora = new Date("2026-12-31T09:40:00Z");
    expect(tempoAteOPrazo("2026-12-31T13:00:00Z", agora)).toEqual({ texto: "faltam 3h20", tom: "neutro" });
    expect(tempoAteOPrazo("2026-12-31T10:25:00Z", agora)).toEqual({ texto: "faltam 45 min", tom: "atenc" });
    expect(tempoAteOPrazo("2026-12-31T08:30:00Z", agora)).toEqual({ texto: "passou 1h10", tom: "ruim" });
    expect(tempoAteOPrazo(null, agora).texto).toBe("sem prazo");
  });
});
