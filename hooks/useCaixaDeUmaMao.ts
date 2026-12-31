// A chave do Caixa de uma mão: só no celular, guardada no aparelho.
// "Abrir o Caixa completo" vale para a venda que está na tela; a próxima volta
// para o jeito escolhido.
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { CONSULTA_DO_TOQUE } from "@/components/screens/pdv/CameraDoCaixa";
import { guardarUmaMao, lerUmaMao } from "@/utils/caixaDeUmaMao";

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
  const pode = !largo && toque && !impedido;
  const ligada = pode && escolhida && !completoAgora;
  return {
    /** A chave aparece? */
    comChave: pode,
    ligada,
    mudar: (v: boolean) => { guardarUmaMao(v); setEscolhida(v); setCompletoAgora(false); },
    abrirCompleto: () => setCompletoAgora(true),
  };
}
