// A Aurinha fica atrás da trava até a decisão do Caio (28/11/2026): lojista comum
// não vê nada; equipe Aura e empresa sandbox continuam vendo para testar.
import { AURINHA_WA_LIBERADA, aurinhaVisivel } from "@/utils/aurinhaLiberada";
import { waSaldoInfo, TEXTO_OFERTA_ESSENCIAL_SEM_AURINHA } from "@/components/whatsapp/waSaldo";
import { guia1, guia2, guiaDe } from "@/components/whatsapp/guias/guiasConteudo";

describe("aurinhaVisivel", () => {
  it("a constante sai desligada", () => {
    expect(AURINHA_WA_LIBERADA).toBe(false);
  });
  it("loja comum não vê", () => {
    expect(aurinhaVisivel({ is_staff: false }, { is_sandbox: false }, false)).toBe(false);
    expect(aurinhaVisivel(null, null)).toBe(false);
  });
  it("equipe Aura vê", () => {
    expect(aurinhaVisivel({ is_staff: true }, {}, false)).toBe(true);
  });
  it("sandbox vê, mas não no consolidado", () => {
    expect(aurinhaVisivel({}, { is_sandbox: true }, false)).toBe(true);
    expect(aurinhaVisivel({}, { is_sandbox: true }, true)).toBe(false);
  });
  it("constante ligada libera para todos", () => {
    expect(aurinhaVisivel({}, {}, false, true)).toBe(true);
  });
});

const bal = (total: number, usado: number) => ({ total, usado, restante: total - usado, baixo: false, esgotado: false });
const raw: any = {
  ativo: true, mes: "2026-11",
  plano: { renova: false },
  saldos: { novidades: bal(10, 0), avisos: bal(50, 0), aurinha: bal(30, 0) },
};

describe("saldos sem a Aurinha", () => {
  it("com a Aurinha oculta ficam só Novidades e Avisos e o presente não a cita", () => {
    const i = waSaldoInfo(raw, new Date(2026, 10, 28), false)!;
    expect(i.baldes.map((b) => b.key)).toEqual(["novidades", "avisos"]);
    expect(i.textoPresente).not.toMatch(/Aurinha/);
    expect(TEXTO_OFERTA_ESSENCIAL_SEM_AURINHA).not.toMatch(/Aurinha/);
  });
  it("oculta, o balde da Aurinha torto não derruba a leitura", () => {
    const torto = { ...raw, saldos: { ...raw.saldos, aurinha: null } };
    expect(waSaldoInfo(torto, new Date(2026, 10, 28), false)).not.toBeNull();
    expect(waSaldoInfo(torto, new Date(2026, 10, 28), true)).toBeNull();
  });
  it("visível, continuam os três", () => {
    expect(waSaldoInfo(raw, new Date(2026, 10, 28))!.baldes).toHaveLength(3);
  });
});

describe("guias sem a Aurinha", () => {
  it("nenhum texto dos guias 1 e 2 cita a Aurinha", () => {
    const txt = JSON.stringify([guia1(false, false), guia2(false), guiaDe(2, false, false)]);
    expect(txt).not.toMatch(/Aurinha/i);
  });
  it("visível, o texto de sempre", () => {
    expect(JSON.stringify(guia2())).toMatch(/Aurinha/);
  });
});
