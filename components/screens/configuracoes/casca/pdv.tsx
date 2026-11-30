// ============================================================
// Configurações: um só estado de pdv_settings na casca (PR B, 29/11/2026)
//
// O PUT de pdv_settings leva o objeto inteiro. Se cada bloco tivesse a
// própria instância de useSalvarPdvSettings, cada um gravaria o objeto que
// ele conhece por cima do que o outro acabou de gravar. Por isso a casca
// (app/(tabs)/configuracoes/_layout.tsx) monta UMA instância, só fora do
// consolidado, e todos os blocos leem dela: o que aparece na tela, o salvar
// e o carregando. A fila de gravação também é uma só por empresa (módulo do
// hook), então sair da tela com um PUT no ar não cruza com o próximo.
// ============================================================
import React, { createContext, useContext, useMemo } from "react";
import { useSalvarPdvSettings } from "@/hooks/useSalvarPdvSettings";
import { useAuthStore } from "@/stores/auth";

export type PdvDaCasca = ReturnType<typeof useSalvarPdvSettings>;

const PdvCtx = createContext<PdvDaCasca | null>(null);

export function PdvSettingsProvider({ children }: { children?: React.ReactNode }) {
  const v = useSalvarPdvSettings();
  const empresaId = (useAuthStore() as any)?.company?.id;
  // `salvar` é novo a cada render, mas só lê refs e a empresa atual: o valor muda quando a tela, o salvar ou a empresa mudam.
  const valor = useMemo(() => v, [v.display, v.saving, v.isLoading, v.error, v.invalidate, empresaId]); // eslint-disable-line react-hooks/exhaustive-deps
  return <PdvCtx.Provider value={valor}>{children}</PdvCtx.Provider>;
}

/** O estado único de pdv_settings da casca. Fora do provider (consolidado), é erro de programação. */
export function usePdvDaCasca(): PdvDaCasca {
  const v = useContext(PdvCtx);
  if (!v) throw new Error("usePdvDaCasca fora do PdvSettingsProvider da casca de Configurações");
  return v;
}
