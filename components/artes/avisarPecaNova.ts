// Do cadastro recém-guardado para a arte: nome, preço, a foto do aparelho e só
// os tamanhos com peça. Serviço, peça sem foto e peça sem estoque não têm arte,
// nem loja que desligou a chave. Nunca lança: o cadastro não depende disto.
import { usePecaNova, type PecaNova } from "@/stores/pecaNova";
import { lerPreferencias } from "@/utils/arte/preferencias";
import { ordenarTamanhos } from "@/utils/ordemDeTamanhos";

type Cadastro = {
  produto: { name: string; price: number; stock?: number; unit?: string };
  loja: string;
  tamanhos: string[];
  /** Quantas peças por cor e tamanho; nula quando o produto não tem grade. */
  grade: Record<string, number> | null;
  chave: (hex: string | null, tamanho: string | null) => string;
  cores: { hex: string }[];
  fotos: { corHex: string | null; base64: string; contentType: string }[];
};

/** A peça que a folha "Peça guardada" vai mostrar, ou null: a folha não abre. */
export function pecaParaArte({ produto, loja, tamanhos, grade, chave, cores, fotos }: Cadastro): PecaNova | null {
  try {
    if (!loja || produto.unit === "srv" || !produto.name.trim() || !lerPreferencias(loja).aoGuardar) return null;
    const foto = fotos.find((f) => f.corHex == null) || fotos[0];
    if (!foto?.base64) return null;
    const hexes: (string | null)[] = cores.length ? cores.map((c) => c.hex) : [null];
    const temPeca = (t: string) => hexes.some((h) => Number(grade?.[chave(h, t)]) > 0);
    const total = grade ? Object.values(grade).reduce((s, n) => s + (Number(n) || 0), 0) : Number(produto.stock) || 0;
    if (total <= 0) return null;
    return {
      loja,
      nome: produto.name.trim(),
      tamanhos: grade ? ordenarTamanhos(tamanhos.filter(temPeca)) : [],
      preco: Number(produto.price) || 0,
      foto: foto.base64.startsWith("data:") ? foto.base64 : `data:${foto.contentType || "image/jpeg"};base64,${foto.base64}`,
    };
  } catch {
    return null;
  }
}

export const avisarPecaNova = (peca: PecaNova): void => usePecaNova.getState().avisar(peca);
