// ============================================================================
// AURA. — Etiquetas: "Minha medida" (medida livre em mm) — 15/10/2026
//
// Mockup aprovado pelo Caio: docs/mockups/etiqueta-self-service.html. O
// lojista informa largura e altura da etiqueta em mm, quantas etiquetas lado
// a lado, o espaço entre elas e ganha um ajuste horizontal e vertical da
// impressão. Vale para todos os planos (é do Estoque, sem gate novo).
//
// Este módulo é puro: o spec, os limites, a sanitização e a conversão do
// spec num preset equivalente aos fixos de LABEL_SIZE_PRESETS. A etiqueta
// sai pelo MESMO buildLabelHtml (mesmo .bc-box, mesmo SVG, mesmo
// BARCODE_OPTS, LOCKED). Os modelos fixos não passam por aqui: o HTML deles
// é cobrado byte a byte por __tests__/etiquetasDouradas.test.ts.
//
// Desenho do conteúdo (escolha documentada, pedido do brief): a medida livre
// usa o desenho "editorial" (o do 105x21 e do 40x25) — nome inteiro em até 2
// linhas, selo de tamanho/cor ao lado do preço e o código de barras no
// rodapé, com o script de ajuste automático que encolhe nome e selo quando
// não cabem. Por proporção:
//   - etiqueta com 35 mm ou mais de largura e 25 mm ou mais de altura usa o
//     "compacto" (mais respiro em volta do texto, o do 40x25);
//   - menor que isso, o editorial justo (o do 33x21);
//   - etiqueta maior que 33x21 ganha texto proporcionalmente maior
//     (escalaTexto, até 1,8x), limitado pela altura que sobra para o código
//     de barras não ser espremido. O código de barras NUNCA escala: segue o
//     BARCODE_OPTS (LOCKED), lido pela pistola.
//
// REGRA DA "TAG VERTICAL" (22/10/2026, Doce Encanto, Zebra ZD220, tag de
// couchê em pé 35x60 mm, 3 colunas, rolo de 105 mm, sem vão):
//   medida própria EM PÉ, com alturaMm >= 1,5 x larguraMm, usa o desenho
//   "tag vertical" em vez do editorial. Qualquer outra medida e TODOS os
//   modelos fixos continuam exatamente como antes (fixtures douradas em
//   __tests__/etiquetaMedidaLivreDourada.test.ts e etiquetasDouradas.test.ts).
//   - Por que proporção e não um campo "desenho" na medida: o backend só
//     guarda os campos numéricos da medida (label_custom_specs) e
//     descartaria um campo novo. A regra liga o desenho só pelos números que
//     já estão gravados na conta.
//   - Conta exata, em décimos de mm (35 x 52,5 entra; 35 x 52,4 não).
//   - Desenho, de cima para baixo e centralizado: respiro no topo para a
//     fenda/furo da tag (~7 mm; 12% da altura em tag mais baixa), nome da
//     loja numa linha (Montserrat em negrito, a mesma do editorial), nome
//     do produto em até 2 linhas, "Cód: <SKU>" (código interno do cadastro;
//     sem SKU, ou com o "---" do cadastro, a linha some),
//     "C: <cor>  T: <tamanho>" (só com variante), código de barras (o MESMO
//     .bc-box/SVG/BARCODE_OPTS, LOCKED, que nunca escala) e o preço grande
//     no rodapé. Texto proporcional à largura (35 mm = 1x).
//   - Só a etiqueta com código de barras muda. QR e o teste de posição
//     (moldura) da medida em pé saem como antes.
//   - Para desfazer: ehTagVertical devolver false (ou reverter o PR); a
//     medida da loja continua gravada e volta ao editorial.
//
// LINHA DE DOBRA DA TAG (28/10/2026, opção B do mockup
// https://claude.ai/artifact/7brLRCqJvVV5sLLUxmicAD, escolhida pelo Caio):
//   a tag couchê 35x60 da Doce Encanto tem uma linha pontilhada de dobra a
//   ~43 mm do topo. No desenho de 22/10 o código de barras caía em cima da
//   linha (dígitos cortados) e o preço ficava sozinho no rodapé.
//   - Campo novo OPCIONAL dobraMm na medida: mm do topo da etiqueta até a
//     linha. Ausente, 0 ou inválido = sem dobra e a medida NÃO ganha a
//     chave (o JSON gravado não muda). O backend (pdvSettings.js) guarda o
//     campo desde o PR "medida aceita a linha de dobra da tag".
//   - Só vale na tag vertical (ehTagVertical) e só com a dobra entre o
//     respiro do topo e a altura (tagDobraMm). Fora disso, nada muda: sem
//     dobra, TODA etiqueta sai byte a byte como antes.
//   - Com dobra: duas zonas com altura em mm. Em cima (dobra - topo): loja,
//     nome, Cód, C/T e o código de barras, encostados embaixo. Embaixo
//     (altura - dobra): o preço maior (20pt x escala, era 16pt) e a linha
//     "Cartão". O .bc-box, o SVG e o BARCODE_OPTS (LOCKED) não mudam.
//   - 28/10/2026 (pedido do Caio pós-impressão): subir o código de barras e o
//     preço. A face frontal (33 mm acima da dobra) já fica ~96% cheia (respiro
//     de 7 mm + texto + código de 9 mm LOCKED), então 20 mm estouraria o topo;
//     aplicado o maior deslocamento limpo (código +3 mm dentro da face; preço
//     ao topo da faixa de baixo, ~6,5 mm acima, ainda abaixo da dobra). Ver
//     buildLabelHtml.ts (ramo tagDobraMm > 0).
// ============================================================================
import type { LabelPreset } from "@/components/screens/estoque/labels/buildLabelHtml";

export type CustomLabelSpec = {
  id: string;
  larguraMm: number;
  alturaMm: number;
  /** Etiquetas lado a lado no rolo (1 a 3). */
  colunas: number;
  /** Faixa de papel entre duas etiquetas lado a lado. Só vale com 2 ou 3 colunas. */
  espacoLadoMm: number;
  /** Faixa de papel entre uma linha de etiquetas e a próxima. */
  espacoLinhaMm: number;
  /** Ajuste da impressão: + para a direita, − para a esquerda. */
  ajusteXMm: number;
  /** Ajuste da impressão: + para baixo, − para cima. */
  ajusteYMm: number;
  /** 15/10/2026: nome opcional na lista ("40x25 balcão"), até 40 caracteres.
   *  Serve para a loja com duas impressoras que erram diferente ter duas
   *  medidas do mesmo tamanho. Não entra na etiqueta impressa. */
  nome?: string;
  /** 28/10/2026: linha de dobra/picote da tag, em mm do topo da etiqueta
   *  (tag couchê 35x60 com dobra a ~43 mm). Ausente = sem dobra (a chave
   *  não existe). Só muda o desenho da tag vertical (tagDobraMm). */
  dobraMm?: number;
  /** 09/12/2026: desce (positivo) ou sobe (negativo) SÓ o preço, em mm, sem
   *  mexer no resto da etiqueta. Opt-in: ausente/0 = sem a chave, byte a byte
   *  como antes. Faixa ±5 mm (mesma regra do backend). */
  precoYMm?: number;
  /** 28/10/2026: estilo OPT-IN da etiqueta (Lulume Baby & Kids, aprovado pelo
   *  Caio). "boutique" = desenho novo com faixa preta no topo (nome da loja
   *  vazado), peça, cor/tamanho, código de barras e preço com filete. Ausente
   *  ou qualquer outro valor = desenho de sempre (editorial/tag vertical pela
   *  proporção), byte a byte igual ao de antes. A chave só entra no spec quando
   *  vale exatamente "boutique". Ligado pela conta (label_custom_specs) — não
   *  há toggle no código. */
  estilo?: "boutique";
  /** 04/11/2026 (Lulume Baby & Kids, LABEL-9X20 no Mac): a página da medida
   *  livre é UMA linha (ex.: 82 x 27,5 mm), mais larga que alta, e alguns
   *  drivers de etiqueta imprimem isso deitado — a etiqueta sai de lado e o
   *  código de barras, reamostrado, sai borrado. O Chrome não deixa girar
   *  quando a página tem tamanho fixo. Com `paginaEmPe` a Aura manda várias
   *  linhas por página (a menor quantidade que deixa a página mais alta que
   *  larga: 82 x 82,5 mm = 3 linhas), o truque que o modelo fixo 40x25 já
   *  usa (rowsPerPage). Opt-in: ausente = uma linha por página, byte a byte
   *  como antes. A chave só entra no spec quando vale exatamente true. */
  paginaEmPe?: boolean;
  /** 04/11/2026 (Lulume, LABEL-9X20 de 203 dpi): com o código de barras da
   *  Finesse (BARCODE_OPTS, barra fina de 0,265 mm = 2,1 pontos) a térmica de
   *  203 dpi arredonda cada barra ora para 2, ora para 3 pontos; as barras
   *  saem engordadas e irregulares e a pistola não lê. Com `barrasTermicas`
   *  a medida usa o código próprio da térmica (bcModuleMm, o da bobina 58mm):
   *  cada barra fina = um número exato de pontos (0,375 mm = 3 pontos; se o
   *  EAN-13 não couber na célula, 0,25 mm = 2 pontos). Só muda o código de
   *  barras. Opt-in: ausente = BARCODE_OPTS, byte a byte como antes. */
  barrasTermicas?: boolean;
  /** Folha A4 (opt-in): em vez de rolo, a medida é uma grade de colunas x
   *  linhas numa folha A4 (ex.: 65 etiquetas de 38,2 x 21,2 mm = 5 x 13).
   *  A chave só entra no spec quando vale exatamente true; sem ela nada muda
   *  (rolo, colunas de 1 a 3, sem margem de página). Com ela valem `linhas`,
   *  `margemEsquerdaMm` e `margemTopoMm`, e `colunas` vai até 8. */
  folhaA4?: boolean;
  /** Só com folhaA4: linhas de etiquetas na folha (1 a 40). */
  linhas?: number;
  /** Só com folhaA4: do canto esquerdo da folha até a 1ª etiqueta (mm). */
  margemEsquerdaMm?: number;
  /** Só com folhaA4: do topo da folha até a 1ª etiqueta (mm). */
  margemTopoMm?: number;
};

export const NOME_MEDIDA_MAX = 40;

export const MEDIDA_LIMITES = {
  larguraMm: [15, 110] as const,
  alturaMm: [10, 80] as const,
  colunas: [1, 3] as const,
  espacoMm: [0, 10] as const,
  ajusteMm: 8,
};

/** Folha A4 (opt-in): colunas vão até 8; linhas de 1 a 40; margens de 0 a 40 mm. */
export const FOLHA_LIMITES = {
  colunas: [1, 8] as const,
  linhas: [1, 40] as const,
  margemMm: [0, 40] as const,
};

/** A4 em pé, em mm. */
export const A4_MM = { largura: 210, altura: 297 };

/** Valores de partida (mockup): 50x30, 1 por linha, 3 mm lado a lado e
 *  2 mm de cima para baixo ("Não sei, usar o padrão"), sem ajuste. */
export const MEDIDA_PADRAO = {
  larguraMm: 50, alturaMm: 30, colunas: 1, espacoLadoMm: 3, espacoLinhaMm: 2, ajusteXMm: 0, ajusteYMm: 0,
};

/** Abaixo desta largura o código de barras (LOCKED, ~28 mm) é encolhido
 *  para caber e a pistola pode não ler. */
export const LARGURA_MIN_CODIGO_MM = 25;

function round1(n: number): number {
  var r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r; // sem -0
}
function round2(n: number): number { return Math.round(n * 100) / 100; }

function numero(v: any): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v.trim().replace(",", "."));
  return NaN;
}

/** Valor dentro da faixa, em décimos; fora da faixa volta ao limite; lixo
 *  vira o padrão. */
export function naFaixa(v: any, lo: number, hi: number, padrao: number): number {
  var n = numero(v);
  if (!Number.isFinite(n)) return padrao;
  return round1(Math.min(hi, Math.max(lo, n)));
}

/** Normaliza um spec vindo do navegador ou da tela. Devolve null para lixo
 *  (não é objeto, sem id, largura ou altura que não são número). */
export function sanitizarMedida(raw: any): CustomLabelSpec | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  var id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || id.length > 64) return null;
  if (!Number.isFinite(numero(raw.larguraMm)) || !Number.isFinite(numero(raw.alturaMm))) return null;
  var L = MEDIDA_LIMITES;
  var cols = numero(raw.colunas);
  var nome = typeof raw.nome === "string" ? raw.nome.trim().slice(0, NOME_MEDIDA_MAX).trim() : "";
  var folha = raw.folhaA4 === true;
  var spec: CustomLabelSpec = {
    id: id,
    larguraMm: naFaixa(raw.larguraMm, L.larguraMm[0], L.larguraMm[1], MEDIDA_PADRAO.larguraMm),
    alturaMm: naFaixa(raw.alturaMm, L.alturaMm[0], L.alturaMm[1], MEDIDA_PADRAO.alturaMm),
    colunas: Number.isFinite(cols) ? Math.min(folha ? FOLHA_LIMITES.colunas[1] : L.colunas[1], Math.max(L.colunas[0], Math.round(cols))) : MEDIDA_PADRAO.colunas,
    espacoLadoMm: naFaixa(raw.espacoLadoMm, L.espacoMm[0], L.espacoMm[1], MEDIDA_PADRAO.espacoLadoMm),
    espacoLinhaMm: naFaixa(raw.espacoLinhaMm, L.espacoMm[0], L.espacoMm[1], MEDIDA_PADRAO.espacoLinhaMm),
    ajusteXMm: naFaixa(raw.ajusteXMm, -L.ajusteMm, L.ajusteMm, 0),
    ajusteYMm: naFaixa(raw.ajusteYMm, -L.ajusteMm, L.ajusteMm, 0),
  };
  // Linha de dobra: só número > 0 e menor que a altura; senão a chave não
  // entra e o spec fica idêntico ao de antes.
  var dobra = numero(raw.dobraMm);
  if (Number.isFinite(dobra)) {
    dobra = round1(dobra);
    if (dobra > 0 && dobra < spec.alturaMm) spec.dobraMm = dobra;
  }
  // Preço deslocado: só número diferente de 0, em décimos, até ±5 mm.
  var precoY = numero(raw.precoYMm);
  if (Number.isFinite(precoY)) {
    precoY = Math.min(5, Math.max(-5, round1(precoY)));
    if (precoY !== 0) spec.precoYMm = precoY;
  }
  // Só com nome de verdade: sem nome o spec fica idêntico ao de antes.
  if (nome) spec.nome = nome;
  // Estilo opt-in: só "boutique" entra; qualquer outro valor (ou ausente)
  // deixa o spec idêntico ao de antes (a chave não existe).
  if (raw.estilo === "boutique") spec.estilo = "boutique";
  // Página em pé: só `true` entra; ausente/false deixa o spec idêntico.
  if (raw.paginaEmPe === true) spec.paginaEmPe = true;
  if (raw.barrasTermicas === true) spec.barrasTermicas = true;
  // Folha A4 (opt-in): só `true` entra, junto com linhas e margens. Sem ela
  // essas chaves não existem e o spec fica idêntico ao de antes.
  if (folha) {
    var lin = numero(raw.linhas);
    spec.folhaA4 = true;
    spec.linhas = Number.isFinite(lin) ? Math.min(FOLHA_LIMITES.linhas[1], Math.max(FOLHA_LIMITES.linhas[0], Math.round(lin))) : 1;
    spec.margemEsquerdaMm = naFaixa(raw.margemEsquerdaMm, FOLHA_LIMITES.margemMm[0], FOLHA_LIMITES.margemMm[1], 0);
    spec.margemTopoMm = naFaixa(raw.margemTopoMm, FOLHA_LIMITES.margemMm[0], FOLHA_LIMITES.margemMm[1], 0);
  }
  return spec;
}

/** Módulo (barra fina, em mm) do código de barras da térmica para uma célula:
 *  o maior número exato de pontos de 203 dpi em que o EAN-13 cabe. O EAN-13
 *  com as zonas de silêncio do script ocupa 105 módulos; a célula reserva
 *  2 mm (buildLabelHtml). 0,375 mm = 3 pontos (a partir de ~42 mm de célula);
 *  senão 0,25 mm = 2 pontos. */
// 04/11/2026 (2a rodada, Lulume): com 0,25 mm (2 pontos) o código fica em
// 76% do tamanho padrão e a pistola dela não leu. O que leu na bobina 58mm
// foi 0,375 mm (3 pontos). Para caber na célula de 40 mm, o SVG reserva
// menos branco (2 módulos à esquerda, 3 à direita; eram 2 e 8): 100 módulos
// x 0,375 = 37,5 mm <= 40 - 2. O branco da etiqueta e do vão entre elas
// completa a zona de silêncio. A barra é mais baixa na etiqueta baixa
// (7 mm até 29 mm de altura; 9 mm a partir de 30).
export const BARRAS_TERMICAS_MARGENS = { esquerda: 2, direita: 3 };
// 100 módulos SÓ no desenho "flat" do JsBarcode (bcFlat): o EAN-13 clássico,
// com o dígito inicial fora das barras, reserva ~12 módulos a mais (112 no
// total), e aí 112 × 0,375 = 42 mm não cabe nos 40 mm da Lulume: o script da
// térmica caía para 0,25 mm sem ninguém ver (05/11/2026, medido no Chromium).
export const BARRAS_TERMICAS_MODULOS_EAN13 = 95 + BARRAS_TERMICAS_MARGENS.esquerda + BARRAS_TERMICAS_MARGENS.direita;
/** Dígitos abaixo das barras, em módulos (6 × 0,375 = 2,25 mm). Com 8, a
 *  caixa do código passava de 11 mm e empurrava o nome por cima do tamanho
 *  na boutique de 25 mm. */
export const BARRAS_TERMICAS_DIGITOS_MODS = 6;
export type BarrasTermicas = {
  bcModuleMm: number; bcBarHeightMm: number; bcMarginLeftMods: number; bcMarginRightMods: number;
  /** JsBarcode flat: os 13 dígitos centrados embaixo, sem o 1º fora das barras. */
  bcFlat: true;
  bcTextMods: number;
};
export function moduloDasBarrasTermicas(cellWidthMm: number, cellHeightMm: number): BarrasTermicas {
  var cabe375 = BARRAS_TERMICAS_MODULOS_EAN13 * 0.375 <= cellWidthMm - 2;
  return {
    bcModuleMm: cabe375 ? 0.375 : 0.25,
    // 6 mm na etiqueta baixa: com 7 (+ dígitos) a boutique de 25 mm não
    // fechava a conta (nome 2 linhas + tamanho + código + preço).
    bcBarHeightMm: cellHeightMm >= 30 ? 9 : 6,
    bcMarginLeftMods: BARRAS_TERMICAS_MARGENS.esquerda,
    bcMarginRightMods: BARRAS_TERMICAS_MARGENS.direita,
    bcFlat: true,
    bcTextMods: BARRAS_TERMICAS_DIGITOS_MODS,
  };
}

/** Liga/desliga as barras da térmica num spec, sem deixar a chave quando desligado. */
export function comBarrasTermicas(spec: CustomLabelSpec, ligado: boolean): CustomLabelSpec {
  var out: CustomLabelSpec = { ...spec };
  if (ligado) out.barrasTermicas = true; else delete out.barrasTermicas;
  return out;
}

/** Linhas por página da medida com `paginaEmPe`: a menor quantidade que
 *  deixa a página mais alta que larga (82 x 27,5 -> 3 linhas = 82,5 mm). Página
 *  que já é mais alta que larga fica com 1. */
export function linhasDaPaginaEmPe(pageWidthMm: number, pitchMm: number): number {
  if (!(pitchMm > 0) || pageWidthMm < pitchMm) return 1;
  return Math.floor(pageWidthMm / pitchMm) + 1;
}

/** Liga/desliga a página em pé num spec: ligado grava `true`; desligado tira
 *  a chave (o spec fica idêntico ao de antes). */
export function comPaginaEmPe(spec: CustomLabelSpec, ligado: boolean): CustomLabelSpec {
  var out: CustomLabelSpec = { ...spec };
  if (ligado) out.paginaEmPe = true; else delete out.paginaEmPe;
  return out;
}

/** Altura da página de impressão da medida: passo x linhas por página. */
export function alturaDaPaginaMm(preset: Pick<LabelPreset, "pageHeightMm" | "rowsPerPage">): number {
  return round2(preset.pageHeightMm * (preset.rowsPerPage || 1));
}

/** Id novo para uma medida (só precisa ser único neste navegador). */
export function novoIdMedida(): string {
  return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** "50", "50,5" — mm em décimos com vírgula, sem ",0". */
export function mmTxt(n: number): string {
  var r = round1(n);
  return Number.isInteger(r) ? String(r) : String(r).replace(".", ",");
}

/** Nome no seletor de modelo: "Minha etiqueta 50 x 30 mm". */
export function nomeDaMedida(spec: Pick<CustomLabelSpec, "larguraMm" | "alturaMm">): string {
  return "Minha etiqueta " + mmTxt(spec.larguraMm) + " x " + mmTxt(spec.alturaMm) + " mm";
}

/** Nome na lista de modelos: o nome que a loja deu ("40x25 balcão") ou,
 *  sem nome, "Minha etiqueta 50 x 30 mm". */
export function rotuloDaMedida(spec: Pick<CustomLabelSpec, "larguraMm" | "alturaMm" | "nome">): string {
  var nome = typeof spec.nome === "string" ? spec.nome.trim() : "";
  return nome || nomeDaMedida(spec);
}

/** Aviso (não bloqueia): com menos de 25 mm de largura o código de barras
 *  não cabe no tamanho em que a pistola lê. */
export function etiquetaPequenaDemais(spec: Pick<CustomLabelSpec, "larguraMm">): boolean {
  return Number(spec.larguraMm) < LARGURA_MIN_CODIGO_MM;
}

/** Escala do texto em relação ao desenho base de 33x21 mm: nunca menor que 1
 *  (etiqueta pequena conta com o ajuste automático que encolhe), no máximo
 *  1,8, e limitada pela altura — o bloco de texto cresce ~9,9 mm por 1x e o
 *  código de barras com os números precisa de ~11 mm com as margens. */
export function escalaTexto(spec: Pick<CustomLabelSpec, "larguraMm" | "alturaMm">): number {
  var k = Math.min(spec.larguraMm / 33, (spec.alturaMm - 11) / 9.9);
  k = Math.min(1.8, Math.max(1, k));
  return Math.round(k * 20) / 20;
}

/** Tag vertical: altura >= 1,5 x largura (em pé). Conta em décimos de mm,
 *  sem erro de ponto flutuante: 35 x 52,5 entra, 35 x 52,4 não. */
export const PROPORCAO_TAG_VERTICAL = 1.5;
export function ehTagVertical(spec: Pick<CustomLabelSpec, "larguraMm" | "alturaMm">): boolean {
  var w = Math.round(Number(spec.larguraMm) * 10), h = Math.round(Number(spec.alturaMm) * 10);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0) return false;
  return h * 2 >= w * 3;
}

/** Respiro no topo da tag vertical (fenda/furo da tag): 7 mm, ou 12% da
 *  altura em tag mais baixa que ~58 mm. */
export function tagTopoMm(spec: Pick<CustomLabelSpec, "alturaMm">): number {
  return round1(Math.min(7, spec.alturaMm * 0.12));
}

/** Escala do texto da tag vertical em relação à tag de 35 mm de largura
 *  (0,75x a 1,5x, de 0,05 em 0,05). O código de barras não escala. */
export function tagEscala(spec: Pick<CustomLabelSpec, "larguraMm">): number {
  var k = Math.min(1.5, Math.max(0.75, spec.larguraMm / 35));
  return Math.round(k * 20) / 20;
}

/** Linha de dobra que o desenho da tag vertical usa: a dobraMm da medida,
 *  se ficar abaixo do respiro do topo e acima do pé da etiqueta. Senão
 *  undefined (sem dobra, desenho de antes). */
export function tagDobraMm(spec: Pick<CustomLabelSpec, "alturaMm" | "dobraMm">): number | undefined {
  var d = Number(spec.dobraMm);
  if (!Number.isFinite(d) || d <= 0) return undefined;
  d = round1(d);
  return d > tagTopoMm(spec) && d < spec.alturaMm ? d : undefined;
}

/** Etiquetas que cabem numa folha A4 da medida (colunas x linhas). */
export function etiquetasPorFolha(spec: Pick<CustomLabelSpec, "colunas" | "linhas">): number {
  return Math.max(1, Math.round(spec.colunas)) * Math.max(1, Math.round(spec.linhas || 1));
}

/** Tamanho que a grade ocupa na folha, em mm (da borda da folha ao fim da
 *  última etiqueta). */
export function medidasDaFolha(spec: Pick<CustomLabelSpec, "larguraMm" | "alturaMm" | "colunas" | "linhas" | "espacoLadoMm" | "espacoLinhaMm" | "margemEsquerdaMm" | "margemTopoMm">): { larguraMm: number; alturaMm: number } {
  var cols = Math.max(1, Math.round(spec.colunas)), lin = Math.max(1, Math.round(spec.linhas || 1));
  return {
    larguraMm: round2((spec.margemEsquerdaMm || 0) + cols * spec.larguraMm + (cols - 1) * (spec.espacoLadoMm || 0)),
    alturaMm: round2((spec.margemTopoMm || 0) + lin * spec.alturaMm + (lin - 1) * (spec.espacoLinhaMm || 0)),
  };
}

/** Texto de erro (em português simples) quando a folha não cabe na A4;
 *  null quando cabe. Mesma conta do backend. */
export function erroDaFolha(spec: CustomLabelSpec): string | null {
  if (!spec.folhaA4) return null;
  var m = medidasDaFolha(spec);
  if (m.larguraMm > A4_MM.largura + 1e-9) return "Não cabe na largura da folha A4 (" + mmTxt(m.larguraMm) + " mm de " + A4_MM.largura + " mm). Diminua colunas, largura, espaço ou a margem da esquerda.";
  if (m.alturaMm > A4_MM.altura + 1e-9) return "Não cabe na altura da folha A4 (" + mmTxt(m.alturaMm) + " mm de " + A4_MM.altura + " mm). Diminua linhas, altura, espaço ou a margem de cima.";
  return null;
}

/** Liga a folha A4 num spec (com linhas e margens) ou desliga tirando as
 *  quatro chaves (o spec volta a ser o de rolo, idêntico ao de antes). */
export function comFolhaA4(spec: CustomLabelSpec, ligado: boolean): CustomLabelSpec {
  var out: CustomLabelSpec = { ...spec };
  if (ligado) {
    out.folhaA4 = true;
    if (out.linhas == null) out.linhas = 1;
    if (out.margemEsquerdaMm == null) out.margemEsquerdaMm = 0;
    if (out.margemTopoMm == null) out.margemTopoMm = 0;
    delete out.paginaEmPe; // a folha já é em pé
  } else {
    delete out.folhaA4; delete out.linhas; delete out.margemEsquerdaMm; delete out.margemTopoMm;
    if (out.colunas > MEDIDA_LIMITES.colunas[1]) out.colunas = MEDIDA_LIMITES.colunas[1];
  }
  return out;
}

/** Atalho "Folha A4 com 65 (38,2 x 21,2)": 5 x 13 no desenho padrão dessa
 *  folha (o mesmo das folhas de 65 do mercado): 2,5 mm entre colunas, linhas
 *  coladas, grade centrada na A4 (5 x 38,2 + 4 x 2,5 = 201 mm; margens 4,5 e
 *  10,7 mm). O lojista confere com o teste de posição e ajusta se preciso. */
export const ATALHO_FOLHA_65 = {
  larguraMm: 38.2, alturaMm: 21.2, colunas: 5, linhas: 13,
  espacoLadoMm: 2.5, espacoLinhaMm: 0, margemEsquerdaMm: 4.5, margemTopoMm: 10.7,
};

export type FolhaDoPreset = { linhas: number; margemEsquerdaMm: number; margemTopoMm: number };

export type CustomLabelPreset = LabelPreset & {
  /** Só na folha A4 (folhaA4). */
  folha?: FolhaDoPreset;
  ajusteXMm: number;
  ajusteYMm: number;
  escalaTexto: number;
  /** Só na tag vertical (ehTagVertical). */
  tagTopoMm?: number;
  tagEscala?: number;
  /** Só na tag vertical com linha de dobra (tagDobraMm). */
  tagDobraMm?: number;
  /** Deslocamento só do preço (spec.precoYMm). Ausente = sem deslocamento. */
  precoYMm?: number;
};

/** O spec vira um preset equivalente aos fixos: página = colunas × largura +
 *  espaços entre colunas; linha (passo) = altura + espaço entre linhas; uma
 *  linha por página (como os rolos de etiqueta com vão: 99x21, 105x21,
 *  30x25). Spec inválido cai no padrão. */
export function customLabelPreset(spec: CustomLabelSpec): CustomLabelPreset {
  var s = sanitizarMedida(spec) || (sanitizarMedida({ ...MEDIDA_PADRAO, id: "padrao" }) as CustomLabelSpec);
  var w = s.larguraMm, h = s.alturaMm, cols = s.colunas;
  var gapX = cols > 1 ? s.espacoLadoMm : 0;
  var preset: CustomLabelPreset = {
    pageWidthMm: round2(cols * w + (cols - 1) * gapX),
    pageHeightMm: round2(h + s.espacoLinhaMm),
    cols: cols,
    cellWidthMm: w,
    cellHeightMm: h,
    design: "editorial",
    uiLabel: nomeDaMedida(s),
    ajusteXMm: s.ajusteXMm,
    ajusteYMm: s.ajusteYMm,
    escalaTexto: escalaTexto(s),
  };
  if (gapX > 0) preset.colGapMm = gapX;
  if (s.espacoLinhaMm > 0) preset.rowGapMm = s.espacoLinhaMm;
  if (s.precoYMm) preset.precoYMm = s.precoYMm;
  if (w >= 35 && h >= 25) preset.edCompact = true;
  // Folha A4 (opt-in): a grade vira uma página A4 com margens; paginaEmPe não
  // vale (a página já é em pé).
  if (s.folhaA4) {
    preset.folha = { linhas: s.linhas || 1, margemEsquerdaMm: s.margemEsquerdaMm || 0, margemTopoMm: s.margemTopoMm || 0 };
  }
  // Página em pé (opt-in, ver o campo): várias linhas por página. Vale para
  // qualquer desenho (editorial, boutique, tag vertical): só muda a página.
  if (s.paginaEmPe && !s.folhaA4) {
    var linhas = linhasDaPaginaEmPe(preset.pageWidthMm, preset.pageHeightMm);
    if (linhas > 1) preset.rowsPerPage = linhas;
  }
  // Código de barras da térmica (opt-in, ver o campo): só o código muda.
  if (s.barrasTermicas) {
    var barras = moduloDasBarrasTermicas(w, h);
    preset.bcModuleMm = barras.bcModuleMm;
    preset.bcBarHeightMm = barras.bcBarHeightMm;
    preset.bcMarginLeftMods = barras.bcMarginLeftMods;
    preset.bcMarginRightMods = barras.bcMarginRightMods;
    preset.bcFlat = barras.bcFlat;
    preset.bcTextMods = barras.bcTextMods;
  }
  // Estilo "boutique" (28/10/2026, opt-in): quando a loja liga, vence a regra
  // de proporção — a medida sai no desenho novo em vez do editorial/tag
  // vertical. escalaTexto segue valendo (o texto da boutique acompanha a
  // largura). Sem o opt-in nada muda: cai no editorial/tag vertical de antes.
  if (s.estilo === "boutique") {
    preset.design = "boutique";
    return preset;
  }
  // Tag vertical (regra no topo do arquivo). edCompact e escalaTexto ficam
  // como estão: QR e o teste de posição da medida em pé seguem o editorial.
  if (ehTagVertical(s)) {
    preset.design = "tagVertical";
    preset.tagTopoMm = tagTopoMm(s);
    preset.tagEscala = tagEscala(s);
    // Linha de dobra (28/10/2026): ausente => a chave não entra no preset.
    var dobra = tagDobraMm(s);
    if (dobra !== undefined) preset.tagDobraMm = dobra;
  }
  return preset;
}
