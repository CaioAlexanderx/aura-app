// ============================================================
// AURA. — Cartão fidelidade: contas e textos (31/12/2026)
//
// A cada N compras, um prêmio que a loja escreve. A Aura não sugere prêmio. A
// contagem vem pronta do servidor; aqui só se escreve a frase.
// Textos sem supor o gênero de ninguém.
// ============================================================
import type { CartaoDoCliente, RegraDoCartao } from "@/services/fidelidadeApi";

export const MOD_FIDELIDADE = "clientes.fidelidade";
export const ROTA_DA_FIDELIDADE = "/clientes/cartao-fidelidade";
export const MIN_COMPRAS = 2;
export const MAX_COMPRAS = 100;
export const MAX_PREMIO = 120;
/** Só o ponto de partida do número na tela. */
export const COMPRAS_DE_PARTIDA = 6;

/** Só `true` liga (servidor antigo não manda o campo). */
export function fidelidadeLigada(settings: { fidelidade?: unknown } | null | undefined): boolean {
  return !!settings && settings.fidelidade === true;
}

export const comprasQueValem = (n: number): number => Math.min(MAX_COMPRAS, Math.max(MIN_COMPRAS, Math.round(n) || MIN_COMPRAS));

/** "Lívia · 4 de 6. Faltam 2 para o mimo." · "Lívia completou o cartão." */
export function fraseDoCartao(nome: string, c: Pick<CartaoDoCliente, "texto" | "faltam" | "completou">): string {
  if (c.completou) return `${nome} completou o cartão.`;
  return `${nome} · ${c.texto}. ${faltam(c.faltam)} para o mimo.`;
}
export const faltam = (n: number): string => (n === 1 ? "Falta 1" : `Faltam ${n}`);

/** O exemplo da tela: faltam duas compras (com 2 no cartão, falta uma). */
export function exemploDoCartao(de: number): CartaoDoCliente {
  const compras = Math.max(1, de - 2);
  return { compras, de, faltam: de - compras, completou: false, texto: `${compras} de ${de}` };
}

const DIA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
export function diaDaEntrega(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : DIA.format(d);
}
/** `desde` vem como data pura (AAAA-MM-DD): nada de fuso. */
export const diaDoCartao = (dia: string | null): string => String(dia || "").split("-").reverse().join("/");

export const premioLimpo = (texto: string): string => texto.replace(/\s+/g, " ").trim();
export const mudouARegra = (r: RegraDoCartao, compras: number, premio: string): boolean =>
  !r.ligada || r.compras !== compras || (r.premio || "") !== premioLimpo(premio);

export const TEXTOS_DA_FIDELIDADE = {
  onde: "Clientes",
  titulo: "Cartão fidelidade",
  apoio: "O Caixa conta as compras de cada cliente para você.",
  regra: "Sua regra",
  numero: "Número de compras",
  menos: "Uma compra a menos",
  mais: "Uma compra a mais",
  premio: "Prêmio",
  premioDica: "Escreva o que a pessoa ganha",
  quandoQuiser: "Dá para mudar quando quiser.",
  noCaixa: "Como aparece no Caixa",
  guardar: "Guardar",
  guardando: "Guardando…",
  aoGuardar: "Guardar liga o cartão. A contagem começa hoje.",
  faltaPremio: "Escreva o prêmio para ligar o cartão.",
  ligou: "Cartão fidelidade ligado",
  guardou: "Guardado",
  ligado: (dia: string) => (dia ? `Ligado desde ${dia}` : "Ligado"),
  desligar: "Desligar o cartão",
  desligarPergunta: "Desligar o cartão?",
  desligarTexto: "O Caixa para de contar. Se você ligar outro dia, a contagem recomeça do zero.",
  desligarSim: "Desligar",
  desligarNao: "Deixar ligado",
  desligou: "Cartão fidelidade desligado",
  naoLigado: "O cartão ainda não está ligado nesta loja.",
  soLeitura: "Só quem cuida da loja ou tem acesso a Configurações muda a regra.",
  aCada: (n: number) => `A cada ${n} compras`,
  completaram: "Quem completou",
  perto: "Quem está perto",
  completo: "Completou",
  abrirFicha: (nome: string) => `Abrir a ficha de ${nome}`,
  listaVazia: "Ninguém está perto do mimo ainda. As vendas com cliente contam sozinhas.",
  listaMostra: (n: number, total: number) => `Mostrando ${n} de ${total}.`,
  listaFalhou: "Não deu para abrir a lista.",
  falhou: "Não deu para abrir o cartão agora.",
  tentar: "Tentar de novo",
  erro: "Não deu certo agora. Tente de novo.",
  umaLoja: "O cartão é de cada loja. Escolha qual você quer ver.",
  entregar: "Entregar o mimo",
  entregando: "Entregando…",
  entregarPergunta: (nome: string) => `Entregar o mimo para ${nome}?`,
  entregarTexto: "Depois de entregar, o cartão recomeça do zero. O prêmio não entra como desconto na venda.",
  agoraNao: "Agora não",
  entregou: "Mimo entregue",
  jaEntregue: "Este mimo já tinha sido entregue agora há pouco",
  ultima: (premio: string, dia: string) => `Última entrega${dia ? ` em ${dia}` : ""}: ${premio.replace(/\.$/, "")}.`,
} as const;
