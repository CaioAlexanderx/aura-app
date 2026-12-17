// ============================================================
// Noites com música ao vivo (Adegas e Bares, fase 3, 16/12/2026)
//
// Regras puras da tela Noites: datas ("18" + "SEX"), hora ("21h", "21h30"),
// valores, a linha de cada noite, o texto da agenda para colar no WhatsApp,
// o título, o saldo e a frase do resultado, a leitura do formulário.
//
// Contrato com o backend: fase3-contrato.md (Teo, 16/12). Visual: tela 5 do
// mockup "Aura Adegas e Bares".
//
// Datas são do calendário da loja (Brasília, sem horário de verão desde
// 2019): "hoje" é a data em UTC−3 e o dia da semana sai da data pura, sem
// fuso, para 18/12 nunca virar 17/12 num aparelho em outro fuso.
// ============================================================

/** Uma noite como o backend devolve (pdv_noites). Numeric pode vir como texto. */
export type Noite = {
  id: string;
  /** YYYY-MM-DD */
  data: string;
  /** HH:MM ou HH:MM:SS */
  hora: string;
  atracao: string;
  couvert?: number | string | null;
  cache?: number | string | null;
  observacao?: string | null;
  publicar_na_loja?: boolean | null;
  cancelada_em?: string | null;
};

/** GET /noites/:id/resultado */
export type ResultadoDaNoite = {
  noite: Noite;
  couvert_cobrado: number | string;
  pessoas_couvert: number | string;
  couvert_retirado_pessoas: number | string;
  cache: number | string;
  saldo: number | string;
  consumo: number | string;
  pessoas: number | string;
  /** null quando a noite não teve pessoas: a linha não aparece. */
  consumo_por_pessoa?: number | string | null;
  taxa_servico: number | string;
};

/** O corpo de POST e PATCH /noites. */
export type NoiteParaGravar = {
  data: string;
  hora: string;
  atracao: string;
  couvert: number;
  cache: number;
  observacao: string | null;
  publicar_na_loja: boolean;
};

const DIAS_CURTOS = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const DIAS_NO_TEXTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** "Como foi a sexta", "Como foi o sábado". */
const DIAS_COM_ARTIGO = ["o domingo", "a segunda", "a terça", "a quarta", "a quinta", "a sexta", "o sábado"];

const MS_DIA = 86_400_000;
const FUSO_DA_LOJA_MS = 3 * 3_600_000; // Brasília, UTC−3

export function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  return Number.isFinite(n) ? n : 0;
}

// ── datas ────────────────────────────────────────────────────────────

/** "2026-12-18" → [2026, 12, 18]; inválida → null. */
function partes(data: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(data || ""));
  if (!m) return null;
  const a = Number(m[1]), me = Number(m[2]), d = Number(m[3]);
  if (me < 1 || me > 12 || d < 1 || d > 31) return null;
  return [a, me, d];
}

/** Dia da semana (0 = domingo) da data pura, sem fuso. */
export function diaDaSemana(data: string): number {
  const p = partes(data);
  if (!p) return -1;
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}

/** O quadradinho da lista: { dia: "18", semana: "SEX" }. */
export function quadradoDaData(data: string): { dia: string; semana: string } {
  const p = partes(data);
  if (!p) return { dia: "—", semana: "" };
  return { dia: String(p[2]), semana: DIAS_CURTOS[diaDaSemana(data)] || "" };
}

/** "18/12" */
export function diaMes(data: string): string {
  const p = partes(data);
  if (!p) return "";
  return String(p[2]).padStart(2, "0") + "/" + String(p[1]).padStart(2, "0");
}

/** Hoje no calendário da loja, YYYY-MM-DD. */
export function hojeNaLoja(agora: number = Date.now()): string {
  return new Date(agora - FUSO_DA_LOJA_MS).toISOString().slice(0, 10);
}

/** Soma dias a uma data YYYY-MM-DD. */
export function somarDias(data: string, dias: number): string {
  const p = partes(data);
  if (!p) return data;
  return new Date(Date.UTC(p[0], p[1] - 1, p[2]) + dias * MS_DIA).toISOString().slice(0, 10);
}

/**
 * A noite acabou? A janela dela vai de `data` às 12:00 até `data + 1` às
 * 06:00 de Brasília (contrato): só depois disso ela sai de "Próximas" e o
 * resultado passa a valer. A noite de hoje, às 01:00 do sábado, ainda é
 * "próxima".
 */
export function noiteAcabou(n: Pick<Noite, "data">, agora: number = Date.now()): boolean {
  const p = partes(n.data);
  if (!p) return false;
  // data + 1 às 06:00 em Brasília = data + 1 às 09:00 UTC
  const fim = Date.UTC(p[0], p[1] - 1, p[2] + 1, 9, 0, 0);
  return agora >= fim;
}

// ── hora e valores ───────────────────────────────────────────────────

/** "21:00:00" → "21h"; "21:30" → "21h30". */
export function horaCurta(hora: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || ""));
  if (!m) return "";
  const h = String(Number(m[1]));
  return m[2] === "00" ? h + "h" : h + "h" + m[2];
}

function milhar(inteiro: number): string {
  return String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "R$ 1.230,00" (sempre com centavos). Negativo com o sinal tipográfico. */
export function brl(v: unknown): string {
  const n = num(v);
  const abs = Math.abs(n);
  const centavos = Math.round(abs * 100);
  const s = "R$ " + milhar(Math.floor(centavos / 100)) + "," + String(centavos % 100).padStart(2, "0");
  return n < 0 && centavos > 0 ? "−" + s : s;
}

/** "R$ 15", "R$ 1.400", "R$ 15,50": sem ",00" quando é inteiro (a lista e o saldo do mockup). */
export function brlCurto(v: unknown): string {
  const abs = Math.abs(num(v));
  const centavos = Math.round(abs * 100);
  if (centavos % 100 === 0) return "R$ " + milhar(centavos / 100);
  return brl(abs);
}

/** "1 pessoa", "82 pessoas" */
export function pessoas(n: unknown): string {
  const v = Math.round(num(n));
  return v === 1 ? "1 pessoa" : milhar(v) + " pessoas";
}

// ── lista e agenda ───────────────────────────────────────────────────

/** "couvert R$ 15" ou "sem couvert" */
export function textoDoCouvert(couvert: unknown): string {
  return num(couvert) > 0 ? "couvert " + brlCurto(couvert) : "sem couvert";
}

/** A linha abaixo da atração: "21h · couvert R$ 15 · cachê R$ 900". Cachê zero não aparece. */
export function linhaDaNoite(n: Noite): string {
  const partesDaLinha = [horaCurta(n.hora), textoDoCouvert(n.couvert)];
  if (num(n.cache) > 0) partesDaLinha.push("cachê " + brlCurto(n.cache));
  return partesDaLinha.filter(Boolean).join(" · ");
}

/** Ordem da agenda: data, depois hora. */
export function ordenarNoites(lista: Noite[]): Noite[] {
  return [...lista].sort((a, b) => (a.data + " " + a.hora).localeCompare(b.data + " " + b.hora));
}

/** Separa as próximas (sem as canceladas) e a última que já acabou. */
export function separarNoites(lista: Noite[] | null | undefined, agora: number = Date.now()): { proximas: Noite[]; ultima: Noite | null } {
  const validas = ordenarNoites((lista || []).filter((n) => n && n.id && !n.cancelada_em));
  const proximas = validas.filter((n) => !noiteAcabou(n, agora));
  const passadas = validas.filter((n) => noiteAcabou(n, agora));
  return { proximas, ultima: passadas.length ? passadas[passadas.length - 1] : null };
}

/** Uma linha do WhatsApp: "Sex 18/12 · 21h · Trio Marambaia · couvert R$ 15". */
export function linhaDaAgenda(n: Noite): string {
  const dia = DIAS_NO_TEXTO[diaDaSemana(n.data)] || "";
  return [(dia + " " + diaMes(n.data)).trim(), horaCurta(n.hora), String(n.atracao || "").trim(), textoDoCouvert(n.couvert)]
    .filter(Boolean)
    .join(" · ");
}

/** O texto da agenda para colar no WhatsApp: uma linha por noite, em ordem. */
export function textoDaAgenda(noites: Noite[]): string {
  return ordenarNoites(noites.filter((n) => !n.cancelada_em)).map(linhaDaAgenda).join("\n");
}

// ── selo "Ao vivo" no Salão (passo 2 da fase 3) ──────────────────────

/**
 * O selo do topo do Salão (tela 1 do mockup): em destaque "Ao vivo: Trio
 * Marambaia"; ao lado "21h · couvert R$ 15 por pessoa" ou "21h · sem
 * couvert". Sem a noite (campo ausente ou null), null: não há selo.
 */
export function seloAoVivo(n: { atracao?: string | null; hora?: string | null; couvert?: unknown } | null | undefined): { titulo: string; linha: string } | null {
  if (!n || typeof n !== "object") return null;
  const atracao = String(n.atracao || "").trim();
  if (!atracao) return null;
  const couvert = num(n.couvert) > 0 ? "couvert " + brlCurto(n.couvert) + " por pessoa" : "sem couvert";
  return { titulo: "Ao vivo: " + atracao, linha: [horaCurta(n.hora), couvert].filter(Boolean).join(" · ") };
}

// ── cancelar a noite ─────────────────────────────────────────────────

/** A confirmação de "Cancelar noite": o backend tira o couvert da noite das comandas abertas. */
export const CONFIRMA_CANCELAR_NOITE = "Cancelar esta noite? Ela sai da agenda, e as comandas abertas que receberam o couvert dela ficam sem couvert.";

/**
 * O toast depois de cancelar. `comandas_sem_couvert` (resposta do DELETE)
 * maior que zero diz quantas comandas perderam o couvert; sem o campo (backend
 * de antes) ou zero, o toast de sempre.
 */
export function toastDoCancelamento(resposta: { comandas_sem_couvert?: unknown } | null | undefined): string {
  const n = Math.floor(num(resposta && resposta.comandas_sem_couvert));
  if (n <= 0) return "Noite cancelada.";
  return n === 1 ? "Noite cancelada. 1 comanda ficou sem couvert." : "Noite cancelada. " + milhar(n) + " comandas ficaram sem couvert.";
}

// ── resultado ────────────────────────────────────────────────────────

/** "Como foi a sexta, 11/12 · Trio Marambaia" */
export function tituloDoResultado(n: Noite): string {
  const dia = DIAS_COM_ARTIGO[diaDaSemana(n.data)];
  const quando = dia ? dia + ", " + diaMes(n.data) : diaMes(n.data);
  return "Como foi " + quando + " · " + String(n.atracao || "").trim();
}

/** "+ R$ 330", "− R$ 120,50", "R$ 0". */
export function saldoGrande(saldo: unknown): string {
  const v = num(saldo);
  const centavos = Math.round(v * 100);
  if (centavos === 0) return brlCurto(0);
  return (centavos > 0 ? "+ " : "− ") + brlCurto(Math.abs(v));
}

/**
 * A frase abaixo do saldo. A do mockup quando o couvert cobriu o cachê com
 * sobra; as outras são texto novo (listado no PR).
 */
export function fraseDoSaldo(r: Pick<ResultadoDaNoite, "saldo" | "couvert_cobrado" | "cache">): string {
  const saldo = Math.round(num(r.saldo) * 100);
  const cobrado = num(r.couvert_cobrado);
  const cache = num(r.cache);
  if (saldo > 0) return "O couvert pagou o cachê e ainda sobrou.";
  if (saldo === 0) {
    if (cache <= 0 && cobrado <= 0) return "Noite sem couvert e sem cachê.";
    return "O couvert pagou o cachê, sem sobra.";
  }
  if (cobrado <= 0) return "Sem couvert cobrado, o cachê ficou por conta da casa.";
  return "O couvert não pagou o cachê: faltaram " + brl(Math.abs(num(r.saldo))) + ".";
}

/** "Couvert cobrado · 82 pessoas × R$ 15" (sem pessoas, só "Couvert cobrado"). */
export function rotuloDoCouvertCobrado(r: Pick<ResultadoDaNoite, "pessoas_couvert" | "noite">): string {
  const qtd = Math.round(num(r.pessoas_couvert));
  const valor = num(r.noite && r.noite.couvert);
  if (qtd <= 0 || valor <= 0) return "Couvert cobrado";
  return "Couvert cobrado · " + pessoas(qtd) + " × " + brlCurto(valor);
}

export type LinhaDoResultado = { rotulo: string; valor: string; chave: string };

/** As linhas do quadro, na ordem do mockup. Consumo por pessoa some sem pessoas (o backend manda null). */
export function linhasDoResultado(r: ResultadoDaNoite): LinhaDoResultado[] {
  const linhas: LinhaDoResultado[] = [
    { chave: "couvert", rotulo: rotuloDoCouvertCobrado(r), valor: brl(r.couvert_cobrado) },
    { chave: "cache", rotulo: "Cachê", valor: brl(r.cache) },
    { chave: "retirado", rotulo: "Couvert retirado, com motivo", valor: pessoas(r.couvert_retirado_pessoas) },
    { chave: "consumo", rotulo: "Consumo da noite", valor: brl(r.consumo) },
  ];
  if (r.consumo_por_pessoa != null && num(r.pessoas) > 0) {
    linhas.push({ chave: "por_pessoa", rotulo: "Consumo por pessoa", valor: brl(r.consumo_por_pessoa) });
  }
  linhas.push({ chave: "taxa", rotulo: "10% da equipe", valor: brl(r.taxa_servico) });
  return linhas;
}

// ── formulário ───────────────────────────────────────────────────────

/** "15", "15,50", "1.400", "R$ 1.400,00" → número; vazio → 0; inválido → null. */
export function lerValor(texto: string | null | undefined): number | null {
  let s = String(texto == null ? "" : texto).replace(/R\$/i, "").replace(/\s/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

/** Valor no campo: 15 → "15", 15.5 → "15,50", 0 → "". */
export function valorNoCampo(v: unknown): string {
  const n = num(v);
  if (n <= 0) return "";
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",");
}

/**
 * "18/12/2026" → "2026-12-18". Sem o ano ("18/12"): a data de ontem em diante
 * fica no ano de ontem; só uma data anterior a ontem vai para o ano seguinte
 * (a agenda é para a frente). Ontem, e não hoje, porque o show de ontem ainda
 * acontece de madrugada: "31/12" digitado às 0h30 de 01/01 é o 31/12 de
 * ontem, não o do ano que vem (revisão do PR #1576).
 */
export function lerData(texto: string | null | undefined, agora: number = Date.now()): string | null {
  const m = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2}|\d{4}))?\s*$/.exec(String(texto || ""));
  if (!m) return null;
  const d = Number(m[1]), me = Number(m[2]);
  const ontem = somarDias(hojeNaLoja(agora), -1);
  let a = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : Number(ontem.slice(0, 4));
  const montar = (ano: number) => ano + "-" + String(me).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const valida = (iso: string) => {
    const dt = new Date(iso + "T00:00:00Z");
    return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso;
  };
  let iso = montar(a);
  if (m[3]) return valida(iso) ? iso : null;
  // Sem ano: anterior a ontem (ou 29/02 fora de ano bissexto) vai para o ano seguinte.
  if (!valida(iso) || iso < ontem) { a += 1; iso = montar(a); if (!valida(iso)) return null; }
  return iso;
}

/** "2026-12-18" → "18/12/2026" (o campo da data). */
export function dataNoCampo(data: string | null | undefined): string {
  const p = partes(String(data || ""));
  if (!p) return "";
  return String(p[2]).padStart(2, "0") + "/" + String(p[1]).padStart(2, "0") + "/" + p[0];
}

/** "21", "21h", "21h30", "21:30", "2130" → "21:30"; inválida → null. */
export function lerHora(texto: string | null | undefined): string | null {
  const s = String(texto || "").trim().toLowerCase();
  const m = /^(\d{1,2})(?:\s*(?:h|:)\s*(\d{2})?)?$/.exec(s) || /^(\d{2})(\d{2})$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]), mi = m[2] ? Number(m[2]) : 0;
  if (h > 23 || mi > 59) return null;
  return String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0");
}

/** "21:00:00" → "21:00" (o campo da hora). */
export function horaNoCampo(hora: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || ""));
  return m ? m[1].padStart(2, "0") + ":" + m[2] : "";
}

export type CamposDaNoite = {
  data: string; hora: string; atracao: string; couvert: string; cache: string; observacao: string; publicar_na_loja: boolean;
};

export function camposVazios(): CamposDaNoite {
  return { data: "", hora: "", atracao: "", couvert: "", cache: "", observacao: "", publicar_na_loja: true };
}

export function camposDaNoite(n: Noite): CamposDaNoite {
  return {
    data: dataNoCampo(n.data),
    hora: horaNoCampo(n.hora),
    atracao: String(n.atracao || ""),
    couvert: valorNoCampo(n.couvert),
    cache: valorNoCampo(n.cache),
    observacao: String(n.observacao || ""),
    publicar_na_loja: n.publicar_na_loja !== false,
  };
}

/** Lê o formulário. Devolve o corpo para gravar ou o primeiro problema, em texto de tela. */
export function lerFormulario(c: CamposDaNoite, agora: number = Date.now()): { ok: true; corpo: NoiteParaGravar } | { ok: false; erro: string } {
  const data = lerData(c.data, agora);
  if (!data) return { ok: false, erro: "Confira a data: dia/mês, como 18/12." };
  const hora = lerHora(c.hora);
  if (!hora) return { ok: false, erro: "Confira a hora, como 21:00." };
  const atracao = String(c.atracao || "").trim();
  if (!atracao) return { ok: false, erro: "Diga quem vai tocar." };
  if (atracao.length > 80) return { ok: false, erro: "A atração cabe em até 80 letras." };
  const couvert = lerValor(c.couvert);
  if (couvert == null) return { ok: false, erro: "Confira o valor do couvert." };
  const cache = lerValor(c.cache);
  if (cache == null) return { ok: false, erro: "Confira o valor do cachê." };
  const observacao = String(c.observacao || "").trim();
  if (observacao.length > 200) return { ok: false, erro: "A observação cabe em até 200 letras." };
  return {
    ok: true,
    corpo: { data, hora, atracao, couvert, cache, observacao: observacao || null, publicar_na_loja: c.publicar_na_loja !== false },
  };
}
