import { create } from "zustand";

// ============================================================
// A foto da primeira peça (Painel de estreia, 30/12/2026)
//
// "Fotografar a primeira peça" abre a câmera no próprio toque (depois dele o
// navegador do celular recusa) e, atrás dela, o cadastro. A foto passa por
// aqui até o cadastro aberto, que a põe na fila como se fosse escolhida lá.
// ============================================================

export type FotoDaPeca = { base64: string; contentType: string; em: number };

/** Foto velha não entra no cadastro de outra peça. */
export const FOTO_VALE_MS = 60_000;

type Estado = {
  foto: FotoDaPeca | null;
  guardar: (base64: string, contentType: string) => void;
  /** Entrega a foto uma vez só. */
  pegar: () => FotoDaPeca | null;
  limpar: () => void;
};

export const useFotoDaPrimeiraPeca = create<Estado>((set, get) => ({
  foto: null,
  guardar: (base64, contentType) => set({ foto: { base64, contentType, em: Date.now() } }),
  pegar: () => {
    const f = get().foto;
    if (!f) return null;
    set({ foto: null });
    return Date.now() - f.em < FOTO_VALE_MS ? f : null;
  },
  limpar: () => set({ foto: null }),
}));
