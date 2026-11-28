// ============================================================
// Telas do Aniversário, Venda+ e Crediário (26/11/2026).
//
// Seguram: o corte ("Cabem N de M", quem fica de fora), "Trazer N do
// Venda+", o botão de mandar travado em toda dúvida, as escolhas lidas do
// contrato do agente B e a ausência da Reativação no bloco Conexão.
// ============================================================
import React from "react";
import { Linking } from "react-native";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/hooks/useClientesPrevia", () => ({ useClientesPrevia: () => [] }));

import { waCorte, trazerDoVendaMais, quantoTrazer, podeMandarNovidades } from "@/components/whatsapp/waCorte";
import {
  alternarPonto, chaveDoPresente, lerPontos, lerQuando, modeloDoAniversario, modeloDaVenda, patchDePresente, quandoPermitido,
  presenteDaChave, rotuloDoPresente,
} from "@/components/whatsapp/waAutomaticaConfig";
import { renderizar, tokensDe } from "@/components/whatsapp/waMensagem";
import { DIVISAO_PADRAO, lerAutomaticas } from "@/components/whatsapp/waDivisao";
import { waSaldoInfo } from "@/components/whatsapp/waSaldo";

const zero = { aniversario: 0, venda_mais: 0, crediario: 0 };
const pessoa = (nome: string) => ({ nome, detalhe: "R$ 100 em compras" });

function publico(over: any = {}) {
  return {
    elegiveis: 7, cabem: 4, ordem: "quem mais compra primeiro",
    vao: ["Ana", "Marta", "Cris", "Bia"].map(pessoa),
    ficam_guardados: 3, guardados: ["Lia", "Duda"].map(pessoa),
    falta_para_todos: 3, ...over,
  };
}

describe("waCorte", () => {
  it("lê o corte do servidor", () => {
    const c = waCorte(publico(), 4)!;
    expect(c.total).toBe(7);
    expect(c.cabem).toBe(4);
    expect(c.cabeTodos).toBe(false);
    expect(c.faltam).toBe(3);
    expect(c.recebem.map((p) => p.nome)).toEqual(["Ana", "Marta", "Cris", "Bia"]);
    expect(c.ficam.length).toBe(2);
    expect(c.alemDaLista).toBe(1); // 3 guardados, 2 listados
  });

  it("nunca promete mais do que sobra de novidades", () => {
    expect(waCorte(publico(), 2)!.cabem).toBe(2);
    expect(waCorte(publico(), 2)!.recebem.length).toBe(2);
    // aniversário: 2 novidades por pessoa
    expect(waCorte(publico({ novidades_por_pessoa: 2 }), 5)!.cabem).toBe(2);
  });

  it("número torto bloqueia", () => {
    expect(waCorte(null)).toBeNull();
    expect(waCorte({ elegiveis: "7", cabem: 4 } as any)).toBeNull();
    expect(waCorte({ elegiveis: 7 } as any)).toBeNull();
  });

  it("cabe todo mundo", () => {
    const c = waCorte(publico({ elegiveis: 3, cabem: 3, falta_para_todos: 0, ficam_guardados: 0, guardados: [] }), 4)!;
    expect(c.cabeTodos).toBe(true);
    expect(c.faltam).toBe(0);
  });
});

describe("Trazer do Venda+", () => {
  const div = { aniversario: 4, venda_mais: 4, crediario: 2 };
  it("tira do Venda+ e dá ao destino", () => {
    expect(trazerDoVendaMais(div, zero, "aniversario", 3)).toEqual({ aniversario: 7, venda_mais: 1, crediario: 2 });
  });
  it("não tira o que o Venda+ já usou", () => {
    expect(trazerDoVendaMais(div, { ...zero, venda_mais: 3 }, "aniversario", 3)).toBeNull();
    expect(trazerDoVendaMais(div, zero, "venda_mais", 1)).toBeNull();
    expect(trazerDoVendaMais(div, zero, "aniversario", 0)).toBeNull();
  });
  it("quantoTrazer: só quando falta e o Venda+ tem de sobra", () => {
    const c = waCorte(publico(), 4);
    expect(quantoTrazer(c, div, zero, "aniversario")).toBe(3);
    expect(quantoTrazer(c, { ...div, venda_mais: 2 }, zero, "aniversario")).toBe(0);
    expect(quantoTrazer(null, div, zero, "aniversario")).toBe(0);
  });
});

describe("podeMandarNovidades", () => {
  const c = waCorte(publico(), 4);
  const bk2 = (b: string, total: number, usado: number, over: any = {}) => ({ bucket: b, total, usado, restante: total - usado, renova_em: "2027-01-01", esgotado: total === usado, ...over });
  const mk = (n: number, numero: any = { em_atencao: false }) => waSaldoInfo({
    ativo: true, mes: "2026-12", plano: { renova: true }, numero,
    saldos: { novidades: bk2("novidades", 10, n), avisos: bk2("avisos", 100, 0), aurinha: bk2("aurinha", 80, 0) },
  } as any, new Date(2026, 11, 1));
  const st: any = { connected: true, quality_rating: "GREEN" };
  const base = { aceiteEm: "2026-12-01", saldo: mk(0), status: st, corte: c };
  it("libera só com tudo certo", () => {
    expect(podeMandarNovidades(base).pode).toBe(true);
  });
  it("trava em toda dúvida, inclusive saldo ou status nulos", () => {
    expect(podeMandarNovidades({ ...base, aceiteEm: null }).pode).toBe(false);
    expect(podeMandarNovidades({ ...base, saldo: null }).pode).toBe(false);
    expect(podeMandarNovidades({ ...base, status: null }).pode).toBe(false);
    expect(podeMandarNovidades({ ...base, saldo: mk(10) }).pode).toBe(false); // esgotado
    expect(podeMandarNovidades({ ...base, corte: null }).pode).toBe(false);
    expect(podeMandarNovidades({ ...base, corte: waCorte(publico({ cabem: 0 }), 4) }).pode).toBe(false);
  });
  it("número em atenção, pelo saldo OU pelo status", () => {
    expect(podeMandarNovidades({ ...base, saldo: mk(0, { em_atencao: true, motivo: "QUALIDADE" }) }).pode).toBe(false);
    expect(podeMandarNovidades({ ...base, status: { ...st, quality_rating: "YELLOW" } }).pode).toBe(false);
  });
});

describe("escolhas do contrato do B", () => {
  it("presente: percent/fixed/null", () => {
    expect(chaveDoPresente({ tipo: "percent", valor: 10 })).toBe("percent-10");
    expect(chaveDoPresente({ tipo: "fixed", valor: 20 })).toBe("fixed-20");
    expect(chaveDoPresente(null)).toBe("nenhum");
    expect(chaveDoPresente({ tipo: "percent", valor: 99 })).toBeNull(); // desconhecido: nada marcado
    expect(presenteDaChave("nenhum")).toBeNull();
    expect(presenteDaChave("percent-15")).toEqual({ tipo: "percent", valor: 15 });
    expect(rotuloDoPresente({ tipo: "fixed", valor: 20 })).toBe("R$ 20 de desconto");
    expect(rotuloDoPresente(null)).toBeNull();
  });

  it("quando sai: uma mensagem, a lojista escolhe; sem presente só no dia", () => {
    expect(lerQuando("3_dias_antes")).toBe("3_dias_antes");
    expect(lerQuando("3_dias_depois")).toBeNull(); // o passo "3 dias depois" não existe mais
    expect(lerQuando(undefined)).toBeNull();
    expect(quandoPermitido("7_dias_antes", true)).toBe(true);
    expect(quandoPermitido("7_dias_antes", false)).toBe(false);
    expect(quandoPermitido("no_dia", false)).toBe(true);
    // tirar o presente leva o "quando" de volta para "no dia" no mesmo envio
    expect(patchDePresente("nenhum", "3_dias_antes")).toEqual({ presente: null, quando: "no_dia" });
    expect(patchDePresente("nenhum", "no_dia")).toEqual({ presente: null });
    expect(patchDePresente("percent-15", "7_dias_antes")).toEqual({ presente: { tipo: "percent", valor: 15 } });
  });

  it("pontos da cobrança e chaves de modelo", () => {
    const p = lerPontos({ antes3: true, dia: true, depois1: true, depois7: false, depois15: false })!;
    expect(alternarPonto(p, "depois7").depois7).toBe(true);
    expect(lerPontos({ antes3: true })).toBeNull();
    expect(modeloDoAniversario("direto", true)).toBe("aniv_direto_com");
    expect(modeloDoAniversario("direto", true, "7_dias_antes")).toBe("aniv_antes");
    expect(modeloDaVenda("sumiu", false)).toBe("venda_sumiu_sem");
  });

  it("renderiza {Campo} com o valor ou o exemplo", () => {
    expect(tokensDe("Oi, {Nome}. Vence {Vencimento}.")).toEqual(["Nome", "Vencimento"]);
    expect(renderizar("Oi, {Nome}.", { Nome: "Ana" })).toBe("Oi, Ana.");
    expect(renderizar("Oi, {Nome}.", {})).toBe("Oi, Marta.");
  });
});

// ── Telas ──────────────────────────────────────────────────
const mockPub: any = { current: null };
const mockModelos: any = { current: null };
jest.mock("@/hooks/useWaAutomatica", () => ({
  useWaPublico: () => mockPub.current,
  useWaModelos: () => mockModelos.current,
}));

import { AniversarioConfig } from "@/components/whatsapp/AniversarioConfig";
import { AutomaticasCard } from "@/components/whatsapp/AutomaticasCard";
import { VendaMaisConfig } from "@/components/whatsapp/VendaMaisConfig";
import { CrediarioConfig } from "@/components/whatsapp/CrediarioConfig";

function respostaAuto(over: any = {}) {
  return {
    mes: "2026-12", aceite_novidades_em: "2026-12-01T00:00:00Z",
    novidades: { total: 10, livres: 10, divisao: DIVISAO_PADRAO, usadas: zero, sem_dono: 0 },
    automaticas: [
      { key: "aniversario", ligada: false, livres: 4, config: { tom: "carinhoso", presente: { tipo: "percent", valor: 10 }, quando: "no_dia" } },
      { key: "venda_mais", ligada: false, livres: 4, config: { segmento: "sumindo", presente: { tipo: "fixed", valor: 20 }, automatico: false } },
      { key: "crediario_cobrar", ligada: false, config: { pontos: { antes3: true, dia: true, depois1: true, depois7: false, depois15: false } } },
      { key: "crediario_vender", ligada: false, livres: 2, config: { dia_do_mes: 10, presente: null } },
    ],
    ...over,
  };
}
function auto(resp: any = respostaAuto(), over: any = {}) {
  return {
    info: lerAutomaticas(resp), carregando: false, falhou: false, salvando: false, erro: null,
    recarregar: jest.fn(), ajustar: jest.fn(), aplicarDivisao: jest.fn(() => Promise.resolve(true)),
    ligar: jest.fn(() => Promise.resolve({ ok: true, code: null })),
    salvarConfig: jest.fn(() => Promise.resolve({ ok: true, code: null })), ...over,
  } as any;
}
function pubHook(pub: any, over: any = {}) {
  return {
    publico: pub, corte: waCorte(pub, 4), carregando: false, falhou: false, enviando: false, erro: null, enviado: null,
    recarregar: jest.fn(), enviarAgora: jest.fn(() => Promise.resolve(true)), ...over,
  };
}
const modelosHook = (lista: any[]) => ({ modelos: lista, carregando: false, recarregar: jest.fn() });
const achar = (t: any, id: string) => t.root.findAllByProps({ testID: id })[0];
const toque = (t: any, id: string) => {
  const els = t.root.findAllByProps({ testID: id });
  const e = els.find((x: any) => typeof x.props.onPress === "function") || els[0];
  return e.props.onPress();
};
const tem = (t: any, id: string) => t.root.findAllByProps({ testID: id }).length > 0;
const textos = (t: any) => JSON.stringify(t.toJSON()).replace(/","/g, "");
const bk = (bucket: string, total: number, usado: number) => ({ bucket, total, usado, restante: total - usado, renova_em: "2027-01-01", baixo: false, esgotado: total === usado });
const mkSaldo = (n: number, a: number, r: number) => waSaldoInfo({
  ativo: true, mes: "2026-12", plano: { renova: true }, numero: { em_atencao: false },
  saldos: { novidades: bk("novidades", 10, n), avisos: bk("avisos", 100, a), aurinha: bk("aurinha", 80, r) },
} as any, new Date(2026, 11, 1));
const saldo = mkSaldo(0, 28, 0);
const statusOk: any = { connected: true, marketing_consent_at: "2026-12-01", quality_rating: "GREEN" };

describe("AniversarioConfig", () => {
  beforeEach(() => {
    mockPub.current = pubHook(publico());
    mockModelos.current = modelosHook([{ key: "aniv_carinhoso_com", automatica: "aniversario", titulo: "x", texto_em_uso: "Feliz aniversário, {Nome}. A {Nome da loja} te dá {Presente}." }]);
  });

  it("mostra Cabem 4 de 7, quem fica de fora e Trazer 3 do Venda+", () => {
    const t = renderer.create(<AniversarioConfig companyId="c" auto={auto()} lojaNome="Lume Moda" />);
    expect(textos(t)).toContain("Cabem 4 de 7.");
    expect(t.root.findAllByProps({ testID: "wa-aniv-fora" }).length).toBe(2);
    expect(achar(t, "wa-aniv-trazer")).toBeTruthy();
    expect(textos(t)).toContain("Trazer 3 do Venda+");
    expect(textos(t)).toContain("Presente para Ana"); // concordancia: nao "Presente da Ana"
    expect(textos(t)).not.toContain("Presente da");
    expect(textos(t)).toContain("Feliz aniversário, Ana. A Lume Moda te dá 10% de desconto.");
  });

  it("Trazer manda a divisão nova (Venda+ cede 3)", async () => {
    const a = auto();
    const t = renderer.create(<AniversarioConfig companyId="c" auto={a} lojaNome="Lume" />);
    await act(async () => { achar(t, "wa-aniv-trazer").props.onPress(); });
    expect(a.aplicarDivisao).toHaveBeenCalledWith({ aniversario: 7, venda_mais: 1, crediario: 2 });
  });

  it("escolhas gravam no servidor, inclusive o quando", async () => {
    const a = auto();
    const t = renderer.create(<AniversarioConfig companyId="c" auto={a} lojaNome="Lume" />);
    await act(async () => { achar(t, "wa-aniv-tom-direto").props.onPress(); });
    expect(a.salvarConfig).toHaveBeenCalledWith("aniversario", { tom: "direto" });
    await act(async () => { achar(t, "wa-aniv-presente-nenhum").props.onPress(); });
    expect(a.salvarConfig).toHaveBeenCalledWith("aniversario", { presente: null });
    a.salvarConfig.mockClear();
    a.salvarConfig.mockClear();
    await act(async () => { toque(t, "wa-aniv-quando-7_dias_antes"); });
    expect(a.salvarConfig).toHaveBeenCalledWith("aniversario", { quando: "7_dias_antes" });
    // tirar o presente com "antes" escolhido leva o quando junto
    const antes = auto(respostaAuto({ automaticas: respostaAuto().automaticas.map((x: any) => x.key === "aniversario" ? { ...x, config: { ...x.config, quando: "3_dias_antes" } } : x) }));
    const t2 = renderer.create(<AniversarioConfig companyId="c" auto={antes} lojaNome="" />);
    await act(async () => { achar(t2, "wa-aniv-presente-nenhum").props.onPress(); });
    expect(antes.salvarConfig).toHaveBeenCalledWith("aniversario", { presente: null, quando: "no_dia" });
  });

  it("sem leitura do servidor, trava", () => {
    const t = renderer.create(<AniversarioConfig companyId="c" auto={auto(null as any, { info: null })} lojaNome="" />);
    expect(tem(t, "wa-aniv-indisponivel")).toBe(true);
  });
});

describe("VendaMaisConfig", () => {
  beforeEach(() => {
    mockPub.current = pubHook(publico({ elegiveis: 14, cabem: 4, fora: { recebeu_ha_menos_de_7_dias: 2, pediu_para_nao_receber: 1, sem_telefone: 1 } }));
    mockModelos.current = modelosHook([]);
  });

  it("botão ativo só com tudo certo e manda pelo servidor", async () => {
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    expect(textos(t)).toContain("Mandar para as 4 que mais compravam");
    expect(textos(t)).toContain("2 receberam novidade há menos de 7 dias");
    expect(achar(t, "wa-venda-enviar").props.disabled).toBe(false);
    await act(async () => { achar(t, "wa-venda-enviar").props.onPress(); });
    expect(mockPub.current.enviarAgora).toHaveBeenCalled();
  });

  it("travado sem aceite, com número em atenção e com novidades esgotadas", () => {
    const sem = auto(respostaAuto({ aceite_novidades_em: null }));
    expect(achar(renderer.create(<VendaMaisConfig companyId="c" auto={sem} saldo={saldo} status={statusOk} lojaNome="" />), "wa-venda-enviar").props.disabled).toBe(true);
    const atencao = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={{ ...statusOk, quality_rating: "YELLOW" }} lojaNome="" />);
    expect(achar(atencao, "wa-venda-enviar").props.disabled).toBe(true);
    const sEsg = mkSaldo(10, 0, 0);
    const esg = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sEsg} status={statusOk} lojaNome="" />);
    expect(achar(esg, "wa-venda-enviar").props.disabled).toBe(true);
  });

  it("com saldo nulo o botão fica travado", () => {
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={null} status={statusOk} lojaNome="" />);
    expect(achar(t, "wa-venda-enviar").props.disabled).toBe(true);
    expect(textos(t)).toContain("Não consegui ler o saldo agora.");
  });

  it("bolha com nome real: campo sem valor sai como [Campo], nunca exemplo de outra pessoa", () => {
    mockModelos.current = modelosHook([{ key: "venda_sumindo_com", automatica: "venda_mais", titulo: "x", texto_em_uso: "Oi, {Nome}. Sua última compra: {Última compra}. Use até {Validade}." }]);
    mockPub.current = pubHook(publico({ vao: ["Ana", "Marta", "Cris", "Bia"].map((n) => ({ ...pessoa(n), ultima_peca: "o vestido verde" })) }));
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    // A validade é calculada (envio + 15 dias); o trecho da última compra é a peça da cliente, nunca removido.
    expect(textos(t)).toMatch(/Oi, Ana\. Sua última compra: o vestido verde\. Use até \d{2}\/\d{2}\./);
    expect(textos(t)).not.toContain("[Última compra]");
    expect(textos(t)).not.toContain("[Validade]");
    expect(textos(t)).not.toContain("Vestido Verde");
    expect(textos(t)).toContain("Como chega para Ana");
  });

  it("sem nome real, diz que é cliente de exemplo", () => {
    mockPub.current = pubHook(publico({ vao: [] }), { corte: waCorte(publico({ vao: [] }), 4) });
    mockModelos.current = modelosHook([{ key: "venda_sumindo_com", automatica: "venda_mais", titulo: "x", texto_em_uso: "Oi, {Nome}." }]);
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    expect(textos(t)).toContain("cliente de exemplo");
    expect(textos(t)).toContain("Oi, Marta.");
  });

  it("sem prévia do servidor, trava o envio", () => {
    mockPub.current = pubHook(null);
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="" />);
    expect(achar(t, "wa-venda-enviar").props.disabled).toBe(true);
    expect(tem(t, "wa-venda-previa-indisponivel")).toBe(true);
  });

  it("acabou: diz quando volta", () => {
    const resp = respostaAuto();
    resp.automaticas[1].livres = 0;
    mockPub.current = pubHook(publico({ elegiveis: 14, cabem: 0, vao: [] }), { corte: waCorte(publico({ elegiveis: 14, cabem: 0, vao: [] }), 0) });
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto(resp)} saldo={saldo} status={statusOk} lojaNome="" />);
    expect(tem(t, "wa-venda-acabou")).toBe(true);
    expect(tem(t, "wa-venda-enviar")).toBe(false);
  });
});

describe("CrediarioConfig", () => {
  beforeEach(() => {
    mockPub.current = pubHook(publico({ elegiveis: 11, cabem: 2, vao: ["Cris", "Ana Paula"].map(pessoa), amanha: { saem: 3, itens: [{ nome: "Marta Lins", detalhe: "parcela 2 de 4", ponto: "3 dias antes" }] }, fora_lista: [{ nome: "Duda Reis", motivo: "SEM_TELEFONE" }] }), {
      corte: waCorte(publico({ elegiveis: 11, cabem: 2, vao: ["Cris", "Ana Paula"].map(pessoa) }), 2),
    });
    mockModelos.current = modelosHook([
      { key: "cred_antes", automatica: "crediario", titulo: "Antes do vencimento", texto_em_uso: "Oi, {Nome}.", estado: "PRONTA" },
      { key: "cred_atraso", automatica: "crediario", titulo: "Em atraso", texto_em_uso: "Oi.", texto_novo: "Oi, novo.", estado: "EM_APROVACAO" },
      { key: "cred_oferta", automatica: "crediario", titulo: "Oferta", texto_em_uso: "Oi, {Nome}. Você tem {Limite livre} livres.", estado: "NAO_APROVADA", motivo: "O texto parece propaganda." },
    ]);
  });

  it("cobrar, vender e mensagens", () => {
    const t = renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    const x = textos(t);
    // régua desligada: "Se ligar, ..."; ligada: "Amanhã, às 9h, ..."
    expect(x).toContain("Se ligar, amanhã às 9h saem 3 avisos");
    expect(x).toContain("1 cliente fica de fora: Duda Reis (sem telefone)");
    expect(x).toContain("11 clientes pagam em dia e têm limite livre");
    expect(x).toContain("Cabem 2 de 11.");
    expect(x).toContain("Mandar para as 2 agora");
    expect(x).toContain("72 de 100 livres");
    expect(x).toContain("Começa a valer em algumas horas");
    expect(x).toContain("Até lá, vai este:");
    expect(x).toContain("O texto parece propaganda. O texto atual continua valendo.");
  });

  it("pontos da cobrança gravam; a cobrança não pergunta aceite", async () => {
    const a = auto(respostaAuto({ aceite_novidades_em: null }));
    const t = renderer.create(<CrediarioConfig companyId="c" auto={a} saldo={saldo} status={statusOk} lojaNome="" />);
    await act(async () => { toque(t, "wa-cred-ponto-depois7"); });
    expect(a.salvarConfig).toHaveBeenCalledWith("crediario_cobrar", { pontos: { antes3: true, dia: true, depois1: true, depois7: true, depois15: false } });
    await act(async () => { await toque(t, "wa-cred-cobrar-liga"); });
    expect(a.ligar).toHaveBeenCalledWith("crediario_cobrar", true);
    expect(tem(t, "wa-auto-aceite")).toBe(false);
  });

  it("enviar a oferta: manda pelo servidor", async () => {
    const t = renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="" />);
    await act(async () => { achar(t, "wa-cred-enviar").props.onPress(); });
    expect(mockPub.current.enviarAgora).toHaveBeenCalled();
  });

  it("Editar aparece nos prontos; no não aprovado 'Ajustar para mim' e 'Ficar com o da Aura'; nunca em aprovação", () => {
    const t2 = renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="" />);
    expect(tem(t2, "wa-modelo-cred_antes-editar")).toBe(true);
    expect(tem(t2, "wa-modelo-cred_atraso-editar")).toBe(false);
    expect(tem(t2, "wa-modelo-cred_oferta-editar")).toBe(true);
    expect(tem(t2, "wa-modelo-cred_oferta-restaurar")).toBe(true);
    expect(textos(t2)).toContain("Ajustar para mim");
    expect(textos(t2)).toContain("Ficar com o da Aura");
  });
});

// ── QA com dados reais (27/11): singular, nomes dos pontos, mês, zero aptos, texto de exemplo ──
import { nomeDoPonto, mesPorExtenso, textoSemCampo } from "@/components/whatsapp/waRotulos";

describe("waRotulos", () => {
  it("pontos da régua: o código vira frase, para qualquer número", () => {
    expect(nomeDoPonto("depois1")).toBe("1 dia depois");
    expect(nomeDoPonto("depois7")).toBe("7 dias depois");
    expect(nomeDoPonto("antes3")).toBe("3 dias antes");
    expect(nomeDoPonto("antes1")).toBe("1 dia antes");
    expect(nomeDoPonto("depois30")).toBe("30 dias depois");
    expect(nomeDoPonto("dia")).toBe("no dia");
    expect(nomeDoPonto("3 dias antes")).toBe("3 dias antes");
    expect(nomeDoPonto("coisa9")).toBe(""); // código desconhecido nunca aparece cru
    expect(nomeDoPonto(undefined)).toBe("");
  });
  it("mês por extenso, nunca a data ISO", () => {
    expect(mesPorExtenso("2026-08-12")).toBe("agosto");
    expect(mesPorExtenso("2026-08-12T10:00:00Z")).toBe("agosto");
    expect(mesPorExtenso("2026-12")).toBe("dezembro");
    expect(mesPorExtenso("Agosto")).toBe("agosto");
    expect(mesPorExtenso("12/08")).toBeNull();
    expect(mesPorExtenso(null)).toBeNull();
  });
  it("tira o campo sem valor junto com a pontuação que o puxa", () => {
    expect(textoSemCampo("Oi. Sua última compra na Lume: {Última compra}. Chegou novidade.", "Última compra"))
      .toBe("Oi. Sua última compra na Lume. Chegou novidade.");
    expect(textoSemCampo("Foi em agosto: {Última compra}. Muita coisa chegou.", "Última compra")).toBe("Foi em agosto. Muita coisa chegou.");
  });
});

describe("QA real: Venda+", () => {
  const vendaModelo = { key: "venda_sumindo_com", automatica: "venda_mais", titulo: "x", texto_em_uso: "Oi, {Nome}. Faz um mês da sua última compra na {Nome da loja}: {Última compra}. Foi em {Mês da última compra}. Use até {Validade}." };
  const um = (extra: any = {}) => pubHook(publico({ elegiveis: 1, cabem: 1, vao: [{ nome: "Armand Silva", detalhe: "R$ 100", ...extra }], guardados: [], ficam_guardados: 0, falta_para_todos: 0 }));
  it("usa ultima_peca e o mês por extenso (a data ISO nunca aparece)", () => {
    mockPub.current = um({ ultima_peca: "o vestido verde", ultima_compra: "2026-08-12" });
    mockModelos.current = modelosHook([vendaModelo]);
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    const x = textos(t);
    expect(x).toContain("Oi, Armand. Faz um mês da sua última compra na Lume: o vestido verde. Foi em agosto.");
    expect(x).not.toContain("2026-08");
  });
  it("sem ultima_peca, a cliente NÃO entra (o texto aprovado nunca perde o trecho): fica fora e conta no motivo", () => {
    mockPub.current = um({ ultima_compra: "2026-08-12" });
    mockModelos.current = modelosHook([vendaModelo]);
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    const x = textos(t);
    expect(tem(t, "wa-venda-recebe")).toBe(false);
    expect(x).toContain("1 sem a peça da última compra");
    expect(x).not.toContain("Oi, Armand");
    expect(x).not.toContain("2026-08");
    expect(x).toContain("Como chega (cliente de exemplo)"); // sem ninguém completa, o exemplo, marcado como exemplo
    expect(achar(t, "wa-venda-enviar").props.disabled).toBe(true);
  });
  it("o contador do servidor (fora.sem_a_peca_da_ultima_compra) vale; não conta a mesma cliente duas vezes", () => {
    mockPub.current = pubHook(publico({ elegiveis: 2, cabem: 1, vao: [{ nome: "Bia Torres", detalhe: "", ultima_peca: "a blusa", ultima_compra: "2026-08-12" }], guardados: [], ficam_guardados: 1, falta_para_todos: 1, fora: { recebeu_ha_menos_de_7_dias: 0, pediu_para_nao_receber: 0, sem_telefone: 0, sem_a_peca_da_ultima_compra: 3 } }));
    mockModelos.current = modelosHook([vendaModelo]);
    const x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("3 sem a peça da última compra");
    expect(x).toContain("Oi, Bia.");
    // o servidor mandou o contador (3) e uma cliente da lista também está sem a peça: continua 3, não 4
    mockPub.current = pubHook(publico({ elegiveis: 3, cabem: 2, vao: [{ nome: "Bia Torres", detalhe: "", ultima_peca: "a blusa", ultima_compra: "2026-08-12" }, { nome: "Armand Silva", detalhe: "", ultima_compra: "2026-08-12" }], guardados: [], ficam_guardados: 0, falta_para_todos: 0, fora: { recebeu_ha_menos_de_7_dias: 0, pediu_para_nao_receber: 0, sem_telefone: 0, sem_a_peca_da_ultima_compra: 3 } }));
    const y = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(y).toContain("3 sem a peça da última compra");
    expect(y).not.toContain("4 sem a peça da última compra");
    // um contador antigo/inexistente não é lido
    expect(y).not.toContain("sem_peca_ultima_compra");
  });
  it("o texto do que fica guardado respeita o singular e o zero", () => {
    mockModelos.current = modelosHook([{ ...vendaModelo, texto_em_uso: "Oi, {Nome}." }]);
    mockPub.current = pubHook(publico({ elegiveis: 2, cabem: 1, vao: [{ nome: "Armand Silva", detalhe: "" }], guardados: [], ficam_guardados: 1, falta_para_todos: 1 }));
    let x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("Vai 1 cliente, a que mais comprava. A outra fica guardada");
    mockPub.current = pubHook(publico({ elegiveis: 3, cabem: 0, vao: [], guardados: [], ficam_guardados: 3, falta_para_todos: 3 }));
    x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).not.toContain("Vão as 0");
    expect(x).toContain("As 3 ficam guardadas");
  });
  it("singular: 1 pode receber, Mandar para Armand, Usa 1 novidade, Como chega para Armand", () => {
    mockPub.current = um({ ultima_peca: "a blusa", ultima_compra: "2026-08-12" });
    mockModelos.current = modelosHook([vendaModelo]);
    const x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("1 pode receber");
    expect(x).not.toContain("1 podem receber");
    expect(x).toContain("Mandar para Armand");
    expect(x).not.toContain("Mandar para as 1");
    expect(x).toContain("Usa 1 novidade do Venda+");
    expect(x).not.toContain("1 novidades");
    expect(x).toContain("Como chega para Armand");
    expect(x).not.toContain("Como a Armand vê");
  });
  it("o cartão do grupo mostra o TOTAL do grupo; 'podem receber' é o que sobra depois dos descontos", () => {
    mockModelos.current = modelosHook([vendaModelo]);
    // 14 aptos + 2 recentes + 1 SAIR + 1 sem telefone = 18 no grupo (como no artboard)
    mockPub.current = pubHook(publico({ elegiveis: 14, cabem: 4, vao: ["Ana", "Marta", "Cris", "Bia"].map((n) => ({ nome: n, detalhe: "", ultima_peca: "o vestido", ultima_compra: "2026-08-12" })), guardados: [], ficam_guardados: 10, fora: { recebeu_ha_menos_de_7_dias: 2, pediu_para_nao_receber: 1, sem_telefone: 1 } }));
    let x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("18 clientes. A melhor hora de chamar.");
    expect(x).toContain("14 podem receber");
    // uma cliente sem a peça: o grupo tem 1 cliente (não 0) e 0 podem receber
    mockPub.current = um({ ultima_compra: "2026-08-12" });
    x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("1 cliente. A melhor hora de chamar.");
    expect(x).toContain("0 podem receber");
    expect(x).toContain("1 sem a peça da última compra");
  });
  it("a peça do exemplo tem o mesmo formato da real (com artigo e minúscula)", () => {
    mockModelos.current = modelosHook([vendaModelo]);
    mockPub.current = pubHook(publico({ elegiveis: 0, cabem: 0, vao: [], guardados: [], ficam_guardados: 0, falta_para_todos: 0 }));
    const x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("Como chega (cliente de exemplo)");
    expect(x).toContain("na Lume: o vestido verde.");
    expect(x).not.toContain("Vestido Verde");
  });
  it("de 2 em diante: Mandar para as N que mais compravam", () => {
    mockPub.current = pubHook(publico({ elegiveis: 6, cabem: 4, vao: ["Ana", "Marta", "Cris", "Bia"].map((n) => ({ nome: n, detalhe: "", ultima_peca: "o vestido", ultima_compra: "2026-08-12" })) }));
    mockModelos.current = modelosHook([vendaModelo]);
    const x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("Mandar para as 4 que mais compravam");
    expect(x).toContain("Usa 4 novidades do Venda+");
  });
});

describe("QA real: Crediário", () => {
  const pub0 = (over: any = {}) => pubHook(publico({ elegiveis: 0, cabem: 0, vao: [], guardados: [], ficam_guardados: 0, falta_para_todos: 0, ...over }));
  beforeEach(() => {
    mockModelos.current = modelosHook([
      { key: "cred_antes", automatica: "crediario", titulo: "Antes do vencimento", texto_em_uso: "Oi, {Nome}. A parcela {Parcela} vence {Vencimento}: {Valor}.", estado: "PRONTA" },
      { key: "cred_oferta", automatica: "crediario", titulo: "Oferta", texto_em_uso: "Oi, {Nome}. Você tem {Limite livre} livres.", estado: "PRONTA" },
    ]);
  });
  it("Cobrar: 'depois1' vira '1 dia depois'; régua desligada fala 'Se ligar', ligada fala 'Amanhã'", () => {
    mockPub.current = pub0({ amanha: { saem: 1, itens: [{ nome: "Marta Lins", detalhe: "parcela 2 de 10", ponto: "depois1" }] } });
    const off = textos(renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(off).toContain("Se ligar, amanhã às 9h sai 1 aviso");
    expect(off).toContain("parcela 2 de 10 · 1 dia depois");
    expect(off).not.toContain("· depois1");
    const ligada = auto(respostaAuto({ automaticas: respostaAuto().automaticas.map((x: any) => x.key === "crediario_cobrar" ? { ...x, ligada: true } : x) }));
    const on = textos(renderer.create(<CrediarioConfig companyId="c" auto={ligada} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(on).toContain("Amanhã, às 9h, sai 1 aviso");
    expect(on).not.toContain("Se ligar");
  });
  it("conexão caída: cada automática ligada fica 'Pausada até reconectar'; as desligadas seguem 'Desligado'", () => {
    const ligadas = auto(respostaAuto({ automaticas: respostaAuto().automaticas.map((x: any) => (x.key === "aniversario" || x.key === "crediario_cobrar" ? { ...x, ligada: true } : x)) }));
    const pausadas = renderer.create(<AutomaticasCard auto={ligadas} companyId="c" pausada />);
    expect(achar(pausadas, "wa-auto-estado-aniversario").props.children).toBe("Pausada até reconectar");
    expect(achar(pausadas, "wa-auto-estado-crediario_cobrar").props.children).toBe("Pausada até reconectar");
    expect(achar(pausadas, "wa-auto-estado-venda_mais").props.children).toContain("Desligado");
    const normais = renderer.create(<AutomaticasCard auto={ligadas} companyId="c" />);
    expect(String(achar(normais, "wa-auto-estado-aniversario").props.children)).toContain("Ligado");
    expect(JSON.stringify(normais.toJSON())).not.toContain("Pausada até reconectar");
  });

  it("Vender com 0 aptos: sem botão, sem 'Cabe todo mundo', exemplo marcado como exemplo", () => {
    mockPub.current = pub0();
    const t = renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    const x = textos(t);
    expect(x).toContain("Nenhum cliente com limite livre agora");
    expect(x).not.toContain("Cabe todo mundo");
    expect(x).not.toContain("Mandar para as 0");
    expect(tem(t, "wa-cred-enviar")).toBe(false);
    expect(x).toContain("Como chega (cliente de exemplo)");
  });
  it("Vender com 1 apto: título e botão no singular, prévia com o primeiro apto real", () => {
    mockPub.current = pubHook(publico({ elegiveis: 1, cabem: 1, vao: [{ nome: "Armand Silva", detalhe: "paga em dia", limite_livre: 480 }], guardados: [], ficam_guardados: 0, falta_para_todos: 0 }));
    const x = textos(renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("1 cliente paga em dia e tem limite livre");
    expect(x).toContain("Mandar para Armand agora");
    expect(x).toContain("Como chega para Armand");
    expect(x).toContain("Oi, Armand. Você tem R$ 480 livres.");
    expect(x).toContain("R$ 480 livres"); // selo
  });
  it("Mensagens: a lista mostra o texto preenchido com exemplo, sem {Campo} cru", () => {
    mockPub.current = pub0();
    const t = renderer.create(<CrediarioConfig companyId="c" auto={auto()} saldo={saldo} status={statusOk} lojaNome="Lume" />);
    const lista = textos(t);
    expect(lista).toContain("Oi, Marta. A parcela 2 de 4 vence no sábado, 30/11: R$ 120,00.");
    expect(lista).not.toContain("{Nome}");
    expect(lista).not.toContain("{Parcela}");
  });
});

describe("QA real: Aniversário no singular", () => {
  it("1 aniversariante, Cabe 1 de 1... e Como chega para", () => {
    mockPub.current = pubHook(publico({ elegiveis: 3, cabem: 1, vao: [{ nome: "Armand Silva", detalhe: "R$ 100" }], guardados: [{ nome: "Lia", detalhe: "" }], ficam_guardados: 2, falta_para_todos: 2 }));
    mockModelos.current = modelosHook([{ key: "aniv_carinhoso_com", automatica: "aniversario", titulo: "x", texto_em_uso: "Feliz aniversário, {Nome}." }]);
    const x = textos(renderer.create(<AniversarioConfig companyId="c" auto={auto()} lojaNome="Lume" />));
    expect(x).toContain("Cabe 1 de 3.");
    expect(x).toContain("Como chega para Armand");
    expect(x).not.toContain("Como a Armand vê");
  });
});
// ── Venda+, caminho grátis: as novidades acabaram e a loja não tem o adicional ──
import { linkWaMe, TEXTO_OFERTA_UMA_LINHA } from "@/components/whatsapp/waGratis";

describe("waGratis", () => {
  it("wa.me com texto codificado; telefone sem DDI ganha 55; sem telefone válido, null", () => {
    expect(linkWaMe("(11) 98765-0000", "Oi, Ana")).toBe("https://wa.me/5511987650000?text=Oi%2C%20Ana");
    expect(linkWaMe("+55 11 98765-0000", "x")).toBe("https://wa.me/5511987650000?text=x");
    expect(linkWaMe("12345", "x")).toBeNull();
    expect(linkWaMe(null, "x")).toBeNull();
    expect(TEXTO_OFERTA_UMA_LINHA).toContain("R$ 29/mês");
  });
});

describe("Venda+ caminho grátis", () => {
  const sd = (renova: boolean, usadasNov: number) => waSaldoInfo({
    ativo: true, mes: "2026-12", plano: { renova }, numero: { em_atencao: false },
    saldos: { novidades: bk("novidades", 10, usadasNov), avisos: bk("avisos", 30, 0), aurinha: bk("aurinha", 50, 0) },
  } as any, new Date(2026, 11, 1));
  const modeloV = { key: "venda_sumindo_com", automatica: "venda_mais", titulo: "x", texto_em_uso: "Oi, {Nome}. Sua última compra na {Nome da loja}: {Última compra}. Use até {Validade}." };
  const clientes = (extra: any = {}) => [
    { nome: "Armand Silva", detalhe: "R$ 100", telefone: "(11) 98765-0000", ultima_peca: "o vestido verde", ...extra },
    { nome: "Bia Torres", detalhe: "R$ 80", telefone: "11 91234-5678", ultima_peca: "a blusa de linho" },
  ];
  const pubSemSaldo = (vao: any[]) => pubHook(publico({ elegiveis: vao.length, cabem: 0, vao: [], guardados: vao, ficam_guardados: vao.length, falta_para_todos: vao.length }));
  let abrir: jest.SpyInstance;
  beforeEach(() => { abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any); mockModelos.current = modelosHook([modeloV]); });
  afterEach(() => abrir.mockRestore());

  it("esgotado e sem adicional: um toque por cliente abre o wa.me com o nome e a peça; a oferta em uma linha", async () => {
    mockPub.current = pubSemSaldo(clientes());
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 10)} status={statusOk} lojaNome="Lume" />);
    expect(tem(t, "wa-venda-gratis")).toBe(true);
    expect(tem(t, "wa-venda-enviar")).toBe(false);
    // o botão é só "Chamar"; o nome para leitor de tela leva o nome da cliente e "pelo meu WhatsApp"
    expect(achar(t, "wa-venda-chamar-0").props.label).toBe("Chamar Armand Silva pelo meu WhatsApp");
    expect(achar(t, "wa-venda-chamar-1").props.label).toBe("Chamar Bia Torres pelo meu WhatsApp");
    // o texto visível do botão é só "Chamar"; o rótulo longo fica no aria-label (a tela mostra "Chamar")
    expect(t.root.findAllByProps({ testID: "wa-venda-chamar-0" }).some((n: any) => n.props.accessibilityLabel === "Chamar Armand Silva pelo meu WhatsApp")).toBe(true);
    // o nome fica numa linha só (reticências se não couber), sem quebrar "Armand / Silva"
    expect(achar(t, "wa-venda-gratis-nome-0").props.numberOfLines).toBe(1);
    expect(textos(t)).toContain(TEXTO_OFERTA_UMA_LINHA);
    await act(async () => { achar(t, "wa-venda-chamar-0").props.onPress(); });
    expect(abrir).toHaveBeenCalledTimes(1);
    const url = String(abrir.mock.calls[0][0]);
    expect(url.startsWith("https://wa.me/5511987650000?text=")).toBe(true);
    const texto = decodeURIComponent(url.split("?text=")[1]);
    expect(texto).toMatch(/^Oi, Armand\. Sua última compra na Lume: o vestido verde\. Use até \d{2}\/\d{2}\.$/);
    await act(async () => { achar(t, "wa-venda-chamar-1").props.onPress(); });
    expect(decodeURIComponent(String(abrir.mock.calls[1][0]).split("?text=")[1])).toContain("Oi, Bia.");
  });

  it("sem a peça, a cliente NÃO entra na lista (o texto nunca perde o trecho) e conta no motivo; sem telefone, sem botão", async () => {
    mockPub.current = pubSemSaldo([
      { nome: "Armand Silva", detalhe: "R$ 100", telefone: "(11) 98765-0000" }, // sem a peça
      { nome: "Bia Torres", detalhe: "R$ 80", telefone: "11 91234-5678", ultima_peca: "a blusa de linho" },
      { nome: "Duda Reis", detalhe: "R$ 60", ultima_peca: "a saia midi" }, // sem telefone
    ]);
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 10)} status={statusOk} lojaNome="Lume" />);
    expect(textos(t)).not.toContain("Armand");
    expect(textos(t)).toContain("1 sem a peça da última compra");
    expect(tem(t, "wa-venda-chamar-0")).toBe(true); // Bia
    expect(tem(t, "wa-venda-chamar-1")).toBe(false); // Duda: sem telefone
    expect(textos(t)).toContain("Sem telefone");
    await act(async () => { achar(t, "wa-venda-chamar-0").props.onPress(); });
    const texto = decodeURIComponent(String(abrir.mock.calls[0][0]).split("?text=")[1]);
    expect(texto).toContain("Oi, Bia.");
    expect(texto).toContain("a blusa de linho"); // o trecho nunca sai
  });

  it("esgotado: some a linha 'Vão as 0...'; o cartão diz quantos podem receber quando houver novidade (singular certo)", () => {
    mockPub.current = pubSemSaldo(clientes());
    let x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 10)} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("2 podem receber quando houver novidade");
    expect(x).not.toContain("Vão as 0");
    expect(x).not.toContain("ficam guardadas");
    mockPub.current = pubSemSaldo([clientes()[0]]);
    x = textos(renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(true, 10)} status={statusOk} lojaNome="Lume" />));
    expect(x).toContain("1 pode receber quando houver novidade");
    expect(x).not.toContain("Vão as 0");
  });

  it("Essencial (presente acabou): a oferta com o texto exato e SEM o link do pacote", () => {
    mockPub.current = pubSemSaldo(clientes());
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 10)} status={statusOk} lojaNome="Lume" />);
    expect(TEXTO_OFERTA_UMA_LINHA).toBe("Ou assine + R$ 29/mês: 10 novidades todo mês.");
    expect(textos(t)).toContain("Ou assine + R$ 29/mês: 10 novidades todo mês.");
    expect(tem(t, "wa-pacote-novidades")).toBe(false);
  });

  it("Negócio (o saldo renova): só 'Adicionar 100 novidades por R$ 69'; nada de oferta nem do caminho grátis", () => {
    mockPub.current = pubSemSaldo(clientes());
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(true, 10)} status={statusOk} lojaNome="Lume" />);
    expect(tem(t, "wa-venda-gratis")).toBe(false);
    expect(tem(t, "wa-pacote-novidades")).toBe(true);
    expect(textos(t)).toContain("Adicionar 100 novidades por R$ 69");
    expect(textos(t)).not.toContain("assine + R$ 29");
  });
  it("fora_lista (opt-out, recentes) NUNCA ganha o botão, mesmo com telefone; vao e guardados ganham (telefone com 55 só dígitos)", async () => {
    mockPub.current = pubHook(publico({
      elegiveis: 2, cabem: 1, vao: [{ nome: "Ana Lima", detalhe: "R$ 90", telefone: "5511987650000", ultima_peca: "a saia" }],
      guardados: [{ nome: "Bia Torres", detalhe: "R$ 80", telefone: "5511912345678", ultima_peca: "a blusa" }], ficam_guardados: 1, falta_para_todos: 2,
      fora_lista: [
        { nome: "Cris Opt-out", motivo: "OPT_OUT", telefone: "5511999990001", ultima_peca: "o vestido" },
        { nome: "Duda Recente", motivo: "RECEBEU_HA_MENOS_DE_7_DIAS", telefone: "5511999990002", ultima_peca: "a calça" },
      ],
    }));
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 10)} status={statusOk} lojaNome="Lume" />);
    expect(tem(t, "wa-venda-chamar-0")).toBe(true); // Ana (vao)
    expect(tem(t, "wa-venda-chamar-1")).toBe(true); // Bia (guardados)
    expect(tem(t, "wa-venda-chamar-2")).toBe(false);
    expect(textos(t)).not.toContain("Cris Opt-out");
    expect(textos(t)).not.toContain("Duda Recente");
    await act(async () => { achar(t, "wa-venda-chamar-0").props.onPress(); });
    expect(String(abrir.mock.calls[0][0]).startsWith("https://wa.me/5511987650000?text=")).toBe(true); // sem 55 duplicado
    for (const c of abrir.mock.calls) expect(String(c[0])).not.toContain("5511999990");
  });
  it("com saldo, nada muda: o botão de mandar fica e não há caminho grátis nem oferta", () => {
    mockPub.current = pubHook(publico({ elegiveis: 6, cabem: 4 }));
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(false, 0)} status={statusOk} lojaNome="Lume" />);
    expect(tem(t, "wa-venda-gratis")).toBe(false);
    expect(tem(t, "wa-venda-enviar")).toBe(true);
    expect(textos(t)).not.toContain(TEXTO_OFERTA_UMA_LINHA);
  });

  it("esgotado mas COM o adicional (o saldo renova): nada de oferta nem do caminho grátis", () => {
    mockPub.current = pubSemSaldo(clientes());
    const t = renderer.create(<VendaMaisConfig companyId="c" auto={auto()} saldo={sd(true, 10)} status={statusOk} lojaNome="Lume" />);
    expect(tem(t, "wa-venda-gratis")).toBe(false);
    expect(textos(t)).not.toContain(TEXTO_OFERTA_UMA_LINHA);
  });
});
describe("Aniversário: Quando sai é escolha única, sem caixas de marcar", () => {
  it("é um radiogroup de pílulas e nenhuma desenha a caixa", () => {
    const t = renderer.create(<AniversarioConfig companyId="c" auto={auto()} lojaNome="Lume Moda" />);
    const achaGrupo = (n: any): any => {
      if (!n || typeof n !== "object") return null;
      if (n.props && n.props["aria-label"] === "Quando sai") return n;
      for (const c of n.children || []) { const r = achaGrupo(c); if (r) return r; }
      return null;
    };
    const grupo = achaGrupo(t.toJSON());
    expect(grupo).toBeTruthy();
    const json = JSON.stringify(grupo);
    expect(json).toContain('"role":"radio"');
    expect(json).not.toContain('"role":"checkbox"');
    expect(json).not.toContain('"borderWidth":1.5'); // a caixa .chk tem borda de 1,5
  });
});