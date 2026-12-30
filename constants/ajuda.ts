// Textos da Ajuda (mockup F1-Ajuda, 1.7, 30/12/2026).
export const TEXTOS_AJUDA = {
  barra: "Ajuda",
  oi: (nome: string) => (nome ? "Oi, " + nome : "Oi"),
  quem: "Caio, da Aura",
  prazo: "Respondo no mesmo dia útil.",
  faz: "A Aura faz por você, sem custo",
  cadastrar: "Cadastrar seus produtos a partir de fotos",
  etiquetas: "Acertar a impressão das suas etiquetas",
  clientes: "Trazer seus clientes do caderno ou de outro sistema",
  whatsapp: "Chamar no WhatsApp",
  escrever: "Prefiro escrever por aqui",
  conversas: "Suas conversas",
  respostaNova: (q: number) => (q === 1 ? "1 resposta nova" : q + " respostas novas"),
  novaBarra: "Escrever para a Aura",
  assunto: "Assunto",
  mensagem: "Mensagem",
  enviar: "Enviar",
  faltaAssunto: "Escreva o assunto.",
  faltaMensagem: "Escreva a mensagem.",
  naoFoi: "A mensagem não foi. Confira a internet e tente de novo.",
  aura: "Aura",
  aguarde: "A resposta aparece aqui.",
  responder: "Sua mensagem",
  encerrada: "Esta conversa foi encerrada.",
  naoAbriu: "Não deu para abrir agora.",
  confira: "Confira a internet e tente de novo.",
  denovo: "Tentar de novo",
  escolhaALoja: "Cada conversa fica guardada na loja em que foi aberta.",
} as const;

/** As chaves são as que a equipe já recebe; mudam só os nomes na tela. */
export const ASSUNTOS_DA_AJUDA = [
  { key: "suporte", label: "Dúvida ou ajuda" },
  { key: "bug", label: "Algo não funcionou" },
  { key: "dominio", label: "Endereço próprio na internet" },
  { key: "consultoria", label: "Marcar um horário" },
] as const;
export type AssuntoDaAjuda = (typeof ASSUNTOS_DA_AJUDA)[number]["key"];

export const DOMINIO_DA_AJUDA = "Endereço próprio: R$ 80 por ano ou R$ 152 por 2 anos. Dá para trazer um que você já tem ou registrar um novo.";

export const ESTADO_DA_CONVERSA: Record<string, string> = {
  aberto: "Aberta", em_andamento: "Em andamento", respondido: "Respondida", fechado: "Encerrada",
};

/** O primeiro nome de quem está na conta; sem nome, só o "Oi". */
export const primeiroNome = (nome: string | null | undefined): string => String(nome || "").trim().split(/\s+/)[0] || "";
