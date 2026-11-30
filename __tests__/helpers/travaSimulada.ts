// ============================================================
// A trava do WhatsApp oficial, simulada (utils/whatsappOficialLiberado.ts).
//
// Desde a virada (30/11/2026) a constante WHATSAPP_OFICIAL_LIBERADO é true. Os testes do
// MECANISMO da trava (loja comum fora da tela nova, equipe/sandbox à frente, etc.) precisam
// dela fechada: este módulo troca a constante pelo valor simulado, sem tocar no código real.
//
// Uso, no topo do teste (a factory do jest.mock só enxerga o que começa com "mock" ou o require):
//   jest.mock("@/utils/whatsappOficialLiberado", () =>
//     require("../../helpers/travaSimulada").moduloComTrava(jest.requireActual("@/utils/whatsappOficialLiberado")));
//   import { setTrava } from "../../helpers/travaSimulada";
//   beforeEach(() => setTrava(false));   // false = fechada; true = aberta; null = a constante de verdade
// ============================================================
let valor: boolean | null = false;

export function setTrava(v: boolean | null): void { valor = v; }
export function getTrava(): boolean | null { return valor; }

export function moduloComTrava(real: any): any {
  const m: any = {
    ...real,
    whatsappOficialLiberadoPara: (u: any, l?: boolean, sb?: boolean) => real.whatsappOficialLiberadoPara(u, valor === null ? l : valor, sb),
    whatsappOficialVisivel: (s: any, u: any, l?: boolean, sb?: boolean) => real.whatsappOficialVisivel(s, u, valor === null ? l : valor, sb),
  };
  // defineProperty, e não `get` no literal: o spread do babel lê o getter na hora.
  Object.defineProperty(m, "WHATSAPP_OFICIAL_LIBERADO", { get: () => (valor === null ? real.WHATSAPP_OFICIAL_LIBERADO : valor), enumerable: true });
  return m;
}
