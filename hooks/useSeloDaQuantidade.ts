// ============================================================
// useSeloDaQuantidade (31/12/2026) — o "3 ×" que espera o próximo produto.
//
// "3*" na busca do Caixa guarda a quantidade aqui; o próximo produto, por
// qualquer caminho (código, nome, bipe, clique na grade), leva ela e o selo
// some. A quantidade nunca vaza:
//   - quem lança PEGA o selo na hora, antes de qualquer espera do servidor:
//     dois bipes seguidos não levam a mesma quantidade;
//   - se o produto não existiu (ou a quantidade não servia), `devolver` põe o
//     selo de volta, mas só se nada mais aconteceu nesse meio-tempo;
//   - venda concluída, venda nova, outra loja, tela de toque ou Caixa de uma
//     mão (`ligado` falso): o selo sai.
// ============================================================
import { useEffect, useRef, useState } from "react";

/** A quantidade de UM lançamento. n = null: sem quantidade escrita (entra 1). */
export type Vez = { n: number | null; devolver: () => void };
export const SEM_QUANTIDADE: Vez = { n: null, devolver: () => undefined };

export function useSeloDaQuantidade({ ligado, lojaId }: { ligado: boolean; lojaId: string | null | undefined }) {
  const [selo, setSelo] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Lido na hora do bipe e do clique, que podem chegar antes do render novo.
  const atual = useRef<number | null>(null);
  const passo = useRef(0);

  function guardar(n: number | null) {
    passo.current++;
    atual.current = n;
    setSelo(n);
    setAviso(null);
  }
  function pegar(): Vez {
    const n = ligado ? atual.current : null;
    guardar(null);
    if (n === null) return SEM_QUANTIDADE;
    const meu = passo.current;
    return { n, devolver: () => { if (passo.current === meu) guardar(n); } };
  }
  useEffect(() => { guardar(null); }, [ligado, lojaId]);

  return { selo: ligado ? selo : null, aviso: ligado ? aviso : null, guardar, pegar, avisar: setAviso };
}

export default useSeloDaQuantidade;
