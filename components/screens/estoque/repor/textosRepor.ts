// ============================================================
// AURA. — Repor estoque: todos os textos da tela (28/12/2026)
//
// Mockup aprovado em 28/12 ("Caminho do estoque mínimo"). O que não estava
// nele leva o comentário NOVO (fora do mockup).
// ============================================================
export function pl(n: number, um: string, varios: string): string {
  return n.toLocaleString("pt-BR") + " " + (n === 1 ? um : varios);
}

export const TR = {
  titulo: "Repor estoque",
  subtitulo: (loja: string, noMinimo: number, zerado: number) =>
    (loja ? loja + " · " : "") + noMinimo.toLocaleString("pt-BR") + " no mínimo, " + pl(zerado, "zerado", "zerados"),
  voltar: "Voltar",
  fechar: "Fechar", // NOVO (fora do mockup)
  todasAsLojas: "Todas as lojas", // NOVO (fora do mockup)

  // ── Abas ──
  abas: "O que mostrar",
  abaMinimo: (n: number) => "No mínimo · " + n.toLocaleString("pt-BR"),
  abaZerado: (n: number) => "Zerado · " + n.toLocaleString("pt-BR"),
  apoioMinimo: "Um pedido por fornecedor, já com as quantidades. Mude o que quiser antes de enviar.",
  apoioZerado: "Produtos sem nenhuma unidade. Os que têm mínimo já estão no pedido. Nos outros, defina um mínimo e a Aura passa a avisar antes de acabar.",

  // ── Cartão do fornecedor ──
  // Cada cor e tamanho é um item (Nina, 28/12): 12 produtos podem dar 35 itens.
  itens: (n: number) => pl(n, "item", "itens"),
  subComFone: (fone: string) => " · WhatsApp " + fone,
  subSemFone: " · sem WhatsApp no cadastro",
  subSemFornecedor: " · falta dizer de quem você compra",
  semFornecedor: "Sem fornecedor",
  jaPedido: "Já pedido",
  semCorETamanho: "Sem cor e tamanho",
  compraEm: (unidade: string, fator: string) => "Você compra em " + unidade + " de " + fator,
  quantidadeDe: (nome: string) => "Quantidade a pedir de " + nome,
  menosDe: (nome: string) => "Pedir menos de " + nome,
  maisDe: (nome: string) => "Pedir mais de " + nome,
  foneRotulo: "WhatsApp do fornecedor",
  foneExemplo: "(00) 00000-0000",
  verPeloWhatsApp: "Ver e enviar pelo WhatsApp",
  verOPedido: "Ver o pedido",
  copiar: "Copiar pedido",
  semQuantidade: "Coloque a quantidade de pelo menos um item.",
  // NOVO (fora do mockup)
  foneInvalido: "Confira o número: DDD e telefone.",
  foneNaoSalvou: "Não deu para guardar o WhatsApp agora. Tente de novo.",
  pedida: (qtd: string) => "Pedido: " + qtd,
  sugerida: (qtd: string) => "Sugestão: " + qtd,
  soLeitura: "Aqui você vê o que falta. O pedido é feito por quem cuida do estoque.",

  // ── Sem fornecedor ──
  deQuem: "De quem você compra este produto?",
  outroFornecedor: "Outro fornecedor",
  guardaNoCadastro: "A Aura guarda no cadastro do produto. Na próxima nota desse fornecedor, ela liga sozinha.",
  fornecedorGuardado: "Guardado no cadastro do produto.",
  // NOVO (fora do mockup): mais de um produto sem fornecedor no mesmo cartão.
  deQuemVarios: "De quem você compra estes produtos?",
  marqueEToque: "Marque os itens e toque no fornecedor.",
  marqueUm: "Marque pelo menos um item.",
  marcarTodos: "Marcar todos",
  desmarcarTodos: "Desmarcar todos",
  marcar: (nome: string) => "Marcar " + nome,
  verMaisFornecedores: "Ver todos os fornecedores",
  novoSalvar: "Salvar e continuar",
  novoUsar: (nome: string) => "Usar " + nome,
  novoRodape: "Depois de salvar, você volta para este pedido.",
  novoExistente: "Este fornecedor já está no seu cadastro.",
  fornecedorNaoSalvou: "Não deu para guardar o fornecedor agora. Tente de novo.",

  // ── Depois de abrir a conversa ──
  enviou: "Você enviou o pedido?",
  enviouRotulo: "Enviou o pedido?",
  simEnviei: "Sim, enviei",
  aindaNao: "Ainda não",
  enviadoHoje: "Pedido enviado hoje. A Aura não avisa de novo destes produtos até a mercadoria chegar.",
  desfazer: "Desfazer",
  // NOVO (fora do mockup)
  enviadoEm: (dia: string) => "Pedido enviado em " + dia + ". A Aura não avisa de novo destes produtos até a mercadoria chegar.",
  pedidoDeCompras: (numero: string) => "Pedido " + numero + " em Compras. A Aura não avisa de novo destes produtos até a mercadoria chegar.",
  parteJaPedida: "Parte destes produtos já estava em outro pedido enviado.",
  jaEstavaPedido: "Estes produtos já estavam em um pedido enviado.",
  naoGravou: "Não deu para guardar agora. O pedido continua aqui: tente de novo.",
  naoDesfez: "Não deu para desfazer agora. Tente de novo.",

  // ── Zerado ──
  acabouJaPedido: (minimo: string) => "Acabou · mínimo " + minimo + " · já está no pedido",
  zeradoDesde: (dia: string) => "Zerado desde " + dia + " · sem mínimo",
  zeradoSemData: "Zerado · sem mínimo", // NOVO (fora do mockup): sem data registrada
  verNoPedido: "Ver no pedido",
  definirMinimo: "Definir mínimo",
  minimo: "Mínimo",
  minimoDe: (nome: string) => "Mínimo de " + nome,
  minimoDefinido: "Mínimo definido · já aparece em \"No mínimo\"",
  tirarMinimo: "Tirar o mínimo",
  // NOVO (fora do mockup)
  minimoNaoSalvou: "Não deu para guardar o mínimo agora. Tente de novo.",
  buscarZerado: "Buscar produto",
  mostrarMais: "Mostrar mais",
  carregando: "Carregando…",
  nadaNaBusca: "Nenhum produto com esse nome.",
  semZerado: "Nenhum produto zerado.",

  // ── Rodapé ──
  paraRepor: (n: number) => pl(n, "item", "itens") + " para repor",
  fornecedores: (n: number) => pl(n, "fornecedor", "fornecedores"),
  gruposSemFornecedor: (n: number) => pl(n, "grupo sem fornecedor", "grupos sem fornecedor"),
  tudoPedido: "Tudo pedido. A Aura volta a avisar quando a mercadoria chegar e baixar de novo.",

  // ── Texto do pedido ──
  pedidoPronto: "Pedido pronto",
  para: (nome: string) => "Para " + nome,
  textoApoio: "O texto já vem pronto. Mude o que quiser antes de enviar.",
  textoRotulo: "Texto do pedido",
  email: "Enviar por e-mail",
  quemEnvia: "Quem envia é você. A Aura abre a conversa com o texto e você aperta enviar.",
  peComFone: (fone: string) => "WhatsApp " + fone,
  peSemFone: "Sem WhatsApp no cadastro deste fornecedor.",
  abrirWhatsApp: "Abrir no WhatsApp",
  notaConversa: "A conversa abriu com o texto. Falta você apertar enviar.",
  notaCopiado: "Pedido copiado. Cole onde quiser enviar.",
  notaEmail: "O e-mail abriu com o pedido. Falta você enviar.",
  assuntoDoEmail: (loja: string) => "Pedido" + (loja ? " · " + loja : ""), // NOVO (fora do mockup)
  naoCopiou: "O navegador não deixou copiar. O texto está selecionado: copie por aqui.", // NOVO (fora do mockup)
  textoGrande: "O pedido é grande e foi copiado. Cole na conversa que abriu.", // NOVO (fora do mockup)
  emailGrande: "O pedido é grande e foi copiado. Cole no e-mail que abriu.", // NOVO (fora do mockup)
  ola: (loja: string) => (loja ? "Olá! Aqui é da " + loja + "." : "Olá!"),
  queroPedir: "Quero fazer um pedido:",
  confirmar: "Pode me confirmar o valor e o prazo de entrega?",
  aguardo: "Fico no aguardo.",

  // ── Avisos ──
  oQueMeAvisa: "O que me avisa",
  avisosTitulo: "Avisos de estoque",
  avisosSub: "No sino da Aura e no celular",
  conviteTitulo: "Saiba na hora em que faltar",
  conviteTexto: "Ligue os avisos neste aparelho.",
  ligarAvisos: "Ligar avisos",
  tipoMinimo: "Produto chegou ao mínimo",
  tipoMinimoTexto: "Na hora em que chega ao mínimo. Mais um aviso às 8h do dia seguinte, se ainda estiver no mínimo e sem pedido enviado.",
  tipoZerado: "Produto acabou",
  tipoZeradoTexto: "Na hora em que zera um produto que tem mínimo.",
  quemRecebe: "Quem recebe",
  quemDono: "Dono da loja",
  quemEstoque: "Quem cuida do estoque",
  quemVendedores: "Vendedores",
  juntos: "Vários produtos na mesma venda chegam em um aviso só. Depois que você marca o pedido como enviado, a Aura só volta a avisar daquele produto quando a mercadoria chegar e baixar de novo.",
  iphone: "No iPhone, adicione a Aura à tela de início para receber no celular.",
  avisosLigados: "Avisos ligados neste aparelho.",
  avisosSemLigar: "Sem ligar, os avisos aparecem só no sino da Aura.",
  // NOVO (fora do mockup)
  ligando: "Ligando…",
  avisosBloqueados: "O navegador bloqueou as notificações. Libere nas configurações do site.",
  avisosNaoLigou: "Não deu para ligar os avisos agora.",
  avisosNaoSalvou: "Não deu para guardar agora. Tente de novo.",
  avisosNaoAbriu: "Não deu para abrir os avisos agora.",
  avisosDaLoja: "Avisos de qual loja?",

  // ── O convite ao definir o primeiro mínimo (mockup da importação e do cadastro) ──
  primeiroTitulo: "Quer saber na hora em que faltar?",
  primeiroTexto: "A Aura avisa no celular quando um tamanho chegar ao mínimo.",
  primeiroTextoProduto: "A Aura avisa no celular quando o produto chegar ao mínimo.", // NOVO (fora do mockup): produto sem cores e tamanhos
  agoraNao: "Agora não",
  // NOVO (fora do mockup): a dica debaixo do campo, no cadastro.
  dicaDoMinimo: "Estoque mínimo. A Aura avisa quando chegar lá.",
  dicaDoMinimoDoKit: "Para o aviso de falta, use o mínimo de cada item do kit.",

  // ── Vazio e erro ──
  vazio: "Nenhum produto no mínimo. Quando um chegar lá, o pedido aparece aqui.",
  // NOVO (fora do mockup)
  avisoJaPassou: "Os produtos deste aviso já não estão no mínimo nesta loja. Aqui está o que falta agora.",
  cortado: "São muitos produtos no mínimo. Aqui estão os 1.000 primeiros.",
  erro: "Não deu para abrir a lista agora. Seu estoque está certo: tente de novo em instantes.",
  tentarDeNovo: "Tentar de novo",

  // ── No Estoque (NOVO, fora do mockup) ──
  entrada: "Repor estoque",
  cartaoTitulo: (n: number) => pl(n, "item chegou ao mínimo", "itens chegaram ao mínimo"),
  cartaoTexto: "O pedido já está separado por fornecedor.",
  cartaoVazio: "Nenhum item no mínimo.",
  cartaoTudoPedido: "Tudo já foi pedido.",
  verZerados: "Ver zerados",
  custo: "Custo estimado de reposição",
  custoTexto: "Para comprar o que falta, com o custo do cadastro",
  zeradosSemMinimo: (n: number) => pl(n, "item zerado", "itens zerados") + ". Defina um mínimo para a Aura avisar antes de acabar.",
};
