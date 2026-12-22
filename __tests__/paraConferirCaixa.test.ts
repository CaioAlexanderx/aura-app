// ============================================================
// Para conferir: pendências do caixa sem internet (ap-37) e do estoque
// offline de quem não grava estoque (SEM_PERMISSAO_ESTOQUE, CUSTO_NAO_APLICADO).
// Os códigos e campos vêm do Aura-backend (src/services/sync/caixaOffline.js
// e estoqueOffline.js; contrato do modo offline, seção 5).
// ============================================================
import { categoriaDe, itemNaAba, ordenarPendencias, textoDaPendencia, ABAS } from "@/utils/paraConferir";

const AGORA = Date.parse("2026-12-22T18:00:00Z");
const CAIXA = ["CAIXA_JUNTADO", "CAIXA_SOBREPOSTO", "SESSAO_FECHADA", "SANGRIA_ACIMA_DO_CAIXA", "SESSAO_LOCAL_DESCONHECIDA", "MOVIMENTO_SEM_SESSAO", "CAIXA_DADO_INVALIDO", "CAIXA_DESLIGADO"];

describe("pendências do caixa sem internet", () => {
  test("todas caem na aba Caixa e nenhuma vira o cartão genérico", () => {
    expect(ABAS.some((a) => a.aba === "caixa" && a.rotulo === "Caixa")).toBe(true);
    for (const tipo of CAIXA) {
      expect(categoriaDe(tipo)).toBe("caixa");
      expect(textoDaPendencia({ tipo }, undefined, AGORA).titulo).not.toMatch(/Algo para conferir/);
    }
  });

  test("CAIXA_JUNTADO: os dois trocos e o que fazer", () => {
    const t = textoDaPendencia({ tipo: "CAIXA_JUNTADO", aberta_em: "2026-12-22T12:00:00Z", troco_aparelho: 50, troco_sessao: 100 }, undefined, AGORA);
    expect(t.detalhe).toContain("hoje 09:00");
    expect(t.detalhe).toContain("R$ 100,00");
    expect(t.detalhe).toContain("R$ 50,00");
    expect(t.instrucao).toMatch(/reforço de troco/);
  });

  test("MOVIMENTO_SEM_SESSAO pede lançamento à mão e vem antes do resto", () => {
    const t = textoDaPendencia({ tipo: "MOVIMENTO_SEM_SESSAO", movimento: "sangria", valor: 30, motivo: "banco", feito_em: "2026-12-22T15:10:00Z" }, undefined, AGORA);
    expect(t.titulo).toBe("Retirada de R$ 30,00 não entrou em nenhum caixa");
    expect(t.tom).toBe("erro");
    expect(t.instrucao).toMatch(/Lance à mão a retirada/);
    expect(ordenarPendencias([{ tipo: "CAIXA_JUNTADO" }, { tipo: "MOVIMENTO_SEM_SESSAO" }])[0].tipo).toBe("MOVIMENTO_SEM_SESSAO");
  });

  test("SESSAO_FECHADA e SANGRIA_ACIMA_DO_CAIXA com os valores", () => {
    expect(textoDaPendencia({ tipo: "SESSAO_FECHADA", movimento: "suprimento", valor: 20, fechada_em: "2026-12-22T20:00:00Z" }, undefined, AGORA).titulo)
      .toBe("Reforço de troco de R$ 20,00 chegou depois do fechamento do caixa");
    expect(textoDaPendencia({ tipo: "SANGRIA_ACIMA_DO_CAIXA", valor: 300, em_caixa: 120.5 }, undefined, AGORA).detalhe).toContain("R$ 120,50");
  });

  test("recusa de abertura, retirada ou reforço tem frase própria (não 'Venda')", () => {
    const item: any = { op_id: "x", status: "rejeitada", tipo: "caixa.sangria", pendencias: [] };
    const t = textoDaPendencia({ tipo: "REJEITADA", code: "PAYLOAD_INVALIDO" }, item, AGORA);
    expect(t.titulo).toBe("Retirada feita sem internet não pôde ser gravada");
    expect(textoDaPendencia({ tipo: "REJEITADA" }, { ...item, tipo: "caixa.suprimento" }, AGORA).titulo).toBe("Reforço de troco feito sem internet não pôde ser gravado");
    expect(textoDaPendencia({ tipo: "REJEITADA" }, { ...item, tipo: "caixa.abrir" }, AGORA).titulo).toBe("Abertura de caixa feita sem internet não pôde ser gravada");
  });

  test("item com pendência de caixa aparece na aba Caixa", () => {
    const item: any = { op_id: "x", status: "pendente", tipo: "caixa.abrir", pendencias: [{ tipo: "CAIXA_SOBREPOSTO" }] };
    expect(itemNaAba(item, "caixa")).toBe(true);
    expect(itemNaAba(item, "estoque")).toBe(false);
  });
});

describe("estoque offline sem permissão", () => {
  test("SEM_PERMISSAO_ESTOQUE e CUSTO_NAO_APLICADO na aba Estoque, com texto próprio", () => {
    expect(categoriaDe("SEM_PERMISSAO_ESTOQUE")).toBe("estoque");
    expect(categoriaDe("CUSTO_NAO_APLICADO")).toBe("estoque");
    const t = textoDaPendencia({ tipo: "SEM_PERMISSAO_ESTOQUE", operacao: "ajuste", nome: "Meia", delta: -2 }, undefined, AGORA);
    expect(t.titulo).toBe("Ajuste de estoque de Meia não foi aplicado");
    expect(textoDaPendencia({ tipo: "SEM_PERMISSAO_ESTOQUE", operacao: "entrada", nome: "Meia" }, undefined, AGORA).titulo).toBe("Entrada de mercadoria de Meia não foi aplicada");
    expect(t.tom).toBe("erro");
    expect(textoDaPendencia({ tipo: "CUSTO_NAO_APLICADO", operacao: "entrada", nome: "Meia" }, undefined, AGORA).titulo).toBe("Entrada de Meia entrou sem o custo");
  });
});
