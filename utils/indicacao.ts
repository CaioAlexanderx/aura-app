// ============================================================
// AURA. — Indicação (6.2, 30/12/2026): textos e regras puras da tela
//
// Textos do mockup F6-Indicacao num lugar só. A tela só mostra passo que o
// servidor mediu: passo que não veio não vira linha.
// ============================================================
import type { AndamentoDaIndicacao, IdDoPasso, IndicacaoFeita } from "@/services/indicacaoApi";

export const MOD_INDICACAO = "indicacao";
export const ROTA_INDICACAO = "/indicacao";

export const TEXTOS_INDICACAO = {
  barra: "Indicação",
  titulo: "Indique a Aura",
  oferta: "Cada indicação que virar assinatura vale até 2 meses grátis para você.",
  convite: "Seu convite",
  mensagem: "Oi! Uso a Aura aqui na loja e estou gostando. A equipe deles monta tudo com você, sem custo. Quer o contato?",
  mandar: "Mandar pelo meu WhatsApp",
  suas: "Suas indicações",
  rodape: "Quem você indica recebe a loja montada pela equipe da Aura.",
  // Fora do mockup:
  linkVaiJunto: "Seu link vai junto:",
  campo: "Mensagem do convite",
  semMensagem: "Escreva a mensagem ou use a sugestão.",
  usarSugestao: "Usar a sugestão",
  copiado: "Convite copiado",
  verifique: "Verifique seu e-mail para liberar as indicações.",
  preparando: "Preparando seu convite",
  semConvite: "Não foi possível preparar seu convite.",
  falarComEquipe: "Falar com a equipe",
  nenhuma: "Quando uma loja criar a conta pelo seu convite, ela aparece aqui.",
  nenhumaNoFim: "Nenhuma loja criou a conta pelo seu convite.",
  naoAbriu: "Não foi possível abrir suas indicações",
  confira: "Confira a internet e tente de novo.",
  denovo: "Tentar de novo",
  abrirTela: "Convidar uma loja",
  ver: "Ver suas indicações",
} as const;

export const limiteDoConvite = (n: number) => `Seu convite já trouxe ${n} cadastros, o limite de cada convite. Fale com a equipe da Aura para continuar indicando.`;
export const promocaoAcabou = (ate: string) => `A promoção terminou em ${diaPorExtenso(ate)}. As lojas que você já indicou continuam aqui.`;

/** "2027-01-31" → "31/01/2027", sem passar por fuso. */
export const diaPorExtenso = (iso: string) => iso.split("-").reverse().join("/");

/** O convite leva sempre o link: sem ele o cadastro não registra quem indicou. */
export const conviteCompleto = (mensagem: string, link: string) => mensagem.trim() + "\n\n" + link;

/** Sem número: o WhatsApp pergunta para quem mandar. */
export const linkDoWhatsapp = (texto: string) => "https://wa.me/?text=" + encodeURIComponent(texto);

export type LinhaDaIndicacao = { id: IdDoPasso; texto: string; feito: boolean; premio?: { texto: string; feito: boolean } };

const LINHAS: { id: IdDoPasso; texto: string; premio?: { id: IdDoPasso; texto: string } }[] = [
  { id: "abriu_convite", texto: "Abriu o convite" },
  { id: "criou_conta", texto: "Criou a conta" },
  { id: "primeira_mensalidade", texto: "1ª mensalidade paga", premio: { id: "primeiro_mes", texto: "1º mês grátis" } },
  { id: "terceira_mensalidade", texto: "3ª mensalidade paga", premio: { id: "segundo_mes", texto: "2º mês grátis" } },
];

/** As linhas do mockup, com o mês grátis como etiqueta da mensalidade. */
export function linhasDaIndicacao(i: IndicacaoFeita): LinhaDaIndicacao[] {
  const feito = (id: IdDoPasso) => i.passos.find((p) => p.id === id)?.feito;
  return LINHAS.filter((l) => feito(l.id) !== undefined).map((l) => ({
    id: l.id, texto: l.texto, feito: feito(l.id) === true,
    ...(l.premio ? { premio: { texto: l.premio.texto, feito: feito(l.premio.id) === true } } : {}),
  }));
}

/** Encerrada e sem nada indicado: não há o que abrir. */
export const temOQueMostrar = (a: AndamentoDaIndicacao | null | undefined): a is AndamentoDaIndicacao => !!a && (a.promocao.ativa || a.indicacoes.length > 0);
