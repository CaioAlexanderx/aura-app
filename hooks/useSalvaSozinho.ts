// ============================================================
// Equipe: cada mudança de acesso grava na hora (22/12/2026)
//
// O resto das Configurações salva sozinho desde 29/11; a Equipe ainda pedia
// "Salvar permissões" no fim da lista. Quem desligava um interruptor e saía
// da tela achava que tinha desligado, e nada chegava ao servidor.
//
// Um pedido por vez: mudança feita enquanto o anterior viaja espera e vai
// junta no próximo (o servidor recebe o objeto inteiro; dois pedidos ao mesmo
// tempo poderiam chegar trocados). Se gravar falha, volta ao último valor
// confirmado, para a tela nunca mostrar desligado o que continua ligado.
// O aviso de sucesso e o de erro são de quem grava.
// ============================================================
import { useCallback, useRef, useState } from "react";

export function useSalvaSozinho<T extends object>(inicial: T, gravar: (valor: T, anterior: T) => Promise<unknown>) {
  const [valor, setValor] = useState<T>(inicial);
  const atual = useRef<T>(inicial);
  const confirmado = useRef<T>(inicial);
  const viajando = useRef(false);
  const gravarRef = useRef(gravar);
  gravarRef.current = gravar;

  const mudar = useCallback(async (parcial: Partial<T>) => {
    atual.current = { ...atual.current, ...parcial };
    setValor(atual.current);
    if (viajando.current) return;
    viajando.current = true;
    try {
      while (atual.current !== confirmado.current) {
        const enviado = atual.current;
        try {
          await gravarRef.current(enviado, confirmado.current);
          confirmado.current = enviado;
        } catch {
          if (atual.current === enviado) {
            atual.current = confirmado.current;
            setValor(confirmado.current);
          }
        }
      }
    } finally {
      viajando.current = false;
    }
  }, []);

  return { valor, mudar };
}
