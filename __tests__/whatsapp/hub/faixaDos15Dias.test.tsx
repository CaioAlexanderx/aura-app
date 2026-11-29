// A faixa dos 15 dias do Essencial (contrato E1): data e o que acontece no fim; sem avisos,
// sem novidades, sem botão de oferta; a data vem do servidor (bonus_ate).
import React from "react";
import { render, screen, fireEvent, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

import { FaixaDos14Dias } from "@/components/whatsapp/FaixaDos14Dias";
import { faixaDos15Dias } from "@/components/whatsapp/waFaixa15Dias";

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const texto = () => JSON.stringify(screen.toJSON());

const ATE = "2026-12-12T02:59:59.000Z"; // 23:59:59 de 11/12 em São Paulo
const HOJE = new Date("2026-12-03T15:00:00.000Z");

describe("faixaDos15Dias (pura)", () => {
  it("um card: título com a data e quantos dias faltam, o que tem e o que acontece no fim; sem oferta", () => {
    const f = faixaDos15Dias(ATE, HOJE, true)!;
    expect(f.titulo).toBe("WhatsApp da loja na Aura até 11/12 · Faltam 8 dias");
    expect(f.depois).toBe("Depois de 11/12, as conversas saem da Aura. O WhatsApp do celular continua, e o botão de chamar a cliente pelo celular fica.");
    const tudo = JSON.stringify(f);
    expect(tudo).not.toMatch(/avisos|novidades|saldo|Negócio|plano/i);
    expect(tudo).not.toMatch(/meta|template|modelo|janela|api/i);
  });
  it("sem número, a faixa pede para conectar", () => {
    expect(faixaDos15Dias(ATE, HOJE, false)!.texto).toBe("Conecte o número da loja para começar: são 15 dias com as conversas e a ficha de cada cliente.");
    expect(faixaDos15Dias(ATE, HOJE, null)!.texto).not.toMatch(/Conecte/);
  });
  it("a contagem é por dia de calendário em São Paulo", () => {
    expect(faixaDos15Dias(ATE, new Date("2026-12-10T15:00:00.000Z"))!.faltam).toBe("Falta 1 dia");
    expect(faixaDos15Dias(ATE, new Date("2026-12-11T15:00:00.000Z"))!.faltam).toBe("Termina hoje");
    expect(faixaDos15Dias(ATE, new Date("2026-12-20T15:00:00.000Z"))!.faltam).toBe("Termina hoje");
  });
  it("sem a data (ou torta) não afirma nada", () => {
    expect(faixaDos15Dias(null, HOJE)).toBeNull();
    expect(faixaDos15Dias("lixo", HOJE)).toBeNull();
  });
});

describe("FaixaDos14Dias (tela)", () => {
  it("um card só, sem oferta do Negócio e sem avisos", () => {
    render(<FaixaDos14Dias bonusAte={ATE} hoje={HOJE} conectado />);
    expect(texto()).toContain("WhatsApp da loja na Aura até 11/12 · Faltam 8 dias");
    expect(texto()).toContain("as conversas saem da Aura");
    expect(texto()).not.toMatch(/avisos|novidades|Negócio/i);
    expect(tem("wa-faixa-14-dias-depois")).toBe(true);
    expect(tem("wa-faixa-14-dias-faltam")).toBe(false);
    expect(tem("wa-faixa-14-dias-conectar")).toBe(false);
  });
  it("sem número e com a ação: o botão leva a conectar (toque de verdade)", () => {
    const ir = jest.fn();
    render(<FaixaDos14Dias bonusAte={ATE} hoje={HOJE} conectado={false} onConectar={ir} />);
    tocar("wa-faixa-14-dias-conectar");
    expect(ir).toHaveBeenCalledTimes(1);
  });
  it("sem data, nada", () => {
    render(<FaixaDos14Dias bonusAte={null} />);
    expect(tem("wa-faixa-14-dias")).toBe(false);
  });
});
