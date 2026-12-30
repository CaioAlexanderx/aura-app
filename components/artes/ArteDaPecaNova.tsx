// "Peça guardada": a arte da peça que acabou de ser cadastrada. Mora no
// Estoque e só abre com o cadastro fechado; o cadastro não espera por ela.
import { useEffect } from "react";
import { usePecaNova } from "@/stores/pecaNova";
import { lerPreferencias } from "@/utils/arte/preferencias";
import { FolhaDaArte } from "./FolhaDaArte";

export function ArteDaPecaNova({ cadastroAberto }: { cadastroAberto: boolean }) {
  const { peca, limpar } = usePecaNova();
  // O que ficou de outra tela não aparece aqui depois.
  useEffect(() => { limpar(); return limpar; }, [limpar]);
  if (!peca || cadastroAberto || !lerPreferencias(peca.loja).aoGuardar) return null;
  return (
    <FolhaDaArte visivel aoFechar={limpar} loja={peca.loja} titulo="Peça guardada" apoio="A arte para postar já está pronta."
      arte={{ tipo: "produto", nome: peca.nome, foto: peca.foto, tamanhos: peca.tamanhos, preco: peca.preco, selo: "Chegou novidade" }} />
  );
}
