import { create } from "zustand";

// O Painel de estreia está na tela (ou ainda não se sabe qual Painel é).
// Enquanto isso, novidade e guia esperam: a estreia tem um chamado só.
// Escrito por components/estreia/useEstreia (30/12/2026).
export const usePainelDeEstreia = create<{ naTela: boolean }>(() => ({ naTela: false }));
