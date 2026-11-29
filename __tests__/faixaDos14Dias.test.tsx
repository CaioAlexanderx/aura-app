// A faixa dos 15 dias do Essencial (28/11/2026): data, saldo e o que acontece
// no fim; sem botão de oferta, sem "cobranças", só na fase "bonus".
import React from "react";
import renderer from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

import { FaixaDos14Dias } from "@/components/whatsapp/FaixaDos14Dias";
import { faixaDos14Dias, waSaldoInfo } from "@/components/whatsapp/waSaldo";

const bal = (total: number, usado: number, bucket: string) => ({ bucket, total, usado, restante: total - usado, baixo: false, esgotado: false, aviso_chave: bucket + ":2026-12", renova_em: null });
const raw = (fase: string, bonus_ate: string | null = "2026-12-12T15:00:00.000Z", coexistencia: boolean | null = true): any => ({
  ativo: true, mes: "2026-12", plano: { renova: false, origem: "bonus" }, liberacao: { liberado: true, fase, bonus_ate, coexistencia },
  numero: { em_atencao: false },
  saldos: { novidades: bal(5, 2, "novidades"), avisos: bal(50, 8, "avisos"), aurinha: bal(0, 0, "aurinha") },
});
const HOJE = new Date("2026-12-03T15:00:00.000Z");
const info = (fase = "bonus", ate?: string | null, coex: boolean | null = true) => waSaldoInfo(raw(fase, ate, coex), HOJE, false);
const textos = (t: any) => JSON.stringify(t.toJSON()).replace(/","/g, "");

describe("faixaDos14Dias (pura)", () => {
  it("data, saldo e o que acontece no fim", () => {
    const f = faixaDos14Dias(info(), HOJE)!;
    expect(f.titulo).toBe("WhatsApp da loja na Aura até 12/12");
    expect(f.saldo).toBe("Restam 42 de 50 avisos e 3 de 5 novidades nesses 15 dias.");
    expect(f.faltam).toBe("Faltam 9 dias");
    expect(f.depoisTitulo).toBe("E depois de 12/12?");
    expect(f.depoisTexto).toBe("O WhatsApp da loja continua no seu celular, como sempre. Só deixa de aparecer aqui na Aura.");
    expect(f.depoisTexto).not.toMatch(/todas as conversas/);
  });
  it("número novo (só API): o cartão do fim avisa que as mensagens deixam de chegar", () => {
    const f = faixaDos14Dias(info("bonus", undefined, false), HOJE)!;
    expect(f.depoisTitulo).toBe("E depois de 12/12?");
    expect(f.depoisTexto).toBe("Esse número só funciona dentro da Aura. Depois de 12/12, as mensagens das clientes deixam de chegar até você, a não ser que a loja passe para o plano Negócio.");
    expect(f.depoisTexto).not.toMatch(/continua no seu celular|todas as conversas/);
  });
  it("número de hoje continua como está", () => {
    expect(faixaDos14Dias(info("bonus", undefined, true), HOJE)!.depoisTexto).toBe("O WhatsApp da loja continua no seu celular, como sempre. Só deixa de aparecer aqui na Aura.");
  });
  it("Faltam 3 dias", () => {
    expect(faixaDos14Dias(info(), new Date("2026-12-09T15:00:00.000Z"))!.faltam).toBe("Faltam 3 dias");
  });
  it("perto do fim: 1 dia, hoje", () => {
    expect(faixaDos14Dias(info(), new Date("2026-12-11T15:00:00.000Z"))!.faltam).toBe("Falta 1 dia");
    expect(faixaDos14Dias(info(), new Date("2026-12-12T16:00:00.000Z"))!.faltam).toBe("Termina hoje");
  });
  it("fora da fase dos 15 dias, ou sem a data, não afirma nada", () => {
    expect(faixaDos14Dias(info("teste"), HOJE)).toBeNull();
    expect(faixaDos14Dias(info("plano"), HOJE)).toBeNull();
    expect(faixaDos14Dias(info("bonus", null), HOJE)).toBeNull();
    expect(faixaDos14Dias(null, HOJE)).toBeNull();
  });
});

describe("faixa sem número conectado (sem saldo): a data vem do servidor", () => {
  it("mostra Faltam N dias só com o bonus_ate da loja", () => {
    const f = faixaDos14Dias(null, HOJE, "2026-12-12T15:00:00.000Z")!;
    expect(f.faltam).toBe("Faltam 9 dias");
    expect(f.saldo).toContain("50 avisos e 5 novidades nesses 15 dias");
    expect(f.depoisTexto).not.toMatch(/meta|template|aprova|janela/i);
    const t = renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} bonusAteLoja="2026-12-12T15:00:00.000Z" />);
    expect(textos(t)).toContain("Faltam 9 dias");
  });
  it("sem data do servidor, nada", () => {
    expect(faixaDos14Dias(null, HOJE, null)).toBeNull();
    expect(renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} />).toJSON()).toBeNull();
  });
  it("saldo de outra fase não ganha a faixa pela data da loja", () => {
    expect(faixaDos14Dias(info("teste"), HOJE, "2026-12-12T15:00:00.000Z")).toBeNull();
  });
});

describe("FaixaDos14Dias (componente)", () => {
  it("renderiza só informativa: sem botão, sem cobranças, sem oferta", () => {
    const t = renderer.create(<FaixaDos14Dias saldo={info()} hoje={HOJE} />);
    const txt = textos(t);
    expect(txt).toContain("WhatsApp da loja na Aura até 12/12");
    expect(txt).toContain("Faltam 9 dias");
    expect(txt).not.toMatch(/obran|R\$|assine|Planos|degusta|oficial/i);
    expect(t.root.findAllByProps({ accessibilityRole: "button" })).toHaveLength(0);
    // "Faltam N dias" é uma pílula (View arredondada), não texto solto.
    const pilula = t.root.findAllByProps({ testID: "wa-faixa-14-dias-faltam" })[0];
    expect(JSON.stringify(pilula.props.style)).toContain("999");
    expect(JSON.stringify(t.root.findAllByProps({ testID: "wa-faixa-14-dias-topo" })[0].props.style)).toMatch(/167,139,250|124,58,237/);
    expect(t.root.findAllByProps({ testID: "wa-faixa-14-dias" }).length).toBeGreaterThan(0);
  });
  it("fora da fase não renderiza nada", () => {
    const t = renderer.create(<FaixaDos14Dias saldo={info("teste")} hoje={HOJE} />);
    expect(t.toJSON()).toBeNull();
  });
});
