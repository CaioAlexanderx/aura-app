// A chave do Caixa novo: só no layout largo e só na loja liberada
// (CAIXA_NOVO_LIBERADO). A volta para a tela de antes fica neste computador.
import { useState } from "react";
import { useAuthStore } from "@/stores/auth";
import { caixaNovoLiberado, guardarTelaDeAntes, lerTelaDeAntes } from "@/utils/caixaNovo";

export function useCaixaNovo({ largo }: { largo: boolean }) {
  const [antes, setAntes] = useState(lerTelaDeAntes);
  const company = useAuthStore((s) => (s as any).company);
  const consolidado = useAuthStore((s) => (s as any).consolidatedView) === true;
  const liberado = largo && caixaNovoLiberado(company, consolidado);
  const mudar = (v: boolean) => { guardarTelaDeAntes(v); setAntes(v); };
  return {
    /** A loja pode escolher entre as duas telas? */
    liberado,
    ligado: liberado && !antes,
    usarAntes: () => mudar(true),
    usarNova: () => mudar(false),
  };
}
