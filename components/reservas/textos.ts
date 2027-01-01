// "Quero essa" no Caixa: o que a loja lê. Sem gênero onde não se sabe, e nada
// aqui promete envio: quem chama a pessoa é a loja, pelo WhatsApp dela.
import type { Reserva } from "@/services/reservasApi";

const MIN = 60_000;
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** "Ana Paula Souza" → "Ana". O nome vem de um formulário público: curto e sem quebra. */
export function primeiroNome(nome: string): string {
  const p = String(nome || "").trim().split(/\s+/)[0] || "Cliente";
  return p.length > 18 ? p.slice(0, 17) + "…" : p;
}

/** "Vestido Azul M"; com mais de uma palavra na variação, "Vestido (Azul · M)". */
export function pecaDaReserva(r: Pick<Reserva, "produto" | "rotulo">, moda: boolean): string {
  const nome = String(r.produto?.nome || "").trim() || (moda ? "Peça" : "Produto");
  const rotulo = String(r.rotulo || "").trim();
  if (!rotulo) return nome;
  // Espaço que não quebra: o "M" não fica sozinho na linha de baixo.
  return /^\S{1,6}$/.test(rotulo) ? `${nome}\u00a0${rotulo}` : `${nome} (${rotulo})`;
}

export function etiquetaDaOrigem(origem: string | null | undefined): string {
  if (origem === "status") return "reserva pelo Status";
  if (origem === "arte") return "reserva pela arte";
  return "reserva";
}

export function haQuanto(iso: string, agora: number): string {
  const min = Math.floor((agora - Date.parse(iso)) / MIN);
  if (!(min >= 1)) return "agora";
  if (min < 60) return `há ${n(min, "minuto", "minutos")}`;
  const h = Math.floor(min / 60);
  return h < 24 ? `há ${n(h, "hora", "horas")}` : `há ${n(Math.floor(h / 24), "dia", "dias")}`;
}

const DIA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });
/** "hoje, às 14:30", "amanhã, às 9:00", "02/01, às 14:30" (horário de Brasília). */
export function ateQuando(iso: string, agora: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dia = DIA.format(d);
  const nome = dia === DIA.format(agora) ? "hoje" : dia === DIA.format(agora + 24 * 60 * MIN) ? "amanhã" : dia;
  return `${nome}, às ${HORA.format(d)}`;
}

/** Na linha do Caixa novo: "hoje, 14h30", "amanhã, 14h". */
export const ateQuandoCurto = (iso: string, agora: number): string => ateQuando(iso, agora).replace(/às 0?(\d+):(\d\d)$/, (_t, h, m) => h + "h" + (m === "00" ? "" : m));

/** As que valem agora, a que vence primeiro na frente, menos as que já estão no carrinho. */
export function reservasNaTela(itens: Reserva[] | null | undefined, noCarrinho: string[], agora: number): Reserva[] {
  return (itens || [])
    .filter((r) => Date.parse(r.vence_em) > agora && !noCarrinho.includes(r.id))
    .sort((a, b) => Date.parse(a.vence_em) - Date.parse(b.vence_em));
}

export const horasPorExtenso = (h: number) => n(h, "hora", "horas");

export const T = {
  cartao: "Reserva",
  vender: "Virar venda",
  abrindo: "Abrindo…",
  condicional: "Venda condicional",
  chamar: (nome: string) => `Chamar ${nome}`,
  mais: "Prazo e cancelar",
  outras: (q: number) => (q === 1 ? "Ver mais 1 reserva" : `Ver mais ${q} reservas`),
  titulo: (q: number) => (q === 1 ? "Reserva" : `${q} reservas`),
  /** Caixa novo, com itens na venda: a reserva numa linha. */
  emLinha: (peca: string, quando: string, moda: boolean) => `${peca}: ${moda ? "peça reservada" : "produto reservado"} até ${quando}.`,
  apoio: (moda: boolean) => (moda ? "Cada peça fica separada até o prazo. Depois, volta para a loja." : "Cada produto fica separado até o prazo. Depois, volta para a loja."),
  ate: (quando: string) => `Até ${quando}`,
  estaEm: (loja: string, moda: boolean) => (moda ? `A peça está em ${loja}.` : `O produto está em ${loja}.`),
  semEstoque: "Não tem mais no estoque.",
  estender: "Mais 24 horas",
  cancelar: "Cancelar reserva",
  cancelarPergunta: (nome: string, moda: boolean) => `Cancelar a reserva de ${nome}? ${moda ? "A peça" : "O produto"} volta para a loja.`,
  voltar: "Voltar",
  fechar: "Fechar",
  cancelada: "Reserva cancelada",
  estendida: (quando: string) => `Prazo novo: até ${quando}`,
  jaSaiu: "Esta reserva não vale mais.",
  naoDeu: "Não deu certo agora. Tente de novo.",
  semProduto: (moda: boolean, loja: string | null) =>
    `${moda ? "Esta peça não está" : "Este produto não está"} na lista desta loja.${loja ? ` Está em ${loja}.` : ""}`,
  semVariacao: "Este tamanho ou cor não está mais à venda. Escolha outro na grade.",
  semWhatsapp: "Este número de WhatsApp parece errado. Confira com a pessoa.",
  outraCliente: (nome: string) => `A venda continua em nome de ${nome}.`,
  condicionalSemMarcar: "A condicional foi guardada, mas a reserva continua no Caixa. Cancele a reserva.",
  naoLigouAVenda: "Venda feita. Uma das reservas não foi encerrada: confira no Caixa.",
};

/** Configurações › Caixa › No fechamento. */
export const TEXTOS_DO_PRAZO = {
  titulo: "Prazo das reservas",
  texto: (moda: boolean) => `Por quanto tempo a loja guarda ${moda ? "a peça" : "o produto"} de quem reserva pelo link.`,
  outro: "Outro",
  acessivel: "Prazo em horas, de 1 a 168",
  explica: "Vale para as próximas reservas. As que já existem não mudam.",
  erro: "Escolha de 1 a 168 horas (7 dias).",
  naoSalvou: "Não deu para salvar agora.",
};
export const PRAZOS_ATALHO = [24, 48, 72] as const;
export const prazoValido = (h: number) => Number.isInteger(h) && h >= 1 && h <= 168;
