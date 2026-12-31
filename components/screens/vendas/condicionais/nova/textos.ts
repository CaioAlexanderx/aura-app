// ============================================================
// AURA. — Nova condicional · textos (C6, 26/11/2026)
//
// Palavras do mockup aprovado (condicional/mockup.html, fluxo "Nova
// condicional"), copiadas sem mudar. O que NÃO está no mockup vem marcado
// "FORA DO MOCKUP" para o Teo ver.
// ============================================================

const pecas = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;

export const TEXTOS_DA_NOVA = {
  titulo: "Nova condicional",
  subtitulo: "A cliente leva para experimentar e decide depois",
  tituloGuardada: "Condicional guardada",
  fechar: "Fechar",
  passos: ["Cliente", "Peças", "Prazo e conferência", "Pronto"] as const,
  passoDe: (n: number, nome: string) => `Passo ${n} de 4 · ${nome}`,
  pecas,

  // Consolidado: antes do passo 1.
  loja: {
    titulo: "De qual loja as peças vão sair?",
    sub: "A condicional é de uma loja só. A cliente vale nas duas.",
  },

  // Passo 1
  quemVaiLevar: "Quem vai levar as peças?",
  buscaPlaceholder: "Buscar cliente por nome ou telefone",
  escolhida: "Escolhida",
  novoCliente: "+ Novo cliente",
  notaObrigatorios: "Nome e telefone são obrigatórios na condicional: é por eles que a loja lembra a cliente do prazo.",
  rodapeCliente: (nome: string) => `Para ${nome}`,
  // FORA DO MOCKUP: o mockup só mostra o passo com a cliente escolhida.
  rodapeSemCliente: "Escolha a cliente para continuar",
  // FORA DO MOCKUP: cliente cadastrada sem telefone (o backend recusa com COND_TELEFONE).
  semTelefoneTitulo: "Esta cliente está sem telefone",
  semTelefoneTexto: "Informe o WhatsApp dela: é por ele que a loja lembra o prazo. Fica salvo no cadastro.",
  rodapeSemTelefone: "Falta o telefone da cliente",
  cancelar: "Cancelar",
  continuar: "Continuar",
  voltar: "Voltar",

  // Novo cliente
  voltarParaBusca: "Voltar para a busca",
  novoClienteTitulo: "Novo cliente",
  campoNome: "Nome",
  campoTelefone: "Telefone (WhatsApp)",
  campoCpf: "CPF (opcional)",
  cpfPlaceholder: "000.000.000-00",
  cpfDica: "Dá para completar depois, na ficha da cliente.",
  notaGrupo: "A cliente fica cadastrada para todas as lojas do grupo.",
  rodapeNovoCliente: "As peças e o prazo vêm a seguir.",
  salvarCliente: "Salvar cliente",
  // FORA DO MOCKUP: erros do cadastro.
  erroNome: "Informe o nome da cliente.",
  erroTelefone: "Informe o telefone com DDD, como (11) 98888-7777.",
  erroCpf: "O CPF não está certo. Confira ou apague o campo.",
  erroAoSalvar: "Não deu para salvar a cliente. Tente de novo.",

  // Passo 2
  buscaPeca: "Bipe a etiqueta ou busque por nome ou código",
  comeceTitulo: "Comece pelas peças.",
  comeceTexto: " Bipe a etiqueta de cada uma ou busque pelo nome. Cada peça entra com cor e tamanho, uma unidade por linha.",
  sugestoes: "Sugestões da busca",
  oQueElaVaiLevar: "O que ela vai levar",
  cor: "Cor",
  tamanho: "Tamanho",
  nLivres: (n: number) => (n === 1 ? "1 livre" : `${n} livres`),
  comCliente: "com cliente",
  // FORA DO MOCKUP: variante zerada que nenhuma cliente segura.
  semEstoque: "sem estoque",
  semEstoqueLivre: "sem estoque livre",
  // Peça personalizável: barrada no passo 2 (QA 28/11), com a frase que o servidor também usa.
  sobEncomenda: "Feita sob encomenda: não sai em condicional",
  // Loja que controla estoque: peça sem unidade livre é barrada no passo 2 (QA rodada 2, item 14).
  semLivreBarrada: "Sem unidade livre: não sai em condicional",
  // Vindo do Caixa (Opções › Condicional).
  veioDoCaixa: "Veio do Caixa:",
  veioDaReserva: "Veio da reserva:",
  veioDoCaixaMudar: "Para mudar, use \"Voltar\".",
  // Linhas por peso/medida ou avulsas não entram na condicional e seguem no carrinho.
  veioDoCaixaFora: (n: number) => n === 1 ? "1 item vendido por peso ou avulso não entra e fica no carrinho." : `${n} itens vendidos por peso ou avulsos não entram e ficam no carrinho.`,
  // X da Nova com cliente ou peça já escolhidas (QA rodada 2).
  descartarTitulo: "Descartar esta condicional?",
  descartarTexto: "A cliente e as peças que você escolheu vão ser perdidas. Nada foi guardado nem cobrado.",
  // Vindo do Caixa: nada se perde, o carrinho do Caixa segue como está.
  descartarTextoCaixa: "As peças e a cliente continuam no carrinho do Caixa. Nada foi guardado nem cobrado.",
  descartarTextoReserva: "A reserva continua no Caixa. Nada foi guardado nem cobrado.",
  descartarContinuar: "Continuar",
  descartar: "Descartar",
  nComClientes: (n: number) => (n === 1 ? "1 com cliente" : `${n} com clientes`),
  escolhaCorETamanho: (preco: string) => `${preco} · escolha a cor e o tamanho`,
  colocar: "Colocar na condicional",
  umaUn: "1 un.",
  tirar: (nome: string) => `Tirar ${nome}`,
  semUnidadeLivreChip: "Sem unidade livre",
  semUnidadeLivre: "Sem unidade livre. Entra mesmo assim porque sua loja vende sem estoque.",
  nenhumaPeca: "Nenhuma peça ainda",
  tirarPeca: "Tirar a peça",
  // FORA DO MOCKUP: a busca e o bipe.
  carregandoPecas: "Carregando as peças…",
  semResultadoPeca: "Nenhuma peça com esse nome ou código.",
  naoAchouCodigo: (codigo: string) => `Não achei a peça do código ${codigo}.`,
  noLimite: "Uma condicional leva até 60 peças.",
  tamanhoUnico: "tamanho único",
  ate: (a: string, b: string) => `${a} ao ${b}`,
  cores: (n: number) => `${n} cores`,

  // 409 COND_SEM_SALDO: a condicional que segura a peça.
  faltaTitulo: (nome: string) => `${nome} não tem unidade livre.`,
  faltaComCondicional: (num: string, cliente: string) =>
    ` A única do estoque consta com ${cliente} (${num}). Se a peça está na sua mão, ${cliente} já devolveu: registre a devolução dela primeiro.`,
  faltaSemCondicional: " Não há unidade livre no estoque.",

  // Passo 3 · Prazo e conferência (C7)
  ateQuandoDevolve: "Até quando ela devolve?",
  umDia: "1 dia", doisDias: "2 dias", tresDias: "3 dias", seteDias: "7 dias",
  outraData: "Outra data",
  dataDaDevolucao: "Data da devolução",
  vendedora: "Vendedora",
  vendedoraDica: "A comissão só conta se virar venda.",
  observacao: "Observação (opcional)",
  textoDaLoja: "Texto da loja no comprovante",
  editar: "Editar",
  salvarParaALoja: "Salvar para a loja",
  textoDaLojaDica: "Vale para as próximas condicionais desta loja. O texto é seu: a Aura não escreve regra de devolução.",
  semTermos: "Sua loja ainda não escreveu um texto para o comprovante. Sem ele, o comprovante sai sem esse quadro, só com as peças, o prazo e a assinatura.",
  escreverTexto: "Escrever o texto",
  guardar: "Guardar condicional",
  guardando: "Guardando…",
  tentarDeNovo: "Tentar de novo",
  erroDeRedeTitulo: "Não deu para guardar a condicional agora.",
  erroDeRedeTexto: " A internet pode ter caído. Nada foi reservado e tudo continua preenchido.",
  rodapePasso3: (pecas: number, total: string, volta: string) => `${pecas} ${pecas === 1 ? "peça" : "peças"} · ${total} · volta até ${volta}`,
  // FORA DO MOCKUP: o texto da loja não salvou; data fora do limite.
  erroTermos: "Não deu para salvar o texto da loja. Tente de novo.",
  dataFora: "Escolha hoje ou um dia até 30 dias à frente.",
  chaveUsada: "Esta condicional mudou desde a última tentativa. Toque em Guardar de novo.",

  // Pronto (C7)
  guardadaTitulo: (numero: string) => `Condicional ${numero} guardada`,
  guardadaTexto: (n: number) => (n === 1 ? "A peça está" : `As ${n} peças estão`),
  // Sem artigo antes do nome da cliente (decisão da Nina, 29/11): "estão com Marina até ter., 01/12".
  comAte: " com ",
  ate2: " até ",
  nadaCobradoLonga: ". Nada foi cobrado: elas continuam no estoque, marcadas como \"com cliente\".",
  nadaCobradoLongaUma: ". Nada foi cobrado: ela continua no estoque, marcada como \"com cliente\".",
  imprimirBobina: "Imprimir na bobina",
  imprimirA4: "Imprimir em A4",
  enviarWhatsapp: "Enviar pelo WhatsApp",
  nadaFoiCobrado: "Nada foi cobrado.",
  novaCondicional: "Nova condicional",
  verNaLista: "Ver na lista",
  // FORA DO MOCKUP: falhas ao imprimir e ao abrir o WhatsApp.
  impressaoBloqueada: "O navegador bloqueou a janela da impressão. Libere os pop-ups deste site (o ícone fica na barra de endereço) e toque em Tentar de novo.",
  impressaoFalhou: "Não deu para imprimir agora. Tente de novo.",
  corrigirTelefone: "Corrigir telefone",
  salvarEEnviar: "Salvar e enviar",
  semWhatsapp: "A cliente está sem um telefone válido para o WhatsApp.",

  // Trilho (Resumo)
  resumo: "Resumo",
  rCliente: "Cliente",
  rAEscolher: "a escolher",
  rPecas: "Peças",
  rNenhuma: "nenhuma ainda",
  rVoltaAte: "Volta até",
  rACombinar: "a combinar",
  rVendedora: "Vendedora",
  rTotal: "Total das peças",
  notaNadaCobrado: "Nada é cobrado agora. As peças saem da loja, mas continuam no estoque como \"com cliente\".",
} as const;
