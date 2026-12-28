// ============================================================
// "Seu WhatsApp ainda não foi confirmado": leitura do /me e texto (tq-115)
//
// Contrato com o backend: POST /auth/me devolve `whatsapp_handshake`
// ({ codigo, estado: 'aguardando' | 'confirmado', ... }) só ao dono; null nos
// outros casos. Desde 28/12/2026 o aviso é um dos itens da fila do Painel: o
// que aparece, para quem e o clique estão em painelVidroFila.test.tsx.
// ============================================================
import { handshakeDoMe, TEXTOS_ZAP_NO_PAINEL } from "@/utils/whatsappDoCadastro";

const AGUARDANDO = { whatsapp_handshake: { codigo: "AURA-K7MQ", estado: "aguardando", link: "https://wa.me/x" } };

// ── 1. leitura e texto ───────────────────────────────────────
describe("handshakeDoMe", () => {
  test("aguardando e confirmado passam; o resto vira null", () => {
    expect(handshakeDoMe(AGUARDANDO)).toEqual({ codigo: "AURA-K7MQ", estado: "aguardando" });
    expect(handshakeDoMe({ whatsapp_handshake: { codigo: "AURA-K7MQ", estado: "confirmado" } }))
      .toEqual({ codigo: "AURA-K7MQ", estado: "confirmado" });
    expect(handshakeDoMe({ whatsapp_handshake: null })).toBeNull();
    expect(handshakeDoMe({})).toBeNull();
    expect(handshakeDoMe(null)).toBeNull();
    expect(handshakeDoMe({ whatsapp_handshake: { codigo: "AURA-K7MQ", estado: "outro" } })).toBeNull();
  });

  test("código fora do formato vira null, sem esconder a faixa", () => {
    expect(handshakeDoMe({ whatsapp_handshake: { codigo: "xx", estado: "aguardando" } }))
      .toEqual({ codigo: null, estado: "aguardando" });
  });

  test("texto curto, sem jargão", () => {
    expect(TEXTOS_ZAP_NO_PAINEL.titulo).toBe("Seu WhatsApp ainda não foi confirmado");
    expect(TEXTOS_ZAP_NO_PAINEL.sub("AURA-K7MQ")).toBe("Mande o código AURA-K7MQ para a Aura e a gente confirma por lá.");
    expect(TEXTOS_ZAP_NO_PAINEL.sub(null)).toBe("Mande um oi para a Aura e a gente confirma por lá.");
    const tudo = (TEXTOS_ZAP_NO_PAINEL.titulo + TEXTOS_ZAP_NO_PAINEL.sub("AURA-K7MQ") + TEXTOS_ZAP_NO_PAINEL.botao).toLowerCase();
    ["handshake", "token", "verificar", "upgrade"].forEach((j) => expect(tudo).not.toContain(j));
  });
});
