// ============================================================
// Cartaz da vitrine (E5) — "Fale com a {loja}" com o QR do WhatsApp da loja
//
// HTML de impressão em A4 e A5, feito no app e entregue pelo mesmo caminho que cupom, carnê e etiqueta usam
// (services/printWindow: a janela abre no clique, o conteúdo navega para uma blob URL). O "baixar" é o PDF do
// diálogo de impressão do navegador.
//
//   - QR vetorial (qrcode-svg, o mesmo do vale-troca), inline: nada de imagem remota que segure a impressão.
//   - QR sempre preto no branco, com a zona de silêncio de 4 módulos: lê em qualquer impressora.
//   - A cor da loja (se houver) só enfeita a faixa e a moldura, e só se for escura o bastante; o texto é quase
//     preto. Em preto e branco o cartaz continua inteiro e legível.
//   - Nome comprido quebra em linhas (a letra encolhe por faixa de tamanho; nada passa da folha).
//   - QR: https://wa.me/<número>?text=Oi! Vim pelo cartaz da loja.
// ============================================================
import { Platform } from "react-native";
import { openPrintWindow, type PrintOutcome } from "@/services/printWindow";

let QRCodeSvg: any;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  QRCodeSvg = require("qrcode-svg");
} catch {
  QRCodeSvg = null;
}

export type FormatoDoCartaz = "a4" | "a5";
export const FORMATOS_DO_CARTAZ: readonly FormatoDoCartaz[] = ["a4", "a5"];

export const MENSAGEM_DO_CARTAZ = "Oi! Vim pelo cartaz da loja.";
export const FRASE_COM_CREDIARIO = "Novidades, reservas e o seu crediário pelo WhatsApp";
export const FRASE_SEM_CREDIARIO = "Novidades e reservas pelo WhatsApp";

export interface DadosDoCartaz {
  /** Nome da loja como a cliente conhece (nome fantasia). */
  loja: string;
  /** Só dígitos do número da loja, com DDI (5511987650000). */
  telefone?: string | null;
  /** Usado só se não houver telefone e for um link wa.me. */
  url?: string | null;
  cor?: string | null;
  crediario?: boolean;
}

/** Os dados do cartaz a partir do que o servidor manda em `cartaz` (e o que a tela já sabe da loja). */
export function dadosDoCartaz(
  cartaz: { telefone?: string | null; url?: string | null; loja?: string | null; cor?: string | null; crediario?: boolean | null } | null | undefined,
  lojaNome?: string | null,
  crediario?: boolean,
): DadosDoCartaz {
  const c = cartaz || {};
  return {
    loja: String(c.loja || lojaNome || "").trim(),
    telefone: c.telefone, url: c.url, cor: c.cor,
    crediario: typeof c.crediario === "boolean" ? c.crediario : crediario,
  };
}

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D+/g, "");

/** O link do QR: wa.me do número da loja com a mensagem pronta. null se não há número. */
export function linkDoCartaz(d: Pick<DadosDoCartaz, "telefone" | "url">): string | null {
  const n = soDigitos(d.telefone);
  if (n.length >= 10) return `https://wa.me/${n}?text=${encodeURIComponent(MENSAGEM_DO_CARTAZ)}`;
  const u = String(d.url ?? "").trim();
  if (/^https:\/\/wa\.me\/\d{10,}/.test(u)) return u;
  return null;
}

export const tituloDoCartaz = (loja: string) => `Fale com a ${String(loja || "").trim() || "nossa loja"}`;
export const fraseDoCartaz = (crediario: boolean | undefined) => (crediario === false ? FRASE_SEM_CREDIARIO : FRASE_COM_CREDIARIO);

const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** #rrggbb escura o bastante para a moldura (luminância baixa); senão o preto da casa. */
export function corDoCartaz(cor: string | null | undefined): string {
  const m = /^#([0-9a-f]{6})$/i.exec(String(cor || "").trim());
  if (!m) return "#111111";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum <= 0.55 ? `#${m[1].toLowerCase()}` : "#111111";
}

/** O QR em SVG (viewBox em módulos, zona de silêncio de 4 módulos), ou null se a lib não carregou. */
export function qrDoCartaz(conteudo: string): string | null {
  if (!QRCodeSvg || !conteudo) return null;
  try {
    const qr = new QRCodeSvg({
      content: conteudo, padding: 4, color: "#000000", background: "#ffffff", ecl: "M",
      container: "svg-viewbox", join: true, xmlDeclaration: false,
      // Orientação do padrão ISO 18004 (ver utils/valeTrocaCupom).
      swap: true,
    });
    const svg = String(qr.svg() || "");
    return svg ? svg.replace("<svg ", '<svg style="display:block;width:100%;height:auto" shape-rendering="crispEdges" role="img" aria-label="QR do WhatsApp da loja" ') : null;
  } catch {
    return null;
  }
}

/** Tamanho do título (mm no A4) por comprimento do nome: nome longo encolhe e quebra, nunca sai da folha. */
function tituloMm(titulo: string): number {
  const n = titulo.length;
  return n <= 22 ? 17 : n <= 32 ? 13.5 : n <= 46 ? 10.5 : 8.5;
}

export function htmlDoCartaz(d: DadosDoCartaz, formato: FormatoDoCartaz): string | null {
  const link = linkDoCartaz(d);
  if (!link) return null;
  const svg = qrDoCartaz(link);
  if (!svg) return null;
  const k = formato === "a5" ? 148 / 210 : 1;
  const mm = (v: number) => `${Math.round(v * k * 100) / 100}mm`;
  const cor = corDoCartaz(d.cor);
  const titulo = tituloDoCartaz(d.loja);
  const largura = formato === "a5" ? "148mm" : "210mm";
  const altura = formato === "a5" ? "210mm" : "297mm";
  const fone = soDigitos(d.telefone);
  const foneBonito = fone.length >= 12
    ? `+${fone.slice(0, 2)} (${fone.slice(2, 4)}) ${fone.slice(4, fone.length - 4)}-${fone.slice(-4)}`
    : fone.length >= 10 ? `(${fone.slice(0, 2)}) ${fone.slice(2, fone.length - 4)}-${fone.slice(-4)}` : "";
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Cartaz · ${esc(titulo)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@page{size:${formato === "a5" ? "A5" : "A4"};margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:"DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.folha{width:${largura};height:${altura};margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
  padding:${mm(26)} ${mm(18)};position:relative;overflow:hidden;page-break-after:avoid;break-after:avoid}
.faixa{position:absolute;left:0;right:0;top:0;height:${mm(9)};background:${cor}}
.faixa.baixo{top:auto;bottom:0}
h1{margin:0;font-weight:800;letter-spacing:-.02em;line-height:1.05;font-size:${mm(tituloMm(titulo))};max-width:100%;overflow-wrap:anywhere;word-break:normal;hyphens:auto;text-wrap:balance;color:#111}
.qr{width:${mm(118)};margin:${mm(12)} 0 ${mm(10)};padding:${mm(3)};background:#fff;border:${mm(1.4)} solid ${cor};border-radius:${mm(6)}}
.frase{margin:0;font-size:${mm(7.2)};line-height:1.3;font-weight:600;max-width:${mm(150)};color:#111;text-wrap:balance}
.aponte{margin:${mm(8)} 0 0;font-size:${mm(5.2)};color:#333}
.fone{margin:${mm(2)} 0 0;font-size:${mm(5.2)};font-weight:700;color:#111;letter-spacing:.02em}
@media screen{body{background:#e5e7eb}.folha{background:#fff;margin:12px auto;box-shadow:0 2px 14px rgba(0,0,0,.18)}}
@media print{.folha{margin:0;box-shadow:none}}
</style></head>
<body><main class="folha" data-cartaz="${formato}">
<div class="faixa"></div>
<h1 data-cartaz-titulo>${esc(titulo)}</h1>
<div class="qr" data-cartaz-qr>${svg}</div>
<p class="frase" data-cartaz-frase>${esc(fraseDoCartaz(d.crediario))}</p>
<p class="aponte">Aponte a câmera do celular</p>
${foneBonito ? `<p class="fone">${esc(foneBonito)}</p>` : ""}
<div class="faixa baixo"></div>
</main>
<script>window.addEventListener("load",function(){setTimeout(function(){try{window.focus();window.print()}catch(e){}},300)})</script>
</body></html>`;
}

/**
 * Abre o cartaz na janela de impressão (o diálogo do navegador imprime ou salva em PDF). Chamar DENTRO do clique:
 * a janela abre antes de qualquer espera, como em todos os papéis do app.
 */
export function imprimirCartaz(d: DadosDoCartaz, formato: FormatoDoCartaz): Promise<PrintOutcome> {
  if (Platform.OS !== "web" || typeof window === "undefined") return Promise.resolve("error");
  return openPrintWindow(async () => {
    const html = htmlDoCartaz(d, formato);
    return html ? { ok: true as const, html } : { ok: false as const, error: "Não deu para montar o cartaz agora. Confira o número da loja e tente de novo." };
  }, "width=900,height=900,scrollbars=yes");
}
