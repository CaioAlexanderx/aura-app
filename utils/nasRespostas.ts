// ============================================================
// AURA. — Aparecer nas respostas do ChatGPT e do Gemini (30/12/2026)
// Mockup aprovado: F6-Catalogo-nas-respostas.
//
// O que o servidor devolve em GET e PUT /digital-channel/nas-respostas e os
// textos da tela. Nada aqui promete aparecer: quem escolhe as respostas são o
// ChatGPT e o Gemini.
// ============================================================

/** Módulo próprio da tela (hooks/useVisibleModules.ts); plano do Canal Digital. */
export const MOD_NAS_RESPOSTAS = "canal.nas_respostas";
export const ROTA_NAS_RESPOSTAS = "/canal/nas-respostas";
export const ROTA_MEU_SITE = "/canal?tab=site";

export type NasRespostas = {
  ligada: boolean;
  /** false: a loja nunca escolheu, e tudo segue como sempre foi. */
  escolheu: boolean;
  publicada: boolean;
  /** Loja no ar, sem receber pedido novo. */
  pausada: "atraso" | "teste" | null;
  /** Sem o https. */
  endereco: string | null;
  /** A loja online mostra o endereço da rua. */
  com_rua: boolean;
};

export const T = {
  titulo: "Canal Digital",
  loja: "Loja online",
  publicada: (endereco: string | null) => (endereco ? "publicada · " + endereco : "publicada"),
  naoPublicada: "ainda não publicada",
  bio: "Usar como link da bio",
  novo: "Novo",
  chave: "Aparecer nas respostas do ChatGPT e do Gemini",
  explica: (moda: boolean, comRua: boolean) =>
    `Quando alguém pergunta onde comprar ${moda ? "um vestido de festa" : "o que você vende"}${comRua ? " no seu bairro" : ""}, a sua loja pode aparecer com ${moda ? "as peças" : "os produtos"}${comRua ? " e o endereço" : ""}.`,
  porRua: "Colocar o endereço da loja",
  rodape: "Dá para desligar quando quiser. Preço e estoque vêm da sua loja online.",
  ligou: "Ligado. Pode levar alguns dias para as respostas mudarem.",
  desligou: "Desligado. Pode levar alguns dias para as respostas mudarem.",
  naoSalvou: "Não deu para salvar. Tente de novo.",
  pausada: "Com a loja pausada, ela não aparece nas respostas. A sua escolha fica guardada.",
  pagar: "Pagar a mensalidade",
  assinar: "Assinar agora",
  semLoja: "Sua loja online ainda não está publicada.",
  semLojaFrase: "Publique em Meu Site. Depois, a opção aparece aqui.",
  abrirMeuSite: "Abrir Meu Site",
  naoAbriu: "Não deu para abrir os dados da loja agora.",
  deNovo: "Tentar de novo",
  semAcesso: "Quem cuida da loja online é que muda esta opção.",
  aindaNao: "Esta opção ainda não está disponível na sua loja.",
} as const;
