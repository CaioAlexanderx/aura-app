// A chave do Caixa de uma mão: só no celular, guardada no aparelho.
// "Abrir o Caixa completo" vale para a venda que está na tela; a próxima volta
// para o jeito escolhido.
// Trava (UMA_MAO_LIBERADO): sem liberação, nem a chave nem o modo, mesmo com a
// escolha guardada no aparelho.
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { CONSULTA_DO_TOQUE } from "@/components/screens/pdv/CameraDoCaixa";
import { useAuthStore } from "@/stores/auth";
import { guardarUmaMao, lerUmaMao, umaMaoLiberada } from "@/utils/caixaDeUmaMao";

function aparelhoDeToque(): boolean {
  try { return Platform.OS === "web" && !!window.matchMedia(CONSULTA_DO_TOQUE).matches; } catch { return false; }
}

export function useCaixaDeUmaMao({ largo, impedido, vendaConcluida }: {
  largo: boolean;
  /** O que está no Caixa só cabe no completo (condicional, comanda, pagamento dividido…). */
  impedido: boolean;
  vendaConcluida: string | null;
}) {
  const [toque] = useState(aparelhoDeToque);
  const [escolhida, setEscolhida] = useState(lerUmaMao);
  const [completoAgora, setCompletoAgora] = useState(false);
  useEffect(() => { if (vendaConcluida) setCompletoAgora(false); }, [vendaConcluida]);
  const company = useAuthStore((s) => (s as any).company);
  const consolidado = useAuthStore((s) => (s as any).consolidatedView) === true;
  const pode = umaMaoLiberada(company, consolidado) && !largo && toque && !impedido;
  const ligada = pode && escolhida && !completoAgora;
  return {
    /** A chave aparece? */
    comChave: pode,
    ligada,
    /** O modo que a pessoa usa neste aparelho, mesmo com o completo aberto só nesta venda. */
    escolhida: pode && escolhida,
    mudar: (v: boolean) => { guardarUmaMao(v); setEscolhida(v); setCompletoAgora(false); },
    abrirCompleto: () => setCompletoAgora(true),
  };
}
