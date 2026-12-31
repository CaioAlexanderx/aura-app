// O marco que a pessoa quis guardar. O cartão pede aqui e espera; quem mostra a
// arte é components/marcos/FolhaDoMarco, que responde quando ela fecha: `true`
// só se a arte foi postada ou baixada.
import { create } from "zustand";
import type { ArteDeFrase } from "@/utils/arte/tipos";

type Frase = Omit<ArteDeFrase, "loja">;
export type PedidoDeArte = { loja: string; arte: Frase; outras?: Frase[] };
type Estado = { pedido: PedidoDeArte | null; responde: (ficou: boolean) => void; pedir: (p: PedidoDeArte) => Promise<boolean>; responder: (ficou: boolean) => void };

const ninguem = () => {};
export const useArteDoMarco = create<Estado>((set, get) => ({
  pedido: null,
  responde: ninguem,
  pedir: (pedido) => new Promise<boolean>((responde) => {
    get().responde(false);
    set({ pedido, responde });
  }),
  responder: (ficou) => {
    const { responde } = get();
    set({ pedido: null, responde: ninguem });
    responde(ficou);
  },
}));
