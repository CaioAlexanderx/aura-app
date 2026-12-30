import { request } from "./api";

// ============================================================
// Volta combinada (Aura-backend: routes/volta.js, migration 550): um aviso por
// três manhãs, na hora em que a loja abre. Sempre sobre quem está logado.
// Servidor antigo responde 404 e nada aparece.
// ============================================================

export type Combinado = {
  hora: number;
  /** false = a pessoa desligou, mas ainda há manhã para ligar de novo. */
  ligado: boolean;
  /** AAAA-MM-DD */
  inicio: string;
  restam: number;
};

export type Volta = {
  ligado: boolean;
  oferecer: boolean;
  combinado: Combinado | null;
  /** O aviso de hoje falou das peças que chegaram ao Caixa. */
  hoje: { pecas: number } | null;
  nome?: string | null;
  /** Só com `oferecer`. */
  hora?: number;
  horas?: number[];
  /** O resumo da semana chega a esta pessoa depois das três manhãs. */
  semanal?: boolean;
  previas?: {
    /**
     * `pronta_as`: a hora de amanhã em que as peças ficam prontas. `antes` e `depois`
     * dela são as frases do aviso. Tudo null = sem prazo para dizer.
     */
    fotos: { pronta_as: number | null; antes: string | null; depois: string | null } | null;
    venda: { frase: string } | null;
  };
};

const base = (companyId: string) => "/companies/" + companyId + "/volta";

export const voltaApi = {
  ler: (companyId: string) => request<Volta>(base(companyId), { retry: 0 }),
  combinar: (companyId: string, hora: number) => request<Volta>(base(companyId), { method: "POST", body: { hora }, retry: 0 }),
  recusar: (companyId: string) => request<Volta>(base(companyId) + "/recusar", { method: "POST", body: {}, retry: 0 }),
  mudar: (companyId: string, o: { ligado?: boolean; hora?: number }) => request<Volta>(base(companyId), { method: "PATCH", body: o, retry: 0 }),
};
