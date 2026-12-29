// ============================================================
// Mecânica e Autopeças, fase 1 (19/12/2026): as regras puras do app.
//
// O que este arquivo trava:
//   1. a frente, o menu, o plano e a permissão (mod próprio `veiculos`,
//      Essencial, em clientes E em pdv; só aparece na frente mecanica);
//   2. placa, RENAVAM e chassi com as regras do servidor;
//   3. as etapas: o botão principal de cada uma e a trava da aprovação;
//   4. o que entra no carrinho do Caixa: mão de obra e feito fora como
//      'srv'/'nfse', peça do estoque com o product_id, peça do cliente fora;
//   5. os avisos de nota (peça sem NCM) prontos para a tela;
//   6. a privacidade da lista: a placa nunca vai para a URL.
// Dados inventados (placas ABC1D23, XYZ9K88; RENAVAM gerado aqui).
// ============================================================
import * as fs from "fs";
import * as path from "path";

jest.mock("@/services/api", () => ({ request: jest.fn().mockResolvedValue({ veiculos: [] }), BASE_URL: "" }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));

import { request } from "@/services/api";
import { frenteMecanica, osDeVeiculoLigada } from "@/utils/frenteMecanica";
import { frenteMecanicaNoEscopo } from "@/hooks/useFrenteMecanica";
import { MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import { FRENTES, SEGMENT_LABEL, SEGMENTOS } from "@/constants/primeirosPassos";
import { veiculosApi } from "@/services/veiculosApi";
import {
  avisosDaOrdem, botoesDaEtapa, corpoDoFormulario, erroDosServicos, errosDoFormulario, estadoDosPassos, textoDoOrcamento,
  FORMULARIO_VAZIO, linhasDoCarrinho, normalizarPlaca, placaChave, rascunhoDaOs, servicosDoCorpo,
  TEXTO_SEM_APROVACAO, totalDaOrdem, validarChassi, validarRenavam, veiculoPassaNaBusca, contaDoServico,
  textoPecaNaoMarcada,
} from "@/utils/veiculos";

/** RENAVAM com DV válido a partir de 10 dígitos (a regra do Detran). */
function renavamValido(base10: string): string {
  const pesos = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3];
  const soma = base10.split("").reverse().reduce((t, d, i) => t + Number(d) * pesos[i], 0);
  let dv = (soma * 10) % 11;
  if (dv === 10) dv = 0;
  return base10 + dv;
}

describe("frente, menu, plano e permissão", () => {
  test("frenteMecanica só para segment 'mecanica'", () => {
    expect(frenteMecanica("mecanica")).toBe(true);
    for (const s of ["varejo", "joias", "perfumaria", "assistencia", null, undefined, ""]) expect(frenteMecanica(s as any)).toBe(false);
    expect(osDeVeiculoLigada("mecanica", true)).toBe(true);
    expect(osDeVeiculoLigada("mecanica", false)).toBe(false);
    expect(osDeVeiculoLigada("assistencia", true)).toBe(false);
  });

  test("Todas as lojas: vale se alguma loja do seletor for da frente", () => {
    expect(frenteMecanicaNoEscopo({ company: null, consolidatedView: true, availableCompanies: [{ segment: "varejo" }, { segment: "mecanica" }] })).toBe(true);
    expect(frenteMecanicaNoEscopo({ company: null, consolidatedView: true, availableCompanies: [{ segment: "varejo" }] })).toBe(false);
    expect(frenteMecanicaNoEscopo({ company: { segment: "varejo" }, consolidatedView: false, availableCompanies: [{ segment: "mecanica" }] })).toBe(false);
  });

  test("mod próprio veiculos: Essencial, em clientes e em pdv", () => {
    expect(MODULE_PLAN_MAP.veiculos).toBe("essencial");
    expect(PERM_TO_MODULES.clientes).toContain("veiculos");
    expect(PERM_TO_MODULES.pdv).toContain("veiculos");
  });

  test("o item Veículos no NAV ao lado da OS, filtrado pela frente", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "_layout.tsx"), "utf8");
    expect(layout).toContain('{ r: "/os", l: "Ordem de Serviço", ic: "tool", mod: "os", osToggle: true },{ r: "/veiculos", l: "Veículos", ic: "car", mod: "veiculos", mecanicaToggle: true }');
    expect(layout).toContain("if (item.mecanicaToggle && mecanicaOn !== true) return false;");
    const fallback = fs.readFileSync(path.join(__dirname, "..", "hooks", "useVisibleModules.ts"), "utf8");
    const bloco = fallback.slice(fallback.indexOf("var OVERRIDE_HIDE_FALLBACK"));
    expect(bloco.slice(0, bloco.indexOf("};"))).not.toMatch(/\bveiculos\b/);
  });

  test("a frente no cadastro e nas Configurações", () => {
    expect(SEGMENTOS).toContain("mecanica");
    expect(SEGMENT_LABEL.mecanica).toBe("Mecânica e Autopeças");
    expect(FRENTES.mecanica.nome).toBe("oficina e autopeças");
    expect(FRENTES.mecanica.pronto).toBe("Veículos e Ordem de Serviço já estão no seu menu.");
    expect(FRENTES.mecanica.prontoExigeOs).toBe(true);
    // passos da assistência (com OS) e do varejo (sem OS): o servidor escolhe
    expect(Object.keys(FRENTES.mecanica.passos)).toEqual(expect.arrayContaining(["primeira_os", "termo_de_garantia_preenchido", "pecas_ou_servicos_cadastrados", "primeira_venda"]));
    expect(FRENTES.assistencia.passos.termo_de_garantia_preenchido).toBe(FRENTES.mecanica.passos.termo_de_garantia_preenchido);
  });
});

describe("placa, RENAVAM e chassi (as regras do servidor)", () => {
  test("placa antiga e Mercosul; a chave junta as duas formas", () => {
    expect(normalizarPlaca("abc-1d23")).toBe("ABC1D23");
    expect(normalizarPlaca("ABC 1234")).toBe("ABC1234");
    expect(normalizarPlaca("AB12345")).toBeNull();
    expect(placaChave("ABC1234")).toBe(placaChave("ABC1C34"));
  });

  test("RENAVAM com 11 e 9 dígitos; DV errado recusa", () => {
    const ok = renavamValido("0123456789");
    expect(validarRenavam(ok)).toBe(ok);
    const curto = renavamValido("0012345678");
    expect(validarRenavam(curto.slice(2))).toBe(curto);
    const errado = ok.slice(0, 10) + String((Number(ok[10]) + 1) % 10);
    expect(validarRenavam(errado)).toBeNull();
  });

  test("chassi: 17, sem I, O e Q", () => {
    expect(validarChassi("9bg000000k0000000")).toBe("9BG000000K0000000");
    expect(validarChassi("9BG000000K000000O")).toBeNull();
    expect(validarChassi("9BG000000K00000")).toBeNull();
  });

  test("formulário: erros no campo, ano do modelo, placa ou modelo", () => {
    expect(errosDoFormulario(FORMULARIO_VAZIO).geral).toBe("Informe a placa ou o modelo do veículo.");
    const f = { ...FORMULARIO_VAZIO, placa: "ABC1D23", renavam: "123", chassi: "x", ano_fabricacao: "2019", ano_modelo: "2021" };
    const e = errosDoFormulario(f);
    expect(e.renavam).toBe("Confira o RENAVAM: os números não fecham.");
    expect(e.chassi).toBe("O chassi tem 17 letras e números, sem I, O e Q.");
    expect(e.ano_modelo).toBe("O ano do modelo é o de fabricação ou o seguinte.");
    expect(errosDoFormulario({ ...FORMULARIO_VAZIO, placa: "ABC12" }).placa).toBe("Confira a placa: use 3 letras e 4 números ou o modelo Mercosul (ABC1D23).");
    const corpo = corpoDoFormulario({ ...FORMULARIO_VAZIO, placa: "xyz-9k88", montadora_nome: "Outra Marca", modelo_nome: "Modelo X", km_atual: "62480" });
    expect(corpo).toMatchObject({ placa: "XYZ9K88", montadora_id: null, montadora_nome: "Outra Marca", modelo_nome: "Modelo X", km_atual: 62480 });
  });
});

describe("etapas: o botão principal e a trava da aprovação", () => {
  test("sem aprovação, Começar o serviço fica travado com o texto", () => {
    const b = botoesDaEtapa("aguardando_aprovacao", false);
    expect(b[0]).toMatchObject({ label: "Começar o serviço", para: "em_execucao", travado: true, motivo: TEXTO_SEM_APROVACAO });
    expect(TEXTO_SEM_APROVACAO).toBe("O cliente ainda não aprovou o orçamento. Marque a aprovação antes de começar o serviço.");
    expect(botoesDaEtapa("aguardando_aprovacao", true)[0].travado).toBeUndefined();
    const recebido = botoesDaEtapa("recebido", false);
    expect(recebido.map((x) => x.label)).toEqual(["Começar diagnóstico", "Pedir aprovação", "Começar o serviço"]);
    expect(recebido[2].travado).toBe(true);
  });

  test("os rótulos pela etapa", () => {
    expect(botoesDaEtapa("em_diagnostico", true).map((x) => x.label)).toEqual(["Pedir aprovação", "Começar o serviço"]);
    expect(botoesDaEtapa("em_execucao", true).map((x) => x.label)).toEqual(["Serviço finalizado", "Esperando peça"]);
    expect(botoesDaEtapa("aguardando_pecas", true).map((x) => x.label)).toEqual(["A peça chegou"]);
    expect(botoesDaEtapa("finalizado", true).map((x) => x.label)).toEqual(["Liberar para retirada", "Voltar para execução"]);
    expect(botoesDaEtapa("pronto_retirada", true).map((x) => x.label)).toEqual(["Voltar para execução"]);
    expect(botoesDaEtapa("pronto_retirada", true)[0].secundario).toBe(true);
    expect(botoesDaEtapa("finalizado", true)[0].secundario).toBeUndefined();
  });

  test("a barra: Aguardando peças fica em Execução; entregue marca tudo", () => {
    expect(estadoDosPassos("aguardando_pecas")).toEqual(["feito", "feito", "feito", "agora", "depois", "depois"]);
    expect(estadoDosPassos("recebido")[0]).toBe("agora");
    expect(estadoDosPassos("pronto_retirada", true).every((x) => x === "feito")).toBe(true);
  });

  test("qa-me-09: o diagnóstico pulado não fica como feito, nem depois de entregue", () => {
    expect(estadoDosPassos("em_execucao", false, null)).toEqual(["feito", "pulado", "feito", "agora", "depois", "depois"]);
    expect(estadoDosPassos("em_execucao", false, "2026-12-19T12:00:00Z")[1]).toBe("feito");
    expect(estadoDosPassos("pronto_retirada", true, null)[1]).toBe("pulado");
    expect(estadoDosPassos("recebido", false, null)[1]).toBe("depois");
    expect(estadoDosPassos("em_diagnostico", false, null)[1]).toBe("agora");
  });
});

describe("Caixa: o que entra no carrinho", () => {
  const caixa = {
    itens: [
      { item_id: "i1", description: "Troca das pastilhas", quantity: 1, unit_price: 260, product_id: null, unit: "srv", nota_fiscal: "nfse" as const, nota: "nfse" as const },
      { item_id: "i2", description: "Pastilha dianteira", quantity: 1, unit_price: 185, product_id: "prod-1", nota: "nfce" as const },
      { item_id: "i3", description: "Alinhamento", quantity: 1, unit_price: 150, product_id: null, unit: "srv", nota_fiscal: "nfse" as const, nota: "nfse" as const },
      { item_id: "i4", description: "Parafuso avulso", quantity: 4, unit_price: 2.5, product_id: null, unit: "un", nota: "nfce" as const, sem_cadastro: true },
      { item_id: "i5", description: "Óleo trazido", quantity: 1, unit_price: 0, product_id: null, kind: "peca_do_cliente" } as any,
    ],
    avisos: [{ code: "PECA_DIGITADA_SEM_NCM", texto: "Peça digitada sem cadastro no estoque vai na nota fiscal sem NCM e a Sefaz recusa a nota. Cadastre a peça no estoque (com NCM) antes de cobrar no Caixa.", linhas: 1 }],
    nfce_vai_recusar: true,
  };

  test("mão de obra e feito fora: srv + nfse; peça do estoque com product_id; peça do cliente fora", () => {
    const l = linhasDoCarrinho(caixa.itens);
    expect(l).toHaveLength(4);
    expect(l[0]).toEqual({ description: "Troca das pastilhas", product_id: null, quantity: 1, unit_price: 260, unit: "srv", notaFiscal: "nfse" });
    expect(l[1]).toEqual({ description: "Pastilha dianteira", product_id: "prod-1", quantity: 1, unit_price: 185 });
    expect(l[2]).toMatchObject({ unit: "srv", notaFiscal: "nfse" });
    expect(l[3]).toEqual({ description: "Parafuso avulso", product_id: null, quantity: 4, unit_price: 2.5, unit: "un" });
    expect(l.some((x) => /trazido/.test(x.description))).toBe(false);
  });

  test("qa-me-07: um aviso por peça, com o nome e sem jargão; servidor sem `pecas` também avisa", () => {
    const sem = (nome: string) => ({ texto: nome + ": a peça não tem cadastro no estoque. A nota fiscal desta venda fica pendente.", produtoId: null });
    expect(avisosDaOrdem(caixa)).toEqual([sem("Parafuso avulso")]);
    const novo = avisosDaOrdem({
      avisos: [
        { code: "PECA_SEM_NCM", texto: "x", linhas: 2, pecas: [{ product_id: "p1", nome: "Pastilha" }, { product_id: "p1", nome: "Pastilha" }] },
        { code: "PECA_DIGITADA_SEM_NCM", texto: "x", linhas: 1, pecas: [{ product_id: null, nome: "Parafuso" }] },
      ],
    });
    expect(novo).toEqual([
      { texto: "Pastilha: o cadastro está incompleto. A nota fiscal desta venda fica pendente.", produtoId: "p1" }, sem("Parafuso"),
    ]);
    const geral = [{ texto: "Tem peça com o cadastro incompleto. A nota fiscal desta venda fica pendente.", produtoId: null }];
    expect(avisosDaOrdem({ avisos: [{ code: "PECA_SEM_NCM", texto: "sem NCM", linhas: 1 }] })).toEqual(geral);
    expect(avisosDaOrdem({ avisos: [], nfce_vai_recusar: true })).toEqual(geral);
    expect(avisosDaOrdem({ avisos: [], nfce_vai_recusar: false })).toEqual([]);
  });

  test("qa-me-08: o orçamento com itens e total; peça do cliente sem valor; sem placa nem oficina parceira", () => {
    const t = textoDoOrcamento({
      cliente: "Cliente Teste", loja: "Oficina Fixture", veiculo: { modelo: "Onix", versao: "1.0 LT", ano_modelo: 2020, placa: "XYZ9K88" },
      jobs: [{ id: "j1", titulo: "Freios" }],
      items: [
        { kind: "servico", description: "Troca", quantity: 1, unit_price: 260, job_id: "j1" },
        { kind: "peca", description: "Fluido", quantity: 0.5, unit_price: 40, job_id: "j1" },
        { kind: "peca_do_cliente", description: "Óleo", quantity: 1, unit_price: 0, job_id: "j1" },
        { kind: "feito_fora", description: "Alinhamento", quantity: 1, unit_price: 150, job_id: null, terceiro: "Parceira" } as any,
      ],
    });
    expect(t).toBe([
      "Olá, Cliente! Aqui é da Oficina Fixture. Este é o orçamento do seu Onix 1.0 LT 2020:",
      "*Freios*\n- Troca: R$ 260,00\n- 0,5 x Fluido: R$ 20,00\n- Óleo: peça trazida por você",
      "*Outros itens*\n- Alinhamento: R$ 150,00",
      "*Total: R$ 430,00*",
      "Podemos fazer o serviço?",
    ].join("\n\n"));
  });

  test("a conta da ordem não soma a peça do cliente", () => {
    const linhas = [
      { kind: "peca", quantity: 2, unit_price: 100 }, { kind: "servico", quantity: 1, unit_price: 60 },
      { kind: "peca_do_cliente", quantity: 1, unit_price: 999 }, { kind: "feito_fora", quantity: 1, unit_price: 150 },
    ];
    expect(totalDaOrdem(linhas)).toBe(410);
    expect(contaDoServico(linhas)).toEqual({ pecas: 200, maoDeObra: 60, fora: 150, total: 410 });
  });
});

describe("serviços: rascunho <-> corpo", () => {
  test("peça do cliente vai com preço 0 e sem produto; feito fora com terceiro e custo", () => {
    const corpo = servicosDoCorpo([{
      _key: "s", titulo: " Freio ", mechanic_id: "m1",
      linhas: [
        { _key: "a", kind: "peca_do_cliente", description: "Óleo", quantity: 1, unit_price: 50, product_id: "p" },
        { _key: "b", kind: "feito_fora", description: "Alinhamento", quantity: 1, unit_price: 150, terceiro: "Oficina Parceira", unit_cost: 90 },
      ],
    }]);
    expect(corpo[0].titulo).toBe("Freio");
    expect(corpo[0].itens[0]).toMatchObject({ kind: "peca_do_cliente", unit_price: 0, product_id: null });
    expect(corpo[0].itens[1]).toMatchObject({ kind: "feito_fora", terceiro: "Oficina Parceira", unit_cost: 90 });
    expect(erroDosServicos([{ _key: "s", titulo: "", mechanic_id: null, linhas: [] }])).toMatch(/nome/);
  });

  test("a resposta volta para rascunho, linha sem serviço em Outros itens", () => {
    const r = rascunhoDaOs([{ id: "j1", titulo: "Freio", mechanic_id: "m1" }], [
      { kind: "peca", description: "Pastilha", product_id: "p1", quantity: 1, unit_price: 185, job_id: "j1" },
      { kind: "servico", description: "Avulso", quantity: 1, unit_price: 30, job_id: null },
    ]);
    expect(r.map((s) => s.titulo)).toEqual(["Freio", "Outros itens"]);
    expect(r[0].linhas[0]).toMatchObject({ kind: "peca", product_id: "p1" });
  });

  test("o aviso da peça fora do carro", () => {
    expect(textoPecaNaoMarcada("Onix", 2019)).toBe("Esta peça não está marcada para Onix 2019. Confira antes de aplicar.");
  });
});

describe("privacidade da lista", () => {
  test("a busca filtra na tela: a placa não vai para a URL", async () => {
    const v = { placa: "XYZ9K88", modelo: "Onix", versao: "1.0 LT", montadora: "Chevrolet", cliente: "Cliente Teste" };
    expect(veiculoPassaNaBusca(v, "xyz-9k8")).toBe(true);
    expect(veiculoPassaNaBusca(v, "onix")).toBe(true);
    expect(veiculoPassaNaBusca(v, "cliente teste")).toBe(true);
    expect(veiculoPassaNaBusca(v, "gol")).toBe(false);
    await veiculosApi.listar("loja-1", { customer_id: "cli-1", limit: 500 });
    await veiculosApi.ficha("loja-1", "vei-1");
    const urls = (request as jest.Mock).mock.calls.map((c) => String(c[0]));
    expect(urls).toEqual(["/companies/loja-1/veiculos?customer_id=cli-1&limit=500", "/companies/loja-1/veiculos/vei-1"]);
    for (const u of urls) expect(u).not.toMatch(/XYZ9K88|placa/i);
  });

  test("a lista do app nunca pede placa nem mostra RENAVAM/chassi", () => {
    const lista = fs.readFileSync(path.join(__dirname, "..", "components", "screens", "veiculos", "ListaDeVeiculos.tsx"), "utf8");
    expect(lista.replace(/\/\/.*$/gm, "")).not.toMatch(/renavam|chassi/i);
    expect(lista).not.toMatch(/q:\s*busca/);
    const caixa = fs.readFileSync(path.join(__dirname, "..", "components", "screens", "pdv", "CarrosDoClienteBox.tsx"), "utf8");
    expect(caixa.replace(/\/\/.*$/gm, "")).not.toMatch(/renavam|chassi/i);
  });
});
