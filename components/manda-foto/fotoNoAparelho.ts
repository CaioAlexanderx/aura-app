// ============================================================
// AURA. — Manda foto: escolher e reduzir a foto no aparelho (30/12/2026)
//
// A foto sai do celular com 2000 px no lado maior, em JPEG: letra de caderno
// continua legível e o envio não pesa no 4G. Redesenhar também tira a
// localização que o celular grava dentro da foto.
//
// Daqui só sai JPG. HEIC, o formato da câmera do iPhone, o servidor não aceita:
//   - no iPhone, com `accept` só de JPG, PNG e WEBP, o próprio aparelho entrega
//     a foto da galeria já convertida; se entregar o HEIC, o Safari o abre e o
//     canvas converte;
//   - onde o navegador não abre HEIC (Chrome, Windows, Android), aquela foto
//     falha com uma frase que diz o que fazer, e as outras seguem.
// ============================================================

export const LADO_MAXIMO = 2000;
const QUALIDADE = 0.85;
const LADO_DA_MINIATURA = 160;
/** O servidor recusa acima disto. */
const MAX_BYTES = 8 * 1024 * 1024;
const SEM_HEIC = "image/jpeg,image/png,image/webp";

export type FotoReduzida = { image_base64: string; mime: string; miniatura: string | null };

const erro = (code: string) => Object.assign(new Error(code), { code });

function ehIphone(): boolean {
  try {
    const nav: any = navigator;
    return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  } catch { return false; }
}

/**
 * Abre a câmera ou a galeria. Precisa ser chamado dentro do toque.
 * Desistiu (ou a câmera não abriu): lista vazia.
 */
export function escolherFotos(opcoes: { camera?: boolean }): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") { resolve([]); return; }
    const campo = document.createElement("input");
    campo.type = "file";
    campo.accept = ehIphone() ? SEM_HEIC : "image/*,.heic,.heif";
    if (opcoes.camera) campo.setAttribute("capture", "environment");
    else campo.multiple = true;
    // Fora da página, alguns navegadores de celular não avisam a escolha.
    campo.style.cssText = "position:fixed;left:-9999px;opacity:0";
    campo.setAttribute("data-testid", "manda-foto-arquivo");
    document.body.appendChild(campo);
    let resolvido = false;
    const pronto = (arquivos: File[]) => {
      if (resolvido) return;
      resolvido = true;
      campo.remove();
      resolve(arquivos);
    };
    campo.addEventListener("change", () => pronto(Array.from(campo.files || [])));
    campo.addEventListener("cancel", () => pronto([]));
    campo.click();
  });
}

const ehFoto = (f: File) => /^image\//i.test(f.type) || (!f.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) || /\.(heic|heif)$/i.test(f.name);

type Desenhavel = { fonte: any; largura: number; altura: number; solta: () => void };

async function abrir(f: File): Promise<Desenhavel | null> {
  const g: any = globalThis as any;
  if (typeof g.createImageBitmap === "function") {
    try {
      const b = await g.createImageBitmap(f, { imageOrientation: "from-image" });
      return { fonte: b, largura: b.width, altura: b.height, solta: () => { try { b.close(); } catch { /* ok */ } } };
    } catch { /* tenta pela tag de imagem */ }
  }
  const url = URL.createObjectURL(f);
  const solta = () => URL.revokeObjectURL(url);
  const img: any = new g.Image();
  const abriu = await new Promise<boolean>((ok) => { img.onload = () => ok(true); img.onerror = () => ok(false); img.src = url; });
  if (!abriu || !img.naturalWidth) { solta(); return null; }
  return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, solta };
}

function desenhar(d: Desenhavel, lado: number, qualidade: number): string {
  const escala = Math.min(1, lado / Math.max(d.largura, d.altura));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(d.largura * escala));
  tela.height = Math.max(1, Math.round(d.altura * escala));
  const ctx = tela.getContext("2d")!;
  // PNG transparente não pode virar fundo preto.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(d.fonte, 0, 0, tela.width, tela.height);
  const dados = tela.toDataURL("image/jpeg", qualidade);
  tela.width = tela.height = 0;
  return dados;
}

const semPrefixo = (dados: string) => dados.slice(dados.indexOf(",") + 1);
const lerInteiro = (f: File) => new Promise<string>((ok, falha) => {
  const r = new FileReader();
  r.onload = () => ok(semPrefixo(String(r.result)));
  r.onerror = () => falha(erro("NAO_ABRE"));
  r.readAsDataURL(f);
});

export async function reduzirFoto(f: File): Promise<FotoReduzida> {
  if (!ehFoto(f)) throw erro("NAO_E_FOTO");
  let d: Desenhavel | null = null;
  try {
    d = await abrir(f);
    if (d) {
      const grande = desenhar(d, LADO_MAXIMO, QUALIDADE);
      if (/^data:image\/jpeg/.test(grande)) {
        return { image_base64: semPrefixo(grande), mime: "image/jpeg", miniatura: desenhar(d, LADO_DA_MINIATURA, 0.7) };
      }
    }
  } catch { /* sem memória para redesenhar: tenta mandar como está */ }
  finally { d?.solta(); }
  // JPG que não coube na memória para redesenhar vai como está. Vale o que há
  // dentro do arquivo ("/9j/" é o começo de todo JPG), não o nome dele.
  if (f.size <= MAX_BYTES) {
    const inteiro = await lerInteiro(f);
    if (inteiro.startsWith("/9j/")) return { image_base64: inteiro, mime: "image/jpeg", miniatura: null };
  }
  throw erro("NAO_ABRE");
}
