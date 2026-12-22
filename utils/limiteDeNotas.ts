// ============================================================
// AURA. — Limite de 150 notas do Essencial (F1-4, reforma tributária 2027)
//
// Mockup aprovado: reforma-2027/f1-4-limite-notas (v2, 21/12/2026).
// Regras puras, sem React, para o Jest.
//
// O SERVIDOR decide tudo (GET /companies/:id/notas/limite): se a loja tem
// limite, quantas notas contam no mês e o estado. O app nunca decide pelo
// plano do login (CLAUDE.md, armadilha 1: o plano do JWT fica velho).
// `limite: null` = não mostra nada (Negócio, Expansão, teste grátis, equipe,
// falha na contagem).
//
// Nada aqui trava venda ou nota: é só aviso. Os botões só levam a Planos.
// ============================================================

export type EstadoDoLimite = "dentro" | "perto" | "passou" | "passou_dois_meses";

export type LimiteDeNotas = {
  limite: number | null;
  usadas: number;
  estado: EstadoDoLimite | null;
  /** 'AAAA-MM', mês corrente no horário de Brasília (do servidor). */
  mes: string;
  mes_anterior: number | null;
};

export type LimiteDaLoja = LimiteDeNotas & { company_id: string; nome: string };

const ESTADOS: EstadoDoLimite[] = ["dentro", "perto", "passou", "passou_dois_meses"];

/** Resposta do servidor saneada; null quando não há o que mostrar. */
export function limiteValido(d: Partial<LimiteDeNotas> | null | undefined): LimiteDeNotas | null {
  if (!d || typeof d !== "object") return null;
  const limite = Number(d.limite);
  if (d.limite == null || !Number.isFinite(limite) || limite <= 0) return null;
  if (!d.estado || !ESTADOS.includes(d.estado)) return null;
  const usadas = Number(d.usadas);
  return {
    limite,
    usadas: Number.isFinite(usadas) && usadas > 0 ? Math.floor(usadas) : 0,
    estado: d.estado,
    mes: String(d.mes || ""),
    mes_anterior: d.mes_anterior == null ? null : Number(d.mes_anterior) || 0,
  };
}

/** Estado que pede a faixa (N3) ou o convite firme (N4). */
export function passouDoLimite(estado: EstadoDoLimite | null | undefined): boolean {
  return estado === "passou" || estado === "passou_dois_meses";
}

// ── Textos (tabela N1 a N8 da Célia) ─────────────────────────────

const notas = (n: number) => (n === 1 ? "1 nota" : n + " notas");

/** N1, depois do número: "notas neste mês · o Essencial inclui 150". */
export function restoDoContador(usadas: number, limite: number): string {
  return (usadas === 1 ? "nota" : "notas") + " neste mês · o Essencial inclui " + limite;
}

/** N1 inteiro: "38 notas neste mês · o Essencial inclui 150". */
export function textoDoContador(usadas: number, limite: number): string {
  return usadas + " " + restoDoContador(usadas, limite);
}

/** N2 (perto, a partir de 120). */
export function textoPerto(usadas: number, limite: number): string {
  return "Você já emitiu " + usadas + " das " + limite + " notas incluídas no Essencial. Se passar, as notas continuam saindo normalmente.";
}

/** N3, título. */
export function tituloPassou(usadas: number): string {
  return "Sua loja já emitiu " + notas(usadas) + " neste mês";
}

/** N3, corpo. */
export function textoPassou(limite: number): string {
  return "O Essencial inclui " + limite + " notas por mês. As suas continuam saindo normalmente: nada trava. Esse volume já é de plano Negócio, que não tem limite de notas.";
}

/** N4, título. */
export function tituloDoisMeses(limite: number): string {
  return "Há dois meses sua loja passa de " + limite + " notas";
}

/** N4, corpo. */
export const TEXTO_DOIS_MESES =
  "Com esse volume, o plano Negócio costuma fazer mais sentido para a loja. Trocar leva um minuto, em Planos. Nada muda sozinho: a troca e a cobrança só acontecem se você escolher.";

/**
 * N4, itens. Conferidos com o MODULE_PLAN_MAP (hooks/useVisibleModules) e a
 * lista do Negócio em Planos (21/12/2026):
 *   - "Notas fiscais sem limite": é o próprio assunto (Negócio: NF-e, NFC-e
 *     e NFS-e ilimitadas).
 *   - "Crediário (fiado) por cliente": crediario = 'negocio' no mapa.
 *   - "Equipe com perfis de acesso e comissão por venda" SAIU: no mapa a
 *     Equipe (folha) é 'essencial'; perfil de acesso e comissão não têm
 *     chave própria de plano.
 */
export const ITENS_DO_CONVITE = ["Notas fiscais sem limite", "Crediário (fiado) por cliente"];

/** N5, "Como contamos". */
export const TEXTO_COMO_CONTAMOS =
  "Contamos as notas fiscais autorizadas no mês, de venda e de serviço juntas. Nota cancelada depois continua contando; nota rejeitada não conta. A contagem recomeça no dia 1º de cada mês.";

/** N6, "Todas as lojas". */
export const TEXTO_TODAS_AS_LOJAS =
  "Cada CNPJ tem a sua conta; os números não se somam. Só aparecem as lojas do plano Essencial.";

/** N7, linha do Essencial em Planos. */
export const LINHA_DO_ESSENCIAL = "Notas fiscais: 150 por mês. Se passar, as notas continuam saindo";

/** N8, selo do Negócio em Planos (loja do Essencial que passou). */
export const SELO_DO_NEGOCIO = "Para o volume da sua loja";

/** Os botões só levam a Planos: a Aura não troca plano nem cobrança. */
export const ROTA_DOS_PLANOS = "/planos";

// ── "Agora não" ──────────────────────────────────────────────────
// Por empresa, neste aparelho (como utils/painelMei.adiarFaixa).
//   passou             some por 7 dias.
//   passou_dois_meses  some por 14 dias e volta no máximo uma vez por mês:
//                      o segundo "Agora não" no mesmo mês esconde até o
//                      mês seguinte (o mês é o do servidor, em Brasília).
// O contador da tela de Notas nunca some.
export const DIAS_DO_AGORA_NAO: Record<"passou" | "passou_dois_meses", number> = { passou: 7, passou_dois_meses: 14 };

const CHAVE = "aura_limite_notas_agora_nao:";
const DIA_MS = 86400000;

type Adiamento = { ate: number; mes: string; vezes: number };

export function chaveDoAgoraNao(companyId: string, estado: "passou" | "passou_dois_meses"): string {
  return CHAVE + estado + ":" + companyId;
}

function ler(companyId: string, estado: "passou" | "passou_dois_meses"): Adiamento | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const bruto = localStorage.getItem(chaveDoAgoraNao(companyId, estado));
    if (!bruto) return null;
    const a = JSON.parse(bruto);
    if (!a || !Number.isFinite(Number(a.ate))) return null;
    return { ate: Number(a.ate), mes: String(a.mes || ""), vezes: Number(a.vezes) || 1 };
  } catch {
    return null;
  }
}

export function avisoAdiado(
  companyId: string | null | undefined,
  estado: EstadoDoLimite | null | undefined,
  mes: string,
  agora: Date = new Date(),
): boolean {
  if (!companyId || (estado !== "passou" && estado !== "passou_dois_meses")) return false;
  const a = ler(companyId, estado);
  if (!a) return false;
  if (a.ate > agora.getTime()) return true;
  // Convite firme: já voltou uma vez neste mês e foi dispensado de novo.
  return estado === "passou_dois_meses" && !!mes && a.mes === mes && a.vezes >= 2;
}

export function adiarAviso(
  companyId: string,
  estado: "passou" | "passou_dois_meses",
  mes: string,
  agora: Date = new Date(),
): void {
  try {
    if (typeof localStorage === "undefined") return;
    const antes = ler(companyId, estado);
    const vezes = antes && antes.mes === mes ? antes.vezes + 1 : 1;
    const ate = agora.getTime() + DIAS_DO_AGORA_NAO[estado] * DIA_MS;
    localStorage.setItem(chaveDoAgoraNao(companyId, estado), JSON.stringify({ ate, mes, vezes }));
  } catch {
    // sem storage, vale só nesta tela
  }
}

/** Qual aviso aparece (N3 ou N4), ou null. O contador é à parte. */
export function avisoVisivel(
  d: LimiteDeNotas | null,
  companyId: string | null | undefined,
  agora: Date = new Date(),
): "passou" | "passou_dois_meses" | null {
  if (!d || !passouDoLimite(d.estado)) return null;
  const estado = d.estado as "passou" | "passou_dois_meses";
  return avisoAdiado(companyId, estado, d.mes, agora) ? null : estado;
}
