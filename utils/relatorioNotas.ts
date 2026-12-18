// ============================================================
// AURA. — Relatório de notas fiscais: regras da tela (18/12/2026)
//
// Sem react-native de propósito (testável puro). A tela é
// components/screens/nfe/RelatorioNotasModal.tsx; as rotas são
// GET /companies/:id/notas/relatorio/resumo e /notas/relatorio.
//
//   periodoDoPreset   "Este mês" (dia 1 até hoje), "Mês passado" (o mês
//                     inteiro). Datas no relógio do aparelho, em ISO.
//   validarPeriodo    de <= até e no máximo 366 dias (o backend recusa
//                     com 400 PERIODO_INVALIDO; aqui o aviso vem antes).
//   alternar          liga/desliga um chip, sem deixar a lista vazia.
//   montarQuery       a query string das duas rotas, em ordem fixa (a
//                     chave do React Query não muda por ordem de clique).
//   formato xml       desde a revisão de 18/12 é um .zip com o XML
//                     autorizado de cada nota; as sem XML vão no LEIA-ME.
// ============================================================

export type TipoNota = "nfce" | "nfe" | "nfse";
export type StatusNota = "autorizada" | "cancelada" | "rejeitada" | "pendente";
export type FormatoRelatorio = "pdf" | "xml";
export type PresetPeriodo = "este_mes" | "mes_passado" | "personalizado";

export const TIPOS: { key: TipoNota; label: string }[] = [
  { key: "nfce", label: "NFC-e" },
  { key: "nfe", label: "NF-e" },
  { key: "nfse", label: "NFS-e" },
];

export const STATUS: { key: StatusNota; label: string }[] = [
  { key: "autorizada", label: "Autorizadas" },
  { key: "cancelada", label: "Canceladas" },
  { key: "rejeitada", label: "Rejeitadas" },
  { key: "pendente", label: "Pendentes" },
];

export const PRESETS: { key: PresetPeriodo; label: string }[] = [
  { key: "este_mes", label: "Este mês" },
  { key: "mes_passado", label: "Mês passado" },
  { key: "personalizado", label: "Personalizado" },
];

export const TIPOS_PADRAO: TipoNota[] = ["nfce", "nfe", "nfse"];
export const STATUS_PADRAO: StatusNota[] = ["autorizada", "cancelada"];
export const FORMATO_PADRAO: FormatoRelatorio = "pdf";
export const PRESET_PADRAO: PresetPeriodo = "este_mes";

/** Teto de notas do PDF quando o /resumo não traz `limite_pdf`. */
export const LIMITE_PDF_PADRAO = 5000;
/** Teto de notas do .zip de XML (o /resumo não devolve; acima disso, 422 RELATORIO_GRANDE). */
export const LIMITE_ZIP = 3000;

/**
 * Aviso de período grande demais para o formato, ou null se cabe.
 * Acima do teto o backend devolve 422 RELATORIO_GRANDE; aqui o botão trava antes.
 */
export function avisoAcimaDoLimite(quantidade: number, formato: FormatoRelatorio, limitePdf: number = LIMITE_PDF_PADRAO): string | null {
  const limite = formato === "xml" ? LIMITE_ZIP : (Number(limitePdf) > 0 ? Number(limitePdf) : LIMITE_PDF_PADRAO);
  if (!(Number(quantidade) > limite)) return null;
  const n = limite.toLocaleString("pt-BR");
  return formato === "xml"
    ? "Período com muitas notas para o pacote de XML (até " + n + "). Escolha um período menor."
    : "Período com muitas notas para um PDF (até " + n + "). Escolha um período menor.";
}

/** Maior período aceito, em dias contados de ponta a ponta (de e até inclusos). */
export const MAX_DIAS = 366;

export type FiltrosRelatorio = {
  de: string;   // YYYY-MM-DD
  ate: string;  // YYYY-MM-DD
  tipos: TipoNota[];
  status: StatusNota[];
};

export const MSG_ZERO_NOTAS = "Nenhuma nota com esses filtros";
export const MSG_RELATORIO_GRANDE = "Período com muitas notas. Escolha um período menor.";
export const MSG_DE_DEPOIS_DE_ATE = "A data inicial precisa ser antes da data final.";
export const MSG_PERIODO_LONGO = "Escolha um período de até 366 dias.";
export const MSG_DATA_INCOMPLETA = "Preencha as duas datas (dd/mm/aaaa).";
export const MSG_SEM_XML = "Nenhuma das notas filtradas tem XML autorizado guardado.";

/** Rótulo de cada formato no seletor. XML = pacote .zip com o XML original de cada nota. */
export const FORMATOS: { key: FormatoRelatorio; label: string }[] = [
  { key: "pdf", label: "PDF" },
  { key: "xml", label: "XML das notas (.zip)" },
];

/** Aviso das notas sem XML guardado (vão no LEIA-ME do .zip). null quando não há. */
export function avisoSemXml(semXml: number): string | null {
  const n = Number(semXml) || 0;
  if (n <= 0) return null;
  if (n === 1) return "1 nota sem XML guardado (pendente ou rejeitada) vai listada no LEIA-ME do pacote.";
  return n + " notas sem XML guardado (pendentes ou rejeitadas) vão listadas no LEIA-ME do pacote.";
}

function iso(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/** {de, ate} do preset. "personalizado" devolve o mês corrente como ponto de partida. */
export function periodoDoPreset(preset: PresetPeriodo, hoje: Date = new Date()): { de: string; ate: string } {
  if (preset === "mes_passado") {
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
    return { de: iso(inicio), ate: iso(fim) };
  }
  return { de: iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate: iso(hoje) };
}

function diaUtc(isoData: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoData || ""));
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(t) ? null : t;
}

/** Dias de ponta a ponta (01 a 31 = 31). null se alguma data não é ISO. */
export function diasNoPeriodo(de: string, ate: string): number | null {
  const a = diaUtc(de);
  const b = diaUtc(ate);
  if (a === null || b === null) return null;
  return Math.round((b - a) / 86400000) + 1;
}

/** Mensagem do problema do período, ou null quando está tudo certo. */
export function validarPeriodo(de: string | null, ate: string | null): string | null {
  if (!de || !ate) return MSG_DATA_INCOMPLETA;
  const dias = diasNoPeriodo(de, ate);
  if (dias === null) return MSG_DATA_INCOMPLETA;
  if (dias < 1) return MSG_DE_DEPOIS_DE_ATE;
  if (dias > MAX_DIAS) return MSG_PERIODO_LONGO;
  return null;
}

/** Liga ou desliga `item`. Desligar o último ligado não acontece: a lista volta igual. */
export function alternar<T extends string>(lista: T[], item: T): T[] {
  if (lista.includes(item)) {
    if (lista.length <= 1) return lista;
    return lista.filter((x) => x !== item);
  }
  return [...lista, item];
}

function emOrdem<T extends string>(lista: T[], ordem: { key: T }[]): T[] {
  return ordem.map((o) => o.key).filter((k) => lista.includes(k));
}

/** Filtros em ordem fixa (tipos e status na ordem dos chips). */
export function normalizarFiltros(f: FiltrosRelatorio): FiltrosRelatorio {
  return { de: f.de, ate: f.ate, tipos: emOrdem(f.tipos, TIPOS), status: emOrdem(f.status, STATUS) };
}

/** "de=...&ate=...&tipos=nfce,nfe&status=autorizada,cancelada[&formato=pdf]" */
export function montarQuery(f: FiltrosRelatorio, formato?: FormatoRelatorio): string {
  const n = normalizarFiltros(f);
  const partes = [
    "de=" + encodeURIComponent(n.de),
    "ate=" + encodeURIComponent(n.ate),
    "tipos=" + n.tipos.join(","),
    "status=" + n.status.join(","),
  ];
  if (formato) partes.push("formato=" + formato);
  return partes.join("&");
}

/**
 * Nome do arquivo quando o Content-Disposition não vem (ou o navegador não
 * deixa ler). XML é um .zip com o XML de cada nota.
 */
export function nomePadraoDoArquivo(f: Pick<FiltrosRelatorio, "de" | "ate">, formato: FormatoRelatorio): string {
  const base = "relatorio-notas-" + f.de + "_a_" + f.ate;
  return formato === "xml" ? base + "-xml.zip" : base + ".pdf";
}

/** filename do Content-Disposition (aceita filename*=UTF-8''...). null se não tem. */
export function nomeDoContentDisposition(header: string | null | undefined): string | null {
  if (!header) return null;
  const estrela = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (estrela) {
    try { return decodeURIComponent(estrela[1].trim().replace(/^"|"$/g, "")); } catch { /* cai no simples */ }
  }
  const simples = /filename\s*=\s*"([^"]+)"/i.exec(header) || /filename\s*=\s*([^;]+)/i.exec(header);
  if (!simples) return null;
  const nome = simples[1].trim().replace(/[\\/]+/g, "");
  return nome || null;
}
