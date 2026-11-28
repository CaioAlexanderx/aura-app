// PreviaCrediarioModal (aberto em /crediario/settings) sem bastidor: Meta, template e fila saíram do texto.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { expectSemBastidor } from "../../helpers/semBastidor";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ children }: any) => children }));
const mockPreview: any = { current: null };
const mockLiberada: any = { current: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ user: null }) }));
jest.mock("@/utils/whatsappOficialLiberado", () => {
  const real = jest.requireActual("@/utils/whatsappOficialLiberado");
  return { ...real, whatsappOficialLiberadoPara: () => mockLiberada.current === true };
});
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return { ...actual, waApi: { ...actual.waApi, getPreview: () => (mockPreview.current instanceof Error ? Promise.reject(mockPreview.current) : Promise.resolve(mockPreview.current)) } };
});

import { PreviaCrediarioModal } from "@/components/whatsapp/PreviaCrediarioModal";

const textos = (t: any) => JSON.stringify(t.toJSON()).replace(/"data-testid":"[^"]*"/g, "").replace(/","/g, "");
async function abrir(status: any = { usage: { daily_cap: 1 } }) {
  let t: any;
  await act(async () => { t = renderer.create(<PreviaCrediarioModal visible companyId="c" status={status} onCancel={() => {}} onConfirm={() => {}} />); });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return t;
}

describe("PreviaCrediarioModal sem bastidor", () => {
  beforeEach(() => { mockLiberada.current = false; });

  it("prévia cheia: pulados com todos os motivos, acima do teto e o rodapé", async () => {
    mockPreview.current = {
      would_send: 2,
      skipped: { OPT_OUT: 1, TEMPLATE_NAO_APROVADO: 1, LIMITE_DIARIO: 1, JA_NA_FILA: 1, TELEFONE_INVALIDO_META: 1 },
      items: [
        { customer_name: "Ana", amount: 120, due_date: "2026-12-05" },
        { customer_name: "Bia", amount: 90, due_date: "2026-12-06" },
        { customer_name: "Cris", reason: "TEMPLATE_NAO_APROVADO" },
        { customer_name: "Duda", reason: "JA_NA_FILA" },
        { customer_name: "Eli", reason: "TELEFONE_INVALIDO_META" },
        { customer_name: "Fabi", reason: "TEMPLATE_NAO_MAPEADO" },
      ],
    };
    const t = await abrir();
    const x = textos(t);
    expect(x).toContain("vai sair no dia seguinte");
    // Trava fechada (hoje): só a frase do consentimento; nada do saldo.
    expect(x).toContain("Quem pediu para não receber nunca recebe, mesmo com isto ligado.");
    expect(x).not.toContain("saldo do mês");
    expect(x).toContain("Esta mensagem fica pronta em algumas horas.");
    expect(x).toContain("Esse número não recebe WhatsApp.");
    expectSemBastidor(x);
    t.unmount();
  });

  it("trava aberta: o consentimento continua e entra 'Cada cobrança usa 1 aviso do seu saldo do mês.'", async () => {
    mockLiberada.current = true;
    mockPreview.current = { would_send: 1, skipped: {}, items: [{ customer_name: "Ana", amount: 120, due_date: "2026-12-05" }] };
    const t = await abrir({ usage: { daily_cap: 100 } });
    const x = textos(t);
    expect(x).toContain("Quem pediu para não receber nunca recebe, mesmo com isto ligado.");
    expect(x).toContain("Cada cobrança usa 1 aviso do seu saldo do mês.");
    expectSemBastidor(x);
    t.unmount();
  });

  it("prévia indisponível: acompanhe a aba, sem falar de fila", async () => {
    mockPreview.current = Object.assign(new Error("nope"), { status: 404 });
    const t = await abrir();
    const x = textos(t);
    expect(x).toContain("ela mostra o que vai sair e o motivo do que não saiu");
    expectSemBastidor(x);
    t.unmount();
  });

  it("erro do servidor: a frase da lojista, nunca o código", async () => {
    mockPreview.current = Object.assign(new Error("Graph API error 131000 token"), { status: 500, data: { code: "ERRO_QUALQUER" } });
    const t = await abrir();
    const x = textos(t);
    expect(x).toContain("Não deu para mandar agora. Tente de novo em alguns minutos.");
    expectSemBastidor(x);
    t.unmount();
  });
});
