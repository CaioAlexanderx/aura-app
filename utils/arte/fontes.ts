// As letras da arte (as mesmas do app) prontas ANTES de desenhar: o canvas não
// espera a fonte chegar e desenharia com a do sistema. Sem internet para a
// fonte, segue com a reserva: a conta de quebra mede a letra que estiver.
import type { Fonte } from "./compor";

const HREF = "https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,700;9..40,800&family=Instrument+Serif&display=swap";
const FAMILIA = { serif: '"Instrument Serif", Georgia, serif', sans: '"DM Sans", "Helvetica Neue", Arial, sans-serif' };
const ESPERA_MS = 5000;

export const cssDaFonte = (f: Fonte) => `${f.peso} ${f.px}px ${FAMILIA[f.familia]}`;

const ate = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

let folha: Promise<void> | null = null;
function folhaDeFontes(): Promise<void> {
  if (!folha) {
    folha = new Promise<void>((pronto) => {
      const el = document.createElement("link");
      el.id = "arte-fontes";
      el.rel = "stylesheet";
      el.href = HREF;
      el.onload = () => pronto();
      el.onerror = () => { el.remove(); folha = null; pronto(); };
      document.head.appendChild(el);
    });
  }
  return folha;
}

/** `texto`: o que vai ser escrito, para vir também o pedaço da fonte com os acentos. */
export async function carregarFontes(texto: string): Promise<boolean> {
  if (typeof document === "undefined" || !(document as any).fonts) return false;
  const fontes = (document as any).fonts;
  const amostra = `${texto} R$ 0123456789,.·`;
  const jeitos = ['400 40px "Instrument Serif"', '400 20px "DM Sans"', '700 20px "DM Sans"', '800 20px "DM Sans"'];
  try {
    await ate((async () => {
      await folhaDeFontes();
      await Promise.all(jeitos.map((j) => fontes.load(j, amostra)));
    })(), ESPERA_MS);
    return jeitos.every((j) => fontes.check(j, amostra));
  } catch {
    return false;
  }
}
