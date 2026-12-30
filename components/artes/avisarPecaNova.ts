// Do cadastro recém-guardado para a arte: nome, preço, a foto do aparelho e só
// os tamanhos com peça. Serviço, preço zerado e peça sem estoque não têm o que
// anunciar. Nunca lança: a peça já está guardada.
import { usePecaNova } from "@/stores/pecaNova";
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

export function avisarPecaNova({ produto, loja, tamanhos, grade, chave, cores, fotos }: Cadastro): void {
  try {
    if (!loja || produto.unit === "srv" || !produto.name.trim()) return;
    const hexes: (string | null)[] = cores.length ? cores.map((c) => c.hex) : [null];
    const temPeca = (t: string) => hexes.some((h) => Number(grade?.[chave(h, t)]) > 0);
    const total = grade ? Object.values(grade).reduce((s, n) => s + (Number(n) || 0), 0) : Number(produto.stock) || 0;
    if (total <= 0) return;
    const foto = fotos.find((f) => f.corHex == null) || fotos[0];
    usePecaNova.getState().avisar({
      loja,
      nome: produto.name.trim(),
      tamanhos: grade ? ordenarTamanhos(tamanhos.filter(temPeca)) : [],
      preco: Number(produto.price) || 0,
      foto: foto ? (foto.base64.startsWith("data:") ? foto.base64 : `data:${foto.contentType || "image/jpeg"};base64,${foto.base64}`) : null,
    });
  } catch { /* sem a arte; o cadastro segue */ }
}
