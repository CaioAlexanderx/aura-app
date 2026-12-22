// Vale-presente: regras puras (utils/valePresente.ts). Códigos inventados.
import {
  avisoDoErro, codigoDeValeNoBipe, ehQrDoVale, formatarCodigoDoVale, lerQrDoVale, lerValidadeEmMeses,
  lerValePresenteLigado, lerValorDoVale, limparParaQuem, montarQrDoVale, normalizarCodigoDoVale, pagamentosDosVales,
  quantoUsar, repartirVales, somarMeses, TEXTOS_DO_VALE, valePresenteVencido, valesNoCorpo, valesValidos, type ValeEmUso,
  textosDoAviso,
} from "@/utils/valePresente";
import { lerCodigoDoVale } from "@/utils/valeTroca";

const vale = (saldo: number, extra: any = {}) => ({
  codigo: "VP-ABCD-2345", qr: "AURA-VALE:ABCD2345", valor_inicial: 100, saldo, para_quem: null, valido_ate: "2027-12-22", vencido: false, ...extra,
});
const uso = (saldo: number, pedido: number | null = null): ValeEmUso => ({ vale: vale(saldo), pedido, aceitarVencido: false });

describe("código", () => {
  it.each([
    "ABCD2345", "abcd2345", "VP-ABCD-2345", "vp-abcd-2345", "VPABCD2345", " vp abcd 2345 ", "ABCD-2345",
    "AURA-VALE:ABCD2345", "aura/valeÇabcd2345", "AURA-VALE:VP-ABCD-2345", "VP/ABCD/2345",
  ])("aceita %s", (t) => expect(normalizarCodigoDoVale(t)).toBe("ABCD2345"));

  it.each(["", null, undefined, "ABCD234", "ABCD23456", "ABCO2345", "ABC02345", "ABCI2345", "ABC12345"])(
    "recusa %s", (t) => expect(normalizarCodigoDoVale(t as any)).toBeNull());

  it("código que começa com VP não perde as letras", () => {
    expect(normalizarCodigoDoVale("VPAB2345")).toBe("VPAB2345");
    expect(normalizarCodigoDoVale("VP-VPAB-2345")).toBe("VPAB2345");
  });
  it("formata e monta o QR", () => {
    expect(formatarCodigoDoVale("abcd2345")).toBe("VP-ABCD-2345");
    expect(montarQrDoVale("VP-ABCD-2345")).toBe("AURA-VALE:ABCD2345");
  });
});

describe("bipe", () => {
  it("QR do vale-presente e do vale-troca não se confundem", () => {
    expect(lerQrDoVale("AURA-VALE:ABCD2345")).toBe("ABCD2345");
    expect(lerQrDoVale("AURA/VALEÇABCD2345")).toBe("ABCD2345");
    expect(lerQrDoVale("AURA-TROCA:x")).toBeNull();
    expect(lerCodigoDoVale("AURA-VALE:ABCD2345")).toBeNull();
    expect(ehQrDoVale("AURA-VALE:estragado")).toBe(true);
    expect(lerQrDoVale("AURA-VALE:estragado")).toBeNull();
  });
  it("com VP- é certo; solto é talvez; palavra e EAN não são vale", () => {
    expect(codigoDeValeNoBipe("VP-ABCD-2345")).toEqual({ codigo: "ABCD2345", certeza: "certo" });
    expect(codigoDeValeNoBipe("AURA-VALE:ABCD2345")).toEqual({ codigo: "ABCD2345", certeza: "certo" });
    expect(codigoDeValeNoBipe("ABCD2345")).toEqual({ codigo: "ABCD2345", certeza: "talvez" });
    expect(codigoDeValeNoBipe("CAMPSETA")).toBeNull();
    expect(codigoDeValeNoBipe("78912345")).toBeNull();
    expect(codigoDeValeNoBipe("23456789")).toBeNull();
    expect(codigoDeValeNoBipe("7891234567895")).toBeNull();
  });
});

describe("datas e configuração", () => {
  it("o próprio dia ainda vale, no fuso de Brasília", () => {
    expect(valePresenteVencido(vale(1), "2027-12-23T02:00:00Z")).toBe(false);
    expect(valePresenteVencido(vale(1), "2027-12-23T04:00:00Z")).toBe(true);
    expect(valePresenteVencido(vale(1, { vencido: true }), "2026-01-01T12:00:00Z")).toBe(true);
  });
  it("soma meses sem pular o fim do mês", () => {
    expect(somarMeses("2026-12-22", 12)).toBe("2027-12-22");
    expect(somarMeses("2027-01-31", 1)).toBe("2027-02-28");
  });
  it("o aviso de vencido leva a data completa", () => {
    expect(textosDoAviso({ tipo: "vencido", vale: { valido_ate: "2026-12-10", saldo: 60 } as any }).titulo).toBe("Este vale-presente venceu em 10/12/2026");
  });
  it("ligado e 12 meses quando a loja nunca mexeu", () => {
    expect(lerValePresenteLigado(undefined)).toBe(true);
    expect(lerValePresenteLigado({ vale_presente_enabled: false })).toBe(false);
    expect(lerValidadeEmMeses({})).toBe(12);
    expect(lerValidadeEmMeses({ vale_presente_validade_meses: 6 })).toBe(6);
    expect(lerValidadeEmMeses({ vale_presente_validade_meses: 90 })).toBe(12);
  });
});

describe("vender", () => {
  it.each([["150", 150], ["150,00", 150], ["1.234,5", 1234.5], ["1.500", 1500], ["12.5", 12.5], ["R$ 50", 50]])(
    "lê o valor %s", (t, v) => expect(lerValorDoVale(t as string)).toBe(v));
  it.each(["", "0", "0,00", "abc", "-5", "100001", "1,2,3"])("recusa o valor %s", (t) => expect(lerValorDoVale(t)).toBeNull());
  it("monta o corpo sem o que é da tela", () => {
    expect(valesNoCorpo([])).toBeUndefined();
    expect(valesNoCorpo([{ id: "a", valor: 100, paraQuem: "Marina" }, { id: "b", valor: 50, paraQuem: null }]))
      .toEqual([{ valor: 100, para_quem: "Marina" }, { valor: 50 }]);
    expect(limparParaQuem("  Marina   Souza ")).toBe("Marina Souza");
    expect(limparParaQuem("  ")).toBeNull();
  });
  it("venda guardada estragada não vira vale", () => {
    expect(valesValidos([{ id: "a", valor: 100 }, { valor: 1 }, null, { id: "b", valor: -1 }])).toEqual([{ id: "a", valor: 100, paraQuem: null }]);
    expect(valesValidos("x")).toEqual([]);
  });
});

describe("usar", () => {
  it("no máximo o saldo e o que falta pagar", () => {
    expect(quantoUsar(100, 91.9)).toBe(91.9);
    expect(quantoUsar(100, 120)).toBe(100);
    expect(quantoUsar(100, 120, 40)).toBe(40);
    expect(quantoUsar(100, 30, 40)).toBe(30);
    expect(quantoUsar(100, 0)).toBe(0);
  });
  it("dois vales na mesma venda", () => {
    const vales = [uso(100), uso(50)];
    expect(repartirVales(vales, 120)).toEqual([100, 20]);
    expect(pagamentosDosVales(vales, [100, 0])).toEqual([
      { method: "vale_presente", value: 100, codigo: "VP-ABCD-2345", aceitar_vencido: false },
    ]);
  });
});

describe("recusas e textos", () => {
  it("cada recusa vira o seu aviso", () => {
    expect(avisoDoErro({ data: { code: "VALE_DE_OUTRA_LOJA", loja: "Centro" } })).toEqual({ tipo: "outra_loja", loja: "Centro" });
    expect(avisoDoErro({ data: { code: "VALE_SEM_SALDO", usado_em: "2026-12-02" } })).toEqual({ tipo: "sem_saldo", usadoEm: "2026-12-02" });
    expect(avisoDoErro({ data: { code: "VALE_NAO_ENCONTRADO" } })).toEqual({ tipo: "nao_encontrado" });
    expect(avisoDoErro({ isNetworkError: true, code: "network", data: null })).toEqual({ tipo: "sem_internet" });
    expect(avisoDoErro({ data: { code: "VALE_MUITAS_TENTATIVAS", error: "Espere" } })).toEqual({ tipo: "erro", mensagem: "Espere" });
  });
  it("textos do mockup", () => {
    expect(TEXTOS_DO_VALE.saldo(100, "Marina")).toBe("R$ 100,00 de saldo · Para Marina");
    expect(TEXTOS_DO_VALE.linhaDoCarrinho("Marina", "2027-12-22")).toBe("Para Marina · válido até 22/12/2027");
    expect(TEXTOS_DO_VALE.linhaDoCarrinho(null, "2027-12-22")).toBe("Válido até 22/12/2027");
    expect(TEXTOS_DO_VALE.semSaldo("2026-12-02")).toBe("Não há saldo. Usado por inteiro em 02/12/2026.");
  });
});
