// ============================================================
// AURA. — Painel de estreia: quando aparece e o que diz (30/12/2026)
//
// Mockups aprovados: Main (celular) e F1-Painel-de-estreia-computador. A loja
// sem nenhum produto e sem nenhuma venda vê este Painel. O primeiro produto ou
// a primeira venda traz o de sempre, e "Ver o Painel completo" troca na hora.
//
// Na dúvida (erro, sem internet, demora), o Painel de sempre. Enquanto não se
// sabe, nem um nem outro: uma espera neutra, para um não piscar antes do outro.
// Tudo aqui é por loja: em Todas as lojas a estreia não existe.
// ============================================================
import { DIAS_DA_SEMANA, NOMES_DOS_MESES, diaDaSemana, hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { DIAS_URGENTE, TEXTOS_TRIAL, lerTrial } from "@/utils/trialAviso";
import { estadoDaLoja, semAssinatura, temCaixaVivo } from "@/utils/muroDeAssinatura";

export type FaseDaEstreia = "painel" | "espera" | "estreia";

// ── Quem pode ver ───────────────────────────────────────────
export function podeEstrear(p: {
  /** A pessoa pode ver o Painel (utils/portaDoPainel). */
  podeVer: boolean;
  isDemo: boolean;
  consolidado: boolean;
  isStaff: boolean;
  trialActive: boolean;
  company: any;
  visiveis: Set<string>;
  /** No Estoque só para consultar: não cadastra, então nada aqui serviria. */
  soConsulta: boolean;
}): boolean {
  if (!p.podeVer || p.isDemo || p.consolidado || !p.company?.id) return false;
  if (!p.visiveis.has("estoque") || p.soConsulta) return false;
  // Studio, Food, Odonto e karatê têm a própria casa.
  if (!temCaixaVivo(p.company)) return false;
  // Acesso pausado vale para a loja inteira, não só para quem é dono.
  const estado = estadoDaLoja({ company: p.company, user: null, trialActive: p.trialActive, isDemo: false, isStaff: p.isStaff });
  return !semAssinatura({ ...estado, isOwner: true, emailVerified: true });
}

// ── A loja já vendeu? ───────────────────────────────────────
/**
 * Só com o que o Painel já carrega: as últimas vendas, os números do mês e a
 * primeira venda no teste. `null` = ainda não se sabe. Receita lançada à mão
 * também conta: aquela loja já usa a Aura e perderia os números de vista.
 */
export function jaVendeu(p: {
  trial: unknown;
  /** undefined = não chegou. */
  numeros: any;
  /** Total de vendas; undefined = não chegou; null = a pessoa não vê Vendas. */
  totalDeVendas: number | null | undefined;
}): boolean | null {
  if (lerTrial(p.trial)?.started_by_sale_at) return true;
  if (p.totalDeVendas) return true;
  const n = p.numeros;
  if (n && (n.salesCountMonth > 0 || n.salesCountToday > 0 || n.salesToday > 0 || n.revenue > 0 || (n.recentSales || []).length > 0)) return true;
  return n && p.totalDeVendas !== undefined ? false : null;
}

// ── A decisão ───────────────────────────────────────────────
export function decidirFase(p: {
  pode: boolean;
  /** A pessoa já escolheu "Ver o Painel completo" nesta loja. */
  viuCompleto: boolean;
  /** Este aparelho já viu a loja com produto ou venda: a estreia não volta. */
  passou: boolean;
  /** Não deu para saber nesta abertura: não muda de ideia no meio. */
  desistiu: boolean;
  online: boolean;
  vendeu: boolean | null;
  /** undefined = perguntando; null = a leitura falhou. */
  temProduto: boolean | null | undefined;
  falhou: boolean;
  /** Já se sabe se o envio de fotos está ligado (ou que não deu para saber). */
  fotoSabida: boolean;
  /** As perguntas de entrada ainda podem levar a pessoa para outra tela. */
  entradaCarregando: boolean;
}): FaseDaEstreia {
  if (!p.pode || p.viuCompleto || p.passou || p.vendeu === true || p.temProduto === true) return "painel";
  if (p.desistiu || p.falhou || p.temProduto === null || !p.online) return "painel";
  const nova = p.vendeu === false && p.temProduto === false;
  return nova && p.fotoSabida && !p.entradaCarregando ? "estreia" : "espera";
}

// ── A faixa do alto ─────────────────────────────────────────
export type FaixaDaEstreia = { tipo: "caixa"; apoio: string } | { tipo: "teste"; texto: string } | null;

/**
 * Uma faixa por vez. "O Caixa é seu, sem prazo." durante o teste; nos últimos
 * dias (os mesmos do aviso de sempre) e para quem não tem o Caixa, a contagem
 * com "Assinar agora". Os dias são os do servidor. Quem assina não vê faixa.
 */
export function faixaDaEstreia(p: { company: any; trialActive: boolean; isStaff: boolean; temCaixa: boolean }): FaixaDaEstreia {
  if (p.isStaff || !p.trialActive || p.company?.billing_status === "active") return null;
  const dias = lerTrial(p.company?.trial)?.dias_restantes ?? null;
  const acabando = dias !== null && dias <= DIAS_URGENTE;
  if (p.temCaixa && !acabando) return { tipo: "caixa", apoio: textoDoResto(dias) };
  return dias === null ? null : { tipo: "teste", texto: TEXTOS_TRIAL.contador(dias) };
}
const textoDoResto = (dias: number | null) =>
  dias === null ? "" : "O restante da Aura você testa grátis por " + (dias === 1 ? "1 dia." : dias + " dias.");

// ── O prazo das fotos ───────────────────────────────────────
/** "amanhã, 10h", no horário de Brasília. Sem prazo, ou já passou: null. */
export function prazoDasFotos(prazo: string | null | undefined, agora: Date): string | null {
  const quando = prazo ? new Date(prazo) : null;
  if (!quando || isNaN(quando.getTime()) || quando.getTime() <= agora.getTime()) return null;
  const dia = hojeEmSaoPaulo(quando);
  // O Brasil não tem horário de verão: São Paulo está sempre três horas atrás.
  const relogio = new Date(quando.getTime() - 3 * 3600_000);
  const minutos = relogio.getUTCMinutes();
  const hora = relogio.getUTCHours() + "h" + (minutos ? String(minutos).padStart(2, "0") : "");
  const nome = dia === hojeEmSaoPaulo(agora) ? "hoje"
    : dia === hojeEmSaoPaulo(new Date(agora.getTime() + 24 * 3600_000)) ? "amanhã"
    : dia.slice(8, 10) + "/" + dia.slice(5, 7);
  return nome + ", " + hora;
}

// ── Textos ──────────────────────────────────────────────────
export const TEXTOS_ESTREIA = {
  caixaSemPrazo: "O Caixa é seu, sem prazo.",
  assinar: "Assinar agora",
  ajuda: "Ajuda",
  frase: "Sua loja ainda não tem produtos.",
  comece: "Comece por aqui",
  foto: "Mande foto das peças ou do seu caderno. A gente cadastra os produtos e você confere.",
  mandarFoto: "Mandar foto",
  peca: "Fotografe a primeira peça, ponha nome e preço, e ela já aparece no Caixa.",
  fotografarPeca: "Fotografar a primeira peça",
  balcao: "Com cliente no balcão, venda sem cadastrar.",
  abrirCaixa: "Abrir o Caixa",
  email: "Falta confirmar seu e-mail.",
  reenviar: "Reenviar",
  completo: "Ver o Painel completo",
} as const;

const inicialGrande = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Qua, 6 de jan · Loja" no celular; "Qua, 6 de janeiro · Loja" no computador. */
export function metaDaEstreia(p: { loja: string; hoje: string; celular: boolean }): string {
  const mes = NOMES_DOS_MESES[Number(p.hoje.slice(5, 7)) - 1];
  return inicialGrande(DIAS_DA_SEMANA[diaDaSemana(p.hoje)].slice(0, 3)) + ", " + Number(p.hoje.slice(8, 10)) + " de "
    + (p.celular ? mes.slice(0, 3) : mes) + " · " + (p.loja || "Sua loja");
}

// ── Lembrado neste aparelho ─────────────────────────────────
// Sem armazenamento (janela privada), vale só enquanto a tela está aberta.
const PREFIXO = "aura.estreia.";
const ler = (chave: string): boolean => { try { return localStorage.getItem(PREFIXO + chave) === "1"; } catch { return false; } };
const guardar = (chave: string): void => { try { localStorage.setItem(PREFIXO + chave, "1"); } catch { /* vale só nesta tela */ } };

const daPessoa = (userId: string | null | undefined, companyId: string) => "completo." + (userId || "sem-id") + "." + companyId;
export const escolheuCompleto = (userId: string | null | undefined, companyId: string) => ler(daPessoa(userId, companyId));
export const lembrarCompleto = (userId: string | null | undefined, companyId: string) => guardar(daPessoa(userId, companyId));
export const lojaJaPassou = (companyId: string) => ler("passou." + companyId);
export const lembrarQuePassou = (companyId: string) => { if (!lojaJaPassou(companyId)) guardar("passou." + companyId); };
