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

const MOD = {
  aniversario: [{ key: "aniv_carinhoso_com", automatica: "aniversario", titulo: "Carinhoso, com presente", estado: "PRONTA", texto_em_uso: "Feliz aniversário, {Nome}." }],
  crediario: [
    { key: "cred_dia", automatica: "crediario", titulo: "No dia", estado: "PRONTA", texto_em_uso: "Oi, {Nome}. Sua parcela vence hoje." },
    { key: "cred_atraso", automatica: "crediario", titulo: "Em atraso", estado: "AGUARDANDO_PADRAO", texto_em_uso: "Oi, {Nome}. Sua parcela venceu." },
  ],
  venda_mais: [{ key: "venda_sumindo_com", automatica: "venda_mais", titulo: "Sumindo (31 a 60 dias), com presente", estado: "EM_APROVACAO", texto_em_uso: "Oi, {Nome}.", texto_novo: "Oi, {Nome}! Novidade." }],
};
const item = (over: any) => ({ id: "1", to_phone: "5511987654321", kind: "template", template_name: "aura_aniv_carinhoso_com", status: "delivered", skip_reason: null, attempts: 1, last_error: null, source_type: "aniversario", created_at: "2026-11-27T13:00:00Z", ...over });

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
    ], [...MOD.aniversario, ...MOD.venda_mais]);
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

  it("rótulos do Editor: Aprovado / Em análise pelo WhatsApp", () => {
    expect(rotuloEstadoModelo("PRONTA", true).texto).toBe("Aprovado");
    expect(rotuloEstadoModelo("AGUARDANDO_PADRAO", true).texto).toBe("Em análise pelo WhatsApp");
    expect(rotuloEstadoModelo("EM_APROVACAO", true).texto).toBe("Em análise pelo WhatsApp");
    expect(rotuloEstadoModelo("PRONTA").texto).toBe("Pronta"); // as outras telas seguem como estavam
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
    for (const g of ["aniversario", "crediario", "venda_mais"]) expect(tem(t, `wa-mensagens-grupo-${g}`)).toBe(true);
    const s = textos(t);
    expect(s).toContain("Aniversário"); expect(s).toContain("Crediário"); expect(s).toContain("Venda+");
    expect(s).toContain("Aprovado");
    expect(s).toContain("Em análise pelo WhatsApp");
    expect(tem(t, "wa-modelo-aniv_carinhoso_com-editar")).toBe(true);
    expect(tem(t, "wa-modelo-cred_dia-editar")).toBe(true);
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