// ============================================================
// AURA. — Cadastro de item · FICHA DA PEÇA (Joias e semijoias, fase 0)
//
// 18/12/2026 — contrato joias-fase0-contrato.md; mockup joias.html, tela 1.
// Funções puras, sem React: a ficha (o que vai para PUT /joia/produtos/:pid,
// Aura-backend migration 520), os chips de material e banho, o eixo da grade
// (aro, comprimento ou tamanho) e o selo "Em falta" / "Último" de cada linha.
//
// Material e dimensões NÃO estão na ficha: são products.material e
// products.medidas, gravados com o produto, como sempre. O preço é sempre o
// da lojista: nada aqui sugere preço.
// ============================================================
import type { PerfilDoCadastro } from "./perfis";

export type TipoDaPeca = "bijuteria" | "semijoia" | "joia";
/** null = "Tamanho" (a grade de sempre). */
export type EixoDaGrade = "aro" | "comprimento" | null;

export type FichaDaPeca = {
  tipo: TipoDaPeca | null;
  banho: string;
  pedra: string;
  acabamento: string;
  /** Como a lojista digitou ("3,2"); vira número no PUT. */
  peso: string;
  modelo: string;
  fecho: string;
  colecao: string;
  /** Meses, como digitado ("12"). */
  garantia: string;
  eixo: EixoDaGrade;
};

/** O que o GET devolve (Aura-backend services/joia.js). */
export type FichaDaPecaApi = {
  tipo: TipoDaPeca | null;
  banho: string | null;
  pedra: string | null;
  acabamento: string | null;
  peso_g: number | null;
  modelo: string | null;
  fecho: string | null;
  colecao: string | null;
  garantia_banho_meses: number | null;
  grade_eixo: "aro" | "comprimento" | null;
};

export const FICHA_DA_PECA_VAZIA: FichaDaPeca = Object.freeze({
  tipo: null, banho: "", pedra: "", acabamento: "", peso: "", modelo: "",
  fecho: "", colecao: "", garantia: "", eixo: null,
}) as FichaDaPeca;

export const TIPOS_DA_PECA: { id: TipoDaPeca; rotulo: string }[] = [
  { id: "bijuteria", rotulo: "Bijuteria" },
  { id: "semijoia", rotulo: "Semijoia" },
  { id: "joia", rotulo: "Joia" },
];

/** Chips do mockup. O que não estiver na lista vai em "Outro". */
export const MATERIAIS = ["Latão", "Prata 925", "Aço inox", "Ouro"] as const;
export const SEM_BANHO = "Sem banho";
export const BANHOS = ["Ouro 18k", "Ródio", "Prata", SEM_BANHO] as const;

export const LIMITES = { banho: 40, pedra: 80, acabamento: 80, modelo: 60, fecho: 60, colecao: 60 } as const;

// ── textos fora do mockup (vão para o PR) ───────────────────
export const TEXTO_PECA_CARREGANDO = "Carregando a ficha da peça…";
export const TEXTO_PECA_ERRO = "Não deu para abrir a ficha da peça agora. O resto do produto salva normalmente.";
export const TEXTO_PECA_NAO_SALVOU = "O produto foi salvo, mas a ficha da peça não. Salve de novo.";
export const TEXTO_SALVE_ANTES_DE_IMPRIMIR = "Salve antes de imprimir as etiquetas.";
export const TEXTO_NAO_SE_APLICA_A_ANEL = "Não se aplica a anel";
export const TEXTO_PECA_RECOLHIDA = "Tipo, material, banho, pedra, peso e dimensões.";
export const TEXTO_GARANTIA_EM_BRANCO = "Em branco, a peça fica sem prazo de garantia.";
export const ETIQUETA_DA_FRENTE = "joias e semijoias";

/** A frente joias liga a ficha da peça (company.segment). */
export function fichaDaPecaLigada(segment: string | null | undefined): boolean {
  return segment === "joias";
}

const texto = (v: string | null | undefined) => (v == null ? "" : String(v));

export function fichaDaPecaDoServidor(f: FichaDaPecaApi | null | undefined): FichaDaPeca {
  if (!f) return { ...FICHA_DA_PECA_VAZIA };
  return {
    tipo: f.tipo || null,
    banho: texto(f.banho),
    pedra: texto(f.pedra),
    acabamento: texto(f.acabamento),
    peso: f.peso_g == null ? "" : String(f.peso_g).replace(".", ","),
    modelo: texto(f.modelo),
    fecho: texto(f.fecho),
    colecao: texto(f.colecao),
    garantia: f.garantia_banho_meses == null ? "" : String(f.garantia_banho_meses),
    eixo: f.grade_eixo || null,
  };
}

/** "3,2" → 3.2; vazio → null; inválido → NaN (o servidor recusa com 400). */
export function pesoDigitado(v: string): number | null {
  const t = String(v || "").trim();
  if (!t) return null;
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(t)) return NaN;
  return Number(t.replace(",", "."));
}

export function fichaDaPecaVazia(f: FichaDaPeca): boolean {
  return !f.tipo && !f.eixo && [f.banho, f.pedra, f.acabamento, f.peso, f.modelo, f.fecho, f.colecao, f.garantia]
    .every((v) => !String(v || "").trim());
}

/** A garantia do banho só faz sentido na peça banhada. Prazo já gravado
 *  continua à vista (nunca esconder o que a lojista preencheu). */
export function temGarantiaDoBanho(f: FichaDaPeca): boolean {
  const banho = f.banho.trim();
  return (banho !== "" && banho !== SEM_BANHO) || f.garantia.trim() !== "";
}

/** O card recolhido: "Semijoia · Latão · Ouro 18k · 3,2 g". Vazio: "". */
export function resumoDaPeca(f: FichaDaPeca, material: string, medidas: string): string {
  const tipo = TIPOS_DA_PECA.find((t) => t.id === f.tipo);
  return [tipo ? tipo.rotulo : "", material, f.banho, f.pedra, f.acabamento, f.peso.trim() ? f.peso.trim() + " g" : "", medidas, f.modelo, f.fecho, f.colecao]
    .map((v) => String(v || "").trim()).filter(Boolean).join(" · ");
}

/**
 * Corpo do PUT. Tudo em branco vai como { limpar: true } (o servidor nunca
 * apaga com corpo vazio). O fecho com o eixo "aro" vai como está: desabilitar
 * na tela não apaga o que foi gravado.
 */
export function corpoDoPutDaPeca(f: FichaDaPeca): Record<string, unknown> {
  if (fichaDaPecaVazia(f)) return { limpar: true };
  const peso = pesoDigitado(f.peso);
  return {
    tipo: f.tipo,
    banho: f.banho.trim(),
    pedra: f.pedra.trim(),
    acabamento: f.acabamento.trim(),
    peso_g: peso === null ? null : (Number.isNaN(peso) ? f.peso.trim() : peso),
    modelo: f.modelo.trim(),
    fecho: f.fecho.trim(),
    colecao: f.colecao.trim(),
    garantia_banho_meses: f.garantia.trim() === "" ? null : f.garantia.trim(),
    grade_eixo: f.eixo,
  };
}

// ── grade ────────────────────────────────────────────────────

export const EIXOS_DA_GRADE: { id: EixoDaGrade; rotulo: string }[] = [
  { id: "aro", rotulo: "Numeração do aro" },
  { id: "comprimento", rotulo: "Comprimento" },
  { id: null, rotulo: "Tamanho" },
];

/** "Grade · numeração do aro" (mockup), "Grade · comprimento", "Grade · tamanho". */
export function cabecalhoDaGrade(eixo: EixoDaGrade): string {
  if (eixo === "aro") return "Grade · numeração do aro";
  if (eixo === "comprimento") return "Grade · comprimento";
  return "Grade · tamanho";
}

/** O rótulo da linha: no aro, "Aro 16" (o que se grava é "16"). */
export function rotuloDaLinha(eixo: EixoDaGrade, tamanho: string): string {
  const t = String(tamanho || "").trim();
  if (eixo === "aro" && /^\d+([.,]\d+)?$/.test(t)) return "Aro " + t;
  return t;
}

/** No comprimento, um número sozinho vira "45 cm" ao adicionar. */
export function normalizarTamanhoDoEixo(eixo: EixoDaGrade, tamanho: string): string {
  const t = String(tamanho || "").trim();
  if (eixo === "comprimento" && /^\d+([.,]\d+)?$/.test(t)) return t + " cm";
  return t;
}

/**
 * O eixo ao ligar a grade: em joias ela começa no aro. Quem já escolheu um
 * eixo, já tem tamanhos ou tem no cadastro um tamanho que não é número
 * ("P", "45 cm") continua como está.
 */
export function eixoAoLigarAGrade(eixo: EixoDaGrade, tamanhos: string[], tamanhoDoProduto?: string | null): EixoDaGrade {
  const t = String(tamanhoDoProduto || "").trim();
  if (eixo !== null || tamanhos.length > 0 || (t !== "" && !/^\d+([.,]\d+)?$/.test(t))) return eixo;
  return "aro";
}

/** Os textos da grade no eixo escolhido; "Tamanho" = os de sempre. */
export function perfilComEixo(perfil: PerfilDoCadastro, eixo: EixoDaGrade): PerfilDoCadastro {
  if (perfil.id !== "joias" || eixo === null) return perfil;
  const estoque = eixo === "aro"
    ? { rotuloDosTamanhos: "Aros", botaoDeTamanho: "+ Aro", exemploDeTamanho: "14, 15, 16…", abreviacaoDoTamanho: "aro" }
    : { rotuloDosTamanhos: "Comprimentos", botaoDeTamanho: "+ Comprimento", exemploDeTamanho: "40, 45, 50…", abreviacaoDoTamanho: "comp." };
  return { ...perfil, estoque: { ...perfil.estoque, ...estoque } };
}

/** Selo da linha pela quantidade digitada: 0 → "Em falta", 1 → "Último". Vazio: nada. */
export function seloDaLinha(qtd: string | number | null | undefined): "Em falta" | "Último" | null {
  const t = qtd == null ? "" : String(qtd).trim();
  if (t === "") return null;
  const n = Number(t.replace(",", "."));
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return "Em falta";
  if (n === 1) return "Último";
  return null;
}

/** Etiqueta ao lado do título: o tipo escolhido ou o nome da frente. */
export function etiquetaDaPeca(tipo: TipoDaPeca | null): string {
  const t = TIPOS_DA_PECA.find((x) => x.id === tipo);
  return t ? t.rotulo : ETIQUETA_DA_FRENTE;
}
