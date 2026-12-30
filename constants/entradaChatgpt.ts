// ============================================================
// AURA. — Entrada do ChatGPT (Fase 1, 30/12/2026)
//
// Mockups aprovados: F1-Entrada (1.5), F1-Pedido-copiado (1.6) e
// F1-Colar-lista (1.6b). O conector da Aura no ChatGPT só lê: a lista sai de
// lá copiada e entra aqui colada. Nada vira produto antes de a pessoa
// conferir e guardar (o lote é o mesmo das fotos).
//
// Telas cheias sem item no menu, como o /checkin, cada uma com a sua chave de
// módulo (MODULE_PLAN_MAP e PERM_TO_MODULES).
// ============================================================

export const MOD_ENTRADA_CHATGPT = "onboarding.entrada_chatgpt";
export const MOD_COLAR_LISTA = "estoque.colar_lista";
export const ROTA_ENTRADA_CHATGPT = "/chatgpt";
export const ROTA_COLAR_LISTA = "/chatgpt/lista";
/** A mesma tela para quem vem do Estoque, com a lista digitada por conta própria. */
export const ROTA_LISTA_DIGITADA = ROTA_COLAR_LISTA + "?origem=estoque";

export const CHATGPT_URL = "https://chatgpt.com/";
export const APP_URL = "https://app.getaura.com.br";

/** O pedido que a pessoa leva para o ChatGPT. O leitor (utils/lerLista) conta com estes campos. */
export const PEDIDO_AO_CHATGPT =
  "Vou te mandar fotos do meu caderno de produtos. Passe a limpo em uma lista com nome, tamanho, cor, quantidade e preço de cada peça, do jeito que está escrito. Onde não tiver preço, deixe em branco.";

/** O mesmo limite do servidor (LISTA_MAX). */
export const LISTA_MAX = 20000;

const n = (qtd: number, um: string, varios: string) => qtd + " " + (qtd === 1 ? um : varios);

export const TEXTOS_ENTRADA = {
  contaCriada: "conta criada",
  titulo: "Sua conta está pronta",
  teste: "São 15 dias de teste grátis, sem cartão. Depois disso, o Caixa continua com você.",
  comecar: "Para começar",
  foto: "Mande foto de dez peças ou do seu caderno. A gente cadastra os produtos e você confere.",
  mandarFoto: "Mandar foto",
  chatgpt: "O ChatGPT também passa o seu caderno a limpo.",
  copiar: "Copiar o pedido",
  colar: "Colar a lista",
  whatsapp: "Mandar o link para o meu WhatsApp",
  whatsappTexto: "Minha loja na Aura: " + APP_URL,
  rodape: "O link abre no computador da loja também.",
  painel: "Ir para o Painel",
} as const;

export const TEXTOS_PEDIDO = {
  copiado: "Pedido copiado",
  naoCopiou: "Copie o pedido",
  apoio: "Cole no ChatGPT e mande as fotos do caderno. Depois, copie a lista que ele devolver e cole aqui na Aura.",
  apoioNaoCopiou: (toque: boolean) => "Este aparelho não copiou sozinho. " + (toque ? "Segure o texto abaixo e copie. Cole" : "O texto abaixo já está selecionado: copie, cole") + " no ChatGPT e mande as fotos do caderno. Depois, copie a lista que ele devolver e cole aqui na Aura.",
  rotulo: "O pedido",
  abrir: "Abrir o ChatGPT",
  agoraNao: "Agora não",
} as const;

export const TEXTOS_LISTA = {
  barra: "Do ChatGPT",
  titulo: "Cole a lista aqui",
  apoio: "É a lista que o ChatGPT devolveu depois das fotos do caderno.",
  campo: "Lista",
  colar: "Colar",
  coleNoCampo: "Cole a lista no campo.",
  promessa: "A gente cadastra os produtos e você confere.",
  prazo: (p: string) => "pronto até " + p,
  enviar: "Enviar a lista",
  vazia: "Cole a lista antes de enviar.",
  grande: "A lista está muito grande. Mande em duas partes.",
  semPeca: "Não encontramos nenhuma peça nesse texto. Cole a lista que o ChatGPT devolveu.",
  semConexao: "A lista não foi. Confira a internet e tente de novo.",
  naoFoi: "A lista não foi. Tente de novo.",
  irEstoque: "Ir para o Estoque",
  naoAbriu: "Não deu para abrir agora.",
  confira: "Confira a internet e tente de novo.",
  denovo: "Tentar de novo",
} as const;

/** O que muda na tela para quem vem do Estoque (Nina, 30/12/2026). */
export const TEXTOS_LISTA_DIGITADA = {
  ...TEXTOS_LISTA,
  barra: "Lista de produtos",
  apoio: "Uma peça por linha, com o que você tiver: nome, tamanho, cor, quantidade e preço.",
  semPeca: "Não encontramos nenhuma peça nesse texto. Escreva uma peça por linha.",
} as const;

export const TEXTOS_PREVIA = {
  lidas: (q: number) => n(q, "peça lida", "peças lidas"),
  corrigir: (q: number) => n(q, "linha para corrigir", "linhas para corrigir"),
  abrir: "Ver as peças",
  fechar: "Esconder",
  assimMesmo: (q: number) => "Pode enviar assim mesmo: a lista vai inteira e a gente confere " + (q === 1 ? "essa linha." : "essas linhas."),
  corrigirLinha: "Corrigir",
  mudar: "Mudar",
  tirar: "Tirar da lista",
  tirada: "Linha tirada.",
  desfazer: "Desfazer",
  pronto: "Pronto",
  cancelar: "Cancelar",
  semPreco: "sem preço",
  nome: "Nome", tamanhos: "Tamanhos", cor: "Cor", quantidade: "Quantidade", preco: "Preço",
  faltaNome: "Escreva o nome da peça.",
  precoRuim: "Escreva só o preço, como 189,90. Sem preço, deixe em branco.",
} as const;
