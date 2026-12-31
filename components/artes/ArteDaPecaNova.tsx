// "Peça guardada" ("Produto guardado" fora da frente de moda): a arte da peça
// que acabou de ser cadastrada, sempre com foto (ver avisarPecaNova). Mora no
// Estoque e só abre com o cadastro fechado; o cadastro não espera por ela.
import { useEffect } from "react";
import { usePecaNova } from "@/stores/pecaNova";
import { lerPreferencias } from "@/utils/arte/preferencias";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { FolhaDaArte } from "./FolhaDaArte";

export function ArteDaPecaNova({ cadastroAberto }: { cadastroAberto: boolean }) {
  const { peca, limpar } = usePecaNova();
  const moda = useFrenteDeModa();
  // O que ficou de outra tela não aparece aqui depois.
  useEffect(() => { limpar(); return limpar; }, [limpar]);
  if (!peca || cadastroAberto || !lerPreferencias(peca.loja).aoGuardar) return null;
  return (
    <FolhaDaArte visivel aoFechar={limpar} loja={peca.loja} titulo={moda ? "Peça guardada" : "Produto guardado"} apoio="A arte para postar já está pronta."
      arte={{ tipo: "produto", nome: peca.nome, foto: peca.foto, tamanhos: peca.tamanhos, preco: peca.preco, selo: "Chegou novidade", produtoId: peca.produtoId }} />
  );
}
