// ============================================================
// AURA. — Variações escondidas no nome do produto (15/12/2026)
//
// Pedido do Caio: "na importação, reconhecer produtos únicos com
// cores/tamanhos no nome, para unificar e torná-los variações".
//
// Loja de roupa (Lulume Baby & Kids) cadastra cada cor/tamanho como um
// produto, com tudo no nome:
//   BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA
//   BODY MANGA CURTA EM SUEDINE P 120722 BAUNILHA
//   BODY MANGA CURTA EM SUEDINE G 000101 BRANCO ESPECIAL
//   BLUSA EM COTTON COM GOLA EM RENDA 01 000106 NATURAL      (tam. 01..08)
//   CONJUNTO MASCULINO 19219 LR SEVILHA 4 / ... 2T
//   CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL
//   BODY MANGA CURTA PESSEGO M 120915
//   MACACAO MANGA LONGA PLUSH M DIG358                       (estampa)
// (na Lulume o número de 6 dígitos é o código da COR do fornecedor:
// 120722 = Baunilha, 000101 = Branco especial.)
//
// Este motor separa o nome em { modelo, tamanho, cor, código da cor } e
// junta as linhas do mesmo modelo. A importação (b-import-grade, backend)
// já sabe gravar linhas com o mesmo nome e cor/tamanho diferentes como UM
// produto com variações; aqui só se descobre o que preencher.
//
// Regra de ouro: CONSERVADOR. Na dúvida, não separa — produto solto é
// melhor do que juntar coisas diferentes. E nada é juntado sem a lojista
// marcar o grupo na prévia.
//
//   - Só olha o FIM do nome (a "cauda"): no máximo um tamanho, um código e
//     uma cor, em qualquer ordem. O resto é o modelo.
//   - Tamanho: RN, PP, P, M, G, GG, XG, XGG, EG, EGG, EXG, G1..G4, U, ÚNICO,
//     1..16, 01..16, 1T..8T, 34..48.
//   - Cor: nome da paleta única (utils/paletaDeCores); nome composto que
//     começa com cor da paleta e que o lote repete ("BRANCO ESPECIAL");
//     ou nome que, no lote, anda SEMPRE com o mesmo código de 6 dígitos e
//     vice-versa, em 2+ linhas ("120722 BAUNILHA"). Palavra solta
//     desconhecida no fim do nome = não separa.
//   - Código sem cor (estampa DIG358, referência) fica no modelo.
//   - Código com cor: só sai do modelo se, no grupo, cada cor tem um código
//     só e cada código uma cor só (código da cor). Senão é referência de
//     modelo e o grupo se divide por código.
//   - Uma cor só no grupo: a cor volta para o nome (variam só tamanhos).
//   - Grupo só vale com 2+ combinações diferentes de cor/tamanho.
//   - Nome de modelo que colide com outro grupo ou com outra linha solta da
//     planilha: o grupo cai (o backend juntaria pelo nome).
//
// Puro (sem React), como utils/importPrevia.ts.
// ============================================================
import { chaveDoNome, corPeloNome } from "@/utils/paletaDeCores";

// ── Peças de texto ───────────────────────────────────────────

/** Sem acento, MAIÚSCULO, para comparar tokens. */
export function normToken(t: string): string {
  return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
}

const TAMANHOS_LETRA = new Set([
  "RN", "PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "EXG",
  "G1", "G2", "G3", "G4", "U", "UNICO",
]);

export function ehTamanho(token: string): boolean {
  const t = normToken(token);
  if (TAMANHOS_LETRA.has(t)) return true;
  if (/^0?([1-9]|1[0-6])$/.test(t)) return true; // 1..16, 01..16
  if (/^[1-8]T$/.test(t)) return true;           // 1T..8T
  if (/^(3[4-9]|4[0-8])$/.test(t)) return true;  // 34..48
  return false;
}

/** Código de fornecedor/estampa: 4 a 8 dígitos, ou letras + dígitos (DIG358, AB2611). */
export function ehCodigo(token: string): boolean {
  const t = normToken(token);
  if (ehTamanho(t)) return false;
  return /^\d{4,8}$/.test(t) || /^[A-Z]{1,4}\d{2,6}[A-Z]?$/.test(t);
}

const CODIGO_DA_COR = /^\d{6}$/;

function ehPalavra(token: string): boolean {
  const t = normToken(token);
  return /^[A-Z][A-Z-]*$/.test(t) && !ehTamanho(t) && !ehCodigo(t);
}

function chave(tokens: string[]): string {
  return chaveDoNome(tokens.join(" "));
}

function daPaleta(tokens: string[]): boolean {
  return !!corPeloNome(tokens.join(" "));
}

// ── O que o lote ensina ──────────────────────────────────────

export type ContextoDoLote = {
  /** cor aprendida (chave) -> código de 6 dígitos com que ela sempre anda. */
  aprendidas: Map<string, string>;
  /** Nomes compostos que começam com cor da paleta e aparecem 2+ vezes no fim do nome. */
  compostas: Set<string>;
};

export const LOTE_VAZIO: ContextoDoLote = { aprendidas: new Map(), compostas: new Set() };

/**
 * Lê todos os nomes do lote e aprende:
 *  - pares código(6 dígitos) <-> nome de cor, quando são exclusivos um do
 *    outro e aparecem em 2+ linhas ("120722 BAUNILHA" em P, M e G);
 *  - cores compostas que começam com cor da paleta ("BRANCO ESPECIAL").
 */
export function aprenderDoLote(nomes: string[]): ContextoDoLote {
  const pares = new Map<string, number>(); // "codigo|cor" -> linhas
  const corDoCodigo = new Map<string, Set<string>>();
  const codigoDaCor = new Map<string, Set<string>>();
  const compostasConta = new Map<string, number>();

  const anotar = (codigo: string, cor: string) => {
    const k = codigo + "|" + cor;
    pares.set(k, (pares.get(k) || 0) + 1);
    if (!corDoCodigo.has(codigo)) corDoCodigo.set(codigo, new Set());
    corDoCodigo.get(codigo)!.add(cor);
    if (!codigoDaCor.has(cor)) codigoDaCor.set(cor, new Set());
    codigoDaCor.get(cor)!.add(codigo);
  };

  for (const nome of nomes) {
    const T = String(nome || "").trim().split(/\s+/).filter(Boolean).map(normToken);
    const n = T.length;
    if (n < 3) continue;

    // Palavras no fim do nome (1 a 3, 3+ letras cada).
    let j = n;
    while (j - 1 >= 0 && ehPalavra(T[j - 1])) j--;
    const run = T.slice(j);
    const antes = j - 1;
    if (run.length >= 1 && run.length <= 3 && antes >= 1 && run.every((w) => w.replace(/-/g, "").length >= 3)) {
      // código [tamanho] PALAVRAS  (fim do nome)
      let k = antes;
      if (ehTamanho(T[k]) && k - 1 >= 1) k--;
      if (CODIGO_DA_COR.test(T[k])) anotar(T[k], chave(run));
      // composta no fim, logo depois de código ou tamanho
      if (run.length >= 2 && daPaleta([run[0]]) && (ehTamanho(T[antes]) || ehCodigo(T[antes]))) {
        const c = chave(run);
        compostasConta.set(c, (compostasConta.get(c) || 0) + 1);
      }
    }
    // PALAVRA tamanho código  (fim do nome)
    if (n >= 4 && CODIGO_DA_COR.test(T[n - 1]) && ehTamanho(T[n - 2]) && ehPalavra(T[n - 3]) && T[n - 3].length >= 3) {
      anotar(T[n - 1], chave([T[n - 3]]));
    }
  }

  const aprendidas = new Map<string, string>();
  for (const [k, conta] of pares) {
    const [codigo, cor] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)];
    if (conta < 2) continue;
    if (corDoCodigo.get(codigo)!.size !== 1 || codigoDaCor.get(cor)!.size !== 1) continue;
    aprendidas.set(cor, codigo);
  }
  const compostas = new Set<string>();
  for (const [c, conta] of compostasConta) if (conta >= 2) compostas.add(c);
  return { aprendidas, compostas };
}

// ── Separar um nome ──────────────────────────────────────────

export type TipoDaCor = "paleta" | "composta" | "aprendida";

export type NomeSeparado = {
  /** Nome sem tamanho, sem cor e sem código da cor. */
  modelo: string;
  /** Nome sem tamanho e sem cor (o código, se houver, fica). */
  modeloComCodigo: string;
  /** Nome sem o tamanho (cor e código ficam). */
  semTamanho: string;
  tamanho: string | null;
  cor: string | null;
  tipoDaCor: TipoDaCor | null;
  codigo: string | null;
};

/**
 * Separa um nome em modelo + cauda (tamanho, código, cor). Devolve null
 * quando não há tamanho nem cor reconhecidos no fim do nome, ou quando
 * sobraria modelo vazio.
 */
export function separarNome(nome: string, lote: ContextoDoLote = LOTE_VAZIO): NomeSeparado | null {
  const O = String(nome || "").trim().split(/\s+/).filter(Boolean);
  const T = O.map(normToken);
  const n = T.length;
  if (n < 2) return null;

  let tam = -1, cod = -1;
  let cor: [number, number] | null = null;
  let tipo: TipoDaCor | null = null;
  const nomeTemCodigo = (c: string) => T.includes(c);

  const corValida = (frase: string[], cercada: boolean): TipoDaCor | null => {
    if (daPaleta(frase)) return "paleta";
    const k = chave(frase);
    if (lote.compostas.has(k)) return "composta";
    const c = lote.aprendidas.get(k);
    if (c && nomeTemCodigo(c) && (cercada || frase.length === 1)) return "aprendida";
    return null;
  };

  let i = n - 1;
  laco: while (i >= 1) {
    const t = T[i];
    if (tam < 0 && ehTamanho(t)) { tam = i; i--; continue; }
    if (cod < 0 && ehCodigo(t)) { cod = i; i--; continue; }
    if (!cor && ehPalavra(t)) {
      let j = i;
      while (j - 1 >= 0 && ehPalavra(T[j - 1])) j--;
      const cercada = j > 0 && i - j + 1 <= 3 && (ehTamanho(T[j - 1]) || ehCodigo(T[j - 1]));
      if (cercada) {
        const tp = corValida(T.slice(j, i + 1), true);
        if (!tp) break;
        cor = [j, i]; tipo = tp; i = j - 1;
        continue;
      }
      // Palavras sem fronteira: tenta as 3, 2, 1 últimas (sem engolir o nome todo).
      for (let k = Math.max(j, i - 2, 1); k <= i; k++) {
        const tp = corValida(T.slice(k, i + 1), false);
        if (tp) { cor = [k, i]; tipo = tp; i = k - 1; continue laco; }
      }
      break;
    }
    break;
  }

  if (tam < 0 && !cor) return tamanhoAntesDoCodigo(O, T);
  const inicioDaCauda = i + 1;
  const base = O.slice(0, inicioDaCauda);
  // O modelo precisa de pelo menos uma palavra de verdade (não tamanho/código).
  if (base.length === 0 || !base.some((b) => ehPalavra(b))) return null;

  const naCor = (k: number) => !!cor && k >= cor[0] && k <= cor[1];
  const junta = (pular: (k: number) => boolean) => O.filter((_, k) => !pular(k)).join(" ");
  const codigo = cod >= 0 ? O[cod] : null;

  // Código sem cor (estampa, referência): é do modelo.
  const tiraCodigo = !!cor && cod >= 0;
  return {
    modelo: junta((k) => k === tam || naCor(k) || (tiraCodigo && k === cod)),
    modeloComCodigo: junta((k) => k === tam || naCor(k)),
    semTamanho: junta((k) => k === tam),
    tamanho: tam >= 0 ? O[tam] : null,
    cor: cor ? O.slice(cor[0], cor[1] + 1).join(" ") : null,
    tipoDaCor: tipo,
    codigo: tiraCodigo ? codigo : null,
  };
}

/**
 * Segunda tentativa: TAMANHO seguido de um bloco de código + palavras que
 * não sabemos ler, no fim do nome ("... RENDA 01 000106 NATURAL" quando
 * NATURAL anda com dois códigos; "... G AB2613 ABSTRATO 2613"). Só o
 * tamanho sai; o bloco fica no modelo — estampa/cor diferente = outro
 * modelo, que é o lado seguro.
 */
function tamanhoAntesDoCodigo(O: string[], T: string[]): NomeSeparado | null {
  const n = T.length;
  for (let k = n - 2; k >= Math.max(1, n - 5); k--) {
    if (!ehTamanho(T[k])) continue;
    const bloco = T.slice(k + 1);
    if (!bloco.every((t) => ehCodigo(t) || ehPalavra(t))) return null;
    if (!bloco.some((t) => ehCodigo(t))) return null;
    const base = O.slice(0, k);
    if (!base.some((b) => ehPalavra(b))) return null;
    const semTam = O.filter((_, j) => j !== k).join(" ");
    return { modelo: semTam, modeloComCodigo: semTam, semTamanho: semTam, tamanho: O[k], cor: null, tipoDaCor: null, codigo: null };
  }
  return null;
}

// ── Agrupar as linhas ────────────────────────────────────────

export type LinhaParaSeparar = {
  /** Posição em rows (o índice que o backend usa). */
  index: number;
  nome: string;
  unidade?: string | null;
  marca?: string | null;
  preco?: string | null;
  sku?: string | null;
};

export type LinhaDoGrupo = {
  index: number;
  nome: string;
  cor: string | null;
  codigoCor: string | null;
  tamanho: string | null;
};

export type GrupoSugerido = {
  id: string;
  modelo: string;
  confianca: "alta" | "media";
  /** Por que achamos que é o mesmo modelo (texto de balcão). */
  motivos: string[];
  /** O que pode estar errado (texto de balcão). */
  avisos: string[];
  linhas: LinhaDoGrupo[];
  cores: string[];
  tamanhos: string[];
  /** Linhas com códigos internos diferentes: o modelo fica sem código. */
  limparCodigo: boolean;
};

const MAX_EIXO = 30;

const ORDEM_LETRA = ["RN", "PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "EXG", "G1", "G2", "G3", "G4", "U", "UNICO"];

/** RN, P, M, G, GG… e depois 1, 2, 2T, 4… (número, depois o T). */
export function ordenarTamanhos(ts: string[]): string[] {
  const peso = (t: string): [number, number] => {
    const n = normToken(t);
    const i = ORDEM_LETRA.indexOf(n);
    if (i >= 0) return [0, i];
    const m = /^(\d+)(T?)$/.exec(n);
    if (m) return [1, Number(m[1]) * 2 + (m[2] ? 1 : 0)];
    return [2, 0];
  };
  return ts.slice().sort((a, b) => {
    const [ga, va] = peso(a), [gb, vb] = peso(b);
    return ga - gb || va - vb;
  });
} // mesmo limite do backend (importGrade.MAX_EIXO)

type Separada = LinhaParaSeparar & { s: NomeSeparado };

function chaveTexto(v: string | null | undefined): string {
  return chaveDoNome(v || "");
}

function chaveDoProduto(nome: string, l: LinhaParaSeparar): string {
  return chaveTexto(nome) + "|" + chaveTexto(l.unidade) + "|" + chaveTexto(l.marca);
}

function semRepetir(vals: (string | null)[]): string[] {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const v of vals) {
    if (!v) continue;
    const k = chaveTexto(v);
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push(v);
  }
  return out;
}

function lista(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  if (xs.length > 8) return xs.slice(0, 8).join(", ") + " e mais " + (xs.length - 8);
  return xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1];
}

/**
 * Sugere grupos de linhas que parecem o mesmo modelo em cores/tamanhos
 * diferentes. `linhas` = só as linhas que podem entrar (sem erro, sem
 * duplicata, sem cor/tamanho já preenchidos na planilha). `todosOsNomes` =
 * todas as linhas do lote (aprendizado e colisão de nome).
 */
export function sugerirVariacoes(linhas: LinhaParaSeparar[], todos?: LinhaParaSeparar[]): GrupoSugerido[] {
  const lote = todos || linhas;
  const ctx = aprenderDoLote(lote.map((l) => l.nome));

  const separadas: Separada[] = [];
  for (const l of linhas) {
    const s = separarNome(l.nome, ctx);
    // Sem tamanho a linha fica solta: só a cor mudando ("SUCO UVA" x
    // "SUCO LARANJA") não basta para dizer que é o mesmo produto.
    if (s && s.tamanho) separadas.push({ ...l, s });
  }

  // 1) Mesmo modelo-base (sem tamanho/cor/código), unidade e marca.
  const porBase = new Map<string, Separada[]>();
  for (const l of separadas) {
    const k = chaveDoProduto(l.s.modelo, l) + "|" + (l.s.cor ? "c" : "s");
    if (!porBase.has(k)) porBase.set(k, []);
    porBase.get(k)!.push(l);
  }

  // 2) Código da cor ou referência de modelo? Com cor, só sai do nome se
  //    cada cor tiver um código só e cada código uma cor só.
  type Bruto = { modelo: string; linhas: Array<Separada & { modeloFinal: string; corFinal: string | null; codigoFinal: string | null }> };
  const brutos = new Map<string, Bruto>();
  const por = (modelo: string, l: Separada, corFinal: string | null, codigoFinal: string | null) => {
    const k = chaveDoProduto(modelo, l) + "|" + (corFinal ? "c" : "s");
    if (!brutos.has(k)) brutos.set(k, { modelo, linhas: [] });
    brutos.get(k)!.linhas.push({ ...l, modeloFinal: modelo, corFinal, codigoFinal });
  };
  for (const grupo of porBase.values()) {
    const comCor = !!grupo[0].s.cor;
    if (!comCor) { for (const l of grupo) por(l.s.modeloComCodigo, l, null, null); continue; }
    const cods = new Map<string, Set<string>>();
    const cores = new Map<string, Set<string>>();
    for (const l of grupo) {
      const c = chaveTexto(l.s.cor), d = l.s.codigo ? normToken(l.s.codigo) : "";
      if (!cods.has(c)) cods.set(c, new Set());
      cods.get(c)!.add(d);
      if (d) { if (!cores.has(d)) cores.set(d, new Set()); cores.get(d)!.add(c); }
    }
    const bijetor = [...cods.values()].every((s) => s.size === 1) && [...cores.values()].every((s) => s.size === 1);
    for (const l of grupo) {
      if (bijetor) por(l.s.modelo, l, l.s.cor, l.s.codigo);
      else por(l.s.modeloComCodigo, l, l.s.cor, null);
    }
  }

  // 3) Uma cor só: a cor volta para o nome; variam só os tamanhos.
  const candidatos: Bruto[] = [];
  for (const b of brutos.values()) {
    const cores = semRepetir(b.linhas.map((l) => l.corFinal));
    if (cores.length === 1) {
      const semTam = b.linhas.filter((l) => l.s.tamanho);
      // Sem tamanho e com uma cor só: nada varia.
      if (semTam.length !== b.linhas.length) continue;
      const nomes = semRepetir(b.linhas.map((l) => l.s.semTamanho));
      if (nomes.length !== 1) continue;
      candidatos.push({
        modelo: nomes[0],
        linhas: b.linhas.map((l) => ({ ...l, modeloFinal: nomes[0], corFinal: null, codigoFinal: null })),
      });
      continue;
    }
    candidatos.push(b);
  }

  // 4) Vale com 2+ combinações; até 30 cores e 30 tamanhos.
  const validos = candidatos.filter((b) => {
    const combos = new Set(b.linhas.map((l) => chaveTexto(l.corFinal) + "|" + chaveTexto(l.s.tamanho)));
    if (combos.size < 2) return false;
    if (semRepetir(b.linhas.map((l) => l.corFinal)).length > MAX_EIXO) return false;
    if (semRepetir(b.linhas.map((l) => l.s.tamanho)).length > MAX_EIXO) return false;
    // grade de cor E tamanho: toda linha precisa dos dois (o backend recusa a linha sem um deles)
    // Só cor mudando ("CANETA AZUL" x "CANETA PRETA", mas também "SUCO UVA"
    // x "SUCO LARANJA"): fica de fora. O tamanho é a âncora do grupo.
    if (b.linhas.some((l) => !l.s.tamanho)) return false;
    return true;
  });

  // 5) Colisão de nome: o backend junta pelo nome (+unidade+marca). Um
  //    modelo com o mesmo nome de outro grupo ou de uma linha solta faria
  //    a mistura que não queremos — o grupo cai.
  const contaModelo = new Map<string, number>();
  for (const b of validos) {
    const k = chaveDoProduto(b.modelo, b.linhas[0]);
    contaModelo.set(k, (contaModelo.get(k) || 0) + 1);
  }
  const noGrupo = new Set<number>();
  for (const b of validos) for (const l of b.linhas) noGrupo.add(l.index);
  const nomesSoltos = new Set<string>();
  for (const l of lote) if (!noGrupo.has(l.index)) nomesSoltos.add(chaveDoProduto(l.nome, l));

  const grupos: GrupoSugerido[] = [];
  for (const b of validos) {
    const k = chaveDoProduto(b.modelo, b.linhas[0]);
    if ((contaModelo.get(k) || 0) > 1 || nomesSoltos.has(k)) continue;
    grupos.push(montarGrupo(b.modelo, b.linhas));
  }
  grupos.sort((a, b) => a.linhas[0].index - b.linhas[0].index);
  grupos.forEach((g, i) => { g.id = "g" + (i + 1); });
  return grupos;
}

function montarGrupo(
  modelo: string,
  linhas: Array<Separada & { corFinal: string | null; codigoFinal: string | null }>,
): GrupoSugerido {
  const cores = semRepetir(linhas.map((l) => l.corFinal));
  const tamanhos = ordenarTamanhos(semRepetir(linhas.map((l) => l.s.tamanho)));
  const motivos: string[] = [];
  const avisos: string[] = [];
  let media = false;

  if (tamanhos.length >= 2) {
    const soNumero = tamanhos.every((t) => /^\d+$/.test(normToken(t)));
    motivos.push(`Tamanho${tamanhos.length > 1 ? "s" : ""} ${lista(tamanhos)} no fim do nome`);
    const temLetra = tamanhos.some((t) => !/^\d/.test(normToken(t)));
    const temNumero = tamanhos.some((t) => /^\d/.test(normToken(t)));
    if (temLetra && temNumero) {
      media = true;
      avisos.push("Tamanhos de letra (P, M, G) e de número no mesmo grupo. Confira se é mesmo o mesmo modelo.");
    }
    if (soNumero && cores.length < 2) {
      media = true;
      avisos.push("Só números mudam no fim do nome. Confira se são mesmo tamanhos.");
    }
  }
  if (cores.length >= 2) {
    const tipos = new Map<string, TipoDaCor | null>();
    const codigoDe = new Map<string, string | null>();
    for (const l of linhas) {
      if (!l.corFinal) continue;
      tipos.set(chaveTexto(l.corFinal), l.s.tipoDaCor);
      codigoDe.set(chaveTexto(l.corFinal), l.codigoFinal);
    }
    const aprendidas = cores.filter((c) => tipos.get(chaveTexto(c)) === "aprendida");
    const compostas = cores.filter((c) => tipos.get(chaveTexto(c)) === "composta");
    const daPaletaSo = cores.filter((c) => tipos.get(chaveTexto(c)) === "paleta");
    if (daPaletaSo.length) motivos.push(`Cor${daPaletaSo.length > 1 ? "es" : ""} ${lista(daPaletaSo)}`);
    if (compostas.length) {
      // "BRANCO ESPECIAL", "PRETO PATI NICKI": começa com cor, mas o resto pode ser estampa.
      media = true;
      motivos.push(`${lista(compostas)}: ${compostas.length > 1 ? "nomes de cor que se repetem" : "nome de cor que se repete"} na planilha`);
    }
    if (aprendidas.length) {
      media = true;
      motivos.push(lista(aprendidas.map((c) => `${c} sempre com o código ${codigoDe.get(chaveTexto(c))}`)));
    }
  }

  const precos = semRepetir(linhas.map((l) => (l.preco == null ? "" : String(l.preco).trim())));
  if (precos.length > 1) {
    media = true;
    avisos.push("Preços diferentes entre as linhas: o produto fica com o preço da primeira e as variações de outro preço ficam com preço próprio.");
  }
  const skus = semRepetir(linhas.map((l) => (l.sku ? String(l.sku).trim() : "")));
  const limparCodigo = skus.length > 1;
  if (limparCodigo) {
    media = true;
    avisos.push("Cada linha tem um código interno diferente. O produto fica sem código interno; cada variação guarda o código de barras da sua linha.");
  }
  const combos = new Map<string, number>();
  for (const l of linhas) {
    const k = chaveTexto(l.corFinal) + "|" + chaveTexto(l.s.tamanho);
    combos.set(k, (combos.get(k) || 0) + 1);
  }
  if ([...combos.values()].some((c) => c > 1)) {
    media = true;
    avisos.push("A mesma cor e tamanho aparece em mais de uma linha: o estoque é somado.");
  }

  return {
    id: "",
    modelo,
    confianca: media ? "media" : "alta",
    motivos,
    avisos,
    linhas: linhas.map((l) => ({ index: l.index, nome: l.nome, cor: l.corFinal, codigoCor: l.codigoFinal, tamanho: l.s.tamanho })),
    cores,
    tamanhos,
    limparCodigo,
  };
}

// ── Aplicar nas linhas da planilha ───────────────────────────

export type GrupoEscolhido = {
  modelo: string;
  linhas: Array<{ index: number; cor: string | null; tamanho: string | null }>;
  limparCodigo?: boolean;
};

function colunaDoCampo(mapa: Record<string, string>, campo: string): string | null {
  for (const [coluna, c] of Object.entries(mapa)) if (c === campo) return coluna;
  return null;
}

function colunaNova(rows: Record<string, string>[], mapa: Record<string, string>, nome: string): string {
  const existe = (c: string) => c in mapa || (rows[0] && c in rows[0]);
  let c = nome, k = 2;
  while (existe(c)) c = `${nome} ${k++}`;
  return c;
}

/**
 * Escreve o que a lojista confirmou nas linhas que vão para o backend:
 * nome -> modelo; Cor/Tamanho na coluna da planilha (ou numa coluna nova,
 * "Cor (do nome)", quando a planilha não tem); código interno igual para o
 * grupo inteiro (o backend junta pela Referência quando existe). Não muda
 * as outras linhas nem a ordem (o `index` do backend continua valendo).
 */
export function aplicarVariacoes(
  rows: Record<string, string>[],
  mapa: Record<string, string>,
  grupos: GrupoEscolhido[],
): { rows: Record<string, string>[]; mapa: Record<string, string> } {
  if (!grupos.length) return { rows, mapa };
  const novoMapa = { ...mapa };
  const colNome = colunaDoCampo(novoMapa, "name");
  if (!colNome) return { rows, mapa };
  const precisaCor = grupos.some((g) => g.linhas.some((l) => l.cor));
  const precisaTam = grupos.some((g) => g.linhas.some((l) => l.tamanho));
  let colCor = colunaDoCampo(novoMapa, "color");
  let colTam = colunaDoCampo(novoMapa, "size");
  if (precisaCor && !colCor) { colCor = colunaNova(rows, novoMapa, "Cor (do nome)"); novoMapa[colCor] = "color"; }
  if (precisaTam && !colTam) { colTam = colunaNova(rows, novoMapa, "Tamanho (do nome)"); novoMapa[colTam] = "size"; }
  const colSku = colunaDoCampo(novoMapa, "sku");

  const saida = rows.slice();
  for (const g of grupos) {
    const modelo = String(g.modelo || "").trim();
    if (!modelo) continue;
    let sku = "";
    if (colSku) {
      const skus = semRepetir(g.linhas.map((l) => String(rows[l.index]?.[colSku] ?? "").trim()));
      sku = g.limparCodigo || skus.length > 1 ? "" : (skus[0] || "");
    }
    for (const l of g.linhas) {
      const original = rows[l.index];
      if (!original) continue;
      const r = { ...original, [colNome]: modelo };
      if (colCor) r[colCor] = String(l.cor || "").trim();
      if (colTam) r[colTam] = String(l.tamanho || "").trim();
      if (colSku) r[colSku] = sku;
      saida[l.index] = r;
    }
  }
  return { rows: saida, mapa: novoMapa };
}

// ── Ligação com a prévia da importação ───────────────────────

/**
 * Linhas da planilha que o motor pode olhar: sem erro e sem duplicata na
 * prévia (a linha que já existe na loja NÃO pode virar variação de um
 * produto novo — isso seria unificar com o catálogo, decisão à parte), e
 * sem cor/tamanho já preenchidos na planilha (aí o b-import-grade já
 * resolve). `todas` = o lote inteiro, para aprender e checar colisão.
 */
export function linhasParaOMotor(
  rows: Record<string, string>[],
  mapa: Record<string, string>,
  resp: { errors?: Array<{ index: number }>; duplicatas?: Array<{ index: number }> } | null | undefined,
): { elegiveis: LinhaParaSeparar[]; todas: LinhaParaSeparar[] } {
  const col = (campo: string) => colunaDoCampo(mapa, campo);
  const cNome = col("name");
  if (!cNome) return { elegiveis: [], todas: [] };
  const cUn = col("unit"), cMarca = col("brand"), cPreco = col("price"), cSku = col("sku"), cCor = col("color"), cTam = col("size");
  const fora = new Set<number>();
  for (const e of resp?.errors || []) fora.add(e.index);
  for (const d of resp?.duplicatas || []) fora.add(d.index);
  const v = (r: Record<string, string>, c: string | null) => (c ? String(r[c] ?? "").trim() : "");
  const todas: LinhaParaSeparar[] = [];
  const elegiveis: LinhaParaSeparar[] = [];
  rows.forEach((r, index) => {
    const nome = v(r, cNome);
    if (!nome) return;
    const l: LinhaParaSeparar = { index, nome, unidade: v(r, cUn) || null, marca: v(r, cMarca) || null, preco: v(r, cPreco) || null, sku: v(r, cSku) || null };
    todas.push(l);
    if (fora.has(index) || v(r, cCor) || v(r, cTam)) return;
    elegiveis.push(l);
  });
  return { elegiveis, todas };
}

export type EdicaoDoGrupo = {
  modelo?: string;
  linhas?: Record<number, { cor?: string; tamanho?: string }>;
};

/** Grupos marcados, já com as correções da lojista. */
export function gruposEscolhidos(
  grupos: GrupoSugerido[],
  marcados: ReadonlySet<string> | string[],
  edicoes: Record<string, EdicaoDoGrupo> = {},
): GrupoEscolhido[] {
  const m = new Set(marcados);
  return grupos.filter((g) => m.has(g.id)).map((g) => {
    const e = edicoes[g.id] || {};
    return {
      modelo: (e.modelo ?? g.modelo).trim(),
      limparCodigo: g.limparCodigo,
      linhas: g.linhas.map((l) => {
        const el = (e.linhas && e.linhas[l.index]) || {};
        const cor = (el.cor ?? l.cor ?? "").trim();
        const tamanho = (el.tamanho ?? l.tamanho ?? "").trim();
        return { index: l.index, cor: cor || null, tamanho: tamanho || null };
      }),
    };
  }).filter((g) => g.modelo);
}

/** Identidade do que foi juntado (para saber se a prévia está em dia). */
export function assinaturaDosGrupos(g: GrupoEscolhido[]): string {
  return JSON.stringify(g.map((x) => [x.modelo, x.linhas.map((l) => [l.index, l.cor, l.tamanho])]));
}

/** "Encontramos 13 produtos que parecem 4 modelos em cores e tamanhos diferentes". */
export function tituloDasVariacoes(grupos: GrupoSugerido[]): string {
  const linhas = grupos.reduce((a, g) => a + g.linhas.length, 0);
  const n = grupos.length;
  return `Encontramos ${linhas} produtos que parecem ${n === 1 ? "o mesmo modelo" : `${n} modelos`} em cores e tamanhos diferentes`;
}

/** "2 cores × 5 tamanhos = 10 variações" / "3 tamanhos". */
export function eixosDoGrupo(g: { cores: string[]; tamanhos: string[] }): string {
  const c = g.cores.length, t = g.tamanhos.length;
  if (c >= 2 && t >= 1) return `${c} cores × ${t} ${t === 1 ? "tamanho" : "tamanhos"} = ${c * t} variações`;
  if (c >= 2) return `${c} cores`;
  return `${t} tamanhos`;
}
