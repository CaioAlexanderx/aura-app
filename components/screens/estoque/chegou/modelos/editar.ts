// ============================================================
// AURA. — Nota com cores e tamanhos: tudo que a lojista muda (28/12/2026)
// ============================================================
import type { AcaoDoModelo, ConferenciaPorModelo } from "./tipos";
import { montarConferencia } from "./resumir";

/** Uma mudança, sempre com volta (`{ tipo: "desfazer" }`). O mesmo objeto quando nada mudou. */
export function editar(c: ConferenciaPorModelo, acao: AcaoDoModelo): ConferenciaPorModelo {
  if (acao.tipo === "desfazer") {
    const passos = c.historico.passos;
    if (!passos.length) return c;
    const { antes } = passos[passos.length - 1];
    return montarConferencia(antes.modelos, antes.fonte, antes.semAgrupar, { passos: passos.slice(0, -1) });
  }
  return c;
}
