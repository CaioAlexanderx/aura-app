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

/** A cor da beirada da foto, para a moldura continuar a parede atrás da peça. */
function corDaBeirada(img: ImagemAberta, deitada: boolean): string {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const x = c.getContext("2d", { willReadFrequently: true } as any) as Ctx;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 16, 16);
    x.drawImage(img.fonte, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    const soma = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < 256; i += 1) {
      const l = Math.floor(i / 16), col = i % 16;
      if (deitada ? l > 0 && l < 15 : col > 0 && col < 15) continue;
      for (let j = 0; j < 3; j += 1) soma[j] += d[i * 4 + j];
      n += 1;
    }
    return `rgb(${soma.map((s) => Math.round(s / n)).join(",")})`;
  } catch {
    return "#ffffff";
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
      ctx.fillStyle = e.inteira ? corDaBeirada(imagens.foto, imagens.foto.w > imagens.foto.h) : "#ffffff";
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.drawImage(imagens.foto.fonte, e.x, e.y, e.w, e.h);
      ctx.restore();
    } else if (p.t === "logo" && imagens.logo) {
      // Quadrado enche o círculo; comprido entra inteiro, em fundo branco.
      const { w, h } = imagens.logo;
      const proporcao = Math.max(w, h) / Math.min(w, h);
      const s = proporcao < 1.15 ? p.w / Math.min(w, h) : (p.w * 0.94) / Math.hypot(w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = "#ffffff";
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
