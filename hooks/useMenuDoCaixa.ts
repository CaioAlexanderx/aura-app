// Caixa novo em tela estreita: o menu lateral começa recolhido, sem mexer na
// escolha da pessoa (o estado de TabsLayout). Se ela abrir ali, fica aberto até
// sair do Caixa. Fora do Caixa novo, nada muda.
import { useLayoutEffect, useSyncExternalStore } from "react";

type Estado = { recolher: boolean; abriuAqui: boolean; ocupa: boolean };
const FORA: Estado = { recolher: false, abriuAqui: false, ocupa: false };
let estado: Estado = FORA;
const ouvintes = new Set<() => void>();
const mudar = (novo: Estado) => { estado = novo; ouvintes.forEach((f) => f()); };
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const ler = () => estado;

/** Na tela do Caixa: pede o menu recolhido enquanto `sim`. */
export function useCaixaRecolheOMenu(sim: boolean): void {
  useLayoutEffect(() => { if (estado.recolher !== sim) mudar({ ...estado, recolher: sim }); }, [sim]);
  useLayoutEffect(() => () => mudar(FORA), []);
}

/** No celular: o Caixa novo ocupa a tela toda e rola por dentro, com a venda sempre embaixo. */
export function useCaixaOcupaATela(sim: boolean): void {
  useLayoutEffect(() => { if (estado.ocupa !== sim) mudar({ ...estado, ocupa: sim }); }, [sim]);
  useLayoutEffect(() => () => mudar(FORA), []);
}
/** Na casca do celular: a tela de agora pediu a altura inteira? */
export const useTelaOcupada = (): boolean => useSyncExternalStore(assinar, ler, ler).ocupa;

/** Na casca: o menu está recolhido agora? O botão muda a escolha da pessoa, ou só a deste Caixa. */
export function useMenuLateral(preferencia: boolean, guardar: (recolhido: boolean) => void): { recolhido: boolean; alternar: () => void } {
  const e = useSyncExternalStore(assinar, ler, ler);
  return e.recolher
    ? { recolhido: !e.abriuAqui, alternar: () => mudar({ ...estado, abriuAqui: !estado.abriuAqui }) }
    : { recolhido: preferencia, alternar: () => guardar(!preferencia) };
}
