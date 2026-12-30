// "Postar" abre o compartilhar do aparelho com a imagem; a pessoa escolhe onde.
// Sem ele, baixa a imagem. A Aura nunca publica sozinha.
import type { ArtePronta } from "./tipos";

export type AmbienteDaArte = {
  podeCompartilhar: (f: File) => boolean;
  compartilhar: (f: File) => Promise<void>;
  baixar: (pronta: ArtePronta) => void;
};

export function baixarArte(p: ArtePronta): void {
  const url = URL.createObjectURL(p.arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = p.nomeDoArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function ambienteDoAparelho(): AmbienteDaArte {
  const nav: any = typeof navigator === "undefined" ? {} : navigator;
  return {
    podeCompartilhar: (f) => {
      try { return typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [f] }) === true; } catch { return false; }
    },
    // Só a imagem: com texto junto, alguns aparelhos mandam o texto e perdem a foto.
    compartilhar: (f) => nav.share({ files: [f] }),
    baixar: baixarArte,
  };
}

/**
 * Chamar direto no toque, com a arte já pronta (o aparelho só abre o
 * compartilhar em resposta ao toque).
 * "desistiu": a pessoa fechou sem postar, e nada é baixado.
 */
export async function postarArte(p: ArtePronta, amb: AmbienteDaArte = ambienteDoAparelho()): Promise<"compartilhou" | "desistiu" | "baixou"> {
  let arquivo: File | null = null;
  try { arquivo = new File([p.arquivo], p.nomeDoArquivo, { type: p.arquivo.type }); } catch { arquivo = null; }
  if (arquivo && amb.podeCompartilhar(arquivo)) {
    try {
      await amb.compartilhar(arquivo);
      return "compartilhou";
    } catch (e: any) {
      if (e?.name === "AbortError") return "desistiu";
    }
  }
  amb.baixar(p);
  return "baixou";
}
