// A peça que acabou de ser guardada. O cadastro avisa aqui e segue a vida: quem
// oferece a arte é o Estoque (components/artes/ArteDaPecaNova), depois que o
// cadastro fecha. Ninguém ouvindo, nada acontece.
import { create } from "zustand";

export type PecaNova = {
  loja: string;
  nome: string;
  /** Só os tamanhos com peça. */
  tamanhos: string[];
  preco: number;
  /** A foto escolhida no aparelho (data:): a arte não espera ela subir. */
  foto: string;
  /** Só existe depois de guardar: quem avisa preenche. */
  produtoId?: string;
};

export const usePecaNova = create<{ peca: PecaNova | null; avisar: (p: PecaNova) => void; limpar: () => void }>((set) => ({
  peca: null,
  avisar: (peca) => set({ peca }),
  limpar: () => set({ peca: null }),
}));
