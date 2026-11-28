// mapWaError e waAutoBlockers: o que a lojista lê nunca traz Meta, template, token, fila... (regra do Caio, 28/11)
import { mapWaError, waAutoBlockers, waMarketingBlockers, waSkipReasonLabel, waPausedReasonLabel } from "@/components/whatsapp/waGuards";
import { expectSemBastidor } from "../helpers/semBastidor";

describe("mapWaError em palavras da lojista", () => {
  const CONEXAO = "A conexão do número caiu. Toque em Reconectar; leva um minuto.";
  const PRONTA = "Esta mensagem fica pronta em algumas horas.";
  const LIMITE = "Muitas mensagens de uma vez. A Aura tenta de novo sozinha em alguns minutos.";
  const JANELA = "A cliente não escreve há mais de um dia. Use um convite.";
  const OUTRO = "Não deu para mandar agora. Tente de novo em alguns minutos.";

  it.each([
    ["TOKEN_EXPIRADO", CONEXAO], ["TOKEN_INVALIDO", CONEXAO], ["REGISTRO_PENDENTE", CONEXAO],
    ["TEMPLATE_NAO_APROVADO", PRONTA], ["TEMPLATE_PENDENTE", PRONTA], ["MODELO_EM_APROVACAO", PRONTA],
    ["LIMITE_DIARIO", LIMITE], ["RATE_LIMITED", LIMITE],
    ["JANELA_FECHADA", JANELA],
    ["ERRO_QUALQUER", OUTRO], [null, OUTRO],
  ])("%s", (code, esperado) => {
    const m = mapWaError({ status: 500, data: { code, error: "(#131047) Re-engagement message. template token Meta Cloud API", detail: "cru" } });
    expect(m.message).toBe(esperado);
    expectSemBastidor(m.message);
  });

  it("o texto cru fica no detail (log), nunca na mensagem", () => {
    const m = mapWaError({ data: { code: "ERRO_QUALQUER", error: "Graph API error 131000" } });
    expect(m.message).toBe(OUTRO);
    expect(m.detail).toBe("Graph API error 131000");
  });

  it("erro sem código nem texto cai na frase de sempre", () => {
    expect(mapWaError(new Error("Network request failed")).message).toBe(OUTRO);
  });
});

describe("waAutoBlockers e motivos sem bastidor", () => {
  const status: any = { connected: false, token_expired: true, addon_active: true, template_ready: false, paused_reason: "QUALIDADE_BAIXA", marketing_consent_at: "2026-11-01", quality_rating: "YELLOW" };

  it("todos os bloqueios, de cobrança e de marketing, em palavras da lojista", () => {
    const todos = [
      ...waAutoBlockers(status),
      ...waAutoBlockers(status, { templateKeys: ["parcela_lembrete", "parcela_atraso"] }),
      ...waMarketingBlockers({ ...status, token_expired: false, connected: true, paused_reason: "CONTA_RESTRITA" }),
      ...waMarketingBlockers({ ...status, token_expired: false, connected: true, paused_reason: null }),
      ...waAutoBlockers(null),
    ];
    expect(todos.length).toBeGreaterThan(3);
    for (const b of todos) expectSemBastidor(b.label);
    expect(todos.find((b) => b.code === "TOKEN")!.label).toBe("A conexão do número caiu. Toque em Reconectar; leva um minuto.");
    expect(todos.find((b) => b.code === "TEMPLATE")!.label).toBe("Esta mensagem fica pronta em algumas horas.");
  });

  it("motivos de pausa e de skip_reason", () => {
    for (const r of ["QUALIDADE_BAIXA", "CONTA_RESTRITA", "MANUAL", ""]) expectSemBastidor(waPausedReasonLabel(r));
    for (const c of ["template_nao_aprovado", "template_not_approved", "no_template", "rate_limited", "window_closed", "qualidade_baixa", "telefone_invalido_meta", "nao_enfileirado", "token_expirado", "template_nao_mapeado", "ja_na_fila"]) {
      expectSemBastidor(String(waSkipReasonLabel(c)));
    }
  });
});
