// Pinta no canvas o que compor.ts decidiu. Nada aqui muda posição.
import { cssDaFonte } from "./fontes";
import type { Caixa, Medir, Peca } from "./compor";
import type { ImagemAberta } from "./imagens";

type Ctx = CanvasRenderingContext2D;

/** Mede como a tela escreve: com espaço entre letras, uma a uma. */
export function medidor(ctx: Ctx): Medir {
  return (txt, fonte, esp = 0) => {
    ctx.font = cssDaFonte(fonte);
    if (!esp) return ctx.measureText(txt).width;
    return [...txt].reduce((s, c) => s + ctx.measureText(c).width + esp, 0) - (txt ? esp : 0);
  };
}

function arredondado(ctx: Ctx, { x, y, w, h }: Caixa, raio: number) {
  const r = Math.min(raio, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const ESCURO = "#1c1917";

/** Quanto da foto pode sair no corte. Acima disso, a foto entra inteira. */
export const CORTE_MAXIMO = 0.36;

/** Onde a foto entra na moldura: preenchendo, ou inteira quando preencher cortaria demais a peça. */
export function encaixe(img: { w: number; h: number }, m: Caixa): Caixa & { inteira: boolean } {
  const cabe = Math.min(m.w / img.w, m.h / img.h);
  const enche = Math.max(m.w / img.w, m.h / img.h);
  const inteira = 1 - cabe / enche > CORTE_MAXIMO;
  const s = inteira ? cabe : enche;
  const w = img.w * s, h = img.h * s;
  return { x: m.x + (m.w - w) / 2, y: m.y + (m.h - h) / 2, w, h, inteira };
}

/** A imagem reduzida a 16 × 16, para ler as beiradas e a claridade. */
function miniatura(img: ImagemAberta, fundo?: string): Ctx | null {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const x = c.getContext("2d", { willReadFrequently: true } as any) as Ctx | null;
  if (!x) return null;
  if (fundo) { x.fillStyle = fundo; x.fillRect(0, 0, 16, 16); }
  x.drawImage(img.fonte, 0, 0, 16, 16);
  return x;
}

/**
 * O que sobra da moldura continua as beiradas da foto. Para os lados, de cima a
 * baixo (parede e chão seguem); em cima e embaixo, só quatro cores: detalhe
 * viraria risco.
 */
function continuarBeiradas(ctx: Ctx, img: ImagemAberta, m: Caixa, e: Caixa) {
  const mini = miniatura(img, "#ffffff");
  if (!mini) return;
  const faixa = (deitada: boolean, borda: number, area: Caixa) => {
    const d = (deitada ? mini.getImageData(0, borda, 16, 1) : mini.getImageData(borda, 0, 1, 16)).data;
    const g = deitada ? ctx.createLinearGradient(m.x, 0, m.x + m.w, 0) : ctx.createLinearGradient(0, m.y, 0, m.y + m.h);
    const junta = deitada ? 4 : 1;
    for (let c = 0; c < 16; c += junta) {
      const cor = [0, 1, 2].map((k) => {
        let soma = 0;
        for (let n = 0; n < junta; n += 1) soma += d[(c + n) * 4 + k];
        return Math.round(soma / junta);
      });
      g.addColorStop((c + junta / 2) / 16, `rgb(${cor.join(",")})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(area.x, area.y, area.w, area.h);
  };
  if (e.w < m.w) {
    faixa(false, 0, { x: m.x, y: m.y, w: e.x - m.x + 2, h: m.h });
    faixa(false, 15, { x: e.x + e.w - 2, y: m.y, w: m.x + m.w - e.x - e.w + 2, h: m.h });
  } else {
    faixa(true, 0, { x: m.x, y: m.y, w: m.w, h: e.y - m.y + 2 });
    faixa(true, 15, { x: m.x, y: e.y + e.h - 2, w: m.w, h: m.y + m.h - e.y - e.h + 2 });
  }
}

/** Logotipo claro, de fundo transparente, some no branco: esse vai sobre escuro. */
function logoClaro(img: ImagemAberta): boolean {
  try {
    const d = miniatura(img)?.getImageData(0, 0, 16, 16).data;
    if (!d) return false;
    let peso = 0, luz = 0, vazios = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      if (a < 0.1) vazios += 1;
      peso += a;
      luz += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    }
    return vazios > 12 && peso > 0 && luz / peso > 215;
  } catch {
    return false;
  }
}

export function pintar(ctx: Ctx, arte: { largura: number; altura: number; fundo: string; pecas: Peca[] }, imagens: { foto: ImagemAberta | null; logo: ImagemAberta | null }) {
  ctx.fillStyle = arte.fundo;
  ctx.fillRect(0, 0, arte.largura, arte.altura);
  ctx.imageSmoothingQuality = "high";
  ctx.textBaseline = "alphabetic";
  for (const p of arte.pecas) {
    if (p.t === "caixa") {
      ctx.fillStyle = p.cor;
      if (p.raio) { arredondado(ctx, p, p.raio); ctx.fill(); } else ctx.fillRect(p.x, p.y, p.w, p.h);
    } else if (p.t === "foto" && imagens.foto) {
      const e = encaixe(imagens.foto, p);
      ctx.save();
      arredondado(ctx, p, p.raio);
      ctx.clip();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      if (e.inteira) continuarBeiradas(ctx, imagens.foto, p, e);
      ctx.drawImage(imagens.foto.fonte, e.x, e.y, e.w, e.h);
      ctx.restore();
    } else if (p.t === "logo" && imagens.logo) {
      // Quadrado enche o círculo; os outros entram inteiros. Moldura comprida: logotipo comprido.
      const { w, h } = imagens.logo;
      const comprida = p.w > p.h * 1.05;
      const quadrado = Math.max(w, h) / Math.min(w, h) < 1.15;
      const s = comprida ? Math.min((p.w - p.h * 0.5) / w, (p.h * 0.72) / h) : quadrado ? p.w / Math.min(w, h) : (p.w * 0.94) / Math.hypot(w, h);
      ctx.save();
      arredondado(ctx, p, p.h / 2);
      ctx.clip();
      ctx.fillStyle = logoClaro(imagens.logo) ? ESCURO : "#ffffff";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.drawImage(imagens.logo.fonte, p.x + (p.w - w * s) / 2, p.y + (p.h - h * s) / 2, w * s, h * s);
      ctx.restore();
    } else if (p.t === "texto") {
      ctx.font = cssDaFonte(p.fonte);
      ctx.fillStyle = p.cor;
      if (p.esp) {
        let x = p.x;
        for (const c of p.txt) { ctx.fillText(c, x, p.y); x += ctx.measureText(c).width + p.esp; }
      } else ctx.fillText(p.txt, p.x, p.y);
      if (p.riscado) ctx.fillRect(p.x, p.y - p.fonte.px * 0.3, p.caixa.w, Math.max(2, p.fonte.px * 0.07));
    }
  }
}
