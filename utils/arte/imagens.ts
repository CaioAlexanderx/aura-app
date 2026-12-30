// ============================================================
// AURA. — Artes: abrir a foto e o logotipo para o canvas (30/12/2026)
//
// O canvas só deixa exportar quando a imagem veio com permissão (CORS). O
// domínio próprio das fotos (r2.getaura.com.br) manda essa permissão; o
// endereço antigo do mesmo depósito (pub-<hash>.r2.dev) não garante, então
// aqui ele é trocado, como o servidor já faz na loja online.
//
// A armadilha: o navegador pode ter guardado a MESMA foto de um <img> comum,
// sem a permissão, e recusar a cópia guardada. Na recusa, busca de novo na
// rede. Não abriu mesmo assim: devolve null, e a arte sai sem foto.
// ============================================================

const R2_DEV = /^https:\/\/pub-[0-9a-f]{32}\.r2\.dev\//i;
const DOMINIO_DAS_FOTOS = "https://r2.getaura.com.br/";
const ESPERA_MS = 12000;

/** O endereço que o canvas pode usar. */
export function enderecoDaFoto(url?: string | null): string | null {
  const u = typeof url === "string" ? url.trim() : "";
  if (!u) return null;
  return u.replace(R2_DEV, DOMINIO_DAS_FOTOS);
}

export type ImagemAberta = { fonte: CanvasImageSource; w: number; h: number };

function abrirImagem(src: string): Promise<ImagemAberta | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const prazo = setTimeout(() => resolve(null), ESPERA_MS);
    img.onload = () => {
      clearTimeout(prazo);
      // SVG sem medida própria abre com 0: vale um quadrado.
      resolve({ fonte: img, w: img.naturalWidth || 512, h: img.naturalHeight || 512 });
    };
    img.onerror = () => { clearTimeout(prazo); resolve(null); };
    img.src = src;
  });
}

async function baixar(url: string, cache: RequestCache): Promise<Blob> {
  const corta = typeof AbortController === "undefined" ? null : new AbortController();
  const prazo = setTimeout(() => corta?.abort(), ESPERA_MS);
  try {
    const r = await fetch(url, { mode: "cors", credentials: "omit", cache, signal: corta?.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.blob();
  } finally {
    clearTimeout(prazo);
  }
}

async function carregar(url: string): Promise<ImagemAberta | null> {
  if (/^(data|blob):/i.test(url)) return abrirImagem(url);
  let blob: Blob;
  try {
    blob = await baixar(url, "default");
  } catch {
    try { blob = await baixar(url, "reload"); } catch { return null; }
  }
  const local = URL.createObjectURL(blob);
  try {
    return await abrirImagem(local);
  } finally {
    // A imagem já está decodificada; o endereço local não é mais usado.
    setTimeout(() => URL.revokeObjectURL(local), 1000);
  }
}

// As últimas imagens: ligar o preço ou trocar o formato não baixa de novo.
const GUARDADAS = 12;
const abertas = new Map<string, Promise<ImagemAberta | null>>();

export function carregarImagem(endereco?: string | null): Promise<ImagemAberta | null> {
  const url = enderecoDaFoto(endereco);
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  let p = abertas.get(url);
  if (!p) {
    p = carregar(url).catch(() => null);
    abertas.set(url, p);
    // Falha não fica guardada: "Tentar de novo" tenta de verdade.
    p.then((r) => { if (!r) abertas.delete(url); });
    if (abertas.size > GUARDADAS) abertas.delete(abertas.keys().next().value as string);
  }
  return p;
}
