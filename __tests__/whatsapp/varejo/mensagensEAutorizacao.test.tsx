// ============================================================
// Configurações > Mensagens (Enviadas em português simples) e Autorização das clientes
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/hooks/useClientesPrevia", () => ({ useClientesPrevia: () => [] }));
const mockSalvar = jest.fn(() => Promise.resolve({}));
jest.mock("@/services/birthdayApi", () => ({ birthdayApi: { saveSettings: (...a: any[]) => (mockSalvar as any)(...a) } }));
const mockModelos: any = { current: {} };
jest.mock("@/hooks/useWaAutomatica", () => ({
  useWaModelos: (_c: string, automatica: string) => ({ modelos: mockModelos.current[automatica] || [], carregando: false, recarregar: jest.fn() }),
  useWaPublico: () => ({ publico: null, carregando: false }),
}));

import { MensagensConfig } from "@/components/whatsapp/MensagensConfig";
import { ConsentimentoMarketingCard } from "@/components/whatsapp/ConsentimentoMarketingCard";
import { chaveDoTemplate, ehEnviadaDoVarejo, linhasEnviadas } from "@/components/whatsapp/waEnviadas";
import { rotuloEstadoModelo } from "@/components/whatsapp/ModelosLista";

const textos = (t: any) => JSON.stringify(t.toJSON()).replace(/"data-testid":"[^"]*"/g, "").replace(/","/g, "");
const tem = (t: any, id: string) => t.root.findAllByProps({ testID: id }).length > 0;

// Os 15 modelos do backend (Aura-backend, src/services/waAutomaticas/modelos.js): chave, grupo, título e texto padrão.
const A = "Feliz aniversário, {Nome}. Para comemorar, a {Nome da loja} te dá {Presente} em qualquer peça até {Validade}. No site, use o código {Código}; na loja, é só dizer seu nome no caixa.";
const SEM = "Feliz aniversário, {Nome}. Obrigada por comprar com a gente na {Nome da loja}. Um ótimo dia para você.";
const CRED = "Oi, {Nome}. A parcela {Parcela} do seu crediário na {Nome da loja} vence {Vencimento}: {Valor}. O Pix vai logo abaixo; se preferir, dá para pagar na loja.";
const PIX = [{ tipo: "QUICK_REPLY", texto: "Quero o Pix" }];
const QUINZE: any[] = [
  ["aniv_carinhoso_com", "aniversario", "Carinhoso, com presente", A], ["aniv_carinhoso_sem", "aniversario", "Carinhoso, sem presente", SEM],
  ["aniv_direto_com", "aniversario", "Direto, com presente", A], ["aniv_direto_sem", "aniversario", "Direto, sem presente", SEM],
  ["aniv_animado_com", "aniversario", "Animado, com presente", A], ["aniv_animado_sem", "aniversario", "Animado, sem presente", SEM],
  ["aniv_antes", "aniversario", "Antes do aniversário", A],
  ["cred_antes", "crediario", "Antes do vencimento", CRED, PIX], ["cred_dia", "crediario", "No dia", CRED, PIX], ["cred_atraso", "crediario", "Em atraso", CRED, PIX],
  ["cred_oferta", "crediario", "Oferta para quem tem limite", "Oi, {Nome}. Chegou novidade aqui na {Nome da loja}, e você tem {Limite livre} livres no crediário. Quer que eu mande fotos do que chegou?"],
  ["venda_sumindo_com", "venda_mais", "Sumindo (31 a 60 dias), com presente", "Oi, {Nome}. Faz pouco mais de um mês da sua última compra na {Nome da loja}: {Última compra}. Chegou novidade por aqui, e separei {Presente} para você usar até {Validade}."],
  ["venda_sumindo_sem", "venda_mais", "Sumindo (31 a 60 dias), sem presente", "Oi, {Nome}. Faz pouco mais de um mês da sua última compra na {Nome da loja}: {Última compra}. Chegou novidade por aqui. Quer que eu mande fotos?"],
  ["venda_sumiu_com", "venda_mais", "Sumiu (mais de 60 dias), com presente", "Oi, {Nome}. Sua última compra na {Nome da loja} foi em {Mês da última compra}: {Última compra}. Muita coisa chegou desde então, e eu queria te dar {Presente} para voltar, até {Validade}."],
  ["venda_sumiu_sem", "venda_mais", "Sumiu (mais de 60 dias), sem presente", "Oi, {Nome}. Sua última compra na {Nome da loja} foi em {Mês da última compra}: {Última compra}. Muita coisa chegou desde então. Quer que eu mande fotos?"],
];
const modeloDe = ([key, automatica, titulo, texto, botoes]: any[], over: any = {}) => ({ key, automatica, titulo, estado: "PRONTA", texto_em_uso: texto, botoes: botoes || null, ...over });
const MOD: any = {
  aniversario: QUINZE.filter((x) => x[1] === "aniversario").map((x) => modeloDe(x)),
  crediario: QUINZE.filter((x) => x[1] === "crediario").map((x) => modeloDe(x, x[0] === "cred_atraso" ? { estado: "AGUARDANDO_PADRAO" } : {})),
  venda_mais: QUINZE.filter((x) => x[1] === "venda_mais").map((x) => modeloDe(x, x[0] === "venda_sumindo_com" ? { estado: "EM_APROVACAO", texto_novo: "Oi, {Nome}! Chegou novidade por aqui." } : {})),
};const item = (over: any) => ({ id: "1", to_phone: "5511987654321", kind: "template", template_name: "aura_aniv_carinhoso_com", status: "delivered", skip_reason: null, attempts: 1, last_error: null, source_type: "aniversario", created_at: "2026-11-27T13:00:00Z", ...over });

describe("waEnviadas", () => {
  it("volta o nome do template para a chave do modelo", () => {
    expect(chaveDoTemplate("aura_aniv_carinhoso_com")).toBe("aniv_carinhoso_com");
    expect(chaveDoTemplate("aura_aniv_carinhoso_com_v3")).toBe("aniv_carinhoso_com");
    expect(chaveDoTemplate("aura_cred_dia_pix")).toBe("cred_dia");
    expect(chaveDoTemplate("parcela_lembrete")).toBeNull();
  });

  it("só o varejo entra (aniversário, Venda+, crediário); o resto da fila fica de fora", () => {
    expect(["aniversario", "venda_mais", "crediario", "crediario_manual", "crediario_oferta"].every((s) => ehEnviadaDoVarejo(item({ source_type: s })))).toBe(true);
    expect(ehEnviadaDoVarejo(item({ source_type: "dojo_mensalidade" }))).toBe(false);
    expect(ehEnviadaDoVarejo(item({ source_type: null }))).toBe(false);
  });

  it("estado e motivo em português simples, sem código nem texto cru da Meta", () => {
    const l = linhasEnviadas([
      item({ id: "a", status: "read" }),
      item({ id: "b", status: "delivered" }),
      item({ id: "c", status: "sent" }),
      item({ id: "d", status: "pending" }),
      item({ id: "e", status: "skipped", skip_reason: "saldo_esgotado" }),
      item({ id: "f", status: "failed", last_error: "{\"error\":{\"message\":\"(#131049) This message was not delivered to maintain healthy ecosystem engagement.\"}}" }),
      item({ id: "g", status: "failed", last_error: "(#131026) Message undeliverable" }),
      item({ id: "h", status: "skipped", skip_reason: "ja_enviado", source_type: "venda_mais", template_name: "aura_venda_sumindo_com_v2" }),
    ], [...MOD.aniversario, ...MOD.venda_mais, ...MOD.crediario]);
    const por = Object.fromEntries(l.map((x) => [x.id, x]));
    expect(por.a.estado.texto).toBe("Lida");
    expect(por.b.estado.texto).toBe("Entregue");
    expect(por.c.estado.texto).toBe("Enviada");
    expect(por.d.estado.texto).toBe("Vai sair");
    expect(por.e.estado.texto).toBe("Não saiu");
    expect(por.e.motivo).toBe("As mensagens do mês acabaram.");
    expect(por.f.motivo).toBe("O WhatsApp não aceitou o envio.");
    expect(por.g.motivo).toBe("Esse número não recebe WhatsApp.");
    expect(por.h.motivo).toBe("Ela já recebeu essa mensagem.");
    expect(por.h.mensagem).toBe("Venda+ · Sumindo (31 a 60 dias), com presente");
    expect(por.a.mensagem).toBe("Aniversário · Carinhoso, com presente");
    expect(por.a.cliente).toBe("+55 (11) 98765-4321");
    expect(por.a.motivo).toBeNull();
    expect(JSON.stringify(l)).not.toMatch(/131049|undeliverable|error|fila|Cloud/);
  });

  it("modelo desconhecido cai no nome do grupo, nunca no nome técnico", () => {
    const [l] = linhasEnviadas([item({ template_name: "parcela_lembrete", source_type: "crediario" })], []);
    expect(l.mensagem).toBe("Crediário");
  });

  it("estados do modelo: pronto sem selo, em análise e não aprovado só pelo efeito", () => {
    expect(rotuloEstadoModelo("PRONTA")).toBeNull();
    expect(rotuloEstadoModelo("AGUARDANDO_PADRAO")!.texto).toBe("Começa a valer em algumas horas");
    expect(rotuloEstadoModelo("EM_APROVACAO")!.texto).toBe("Começa a valer em algumas horas");
    expect(rotuloEstadoModelo("NAO_APROVADA")!.texto).toBe("Precisa de um ajuste");
  });
});

describe("MensagensConfig", () => {
  const props = (over: any = {}) => ({ companyId: "c", lojaNome: "Lume Moda", outbox: [], outboxLoading: false, outboxNotConnected: false, outboxError: null, reloadOutbox: jest.fn(), ...over });
  beforeEach(() => { mockModelos.current = MOD; });

  it("lista os modelos das três automáticas, com texto, estado e Editar; recarrega as Enviadas ao abrir", () => {
    const p = props({ outbox: [item({ id: "x" }), item({ id: "y", status: "skipped", skip_reason: "opt_out", template_name: "aura_cred_dia_pix", source_type: "crediario" })] });
    let t: any;
    act(() => { t = renderer.create(<MensagensConfig {...p} />); });
    expect(p.reloadOutbox).toHaveBeenCalledTimes(1);
    for (const g of ["aniversario", "crediario_cobrar", "crediario_vender", "venda_mais"]) expect(tem(t, `wa-mensagens-grupo-${g}`)).toBe(true);
    const s = textos(t);
    expect(s).toContain("Aniversário"); expect(s).toContain("Crediário · cobrar"); expect(s).toContain("Crediário · vender"); expect(s).toContain("Venda+");
    expect(s).toContain("Começa a valer em algumas horas");
    expect(s).not.toMatch(/Aprovado|aprova|Em análise|Meta|template/i);
    expect(tem(t, "wa-modelo-aniv_carinhoso_com-editar")).toBe(true);
    expect(tem(t, "wa-modelo-cred_dia-editar")).toBe(true);
    expect(tem(t, "wa-modelo-cred_atraso-editar")).toBe(false); // ainda sem aprovação do padrão: não edita
    // Enviadas
    expect(tem(t, "wa-enviada-x")).toBe(true);
    expect(s).toContain("Entregue");
    expect(s).toContain("A cliente pediu para não receber.");
    expect(s).toContain("Crediário · No dia");
    expect(s).not.toMatch(/fila|Cloud API|Sincronizar|Atualizar|template|parcela_lembrete|reativa/i);
    expect(tem(t, "wa-varejo-fila-atualizar")).toBe(false);
    t.unmount();
  });

  it("Editar abre o Editor da mensagem no lugar do grupo", () => {
    let t: any;
    act(() => { t = renderer.create(<MensagensConfig {...props()} />); });
    act(() => { t.root.findAllByProps({ testID: "wa-modelo-aniv_carinhoso_com-editar" }).find((e: any) => typeof e.props.onPress === "function").props.onPress(); });
    expect(tem(t, "wa-modelo-aniv_carinhoso_com-editar")).toBe(false);
    t.unmount();
  });

  it("estados vazios das Enviadas, sem termo técnico", () => {
    for (const [over, id, txt] of [
      [{}, "wa-enviadas-vazia", "Ainda não saiu nenhuma mensagem"],
      [{ outboxNotConnected: true }, "wa-enviadas-sem-conexao", "Conecte o WhatsApp da loja"],
      [{ outboxError: "x" }, "wa-enviadas-erro", "Não consegui carregar agora"],
    ] as any[]) {
      let t: any;
      act(() => { t = renderer.create(<MensagensConfig {...props(over)} />); });
      expect(tem(t, id)).toBe(true);
      expect(textos(t)).toContain(txt);
      t.unmount();
    }
  });
});

describe("Autorização das clientes", () => {
  const card = (status: any) => { let t: any; act(() => { t = renderer.create(<ConsentimentoMarketingCard companyId="c" status={status} onChanged={jest.fn()} novo />); }); return t; };

  it("textos exatos, com a data real do consentimento em dd/mm", () => {
    const t = card({ connected: true, marketing_consent_at: "2026-11-20T15:00:00Z" });
    const s = textos(t);
    expect(s).toContain("Autorização das clientes");
    expect(s).toContain("Minhas clientes aceitaram receber novidades da loja pelo WhatsApp (aniversário, Venda+ e ofertas).");
    expect(s).toContain("Confirmado em 20/11. Desmarcar para todas as novidades na hora.");
    expect(s).toContain("Quem responder SAIR deixa de receber. Cada cliente recebe no máximo uma novidade a cada 7 dias.");
    expect(s).not.toMatch(/marketing|reativa|custam mais|Crediário/i);
    t.unmount();
  });

  it("sem consentimento: sem a linha de data, e a caixa continua marcável", async () => {
    const t = card({ connected: true });
    expect(tem(t, "wa-marketing-consentimento-desde")).toBe(false);
    expect(tem(t, "wa-marketing-consentimento-desmarcado")).toBe(true);
    await act(async () => { t.root.findAllByProps({ testID: "wa-marketing-consentimento-desmarcado" })[0].props.onPress(); });
    expect(mockSalvar).toHaveBeenCalledWith("c", { wa_marketing_consent: true });
    t.unmount();
  });

  it("sem o parâmetro novo, o cartão antigo segue igual (lojas reais)", () => {
    let t: any;
    act(() => { t = renderer.create(<ConsentimentoMarketingCard companyId="c" status={{ connected: true } as any} onChanged={jest.fn()} />); });
    expect(textos(t)).toContain("Mensagens de marketing");
    t.unmount();
  });
});
describe("MensagensConfig: todos os modelos, texto inteiro e os dois rótulos", () => {
  const props = () => ({ companyId: "c", lojaNome: "Lume Moda", outbox: [], outboxLoading: false, outboxNotConnected: false, outboxError: null, reloadOutbox: jest.fn() });
  const montar = () => { mockModelos.current = MOD; let t: any; act(() => { t = renderer.create(<MensagensConfig {...props()} />); }); return t; };
  const filhos = (t: any, grupo: string) => t.root.findAllByProps({ testID: `wa-mensagens-grupo-${grupo}` })[0];
  const chavesNo = (t: any, grupo: string) => Array.from(new Set(filhos(t, grupo).findAll((n: any) => typeof n.props.testID === "string" && /^wa-modelo-.+-texto$/.test(n.props.testID) && !/-texto-novo$/.test(n.props.testID)).map((n: any) => n.props.testID.replace(/^wa-modelo-/, "").replace(/-texto$/, "")))).sort();

  it("os 15 modelos do backend aparecem, agrupados por automática (Crediário em cobrar e vender)", () => {
    expect(QUINZE.length).toBe(15);
    const t = montar();
    const por = (auto: string, so?: (k: string) => boolean) => QUINZE.filter((x) => x[1] === auto && (!so || so(x[0]))).map((x) => x[0]).sort();
    expect(chavesNo(t, "aniversario")).toEqual(por("aniversario"));
    expect(chavesNo(t, "crediario_cobrar")).toEqual(por("crediario", (k) => k !== "cred_oferta"));
    expect(chavesNo(t, "crediario_vender")).toEqual(["cred_oferta"]);
    expect(chavesNo(t, "venda_mais")).toEqual(por("venda_mais"));
    expect(por("venda_mais").length).toBe(4);
    t.unmount();
  });

  it("o cartão mostra o que a cliente recebe: corpo preenchido com a cliente de exemplo, validade, código, caixa e rodapé SAIR", () => {
    const t = montar();
    const texto = JSON.stringify(t.root.findByProps({ testID: "wa-modelo-aniv_carinhoso_com-texto" }).props.children);
    expect(texto).toContain("Feliz aniversário, Marta. Para comemorar, a Lume Moda te dá 10% de desconto em qualquer peça até 27/12. No site, use o código PARABENS-MARTA; na loja, é só dizer seu nome no caixa.");
    expect(textos(t)).toContain("Para não receber mais, responda SAIR.");
    // aviso do Crediário leva o botão
    expect(JSON.stringify(t.root.findByProps({ testID: "wa-modelo-cred_dia-botoes" }).props.children)).toContain("Quero o Pix");
    expect(tem(t, "wa-modelo-aniv_carinhoso_com-botoes")).toBe(false);
    t.unmount();
  });

  it("texto novo: 'Começa a valer em algumas horas:' sobre o novo e 'Até lá, vai este:' sobre o de hoje", () => {
    const t = montar();
    const s = textos(t);
    expect(tem(t, "wa-modelo-venda_sumindo_com-rotulo-novo")).toBe(true);
    expect(tem(t, "wa-modelo-venda_sumindo_com-rotulo-hoje")).toBe(true);
    expect(s).toContain("Até lá, vai este:")
    expect(s).toContain("Começa a valer em algumas horas:");
    expect(s).toContain("Oi, Marta! Chegou novidade por aqui.");
    expect(s).not.toMatch(/Costuma sair em algumas horas/);
    t.unmount();
  });
});