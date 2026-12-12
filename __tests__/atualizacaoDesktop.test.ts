// ============================================================
// ap-26 (12/12/2026): lib/atualizacaoDesktop, o lado do painel da
// atualização do app para PC. Fora do app para PC nada acontece; dentro,
// fala com window.auraDesktop.atualizacao (desktop/src/preload.js).
// ============================================================
import { assinarAtualizacao, avisarSaudavel, lerVista, marcarOcupado, reiniciarAgora } from "@/lib/atualizacaoDesktop";

function janelaFalsa() {
  const chamadas: any[] = [];
  let ouvinte: any = null;
  const atualizacao = {
    marcarOcupado: (v: boolean) => chamadas.push(["ocupado", v]),
    avisarSaudavel: () => chamadas.push(["saudavel"]),
    reiniciarAgora: async () => "ocupado",
    consultar: async () => ({ fase: "pronta", versao: "0.2.0" }),
    aoMudar: (fn: any) => { ouvinte = fn; return () => { ouvinte = null; }; },
  };
  return { w: { auraDesktop: { ehDesktop: true, plataforma: "win32", versao: "0.1.0", atualizacao } }, chamadas, emitir: (v: any) => ouvinte && ouvinte(v), temOuvinte: () => !!ouvinte };
}

describe("fora do app para PC", () => {
  test("nada acontece", async () => {
    expect(() => marcarOcupado(true, {})).not.toThrow();
    expect(() => avisarSaudavel({})).not.toThrow();
    expect(await reiniciarAgora({})).toBe("indisponivel");
    const fn = jest.fn();
    assinarAtualizacao(fn, {})();
    expect(fn).not.toHaveBeenCalled();
  });
  test("casca antiga (sem atualizacao no preload)", async () => {
    const w = { auraDesktop: { ehDesktop: true, plataforma: "win32", versao: "0.1.0" } };
    expect(() => marcarOcupado(true, w)).not.toThrow();
    expect(await reiniciarAgora(w)).toBe("indisponivel");
  });
});

describe("no app para PC", () => {
  test("marca ocupado (só boolean true vira true) e avisa saúde", () => {
    const j = janelaFalsa();
    marcarOcupado(true, j.w);
    marcarOcupado("sim" as any, j.w);
    avisarSaudavel(j.w);
    expect(j.chamadas).toEqual([["ocupado", true], ["ocupado", false], ["saudavel"]]);
  });

  test("reiniciar devolve a resposta da casca", async () => {
    expect(await reiniciarAgora(janelaFalsa().w)).toBe("ocupado");
  });

  test("assina: estado atual + mudanças; cancelar para de ouvir", async () => {
    const j = janelaFalsa();
    const vistas: any[] = [];
    const cancelar = assinarAtualizacao((v) => vistas.push(v), j.w);
    await Promise.resolve(); await Promise.resolve();
    j.emitir({ fase: "esperando-venda", versao: "0.2.0" });
    j.emitir({ fase: "invadido", versao: "<script>" });
    cancelar();
    expect(j.temOuvinte()).toBe(false);
    expect(vistas).toEqual([
      { fase: "pronta", versao: "0.2.0" },
      { fase: "esperando-venda", versao: "0.2.0" },
      { fase: "nenhuma", versao: null },
    ]);
  });

  test("lerVista recusa versão estranha", () => {
    expect(lerVista({ fase: "pronta", versao: "<b>" })).toEqual({ fase: "pronta", versao: null });
    expect(lerVista(null)).toEqual({ fase: "nenhuma", versao: null });
  });
});
