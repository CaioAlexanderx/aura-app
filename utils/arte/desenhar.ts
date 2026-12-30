// ============================================================
// AURA. — Artes: da `Arte` ao arquivo (30/12/2026)
//
//   const pronta = await desenharArte(arte, "stories");
//   pronta.arquivo  // Blob para postar ou baixar (utils/arte/postar)
//
// Só no navegador. Lança quando o aparelho não consegue gerar a imagem; foto
// que não abre não lança: a arte sai com nome e preço, e `fotoFalhou` avisa.
// ============================================================
import { coresDaArte } from "./cores";
import { comporArte } from "./compor";
import { carregarFontes } from "./fontes";
import { carregarImagem } from "./imagens";
import { medidor, pintar } from "./pintar";
import { TAMANHO_DA_ARTE, type Arte, type ArtePronta, type FormatoDaArte } from "./tipos";

function textoDaArte(a: Arte): string {
  const da = a.tipo === "produto" ? [a.nome, a.selo, ...(a.tamanhos || [])] : a.tipo === "frase" ? [a.frase, a.apoio] : [a.titulo, ...(a.itens || [])];
  return [...da, a.loja.nome, a.loja.contato, "feito na Aura"].filter(Boolean).join(" ");
}

/** "vestido-midi-stories" */
export function nomeDoArquivo(a: Arte, formato: FormatoDaArte, tipo: string): string {
  const base = (a.tipo === "produto" ? a.nome : a.tipo === "frase" ? a.frase : a.titulo)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return `${base || "arte"}-${formato}.${tipo === "image/png" ? "png" : "jpg"}`;
}

export async function desenharArte(arte: Arte, formato: FormatoDaArte): Promise<ArtePronta> {
  const { largura, altura } = TAMANHO_DA_ARTE[formato];
  const enderecoFoto = arte.tipo === "produto" ? arte.foto : null;
  const [foto, logo] = await Promise.all([carregarImagem(enderecoFoto), carregarImagem(arte.loja.logo), carregarFontes(textoDaArte(arte))]);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("sem canvas");
  pintar(ctx, comporArte(arte, formato, coresDaArte(arte.loja.cor), { foto: !!foto, logo: logo ? logo.w / logo.h : 0 }, medidor(ctx)), { foto, logo });
  // Foto pesa menos em JPEG; só de letra, o PNG sai mais nítido e pequeno.
  const tipo = foto ? "image/jpeg" : "image/png";
  const arquivo = await new Promise<Blob | null>((r) => canvas.toBlob(r, tipo, 0.92));
  if (!arquivo) throw new Error("sem imagem");
  return { arquivo, nomeDoArquivo: nomeDoArquivo(arte, formato, tipo), largura, altura, fotoFalhou: !!enderecoFoto && !foto };
}
