// A chave do Caixa novo: só na loja liberada (CAIXA_NOVO_LIBERADO), em qualquer
// largura do navegador. A volta para a tela de antes fica neste aparelho.
import { useMemo, useState } from "react";
import { Platform } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { LARGURA_DA_CASCA_DO_CELULAR, LARGURA_DO_CELULAR, caixaNovoLiberado, guardarTelaDeAntes, lerTelaDeAntes } from "@/utils/caixaNovo";

export function useCaixaNovo({ largo }: { largo: boolean }) {
  const [antes, setAntes] = useState(lerTelaDeAntes);
  const company = useAuthStore((s) => (s as any).company);
  const consolidado = useAuthStore((s) => (s as any).consolidatedView) === true;
  const liberado = (largo || Platform.OS === "web") && caixaNovoLiberado(company, consolidado);
  const mudar = (v: boolean) => { guardarTelaDeAntes(v); setAntes(v); };
  return {
    /** A loja pode escolher entre as duas telas? */
    liberado,
    ligado: liberado && !antes,
    usarAntes: () => mudar(true),
    usarNova: () => mudar(false),
  };
}

/**
 * De 721 a 768 px o app usa a casca do celular, e o Caixa novo pede o menu
 * recolhido. Decidido ao entrar no Caixa (e quando a largura muda de faixa):
 * trocar de tela lá dentro não troca a casca, que desmontaria a venda.
 */
export function useCascaDoCaixaNovo(rota: string | null | undefined, largura: number): boolean {
  const company = useAuthStore((s) => (s as any).company);
  const consolidado = useAuthStore((s) => (s as any).consolidatedView) === true;
  const naFaixa = Platform.OS === "web" && rota === "/pdv" && largura > LARGURA_DO_CELULAR && largura <= LARGURA_DA_CASCA_DO_CELULAR;
  const liberado = naFaixa && caixaNovoLiberado(company, consolidado);
  return useMemo(() => liberado && !lerTelaDeAntes(), [liberado]);
}
