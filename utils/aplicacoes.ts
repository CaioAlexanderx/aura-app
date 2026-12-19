// ============================================================
// AURA. — Em que carro a peça serve (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Contrato mecanica-fase2-contrato.md; mockup index.html, telas 4 ("Estoque
// por veículo e por marca") e 5 ("A peça e os carros em que ela serve").
//
// Só contas puras, sem tela:
//   · as regras do servidor (Aura-backend services/aplicacoes.js), com a
//     MESMA tabela de casos nos testes (__tests__/__fixtures__/
//     aplicacoesCasos.json): chaveDoNome, chaveDoCodigo, normalizarMotor,
//     serveNoCarro, faixasDeAno, separarBuscaDoCarro, pecaPassaNaBusca;
//   · o índice que a tela e a busca leem (GET /aplicacoes/indice), lido uma
//     vez para um Map por peça;
//   · o filtro da busca "pastilha gol 2015" (Estoque e Caixa) e o resumo da
//     vista "Por veículo" (contagens, chips de ano e de motor).
//
// Liga só na frente 'mecanica' (company.segment), como a ficha da
// perfumaria. Sem plano: é do Essencial. Fora da frente nada aqui roda.
// ============================================================

export const FRENTE_MECANICA = "mecanica";

/** A frente liga o estoque por veículo (um lugar só para o nome da frente). */
export function pecasPorVeiculoLigado(segment: string | null | undefined): boolean {
  return segment === FRENTE_MECANICA;
}

export type Aplicacao = {
  montadora_id: string | null;
  modelo_chave: string | null;
  ano_de: number | null;
  ano_ate: number | null;
  motores: string[];
};
export type Carro = { montadora_id?: string | null; modelo_chave?: string | null; ano?: number | null; motor?: string | null };
export type ResultadoServe = "serve" | "qualquer_carro" | "nao_marcada" | "sem_marcacao";
export type Faixa = { de: number | null; ate: number | null };

const ANO_BUSCA_MIN = 1950;
const ANO_MAX = 2100;

function limparTexto(raw: unknown): string {
  return String(raw == null ? "" : raw).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/** Nome sem acento, minúsculo, espaço único: "Citroën  C3" -> "citroen c3". */
export function chaveDoNome(raw: unknown): string {
  return limparTexto(raw).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Código só com letras e dígitos, maiúsculo: "5U0 698-151" -> "5U0698151". */
export function chaveDoCodigo(raw: unknown): string {
  return limparTexto(raw).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "1,6", "1.6L", "1.6 16v" -> "1.6"; "2" -> "2.0"; o resto -> null. */
export function normalizarMotor(raw: unknown): string | null {
  const s = limparTexto(raw).toLowerCase();
  let m = s.match(/^(\d)[.,](\d)(?:\s*l)?(?:\b.*)?$/);
  if (m) return `${m[1]}.${m[2]}`;
  m = s.match(/^(\d)(?:\s*l)?$/);
  if (m) return `${m[1]}.0`;
  return null;
}

export function aplicacaoCasa(a: Aplicacao, carro: Carro): boolean {
  if (!a || !a.montadora_id || !carro || !carro.montadora_id) return false;
  if (String(a.montadora_id) !== String(carro.montadora_id)) return false;
  if (a.modelo_chave && carro.modelo_chave && a.modelo_chave !== carro.modelo_chave) return false;
  if (a.modelo_chave && !carro.modelo_chave) return false;
  const ano = carro.ano == null ? null : Number(carro.ano);
  if (ano != null) {
    if (a.ano_de != null && ano < a.ano_de) return false;
    if (a.ano_ate != null && ano > a.ano_ate) return false;
  }
  const motor = carro.motor ? normalizarMotor(carro.motor) : null;
  if (motor && Array.isArray(a.motores) && a.motores.length > 0 && !a.motores.includes(motor)) return false;
  return true;
}

/** 'serve' | 'qualquer_carro' | 'nao_marcada' | 'sem_marcacao' (igual ao servidor). */
export function serveNoCarro(aplicacoes: Aplicacao[], carro: Carro): ResultadoServe {
  const lista = Array.isArray(aplicacoes) ? aplicacoes : [];
  if (lista.length === 0) return "sem_marcacao";
  if (lista.some((a) => a.montadora_id && aplicacaoCasa(a, carro))) return "serve";
  if (lista.some((a) => !a.montadora_id)) return "qualquer_carro";
  return "nao_marcada";
}

export function cobreChip(a: { ano_de: number | null; ano_ate: number | null }, c: Faixa): boolean {
  const deOk = a.ano_de == null || (c.de != null && a.ano_de <= c.de);
  const ateOk = a.ano_ate == null || (c.ate != null && a.ano_ate >= c.ate);
  return deOk && ateOk;
}

/**
 * Chips de ano de um modelo, partidos nos pontos de corte das faixas (as
 * faixas 2009–2016 e 2013–2016 viram "2009 a 2012" e "2013 a 2016"). Mais
 * de 8: [] (a tela mostra o campo "Ano").
 */
export function faixasDeAno(aplicacoes: { ano_de: number | null; ano_ate: number | null }[]): Faixa[] {
  const lista = (aplicacoes || []).filter((a) => a && (a.ano_de != null || a.ano_ate != null));
  if (lista.length === 0) return [];
  const pontos = new Set<number>();
  let abertoEmbaixo = false;
  let abertoEmCima = false;
  for (const a of lista) {
    if (a.ano_de != null) pontos.add(a.ano_de); else abertoEmbaixo = true;
    if (a.ano_ate != null) pontos.add(a.ano_ate + 1); else abertoEmCima = true;
  }
  const p = [...pontos].sort((x, y) => x - y);
  const chips: Faixa[] = [];
  if (abertoEmbaixo) chips.push({ de: null, ate: p[0] - 1 });
  for (let i = 0; i < p.length - 1; i += 1) chips.push({ de: p[i], ate: p[i + 1] - 1 });
  if (abertoEmCima) chips.push({ de: p[p.length - 1], ate: null });
  const cobertos = chips.filter((c) => lista.some((a) => cobreChip(a, c)));
  return cobertos.length > 8 ? [] : cobertos;
}

/** "2009 a 2012", "2015", "até 2012", "2017 em diante", "todos os anos". */
export function textoDaFaixa(de: number | null, ate: number | null): string {
  if (de != null && ate != null) return de === ate ? String(de) : `${de} a ${ate}`;
  if (de == null && ate != null) return `até ${ate}`;
  if (de != null && ate == null) return `${de} em diante`;
  return "todos os anos";
}

// ─── busca "pastilha gol 2015" ──────────────────────────────

export type CatalogoDaBusca = {
  montadoras: { id: string; chave: string; apelidos?: string[] }[];
  modelos: { montadora_id: string; chave: string }[];
};
export type CarroDaBusca = { montadoras: string[]; modelos: { montadora_id: string; chave: string }[]; ano: number | null; motor: string | null };
export type BuscaSeparada = { resto: string[]; termos: string[]; carro: CarroDaBusca | null };

/** Mapas da busca, montados uma vez por índice (não a cada tecla). */
type MapasDaBusca = { porMontadora: Map<string, Set<string>>; porModelo: Map<string, { montadora_id: string; chave: string }[]> };
const mapasCache = new WeakMap<CatalogoDaBusca, MapasDaBusca>();
function mapasDe(catalogo: CatalogoDaBusca): MapasDaBusca {
  const cache = mapasCache.get(catalogo);
  if (cache) return cache;
  const porMontadora = new Map<string, Set<string>>();
  for (const m of catalogo.montadoras || []) {
    for (const k of [m.chave, ...(m.apelidos || [])]) {
      if (!k) continue;
      if (!porMontadora.has(k)) porMontadora.set(k, new Set());
      porMontadora.get(k)!.add(String(m.id));
    }
  }
  const porModelo = new Map<string, { montadora_id: string; chave: string }[]>();
  for (const mo of catalogo.modelos || []) {
    if (!mo.chave) continue;
    if (!porModelo.has(mo.chave)) porModelo.set(mo.chave, []);
    porModelo.get(mo.chave)!.push({ montadora_id: String(mo.montadora_id), chave: mo.chave });
  }
  const mapas = { porMontadora, porModelo };
  mapasCache.set(catalogo, mapas);
  return mapas;
}

/**
 * Separa da busca os termos de carro (igual ao servidor): montadora (nome
 * ou apelido) e modelo do catálogo, até 3 palavras; ano (4 dígitos) e motor
 * ("1.6") só contam como carro com montadora ou modelo na busca — "filtro
 * 2000" e o SKU "2015-A" continuam busca de texto.
 */
export function separarBuscaDoCarro(texto: string, catalogo: CatalogoDaBusca | null | undefined): BuscaSeparada {
  const palavras = chaveDoNome(texto).split(" ").filter(Boolean);
  const vazio: BuscaSeparada = { resto: palavras, termos: [], carro: null };
  if (palavras.length === 0 || !catalogo) return vazio;
  const { porMontadora, porModelo } = mapasDe(catalogo);
  const resto: string[] = [];
  const termos: string[] = [];
  const montadoras = new Set<string>();
  let modelos = null as { montadora_id: string; chave: string }[] | null;
  const numericos: { w: string; ano?: number; motor?: string | null }[] = [];
  for (let i = 0; i < palavras.length;) {
    let achou = false;
    for (let n = Math.min(3, palavras.length - i); n >= 1 && !achou; n -= 1) {
      const frase = palavras.slice(i, i + n).join(" ");
      if (porMontadora.has(frase)) {
        for (const id of porMontadora.get(frase)!) montadoras.add(id);
        termos.push(frase); i += n; achou = true;
      } else if (porModelo.has(frase)) {
        modelos = (modelos || []).concat(porModelo.get(frase)!);
        termos.push(frase); i += n; achou = true;
      }
    }
    if (achou) continue;
    const w = palavras[i];
    if (/^\d{4}$/.test(w) && Number(w) >= ANO_BUSCA_MIN && Number(w) <= ANO_MAX) numericos.push({ w, ano: Number(w) });
    else if (/^\d[.,]\d$/.test(w)) numericos.push({ w, motor: normalizarMotor(w) });
    else resto.push(w);
    i += 1;
  }
  if (montadoras.size === 0 && !modelos) return vazio;
  let ano: number | null = null;
  let motor: string | null = null;
  for (const x of numericos) {
    if (x.ano != null && ano == null) { ano = x.ano; termos.push(x.w); } else if (x.motor && !motor) { motor = x.motor; termos.push(x.w); } else resto.push(x.w);
  }
  let lista: { montadora_id: string; chave: string }[] = modelos || [];
  if (modelos && montadoras.size > 0) {
    const filtrados = lista.filter((mo) => montadoras.has(mo.montadora_id));
    if (filtrados.length > 0) lista = filtrados;
  }
  return { resto, termos, carro: { montadoras: [...montadoras], modelos: lista, ano, motor } };
}

/** Alguma aplicação satisfaz o carro da busca? ("serve em qualquer carro" satisfaz.) */
export function aplicacoesCasamComBusca(aplicacoes: Aplicacao[], carro: CarroDaBusca | null): boolean {
  if (!carro) return true;
  for (const a of aplicacoes || []) {
    if (!a.montadora_id) return true;
    const mid = String(a.montadora_id);
    if (carro.modelos.length > 0) {
      const ok = carro.modelos.some((mo) => mo.montadora_id === mid && (!a.modelo_chave || a.modelo_chave === mo.chave));
      if (!ok) continue;
    } else if (!carro.montadoras.includes(mid)) continue;
    if (carro.ano != null && ((a.ano_de != null && carro.ano < a.ano_de) || (a.ano_ate != null && carro.ano > a.ano_ate))) continue;
    if (carro.motor && a.motores && a.motores.length > 0 && !a.motores.includes(carro.motor)) continue;
    return true;
  }
  return false;
}

/**
 * A peça passa na busca? (a mesma regra do servidor). As palavras que sobram
 * no texto; os termos de carro numa mesma aplicação, ou todos no próprio
 * texto ("Filtro 2000", SKU "2015-A").
 */
export function pecaPassaNaBusca(peca: { texto: string; aplicacoes: Aplicacao[] }, busca: BuscaSeparada): boolean {
  const texto = peca.texto || "";
  for (const w of busca.resto) if (!texto.includes(w)) return false;
  if (!busca.carro) return true;
  if (aplicacoesCasamComBusca(peca.aplicacoes, busca.carro)) return true;
  return busca.termos.every((t) => texto.includes(t));
}

// ─── índice (GET /aplicacoes/indice) ────────────────────────

export type IndiceBruto = {
  versao: number;
  completo: boolean;
  total_aplicacoes: number;
  montadoras: { id: string; nome: string; chave: string; apelidos: string[] }[];
  modelos: [number, string, string][];
  pecas: [string, 0 | 1, [number, number, number, number, string][], string[]][];
  por_montadora?: [string, number][];
};
export type PecaNoIndice = { qualquer: boolean; aplicacoes: Aplicacao[]; codigos: string[]; textoDosCodigos: string };
export type IndiceDePecas = {
  completo: boolean;
  total: number;
  montadoras: { id: string; nome: string; chave: string; apelidos: string[] }[];
  modelos: { montadora_id: string; chave: string; nome: string }[];
  pecas: Map<string, PecaNoIndice>;
  catalogo: CatalogoDaBusca;
  /** Acima do teto: quantas aplicações cada montadora tem (o índice vem por montadora). */
  porMontadora: Map<string, number>;
};

export const INDICE_VAZIO: IndiceDePecas = {
  completo: true, total: 0, montadoras: [], modelos: [], pecas: new Map(), catalogo: { montadoras: [], modelos: [] }, porMontadora: new Map(),
};

/** Lê o índice compacto do servidor uma vez (o resto da tela só consulta o Map). */
export function lerIndice(bruto: IndiceBruto | null | undefined): IndiceDePecas {
  if (!bruto || !Array.isArray(bruto.pecas)) return INDICE_VAZIO;
  const montadoras = (bruto.montadoras || []).map((m) => ({ id: String(m.id), nome: m.nome, chave: m.chave, apelidos: m.apelidos || [] }));
  const modelos = (bruto.modelos || []).map(([mi, chave, nome]) => ({ montadora_id: montadoras[mi] ? montadoras[mi].id : "", chave, nome }));
  const pecas = new Map<string, PecaNoIndice>();
  for (const [pid, qualquer, aps, cods] of bruto.pecas) {
    const aplicacoes: Aplicacao[] = [];
    if (qualquer) aplicacoes.push({ montadora_id: null, modelo_chave: null, ano_de: null, ano_ate: null, motores: [] });
    for (const [mi, moi, de, ate, mot] of aps || []) {
      const m = montadoras[mi];
      if (!m) continue;
      aplicacoes.push({
        montadora_id: m.id,
        modelo_chave: moi >= 0 && modelos[moi] ? modelos[moi].chave : null,
        ano_de: de || null,
        ano_ate: ate || null,
        motores: mot ? mot.split(" ") : [],
      });
    }
    const codigos = Array.isArray(cods) ? cods : [];
    pecas.set(String(pid), {
      qualquer: !!qualquer,
      aplicacoes,
      codigos,
      textoDosCodigos: codigos.length ? codigos.map((c) => `${c} ${chaveDoCodigo(c)}`).join(" ").toLowerCase() : "",
    });
  }
  return {
    completo: bruto.completo !== false,
    total: bruto.total_aplicacoes || 0,
    montadoras,
    modelos,
    pecas,
    catalogo: { montadoras, modelos },
    porMontadora: new Map((bruto.por_montadora || []).map(([id, n]) => [String(id), n])),
  };
}

/** Junta o índice de uma montadora (modo acima do teto) ao que já está carregado. */
export function juntarIndices(a: IndiceDePecas, b: IndiceDePecas): IndiceDePecas {
  const montadoras = [...a.montadoras];
  for (const m of b.montadoras) if (!montadoras.some((x) => x.id === m.id)) montadoras.push(m);
  const modelos = [...a.modelos];
  for (const mo of b.modelos) if (!modelos.some((x) => x.montadora_id === mo.montadora_id && x.chave === mo.chave)) modelos.push(mo);
  const pecas = new Map(a.pecas);
  for (const [pid, p] of b.pecas) {
    const atual = pecas.get(pid);
    if (!atual) { pecas.set(pid, p); continue; }
    const ids = new Set(p.aplicacoes.map((x) => x.montadora_id));
    pecas.set(pid, { ...atual, aplicacoes: [...atual.aplicacoes.filter((x) => !ids.has(x.montadora_id)), ...p.aplicacoes] });
  }
  return { ...a, montadoras, modelos, pecas, catalogo: { montadoras, modelos } };
}

/** Texto extra do haystack da peça (códigos original e similares). */
export function textoExtraDaPeca(indice: IndiceDePecas | null | undefined, productId: string): string {
  if (!indice) return "";
  const p = indice.pecas.get(String(productId));
  return p ? p.textoDosCodigos : "";
}

export type FiltroDaBusca = { resto: string; termos: string; ids: Set<string> } | null;

/**
 * O filtro da busca com carro, calculado UMA vez por busca (não por peça):
 * null = busca sem carro (a busca de sempre). Com carro, `ids` = as peças
 * em que o carro casa; a tela aceita a peça com `resto` no texto e (id em
 * `ids` ou `termos` no texto).
 */
export function filtroDaBusca(indice: IndiceDePecas | null | undefined, query: string): FiltroDaBusca {
  if (!indice || !query || !query.trim()) return null;
  const busca = separarBuscaDoCarro(query, indice.catalogo);
  if (!busca.carro) return null;
  const ids = new Set<string>();
  for (const [pid, p] of indice.pecas) if (aplicacoesCasamComBusca(p.aplicacoes, busca.carro)) ids.add(pid);
  return { resto: busca.resto.join(" "), termos: busca.termos.join(" "), ids };
}

/**
 * As montadoras que a busca cita (pela montadora ou pelo modelo). Loja acima
 * do teto: o índice vem por montadora, e a tela pede as que a busca cita.
 */
export function montadorasDaBusca(indice: IndiceDePecas | null | undefined, query: string): string[] {
  if (!indice || !query || !query.trim()) return [];
  const busca = separarBuscaDoCarro(query, indice.catalogo);
  if (!busca.carro) return [];
  return [...new Set([...busca.carro.montadoras, ...busca.carro.modelos.map((m) => m.montadora_id)])];
}

/**
 * Loja acima do teto: o índice chega sem peças. A base vem do catálogo
 * (montadoras e modelos do grupo, um modelo por montadora + chave), e as
 * peças entram por montadora com `juntarIndices`.
 */
export function indiceDoCatalogo(
  catalogo: { montadoras: { id: string; nome: string; chave: string; apelidos?: string[] }[]; modelos: { montadora_id: string; nome: string; chave: string }[] } | null | undefined,
  porMontadora: Map<string, number>,
  total: number,
): IndiceDePecas {
  const montadoras = (catalogo?.montadoras || []).map((m) => ({ id: String(m.id), nome: m.nome, chave: m.chave, apelidos: m.apelidos || [] }));
  const vistos = new Set<string>();
  const modelos: { montadora_id: string; chave: string; nome: string }[] = [];
  for (const mo of catalogo?.modelos || []) {
    const k = String(mo.montadora_id) + "|" + mo.chave;
    if (vistos.has(k)) continue;
    vistos.add(k);
    modelos.push({ montadora_id: String(mo.montadora_id), chave: mo.chave, nome: mo.nome });
  }
  return { completo: false, total, montadoras, modelos, pecas: new Map(), catalogo: { montadoras, modelos }, porMontadora };
}

// ─── vista "Por veículo" ────────────────────────────────────

export type SelecaoDoVeiculo = {
  montadora: string | null; // id, "qualquer" ou "sem"
  modelo: string | null;    // chave
  faixa: Faixa | null;
  motor: string | null;
};
export const SELECAO_VAZIA: SelecaoDoVeiculo = { montadora: null, modelo: null, faixa: null, motor: null };

export type ResumoDoVeiculo = {
  montadoras: { id: string; nome: string; n: number }[];
  qualquer: number;
  semVeiculo: number;
  modelos: { chave: string; nome: string; n: number }[];
  faixas: Faixa[];
  motores: string[];
  /** As peças da seleção (null = nada escolhido: a lista inteira). */
  ids: Set<string> | null;
  titulo: string | null;
};

function aplicacaoNaSelecao(a: Aplicacao, sel: SelecaoDoVeiculo): boolean {
  if (!a.montadora_id || a.montadora_id !== sel.montadora) return false;
  if (sel.modelo && a.modelo_chave && a.modelo_chave !== sel.modelo) return false;
  if (sel.faixa && !cobreChip(a, sel.faixa)) return false;
  if (sel.motor && a.motores.length > 0 && !a.motores.includes(sel.motor)) return false;
  return true;
}

/**
 * Contagens e lista da vista "Por veículo", sobre as peças que a lista
 * mostra (`idsDaLista`: loja escolhida, sem serviço). Uma passada no índice.
 */
export function resumoPorVeiculo(indice: IndiceDePecas, idsDaLista: string[], sel: SelecaoDoVeiculo): ResumoDoVeiculo {
  const porMontadora = new Map<string, number>();
  const porModelo = new Map<string, number>();
  const daMontadora: Aplicacao[] = [];
  let qualquer = 0;
  let semVeiculo = 0;
  const ids = new Set<string>();
  for (const pid of idsDaLista) {
    const p = indice.pecas.get(pid);
    const aps = p ? p.aplicacoes : [];
    if (!p || aps.length === 0) {
      semVeiculo += 1;
      if (sel.montadora === "sem") ids.add(pid);
      continue;
    }
    if (p.qualquer) {
      qualquer += 1;
      if (sel.montadora === "qualquer") ids.add(pid);
    }
    const vistasM = new Set<string>();
    const vistosMo = new Set<string>();
    let entra = false;
    for (const a of aps) {
      if (!a.montadora_id) continue;
      if (!vistasM.has(a.montadora_id)) { vistasM.add(a.montadora_id); porMontadora.set(a.montadora_id, (porMontadora.get(a.montadora_id) || 0) + 1); }
      if (a.montadora_id === sel.montadora) {
        if (a.modelo_chave && !vistosMo.has(a.modelo_chave)) { vistosMo.add(a.modelo_chave); porModelo.set(a.modelo_chave, (porModelo.get(a.modelo_chave) || 0) + 1); }
        if (!sel.modelo || !a.modelo_chave || a.modelo_chave === sel.modelo) daMontadora.push(a);
        if (!entra && aplicacaoNaSelecao(a, sel)) entra = true;
      }
    }
    if (entra) ids.add(pid);
  }
  const montadoras = indice.montadoras
    .filter((m) => porMontadora.has(m.id))
    .map((m) => ({ id: m.id, nome: m.nome, n: porMontadora.get(m.id) || 0 }));
  const modelos = sel.montadora && sel.montadora !== "qualquer" && sel.montadora !== "sem"
    ? indice.modelos
      .filter((mo) => mo.montadora_id === sel.montadora && porModelo.has(mo.chave))
      .map((mo) => ({ chave: mo.chave, nome: mo.nome, n: porModelo.get(mo.chave) || 0 }))
      .sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"))
    : [];
  const doModelo = sel.modelo ? daMontadora.filter((a) => a.modelo_chave === sel.modelo || !a.modelo_chave) : [];
  const faixas = sel.modelo ? faixasDeAno(doModelo) : [];
  const motores = sel.modelo ? [...new Set(doModelo.flatMap((a) => a.motores))].sort() : [];
  return {
    montadoras, qualquer, semVeiculo, modelos, faixas, motores,
    ids: sel.montadora ? ids : null,
    titulo: tituloDaSelecao(indice, sel, ids.size),
  };
}

/** "Gol 1.0 · 2013 a 2016 · 38 peças". */
export function tituloDaSelecao(indice: IndiceDePecas, sel: SelecaoDoVeiculo, n: number): string | null {
  if (!sel.montadora) return null;
  const pecas = `${n} ${n === 1 ? "peça" : "peças"}`;
  if (sel.montadora === "qualquer") return `Serve em qualquer carro · ${pecas}`;
  if (sel.montadora === "sem") return `Sem veículo ligado · ${pecas}`;
  const m = indice.montadoras.find((x) => x.id === sel.montadora);
  const mo = sel.modelo ? indice.modelos.find((x) => x.montadora_id === sel.montadora && x.chave === sel.modelo) : null;
  const carro = [mo ? mo.nome : m ? m.nome : "", sel.motor].filter(Boolean).join(" ");
  return [carro, sel.faixa ? textoDaFaixa(sel.faixa.de, sel.faixa.ate) : null, pecas].filter(Boolean).join(" · ");
}

/** "serve em 1 veículo" / "serve em N veículos" / "serve em qualquer carro" / null. */
export function textoServeEm(p: PecaNoIndice | null | undefined): string | null {
  if (!p) return null;
  const n = p.aplicacoes.filter((a) => a.montadora_id).length;
  if (n > 0) return `serve em ${n} ${n === 1 ? "veículo" : "veículos"}`;
  if (p.qualquer) return "serve em qualquer carro";
  return null;
}

// ─── ficha da peça (GET/PUT /aplicacoes/produtos/:pid) ──────

export type AplicacaoDaFicha = {
  /** id da linha no servidor (some na linha nova). */
  id?: string;
  montadora: { id: string; nome: string };
  modelo: { id?: string | null; nome: string } | null;
  ano_de: number | null;
  ano_ate: number | null;
  motores: string[];
  observacao: string | null;
};
export type FichaDaPeca = {
  qualquer_carro: boolean;
  aplicacoes: AplicacaoDaFicha[];
  codigos: { original: string[]; similares: string[] };
};
export const FICHA_DA_PECA_VAZIA: FichaDaPeca = { qualquer_carro: false, aplicacoes: [], codigos: { original: [], similares: [] } };

/** Chave de igualdade de uma linha (para copiar sem repetir). */
export function chaveDaLinha(a: AplicacaoDaFicha): string {
  return [a.montadora.id, a.modelo ? chaveDoNome(a.modelo.nome) : "", a.ano_de ?? "", a.ano_ate ?? "", [...a.motores].sort().join(","), a.observacao || ""].join("|");
}

/** Junta as linhas de outra peça às desta, sem repetir. -> { lista, copiadas, jaTinha }. */
export function copiarLinhas(atuais: AplicacaoDaFicha[], deOutra: AplicacaoDaFicha[]): { lista: AplicacaoDaFicha[]; copiadas: number; jaTinha: number } {
  const vistas = new Set(atuais.map(chaveDaLinha));
  const lista = [...atuais];
  let copiadas = 0;
  let jaTinha = 0;
  for (const a of deOutra) {
    const k = chaveDaLinha(a);
    if (vistas.has(k)) { jaTinha += 1; continue; }
    vistas.add(k);
    const { id: _id, ...semId } = a;
    lista.push(semId);
    copiadas += 1;
  }
  return { lista, copiadas, jaTinha };
}

/** Toast do copiar: "6 veículos copiados. 2 já estavam na lista." */
export function textoDoCopiar(copiadas: number, jaTinha: number): string {
  const a = copiadas === 1 ? "1 veículo copiado." : `${copiadas} veículos copiados.`;
  if (jaTinha === 0) return a;
  return `${a} ${jaTinha === 1 ? "1 já estava na lista." : `${jaTinha} já estavam na lista.`}`;
}

/** Corpo do PUT da ficha (o servidor troca a lista inteira). */
export function corpoDoPutDaPeca(f: FichaDaPeca) {
  return {
    qualquer_carro: f.qualquer_carro,
    aplicacoes: f.qualquer_carro ? [] : f.aplicacoes.map((a) => ({
      montadora_id: a.montadora.id,
      modelo_id: a.modelo && a.modelo.id ? a.modelo.id : null,
      modelo_nome: a.modelo && !a.modelo.id ? a.modelo.nome : null,
      ano_de: a.ano_de, ano_ate: a.ano_ate, motores: a.motores, observacao: a.observacao,
    })),
    codigos: f.codigos,
  };
}

/** Linha da tabela: "2009 a 2016" e "1.0 · 1.6" (vazio = "todos" / "—"). */
export function textoDosAnos(a: { ano_de: number | null; ano_ate: number | null }): string {
  return a.ano_de == null && a.ano_ate == null ? "todos" : textoDaFaixa(a.ano_de, a.ano_ate);
}
export function textoDosMotores(motores: string[]): string {
  return motores.length ? motores.join(" · ") : "—";
}

/** Os limites do servidor (PUT /aplicacoes/pecas/:pid), checados antes de
 *  gravar o produto: assim uma peça nova não nasce sem os veículos. */
export function erroDaFichaDaPeca(f: FichaDaPeca): string | null {
  if (f.aplicacoes.length > 300) return "No máximo 300 veículos por peça.";
  if (f.aplicacoes.some((a) => a.motores.length > 8)) return "No máximo 8 motores por veículo.";
  const codigos = [...f.codigos.original, ...f.codigos.similares];
  if (codigos.length > 30) return "No máximo 30 códigos por peça.";
  const ruim = codigos.find((c) => !chaveDoCodigo(c));
  if (ruim !== undefined) return `Código "${ruim}" sem letras nem números.`;
  const longo = codigos.find((c) => String(c).trim().length > 40);
  if (longo !== undefined) return "Código com até 40 caracteres.";
  return null;
}

export function fichaDaPecaDoServidor(raw: any): FichaDaPeca {
  if (!raw || typeof raw !== "object") return FICHA_DA_PECA_VAZIA;
  return {
    qualquer_carro: raw.qualquer_carro === true,
    aplicacoes: Array.isArray(raw.aplicacoes) ? raw.aplicacoes.map((a: any) => ({
      id: a.id,
      montadora: { id: String(a.montadora?.id || ""), nome: a.montadora?.nome || "" },
      modelo: a.modelo ? { id: a.modelo.id || null, nome: a.modelo.nome || "" } : null,
      ano_de: a.ano_de ?? null, ano_ate: a.ano_ate ?? null,
      motores: Array.isArray(a.motores) ? a.motores : [],
      observacao: a.observacao || null,
    })) : [],
    codigos: {
      original: Array.isArray(raw.codigos?.original) ? raw.codigos.original : [],
      similares: Array.isArray(raw.codigos?.similares) ? raw.codigos.similares : [],
    },
  };
}

// ─── planilha "Importar veículos das peças" ─────────────────

export const MAX_LINHAS_DA_PLANILHA = 5000;
export type LinhaDeVeiculo = { linha: number; codigo: string; montadora: string; modelo: string; ano_de: string; ano_ate: string; motor: string };

const COLUNAS_DA_PLANILHA: Record<keyof Omit<LinhaDeVeiculo, "linha">, string[]> = {
  codigo: ["codigo", "codigo da peca", "cod", "cod da peca", "codigo da marca", "sku", "referencia", "ref"],
  montadora: ["montadora", "marca do carro", "marca do veiculo", "fabricante do veiculo"],
  modelo: ["modelo", "veiculo", "carro"],
  ano_de: ["ano de", "ano inicial", "ano_de", "de", "ano inicio"],
  ano_ate: ["ano ate", "ano final", "ano_ate", "ate", "ano fim"],
  motor: ["motor", "motores", "motorizacao"],
};

/** Acha as colunas pelo nome (sem acento, minúsculo) e devolve as linhas da planilha. */
export function linhasDaPlanilhaDeVeiculos(rows: Record<string, string>[], linhas: number[]): { linhas: LinhaDeVeiculo[]; faltam: string[] } {
  const cab = rows.length ? Object.keys(rows[0]) : [];
  const achar = (nomes: string[]) => cab.find((h) => nomes.includes(chaveDoNome(h).replace(/[.:]/g, ""))) || null;
  const col = Object.fromEntries(Object.entries(COLUNAS_DA_PLANILHA).map(([k, nomes]) => [k, achar(nomes)])) as Record<string, string | null>;
  const faltam = (["codigo", "montadora"] as const).filter((k) => !col[k]).map((k) => (k === "codigo" ? "código" : "montadora"));
  const v = (r: Record<string, string>, k: string) => (col[k] ? String(r[col[k]!] ?? "").trim() : "");
  return {
    faltam,
    linhas: rows.map((r, i) => ({
      linha: linhas[i] ?? i + 2,
      codigo: v(r, "codigo"), montadora: v(r, "montadora"), modelo: v(r, "modelo"),
      ano_de: v(r, "ano_de"), ano_ate: v(r, "ano_ate"), motor: v(r, "motor"),
    })).filter((l) => l.codigo || l.montadora || l.modelo),
  };
}

/** Prévia: a conta que o servidor refaz (código e montadora presentes, ano de 4 dígitos). */
/** O que a prévia já sabe que está errado na linha (null = pronta). O resto
 *  (código que não acha peça, montadora desconhecida) só o servidor diz. */
export function problemaNaPrevia(l: LinhaDeVeiculo): string | null {
  const ano = (s: string) => !s || (/^\d{4}$/.test(s) && Number(s) >= 1900 && Number(s) <= 2100);
  if (!l.codigo) return "Falta o código da peça";
  if (!l.montadora) return "Falta a montadora";
  if (!ano(l.ano_de) || !ano(l.ano_ate)) return "Ano inválido";
  if (l.ano_de && l.ano_ate && Number(l.ano_de) > Number(l.ano_ate)) return "Ano inválido";
  return null;
}
export function linhaProntaNaPrevia(l: LinhaDeVeiculo): boolean {
  return problemaNaPrevia(l) === null;
}

/** "312 linhas: 298 prontas, 14 com problema". */
export function textoDaPrevia(total: number, prontas: number): string {
  const t = total === 1 ? "1 linha" : `${total} linhas`;
  const p = prontas === 1 ? "1 pronta" : `${prontas} prontas`;
  const r = total - prontas;
  return r === 0 ? `${t}: ${p}` : `${t}: ${p}, ${r} com problema`;
}

/** "298 veículos ligados a 120 peças. 14 linhas puladas." */
export function textoDoResultado(gravadas: number, pecas: number, puladas: number): string {
  const a = `${gravadas} ${gravadas === 1 ? "veículo ligado" : "veículos ligados"} a ${pecas} ${pecas === 1 ? "peça" : "peças"}.`;
  if (!puladas) return a;
  return `${a} ${puladas === 1 ? "1 linha pulada." : `${puladas} linhas puladas.`}`;
}

// ─── vista "Por marca da peça" ──────────────────────────────

export const SEM_MARCA = "__sem_marca__";

/** Marcas da lista com a contagem (só produtos), por nome; "Sem marca" no fim. */
export function marcasDaLista(produtos: { brand?: string | null; unit?: string | null }[]): { chave: string; nome: string; n: number }[] {
  const porChave = new Map<string, { nome: string; n: number }>();
  let sem = 0;
  for (const p of produtos) {
    if (p.unit === "srv") continue;
    const nome = String(p.brand || "").trim();
    if (!nome) { sem += 1; continue; }
    const k = chaveDoNome(nome);
    const atual = porChave.get(k);
    if (atual) atual.n += 1; else porChave.set(k, { nome, n: 1 });
  }
  const lista = [...porChave.entries()].map(([chave, v]) => ({ chave, nome: v.nome, n: v.n })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return sem ? [...lista, { chave: SEM_MARCA, nome: "Sem marca", n: sem }] : lista;
}

/** A peça está na marca escolhida? */
export function naMarca(p: { brand?: string | null }, chave: string | null): boolean {
  if (!chave) return true;
  const nome = String(p.brand || "").trim();
  return chave === SEM_MARCA ? !nome : chaveDoNome(nome) === chave;
}

/** "Freiomax · cód. FM-1042 · serve em 6 veículos" (sem o que falta). */
export function linhaDaPeca(p: { brand?: string | null; sku?: string | null }, noIndice: PecaNoIndice | null | undefined): string | null {
  const partes = [String(p.brand || "").trim() || null, p.sku ? "cód. " + p.sku : null, textoServeEm(noIndice)].filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}

/** Busca com carro e nada achado: "Nenhuma peça marcada para este carro. Peças sem veículo ligado: 143." */
export function textoDaBuscaVazia(semVeiculo: number): string {
  return `Nenhuma peça marcada para este carro. Peças sem veículo ligado: ${semVeiculo}.`;
}
