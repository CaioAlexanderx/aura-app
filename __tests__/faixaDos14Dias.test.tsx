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
    const f = faixaDos14Dias(info(), HOJE, null, true)!;
    expect(f.titulo).toBe("WhatsApp da loja na Aura até 12/12");
    expect(f.saldo).toBe("Restam 42 de 50 avisos e 3 de 5 novidades nesses 15 dias.");
    expect(f.faltam).toBe("Faltam 9 dias");
    expect(f.depoisTitulo).toBe("E depois de 12/12?");
    expect(f.depoisTexto).toBe("O WhatsApp da loja continua no seu celular, como sempre. Só deixa de aparecer aqui na Aura.");
    expect(f.depoisTexto).not.toMatch(/todas as conversas/);
  });
  it("número novo (só API): o cartão do fim avisa que as mensagens deixam de chegar", () => {
    const f = faixaDos14Dias(info("bonus", undefined, false), HOJE, null, true)!;
    expect(f.depoisTitulo).toBe("E depois de 12/12?");
    expect(f.depoisTexto).toBe("Esse número só funciona dentro da Aura. Depois de 12/12, as mensagens das clientes deixam de chegar até você, a não ser que a loja passe para o plano Negócio.");
    expect(f.depoisTexto).not.toMatch(/continua no seu celular|todas as conversas/);
  });
  it("número de hoje continua como está", () => {
    expect(faixaDos14Dias(info("bonus", undefined, true), HOJE, null, true)!.depoisTexto).toBe("O WhatsApp da loja continua no seu celular, como sempre. Só deixa de aparecer aqui na Aura.");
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

describe("faixa: conexão do número (dado real do status)", () => {
  const ATE = "2026-12-12T15:00:00.000Z";
  const FRASE = "Conecte o número da loja para começar: são 50 avisos e 5 novidades nesses 15 dias. Responder quem te chamou não gasta do saldo.";
  const botao = (t: any) => t.root.findAllByProps({ testID: "wa-faixa-14-dias-conectar" });

  it("sem número (status lido, conectado=false): pede para conectar e mostra o botão que chama a ação da tela", () => {
    const onConectar = jest.fn();
    const t = renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} bonusAteLoja={ATE} conectado={false} onConectar={onConectar} />);
    expect(textos(t)).toContain(FRASE);
    expect(textos(t)).toContain("Faltam 9 dias");
    expect(botao(t).length).toBeGreaterThan(0);
    expect(textos(t)).toContain("Conectar o número");
    renderer.act(() => { botao(t)[0].props.onPress(); });
    expect(onConectar).toHaveBeenCalledTimes(1);
  });

  it("botão e pílula ficam no mesmo grupo (alinham juntos, descem juntos)", () => {
    const t = renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} bonusAteLoja={ATE} conectado={false} onConectar={jest.fn()} />);
    const grupo = t.root.findAllByProps({ testID: "wa-faixa-14-dias-direita" })[0];
    expect(grupo.findAllByProps({ testID: "wa-faixa-14-dias-conectar" }).length).toBeGreaterThan(0);
    expect(grupo.findAllByProps({ testID: "wa-faixa-14-dias-faltam" }).length).toBeGreaterThan(0);
    expect(JSON.stringify(grupo.props.style)).toContain("center");
  });

  it("sem número, mas a tela já tem o botão (sem onConectar): só o texto, sem botão repetido", () => {
    const t = renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} bonusAteLoja={ATE} conectado={false} />);
    expect(textos(t)).toContain(FRASE);
    expect(botao(t).length).toBe(0);
  });

  it("conectada: mostra o saldo, nunca pede para conectar", () => {
    const t = renderer.create(<FaixaDos14Dias saldo={info()} hoje={HOJE} conectado={true} onConectar={jest.fn()} />);
    expect(textos(t)).toContain("Restam 42 de 50 avisos");
    expect(textos(t)).not.toContain("Conecte o número");
    expect(botao(t).length).toBe(0);
  });

  it("conectada com saldo carregando ou com erro (conectado null, sem saldo): não afirma conexão", () => {
    for (const conectado of [null, undefined]) {
      const t = renderer.create(<FaixaDos14Dias saldo={null} hoje={HOJE} bonusAteLoja={ATE} conectado={conectado} onConectar={jest.fn()} />);
      expect(textos(t)).toContain("Faltam 9 dias");
      expect(textos(t)).not.toContain("Conecte o número");
      expect(textos(t)).not.toContain("Conectar o número");
      expect(botao(t).length).toBe(0);
    }
  });
});

describe("faixa: texto do fim sem número, com saldo do servidor (contrato novo manda 50/5 mesmo sem número)", () => {
  const SEM_NUMERO = "Depois de 12/12, o WhatsApp da loja deixa de aparecer aqui na Aura, a não ser que a loja passe para o plano Negócio.";
  const FRASE = "Conecte o número da loja para começar: são 50 avisos e 5 novidades nesses 15 dias. Responder quem te chamou não gasta do saldo.";
  for (const coex of [true, false]) {
    it(`sem número COM saldo de bônus (coexistencia ${coex}): os dois cartões falam de sem número`, () => {
      const f = faixaDos14Dias(info("bonus", undefined, coex), HOJE, null, false)!;
      expect(f.saldo).toBe(FRASE);
      expect(f.depoisTexto).toBe(SEM_NUMERO);
      expect(f.depoisTexto).not.toMatch(/esse número|continua no seu celular|deixam de chegar/i);
      const t = renderer.create(<FaixaDos14Dias saldo={info("bonus", undefined, coex)} hoje={HOJE} conectado={false} onConectar={jest.fn()} />);
      expect(textos(t)).toContain(FRASE);
      expect(textos(t)).toContain(SEM_NUMERO);
    });
  }
  it("conectada: cada tipo de número segue como aprovado", () => {
    expect(faixaDos14Dias(info("bonus", undefined, true), HOJE, null, true)!.depoisTexto).toMatch(/continua no seu celular/);
    expect(faixaDos14Dias(info("bonus", undefined, false), HOJE, null, true)!.depoisTexto).toMatch(/Esse número só funciona dentro da Aura/);
  });
  it("status carregando/erro com saldo presente: texto neutro, sem afirmar o tipo do número", () => {
    for (const conectado of [null, undefined]) for (const coex of [true, false]) {
      const f = faixaDos14Dias(info("bonus", undefined, coex), HOJE, null, conectado)!;
      expect(f.depoisTexto).toBe(SEM_NUMERO);
      expect(f.saldo).toContain("Restam 42 de 50 avisos"); // o saldo real aparece; só não afirma conexão
    }
  });
});

describe("Faltam N dias: dia de calendário em São Paulo", () => {
  // concessão no dia D (02/12 em SP), fim em D+15 (17/12) às 23:59:59 de SP = 18/12 02:59:59Z
  const FIM = "2026-12-18T02:59:59.000Z";
  const faltam = (agoraISO: string) => faixaDos14Dias(null, new Date(agoraISO), FIM)!.faltam;
  it("no dia da concessão: Faltam 15 dias às 00:01, 12:00 e 23:59 de SP", () => {
    expect(faltam("2026-12-02T03:01:00.000Z")).toBe("Faltam 15 dias"); // 00:01 SP
    expect(faltam("2026-12-02T15:00:00.000Z")).toBe("Faltam 15 dias"); // 12:00 SP
    expect(faltam("2026-12-03T02:59:00.000Z")).toBe("Faltam 15 dias"); // 23:59 SP
  });
  it("virada da meia-noite de SP: cai um dia", () => {
    expect(faltam("2026-12-03T03:00:00.000Z")).toBe("Faltam 14 dias"); // 00:00 do dia seguinte
  });
  it("véspera: Falta 1 dia; último dia: Termina hoje (inclusive 23:59 SP)", () => {
    expect(faltam("2026-12-16T15:00:00.000Z")).toBe("Falta 1 dia");
    expect(faltam("2026-12-17T02:59:00.000Z")).toBe("Falta 1 dia"); // 23:59 SP do D+14
    expect(faltam("2026-12-17T03:00:00.000Z")).toBe("Termina hoje"); // 00:00 SP do D+15
    expect(faltam("2026-12-17T15:00:00.000Z")).toBe("Termina hoje"); // 12:00 SP
    expect(faltam("2026-12-18T02:00:00.000Z")).toBe("Termina hoje"); // 23:00 SP, ainda antes do fim
  });
  it("o fuso do navegador não muda o número (jest roda em SP; confere com o cálculo UTC puro)", () => {
    // Mesmos instantes, nenhum uso de getDate/getHours local: só aritmética sobre UTC-3.
    const src = require("fs").readFileSync(require("path").join(__dirname, "../components/whatsapp/waSaldo.ts"), "utf8");
    const corpo = src.slice(src.indexOf("export function faixaDos14Dias"));
    expect(corpo).not.toMatch(/getDate\(|getHours\(|getMonth\(|toLocale/);
  });
});
