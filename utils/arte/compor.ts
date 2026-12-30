// ============================================================
// AURA. — Artes: onde cada coisa fica (30/12/2026)
//
// Recebe a arte e devolve uma lista de peças para pintar, em pixels da imagem
// final. Não toca em canvas: quem mede o texto vem de fora, então a conta
// (corte, sobreposição, quebra) é testada sem navegador.
//
// As medidas são as do mockup aprovado, em base 360 (produto) e 320 (frase e
// lista), multiplicadas até 1080.
// ============================================================
import { fmtReais } from "@/utils/precoNoCartao";
import type { CoresDaArte } from "./cores";
import { TAMANHO_DA_ARTE, type Arte, type ArteDeProduto, type FormatoDaArte, type LojaDaArte } from "./tipos";

export type Fonte = { familia: "serif" | "sans"; peso: 400 | 700 | 800; px: number };
export type Caixa = { x: number; y: number; w: number; h: number };
export type Peca =
  | ({ t: "caixa"; cor: string; raio?: number } & Caixa)
  | ({ t: "foto"; raio: number } & Caixa)
  | ({ t: "logo" } & Caixa)
  /** `y` é a linha de base; `caixa` é o espaço que o texto ocupa. */
  | { t: "texto"; x: number; y: number; txt: string; fonte: Fonte; cor: string; esp?: number; riscado?: boolean; caixa: Caixa };
export type Medir = (txt: string, fonte: Fonte, esp?: number) => number;

/** O que abriu de verdade. `logo` é a proporção do logotipo (largura ÷ altura); 0, sem logotipo. */
export type Disponivel = { foto: boolean; logo: number };

/**
 * O Instagram e o Status cobrem 250 px em cima e embaixo do Stories: nada
 * escrito fica ali. Só a foto ocupa o topo. A quadrada aparece inteira.
 */
export const AREA_LIVRE_DO_STORIES = { topo: 270, base: 1670 };

export const FEITO_NA_AURA = "feito na Aura";
const limpo = (v: unknown) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

/** Quebra em linhas; palavra maior que a linha é partida, e "a", "e", "à" não ficam sozinhas no fim. */
export function quebrar(txt: string, fonte: Fonte, largura: number, medir: Medir): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (let palavra of limpo(txt).split(" ")) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (medir(tentativa, fonte) <= largura) { atual = tentativa; continue; }
    const solta = / (\S)$/.exec(atual);
    if (solta && medir(`${solta[1]} ${palavra}`, fonte) <= largura) {
      linhas.push(atual.slice(0, -2));
      atual = `${solta[1]} ${palavra}`;
      continue;
    }
    if (atual) linhas.push(atual);
    while (medir(palavra, fonte) > largura && palavra.length > 1) {
      let n = palavra.length - 1;
      while (n > 1 && medir(palavra.slice(0, n), fonte) > largura) n -= 1;
      linhas.push(palavra.slice(0, n));
      palavra = palavra.slice(n);
    }
    atual = palavra;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** Corta com reticências para caber numa linha. */
export function caber(txt: string, fonte: Fonte, largura: number, medir: Medir): string {
  if (medir(txt, fonte) <= largura) return txt;
  let n = txt.length;
  while (n > 1 && medir(txt.slice(0, n).trimEnd() + "…", fonte) > largura) n -= 1;
  return txt.slice(0, n).trimEnd() + "…";
}

/** O mesmo corte, sem partir palavra. Uma palavra só, maior que a linha, corta na letra. */
export function caberPorPalavra(txt: string, fonte: Fonte, largura: number, medir: Medir): string {
  if (medir(txt, fonte) <= largura) return txt;
  const palavras = txt.split(" ");
  for (let n = palavras.length - 1; n > 0; n -= 1) {
    const curto = palavras.slice(0, n).join(" ").replace(/[\s,;:.·-]+$/, "") + "…";
    if (medir(curto, fonte) <= largura) return curto;
  }
  return caber(txt, fonte, largura, medir);
}

/** A maior letra em que o texto cabe em `linhas`. No menor tamanho, a última linha ganha reticências. */
function ajustar(txt: string, fonte: Fonte, menor: number, largura: number, linhas: number, medir: Medir) {
  const f = { ...fonte };
  for (;;) {
    const l = quebrar(txt, f, largura, medir);
    // Palavra partida ao meio só no menor tamanho.
    const partiu = limpo(txt).split(" ").some((p) => medir(p, f) > largura);
    if (l.length <= linhas && !partiu) return { fonte: f, linhas: l };
    if (f.px <= menor) {
      const cabem = l.slice(0, linhas);
      if (l.length > linhas) cabem[linhas - 1] = caber(`${cabem[linhas - 1]} ${l.slice(linhas).join(" ")}`, f, largura, medir);
      return { fonte: f, linhas: cabem };
    }
    f.px = Math.max(menor, f.px - Math.max(1, f.px * 0.04));
  }
}

/** `teto`: onde começa o primeiro texto; `base`: onde a assinatura termina. Nulos, valem as margens do mockup. */
type Tela = { k: number; W: number; H: number; teto: number | null; base: number | null; cores: CoresDaArte; medir: Medir; pecas: Peca[] };

function escrever(t: Tela, txt: string, x: number, topo: number, alturaDaLinha: number, fonte: Fonte, cor: string, extra: { esp?: number; riscado?: boolean } = {}): number {
  const w = t.medir(txt, fonte, extra.esp);
  t.pecas.push({
    t: "texto", x, y: topo + alturaDaLinha / 2 + fonte.px * 0.34, txt, fonte, cor, ...extra,
    caixa: { x, y: topo, w, h: alturaDaLinha },
  });
  return w;
}

/**
 * O pé da arte: logotipo, nome da loja, contato e "feito na Aura". Cresce da
 * base para cima e devolve onde começa.
 */
function pe(t: Tela, loja: LojaDaArte, logo: number, m: { lado: number; baixo: number; topo: number; logo: number; nome: number; contato: number; feito: number; vao: number; fio: boolean }): number {
  const { k, W, H, cores, medir } = t;
  const sans = (px: number, peso: Fonte["peso"] = 400): Fonte => ({ familia: "sans", peso, px: px * k });
  const feitoW = medir(FEITO_NA_AURA, sans(m.feito));
  const x0 = m.lado * k;
  // Logotipo comprido ganha uma moldura comprida: num círculo ninguém leria.
  const wLogo = !logo ? 0 : logo > 1.6 ? Math.min(2.4, 0.4 + logo * 0.6) * m.logo * k : m.logo * k;
  const xTexto = x0 + (logo ? wLogo + m.vao * k : 0);
  const largura = W - m.lado * k - feitoW - m.vao * k - xTexto;

  const nome = caber(limpo(loja.nome), sans(m.nome, 700), largura, medir);
  const hNome = m.nome * 1.3 * k;
  // Endereço nunca é cortado: diminui a letra e, no limite, quebra na barra.
  const contato = m.contato ? limpo(loja.contato) : "";
  let fContato = sans(m.contato || 1);
  let linhas = contato ? [contato] : [];
  while (contato && medir(contato, fContato) > largura && fContato.px > 9.5 * k) fContato = { ...fContato, px: fContato.px - 0.25 * k };
  if (contato && medir(contato, fContato) > largura) {
    fContato = sans(m.contato);
    const barra = contato.indexOf("/");
    linhas = barra > 0 ? [contato.slice(0, barra + 1), contato.slice(barra + 1)] : [contato];
    while (linhas.some((l) => medir(l, fContato) > largura) && fContato.px > 7 * k) fContato = { ...fContato, px: fContato.px - 0.25 * k };
  }
  const hContato = fContato.px * 1.3;
  const texto = hNome + linhas.length * hContato;
  const miolo = Math.max(logo ? m.logo * k : 0, texto);
  const topo = (t.base ?? H - m.baixo * k) - miolo - m.topo * k;
  const meio = topo + m.topo * k + miolo / 2;

  if (m.fio) t.pecas.push({ t: "caixa", x: 0, y: topo, w: W, h: Math.max(2, k), cor: cores.fio });
  if (logo) t.pecas.push({ t: "logo", x: x0, y: meio - (m.logo * k) / 2, w: wLogo, h: m.logo * k });
  let y = meio - texto / 2;
  if (nome) escrever(t, nome, xTexto, y, hNome, sans(m.nome, 700), cores.tinta);
  y += hNome;
  for (const l of linhas) { escrever(t, l, xTexto, y, hContato, fContato, cores.apoio); y += hContato; }
  escrever(t, FEITO_NA_AURA, W - m.lado * k - feitoW, meio - (m.feito * 1.3 * k) / 2, m.feito * 1.3 * k, sans(m.feito), cores.apoio);
  return topo;
}

function selo(t: Tela, txt: string, x: number, y: number): number {
  const { k, medir, cores, W } = t;
  const fonte: Fonte = { familia: "sans", peso: 700, px: 14 * k };
  const esp = 0.02 * fonte.px;
  while (medir(txt, fonte, esp) > W - x * 2 - 28 * k && fonte.px > 9 * k) fonte.px -= 0.5 * k;
  const h = (14 + 18) * k;
  t.pecas.push({ t: "caixa", x, y, w: medir(txt, fonte, esp) + 28 * k, h, cor: cores.selo, raio: h / 2 });
  escrever(t, txt, x + 14 * k, y, h, fonte, cores.noSelo, { esp });
  return h;
}

/** Tamanhos e preço. Lado a lado quando cabe; senão, o preço desce uma linha. Devolve a altura e quem pinta. */
function tamanhosEPreco(t: Tela, arte: ArteDeProduto, x: number, largura: number, px: { tam: number; preco: number; de: number }) {
  const { k, medir, cores } = t;
  const fTam: Fonte = { familia: "sans", peso: 400, px: px.tam * k };
  const espTam = () => fTam.px * 0.12;
  const lista = (arte.tamanhos || []).map(limpo).filter(Boolean);
  const linhasDeTamanho = (): string[] => lista.reduce<string[]>((ls, s) => {
    const junto = ls.length ? `${ls[ls.length - 1]} · ${s}` : s;
    if (ls.length && medir(junto, fTam, espTam()) <= largura) ls[ls.length - 1] = junto; else ls.push(s);
    return ls;
  }, []);
  let tams = linhasDeTamanho();
  while (tams.length > 1 && fTam.px > px.tam * 0.8 * k) { fTam.px -= 0.5 * k; tams = linhasDeTamanho(); }
  if (tams.length > 2) tams = [tams[0], caber(tams.slice(1).join(" · "), fTam, largura, medir)];

  const fPreco: Fonte = { familia: "sans", peso: 800, px: px.preco * k };
  const fDe: Fonte = { familia: "sans", peso: 400, px: px.de * k };
  const preco = arte.preco != null && arte.preco > 0 ? fmtReais(arte.preco) : "";
  const de = preco && arte.precoDe != null && arte.precoDe > (arte.preco as number) ? fmtReais(arte.precoDe) : "";
  const vao = 12 * k;
  const wDe = de ? medir(de, fDe) + 8 * k : 0;
  while (preco && wDe + medir(preco, fPreco) > largura && fPreco.px > 12 * k) fPreco.px -= k;
  const wPreco = preco ? wDe + medir(preco, fPreco) : 0;

  const hTam = fTam.px * 1.4;
  const hPreco = fPreco.px * 1.3;
  const ultimo = tams.length ? medir(tams[tams.length - 1], fTam, espTam()) : 0;
  const lado = !!tams.length && !!preco && ultimo + vao + wPreco <= largura;
  const altura = !tams.length ? (preco ? hPreco : 0)
    : !preco ? tams.length * hTam
      : lado ? (tams.length - 1) * hTam + Math.max(hTam, hPreco) : tams.length * hTam + hPreco + 2 * k;

  return {
    altura,
    pintar(topo: number) {
      let y = topo;
      tams.forEach((l, i) => {
        const hLinha = lado && i === tams.length - 1 ? Math.max(hTam, hPreco) : hTam;
        escrever(t, l, x, y, hLinha, fTam, cores.tinta, { esp: espTam() });
        if (!(lado && i === tams.length - 1)) y += hLinha;
      });
      if (!preco) return;
      if (tams.length && !lado) y += 2 * k;
      const xPreco = lado ? x + ultimo + vao : x;
      if (de) escrever(t, de, xPreco, y + fPreco.px * 0.04, hPreco, fDe, cores.apoio, { riscado: true });
      escrever(t, preco, xPreco + wDe, y, hPreco, fPreco, cores.tinta);
    },
  };
}

function comporProduto(t: Tela, arte: ArteDeProduto, formato: FormatoDaArte, tem: Disponivel) {
  const { k, W, medir, cores } = t;
  const stories = formato === "stories";
  const lado = 22 * k;
  const largura = W - 2 * lado;
  const topoDoPe = pe(t, arte.loja, tem.logo, { lado: 22, topo: 10, baixo: 16, logo: 36, nome: 15, contato: 12.5, feito: 10.5, vao: 10, fio: true });
  const oSelo = limpo(arte.selo);
  const topoDoSelo = t.teto ?? 30 * k;

  if (tem.foto) {
    const nomeEm = (linhas: number) => ajustar(arte.nome, { familia: "serif", peso: 400, px: (stories ? 38 : 30) * k }, (stories ? 24 : 20) * k, largura, linhas, medir);
    // Uma linha a mais é melhor que o nome cortado.
    let nome = nomeEm(stories ? 3 : 2);
    if (nome.linhas[nome.linhas.length - 1]?.endsWith("…")) nome = nomeEm(stories ? 4 : 3);
    const hNome = nome.fonte.px * 1.05;
    const linha = tamanhosEPreco(t, arte, lado, largura, { tam: 16, preco: 20, de: 15 });
    const altura = nome.linhas.length * hNome + (linha.altura ? 4 * k + linha.altura : 0);
    let y = topoDoPe - (stories ? 12 : 10) * k - altura;
    const foto = { x: 18 * k, y: 18 * k, w: W - 36 * k, h: y - (stories ? 18 : 14) * k - 18 * k };
    t.pecas.push({ t: "foto", raio: 20 * k, ...foto });
    if (oSelo) selo(t, oSelo, 30 * k, topoDoSelo);
    for (const l of nome.linhas) { escrever(t, l, lado, y, hNome, nome.fonte, cores.tinta); y += hNome; }
    linha.pintar(y + 4 * k);
    return;
  }

  // Sem foto: nome e preço em letra grande, do jeito da arte de frase.
  let topo = topoDoSelo;
  if (oSelo) topo += selo(t, oSelo, lado, topo);
  const linha = tamanhosEPreco(t, arte, lado, largura, { tam: stories ? 20 : 17, preco: stories ? 34 : 28, de: stories ? 20 : 17 });
  const baixo = topoDoPe - (stories ? 28 : 18) * k;
  const espaco = baixo - topo - 24 * k - (linha.altura ? linha.altura + 12 * k : 0);
  const maior = (stories ? 68 : 50) * k;
  let nome = ajustar(arte.nome, { familia: "serif", peso: 400, px: maior }, 22 * k, largura, stories ? 5 : 3, medir);
  while (nome.linhas.length * nome.fonte.px * 1.05 > espaco && nome.fonte.px > 22 * k) {
    nome = ajustar(arte.nome, { ...nome.fonte, px: nome.fonte.px * 0.92 }, 22 * k, largura, stories ? 5 : 3, medir);
  }
  const hNome = nome.fonte.px * 1.05;
  let y = baixo - nome.linhas.length * hNome - (linha.altura ? linha.altura + 12 * k : 0);
  t.pecas.push({ t: "caixa", x: lado, y: y - 22 * k, w: 34 * k, h: 3 * k, cor: cores.selo });
  for (const l of nome.linhas) { escrever(t, l, lado, y, hNome, nome.fonte, cores.tinta); y += hNome; }
  linha.pintar(y + 12 * k);
}

/** O comprimento decide a letra: "Um ano de loja." 54, "212 vendas em janeiro" 44, frase maior 36. */
const letraDaFrase = (txt: string) => (txt.length <= 16 ? 54 : txt.length <= 30 ? 44 : 36);

function comporTexto(t: Tela, loja: LojaDaArte, titulo: string, apoio: string, itens: string[], letra: number, stories: boolean, logo: number) {
  const { k, W, medir, cores } = t;
  const lado = 26 * k;
  const largura = W - 2 * lado;
  const topoDoTraco = t.teto ?? lado;
  t.pecas.push({ t: "caixa", x: lado, y: topoDoTraco, w: 34 * k, h: 3 * k, cor: cores.selo });
  const topoDoPe = pe(t, loja, logo, { lado: 26, topo: 18, baixo: 26, logo: 26, nome: 13, contato: 0, feito: 10, vao: 8, fio: false });
  const teto = topoDoTraco + 3 * k + 20 * k;

  // A lista: um nome por linha, com o número na frente.
  const fItem: Fonte = { familia: "sans", peso: 700, px: (stories ? 19 : 14) * k };
  const nomes = itens.map(limpo).filter(Boolean).slice(0, 5);
  const hItem = fItem.px * (stories ? 2.2 : 1.75);
  const hLista = nomes.length ? nomes.length * hItem + 12 * k : 0;
  const fApoio: Fonte = { familia: "sans", peso: 400, px: 14 * k };
  const apoios = apoio ? quebrar(apoio, fApoio, largura, medir).slice(0, 2) : [];
  const hApoio = apoios.length ? 8 * k + apoios.length * fApoio.px * 1.35 : 0;

  const espaco = topoDoPe - teto - hLista - hApoio;
  let f = ajustar(titulo, { familia: "serif", peso: 400, px: letra * (stories ? 1.18 : 1) * k }, 20 * k, largura, 5, medir);
  while (f.linhas.length * f.fonte.px * 1.02 > espaco && f.fonte.px > 20 * k) {
    f = ajustar(titulo, { ...f.fonte, px: f.fonte.px * 0.94 }, 20 * k, largura, 5, medir);
  }
  const hLinha = f.fonte.px * 1.02;
  let y = topoDoPe - hLista - hApoio - f.linhas.length * hLinha;
  for (const l of f.linhas) { escrever(t, l, lado, y, hLinha, f.fonte, cores.tinta); y += hLinha; }
  if (apoios.length) {
    y += 8 * k;
    for (const l of apoios) { escrever(t, l, lado, y, fApoio.px * 1.35, fApoio, cores.apoio); y += fApoio.px * 1.35; }
  }
  if (nomes.length) {
    y += 12 * k;
    const xNome = lado + fItem.px * 1.5;
    nomes.forEach((n, i) => {
      t.pecas.push({ t: "caixa", x: lado, y, w: largura, h: Math.max(2, k), cor: cores.fio });
      escrever(t, String(i + 1), lado, y, hItem, fItem, cores.selo);
      escrever(t, caberPorPalavra(n, fItem, lado + largura - xNome, medir), xNome, y, hItem, fItem, cores.tinta);
      y += hItem;
    });
  }
}

/** A arte inteira: tamanho, fundo e as peças, na ordem de pintar. */
export function comporArte(arte: Arte, formato: FormatoDaArte, cores: CoresDaArte, tem: Disponivel, medir: Medir): { largura: number; altura: number; fundo: string; pecas: Peca[] } {
  const { largura: W, altura: H } = TAMANHO_DA_ARTE[formato];
  const stories = formato === "stories";
  const t: Tela = {
    k: W / (arte.tipo === "produto" ? 360 : 320), W, H, cores, medir, pecas: [],
    teto: stories ? AREA_LIVRE_DO_STORIES.topo : null, base: stories ? AREA_LIVRE_DO_STORIES.base : null,
  };
  if (arte.tipo === "produto") comporProduto(t, arte, formato, tem);
  else if (arte.tipo === "frase") comporTexto(t, arte.loja, limpo(arte.frase), limpo(arte.apoio), [], arte.letra || letraDaFrase(limpo(arte.frase)), stories, tem.logo);
  else comporTexto(t, arte.loja, limpo(arte.titulo), "", arte.itens || [], arte.itens && arte.itens.length ? 36 : 44, stories, tem.logo);
  return { largura: W, altura: H, fundo: cores.fundo, pecas: t.pecas };
}
