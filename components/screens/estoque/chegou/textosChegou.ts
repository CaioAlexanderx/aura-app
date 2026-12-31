// ============================================================
// AURA. — Estoque · "Chegou mercadoria": TEXTOS DA TELA (Fase 3)
//
// Arquivo separado para a revisão do Caio. As palavras das Fases 3 e 4
// foram aprovadas por ele em 17/11; o A8 colocou o botão "Chegou
// mercadoria" na barra do Estoque e ligou as portas de Fornecedores.
//
// Origem: estoque-portas-mockup-17-11.html (parte 4 e estados) e a seção
// (b) das notas do mockup. Quando um texto NÃO está no mockup, o
// comentário da linha diz "NOVO (fora do mockup)": são os que pedem
// atenção na revisão.
//
// Funções recebem os pedaços variáveis ([nome], [n], [dd/mm]).
// ============================================================

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

export const TEXTOS_CHEGOU = {
  // ── Cabeçalho e passos ─────────────────────────────────────
  titulo: "Chegou mercadoria",
  subtitulo: (loja: string) => "Entrada na loja " + loja,
  // NOVO (fora do mockup): loja sem nome no cadastro.
  subtituloSemLoja: "Entrada na sua loja",
  passos: { 1: "Fornecedor", 2: "De onde vêm os itens", 3: "Conferir", 4: "Pronto" } as Record<1 | 2 | 3 | 4, string>,
  /** Passo feito, com o que foi escolhido: "Fornecedor · Distribuidora Alfa". */
  passoFeitoFornecedor: (nome: string) => "Fornecedor · " + nome,
  passoFeitoNota: (numero: string) => "Nota " + numero,
  passoCelular: (n: number, rotulo: string) => "Passo " + n + " de 4 · " + rotulo,
  fechar: "Fechar",

  // ── Rodapé ─────────────────────────────────────────────────
  cancelar: "Cancelar",
  continuar: "Continuar",
  voltar: "Voltar",
  rodapeFornecedor: (nome: string) => "Fornecedor: " + nome,
  // NOVO (fora do mockup): rodapé do passo 1 antes de escolher.
  rodapeSemEscolha: "Escolha quem mandou a mercadoria",
  // NOVO (fora do mockup): rodapé quando a pessoa seguiu sem fornecedor.
  rodapeSemFornecedor: "Sem fornecedor",

  // ── Sair no meio ───────────────────────────────────────────
  // NOVO (fora do mockup): mesma ideia do "Descartar esta operação?" da Troca.
  sairTitulo: "Sair sem dar entrada?",
  sairTexto: "O que você conferiu aqui não fica guardado. O estoque não muda.",
  sairFicar: "Continuar aqui",
  sairSair: "Sair",

  // ── Passo 1 · Fornecedor ───────────────────────────────────
  pergunta1: "Quem mandou a mercadoria?",
  busca: "Buscar por nome, CNPJ ou vendedor",
  maisUsados: "Mais usados",
  linhaProdutos: (n: number) => n + " " + plural(n, "produto", "produtos"),
  linhaUltimaEntrega: (ddmm: string) => "última entrega " + ddmm,
  // NOVO (fora do mockup): a busca não achou ninguém.
  buscaVazia: "Nenhum fornecedor com esse nome ou CNPJ.",
  // NOVO (fora do mockup): a lista de fornecedores não carregou.
  listaComErro: "Não conseguimos carregar os fornecedores. Você pode cadastrar um novo ou seguir sem fornecedor.",
  novoTitulo: "Novo fornecedor",
  novoApoio: "Com o CNPJ, o resto se preenche sozinho",
  semTitulo: "Seguir sem fornecedor",
  semApoio: "A entrada soma o estoque do mesmo jeito. Dá para ligar o fornecedor depois.",
  notaCartaoTitulo: "Tem o arquivo da nota?",
  notaCartaoApoio: "Escolha o arquivo que o fornecedor mandou e a Aura acha o fornecedor pelo CNPJ da nota.",
  notaCartaoBotao: "Escolher o arquivo da nota",
  porqueTitulo: "Por que o fornecedor",
  porqueTexto: "Cada entrada guarda quem vendeu e por quanto. É assim que a Aura mostra quem vende mais barato e o custo de cada um.",

  // ── Passo 1 · Novo fornecedor (FornecedorFormSheet dentro do passo) ──
  voltarParaLista: "Voltar para a lista",
  novoSalvar: "Salvar e continuar",
  novoRodape: "O que a Receita preencheu você pode mudar",
  usarExistente: (nome: string) => "Usar " + nome,
  existenteRodape: "Assim o mesmo fornecedor não fica duas vezes na lista",

  // ── Leitura do arquivo ─────────────────────────────────────
  lendoTitulo: "Lendo a nota…",
  lendoTexto: "Estamos conferindo cada item com os produtos da sua loja. Notas grandes levam alguns segundos.",
  arquivoErradoTitulo: "Esse arquivo não parece ser a nota do fornecedor.",
  arquivoErradoTexto: "Procure no e-mail do fornecedor o anexo que termina em .xml. O PDF não serve, porque é só a imagem da nota.",
  escolherOutroArquivo: "Escolher outro arquivo",

  // ── Passo 2 · De onde vêm os itens ─────────────────────────
  pergunta2: "Como você quer trazer os itens?",
  origemNotaTitulo: "Nota de compra do fornecedor",
  origemNotaApoio: "O arquivo da nota que o fornecedor manda por e-mail ou WhatsApp, junto com o PDF. Traz itens, quantidades e custos.",
  origemNotaFormato: "Termina em .xml",
  origemNotaBotao: "Escolher o arquivo da nota",
  origemPlanilhaTitulo: "Planilha",
  origemPlanilhaApoio: "A lista que o fornecedor mandou, ou uma sua. Precisa de nome ou código, quantidade e custo.",
  origemPlanilhaFormato: "Excel ou CSV",
  origemPlanilhaBotao: "Escolher planilha",
  origemPlanilhaModelo: "Baixar modelo",
  origemDigitarTitulo: "Digitar os itens",
  origemDigitarApoio: "Para quando veio sem nota ou com poucos itens. Busca o produto, diz quantos e o custo.",
  origemDigitarFormato: "Um por linha",
  origemDigitarBotao: "Digitar",
  rodapePdf: "O PDF da nota não serve: ele é só a imagem. Procure o anexo que termina em .xml.",
  // NOVO (fora do mockup): a nota escolhida, já lida, no passo 2.
  notaLida: (numero: string, emitente: string, itens: number) =>
    "Nota " + numero + " da " + emitente + " · " + itens + " " + plural(itens, "item", "itens"),

  // Nota de outro CNPJ (pendência 2: perguntar sempre, nunca trocar sozinho).
  outroCnpjTitulo: (emitente: string, fornecedor: string) => "Esta nota é da " + emitente + ", não da " + fornecedor + ".",
  outroCnpjDetalhe: (cnpj: string, numero: string, itens: number) =>
    "CNPJ da nota " + cnpj + " · Nota " + numero + " · " + itens + " " + plural(itens, "item", "itens"),
  usarEmitente: (emitente: string) => "Usar " + emitente,
  cadastrarEmitente: (emitente: string) => "Cadastrar " + emitente,
  manterFornecedor: (fornecedor: string) => "Manter " + fornecedor,
  semFornecedorLigar: (emitente: string) => "A nota é da " + emitente + ". Ligar a ela?",

  // Nota repetida (B3: GET /products/stock-receipts).
  repetidaTitulo: (numero: string, fornecedor: string | null, ddmm: string) =>
    "A nota " + numero + (fornecedor ? " da " + fornecedor : "") + " já entrou em " + ddmm + ".",
  repetidaTexto: "Se for outra entrega com o mesmo número, pode seguir.",
  repetidaVer: "Ver aquela entrada",
  repetidaSeguir: "Seguir mesmo assim",
  // NOVO (fora do mockup): o que "Ver aquela entrada" mostra ali mesmo.
  repetidaDetalhe: (ddmm: string, hhmm: string, itens: number | null) =>
    "Entrou em " + ddmm + " às " + hhmm + (itens ? ", com " + itens + " " + plural(itens, "item", "itens") : "") + ".",

  // ── Passo 3 · Conferir ─────────────────────────────────────
  colItem: "Item da nota → produto da loja",
  colChegou: "Chegou",
  colCusto: "Custo",
  colEstoque: "Estoque e custo médio",
  achadoPor: {
    codigo_fornecedor: "achado pelo código do fornecedor",
    codigo_barras: "achado pelo código de barras",
    nome: "achado pelo nome",
  } as Record<"codigo_fornecedor" | "codigo_barras" | "nome", string>,
  codigoDoItem: (cod: string) => "cód. " + cod,
  previaEstoque: (antes: string, depois: string, un: string) => "Estoque " + antes + " → " + depois + " " + un,
  previaCusto: (antes: string, depois: string) => "Custo médio " + antes + " → " + depois,
  previaMargem: (antes: number | null, depois: number) => "Margem " + (antes !== null ? antes + "% → " : "") + depois + "%",

  semParTitulo: "Este item não está na sua loja",
  produtoNovo: "Produto novo",
  entraCom: (q: string, custo: string | null) => "Entra com " + q + " un" + (custo ? " e custo " + custo : ""),
  semParTexto: "Escolha: cadastrar como produto novo ou ligar a um que você já tem.",
  cadastrarNovo: "Cadastrar novo",
  ligarProduto: "Ligar a um produto",
  deixarDeFora: "Deixar de fora",
  vivoNovo: (q: string, custo: string | null) =>
    "Vai ser cadastrado como produto novo, com " + q + " un" + (custo ? " e custo " + custo : "") + ".",
  vivoLigar: "Busque o produto da sua loja para ligar este item.",
  vivoFora: "Fica de fora desta entrada. A nota continua guardada.",

  confere: (custo: string, costuma: string) => "Confere? " + custo + " está bem acima do que você costuma pagar (" + costuma + ").",
  corrigirCusto: "Corrigir o custo",
  estaCerto: "Está certo",

  erroQtdZero: "A nota traz este item com quantidade zero. Ele fica de fora; se chegou, diga quantos.",
  dizerQuantos: "Dizer quantos",

  // NOVO (fora do mockup): a grade na conferência não foi desenhada. O item
  // casou com um produto que tem cores e tamanhos, mas a nota não diz qual.
  gradeTexto: "Este produto tem cores e tamanhos. Diga de qual chegou antes de dar entrada.",
  // A4b: a grade reaproveita o "Quantas chegaram de cada?" da Entrada de hoje.
  gradeTitulo: "Quantas chegaram de cada?",
  gradeCarregando: "Carregando cores e tamanhos…",
  // NOVO (fora do mockup): a nota diz um total e a grade outro.
  gradeSomaDiferente: (grade: string, nota: string) => "A grade soma " + grade + "; a nota diz " + nota + ".",

  // ── Passo 3 · painéis da linha sem par (A4b) ───────────────
  novoNome: "Nome na sua loja",
  novoPreco: "Preço de venda *",
  novoCategoria: "Categoria",
  // NOVO (fora do mockup): exemplo dentro do campo de categoria.
  novoCategoriaExemplo: "Ex.: Esmaltes",
  // 30/12/2026: "Markup" (era "Margem"): é sobre o custo. A prévia acima ("Margem 84% → 83%") é sobre a venda e segue margem.
  novoMargem: (pct: number) => "Markup de " + pct + "% sobre o custo da nota",
  novoNcm: (ncm: string) => "NCM da nota: " + ncm,
  novoCelularApoio: "Fotos, cor e o resto você completa no produto depois.",
  // NOVO (fora do mockup): preço vazio de quem não vê custo.
  novoPrecoFalta: "Diga o preço de venda para cadastrar.",
  ligarEscolha: "Escolha o produto abaixo",
  // Texto de hoje da Entrada de mercadoria.
  ligarBusca: "Buscar produto…",
  ligarVazio: "Nenhum produto com esse nome.",
  ligarLinha: (estoque: string, un: string, medio: string | null) =>
    estoque + " " + un + (medio ? " · custo médio " + medio : ""),
  ligarCodigo: (cod: string) => "Ligando, a Aura guarda o código " + cod + " deste fornecedor e acha sozinha na próxima nota.",
  trocarProduto: "Trocar produto",
  margemTitulo: "Preço dos produtos novos",
  margemRotulo: "Markup sobre o custo",
  margemAplicar: "Aplicar",

  mostrarOutros: (n: number) => "Mostrar os outros " + n + " " + plural(n, "item", "itens") + ", já " + plural(n, "pronto", "prontos"),

  resumoNota: (numero: string, ddmm: string | null) => "Nota " + numero + (ddmm ? " · " + ddmm : ""),
  resumoItens: "Itens na nota",
  resumoProntos: "Prontos",
  resumoNovos: "Produtos novos",
  resumoFalta: "Falta decidir",
  resumoFora: "Ficam de fora",
  resumoTotal: "Total da compra",
  // 30/12/2026: custo real (IPI, ICMS-ST, frete… que a nota cobra junto).
  custoRealTitulo: (valor: string) => "Esta nota cobra " + valor + " além do valor dos produtos",
  custoRealTexto: (oQue: string) =>
    oQue.charAt(0).toUpperCase() + oQue.slice(1) + " já entram no custo de cada item, rateados como vieram na nota. O markup é calculado sobre esse custo real.",
  custoNaNota: (valor: string) => "Na nota " + valor,
  totalBate: (total: string) => "O total bate com o da nota (" + total + ").",
  // NOVO (fora do mockup): quando a soma das linhas não bate.
  totalNaoBate: (itens: string, nota: string) => "A soma dos itens (" + itens + ") não bate com o total da nota (" + nota + "). Confira as linhas.",
  usarMedio: "Usar o custo médio como custo do produto",
  usarMedioApoio: "É o custo que entra na margem e nos relatórios.",

  rodapeFaltam: (n: number) =>
    n === 1
      ? "Falta 1 item: cadastrar novo, ligar a um produto ou deixar de fora"
      : "Faltam " + n + " itens: cadastrar novo, ligar a um produto ou deixar de fora",
  rodapeFaltaLigar: (nome: string) => "Falta 1 item: escolha o produto para " + nome,
  // NOVO (fora do mockup): falta 1 item e é a grade.
  rodapeFaltaGrade: (nome: string) => "Falta 1 item: diga a cor e o tamanho de " + nome,
  rodapeFaltaCelular: (n: number) => "Falta decidir " + n + " " + plural(n, "item", "itens"),
  // NOVO (fora do mockup): todas as linhas ficaram de fora.
  rodapeNada: "Nenhum item para dar entrada",
  darEntrada: (n: number) => "Dar entrada em " + n + " " + plural(n, "item", "itens"),
  darEntradaCelular: "Dar entrada",

  // ── Passo 3 · origem "Digitar os itens" (A5) ───────────────
  passoFeitoDigitar: "Digitar",
  // Textos de hoje da Entrada de mercadoria.
  digitarPergunta: "Qual produto chegou?",
  digitarQuantidade: "Quantidade que chegou",
  digitarCusto: "Custo de cada unidade",
  notaNumero: "Nº da nota (opcional)",
  notaExemplo: "Ex.: 004512",
  cadastrarComoNovo: (busca: string) => "Cadastrar \"" + busca + "\" como produto novo",
  digitarNovoApoio: "Só nome e preço; o resto depois",
  digitarRodape: (n: number, total: string | null) => n + " " + plural(n, "item", "itens") + (total ? " · total " + total : ""),
  // NOVO (fora do mockup): linha sem quantidade (ou novo sem nome e preço).
  digitarFaltam: (n: number) =>
    n === 1 ? "Falta completar 1 item: quantos chegaram, ou o nome e o preço do novo"
      : "Faltam completar " + n + " itens: quantos chegaram, ou o nome e o preço do novo",
  // NOVO (fora do mockup): leitor de tela do "x" da linha.
  digitarTirar: "Tirar da lista",

  // ── Passo 2 e 3 · origem "Planilha" (A6) ───────────────────
  passoFeitoPlanilha: "Planilha",
  planilhaIlegivelTitulo: "Não conseguimos ler esta planilha.",
  planilhaIlegivelTexto: "Salve como Excel (.xlsx), Numbers ou CSV e tente de novo. Se preferir, use o nosso modelo.",
  escolherDeNovo: "Escolher de novo",
  // NOVO (fora do mockup): a planilha escolhida, já lida, no passo 2.
  planilhaLida: (nome: string, itens: number) => "Planilha " + nome + " · " + itens + " " + plural(itens, "item", "itens"),
  // NOVO (fora do mockup): a linha da planilha sem quantidade.
  erroQtdZeroPlanilha: "A planilha traz este item sem quantidade. Ele fica de fora; se chegou, diga quantos.",

  // ── Gravando e Pronto (A7) ─────────────────────────────────
  gravandoTitulo: "Dando entrada…",
  gravandoTexto: (x: number, n: number) =>
    x + " de " + n + " " + plural(n, "item", "itens") + ". Pode deixar esta tela aberta. Se ela fechar, o que já entrou fica gravado e nada entra em dobro.",
  prontoTitulo: "A mercadoria entrou no estoque",
  prontoTituloCelular: "Entrou no estoque",
  prontoNota: (numero: string, fornecedor: string | null, total: string | null) =>
    "Nota " + numero + (fornecedor ? " da " + fornecedor : "") + (total ? " · " + total : ""),
  // NOVO (fora do mockup): cabeçalho do Pronto quando não veio de nota.
  prontoSemNota: (fornecedor: string | null, total: string | null) =>
    [fornecedor, total].filter(Boolean).join(" · "),
  prontoComEntrada: (n: number) => n + " " + plural(n, "produto", "produtos") + " com entrada",
  prontoComEntradaDetalhe: (x: number, y: number) => x + " que você já tinha e " + y + " " + plural(y, "cadastrado", "cadastrados") + " agora",
  prontoComEntradaCelular: (n: number, x: number, y: number) =>
    n + " " + plural(n, "produto", "produtos") + " com entrada (" + x + " já " + plural(x, "existia", "existiam") + ", " + y + " " + plural(y, "novo", "novos") + ")",
  prontoCadastrados: (n: number) => n + " " + plural(n, "produto cadastrado", "produtos cadastrados"),
  prontoLigados: (n: number, fornecedor: string, comCusto: boolean) =>
    n + " " + plural(n, "produto ligado", "produtos ligados") + " à " + fornecedor + (comCusto ? ", com o custo desta nota" : ""),
  prontoLigadosCelular: (fornecedor: string) => "ligados à " + fornecedor,
  prontoForaUm: (nome: string, motivo: string) =>
    "1 item ficou de fora: " + nome + " (" + motivo + "). Se ele chegou, dê entrada pela linha dele no Estoque.",
  // NOVO (fora do mockup): mais de um item de fora.
  prontoForaVarios: (n: number) => n + " itens ficaram de fora. Se algum chegou, dê entrada pela linha dele no Estoque.",
  prontoForaCelular: (n: number) => n + " " + plural(n, "ficou", "ficaram") + " de fora",
  // NOVO (fora do mockup): os motivos entre parênteses.
  motivoFora: "você deixou de fora",
  motivoQtdZero: "veio com quantidade zero",
  prontoNovosApoio: (n: number) =>
    (n === 1 ? "O produto novo está" : "Os " + n + " produtos novos estão") + " com nome, preço, custo e estoque. Fotos e cor você completa quando quiser.",
  prontoSemDobro: "Nada entra em dobro se você abrir esta nota de novo",
  verNovos: "Ver os produtos novos",
  verNovosCelular: "Ver os novos",
  falhaTitulo: (x: number, n: number) => "Entraram " + x + " dos " + n + " itens.",
  falhaTexto: (x: number, y: number) =>
    "A conexão caiu antes do fim. Os " + x + " já estão no estoque; os outros " + y + " estão guardados aqui.",
  falhaRepetir: (y: number) => "Dar entrada nos " + y + " que faltam",
  falhaBaixar: (y: number) => "Baixar a lista dos " + y,
  falhaSemDobro: (x: number) => "Tentar de novo não soma em dobro os " + x + " que já entraram.",

  // NOVO (fora do mockup): erros ao gravar. Nada foi gravado em nenhum deles.
  erroLinhas: "Alguns itens voltaram com problema. Nada foi gravado: confira as linhas marcadas e dê entrada de novo.",
  erroLimite: (limite: number) =>
    "A loja chegou ao limite de " + limite + " produtos do plano. Nada foi gravado. Ligue os itens a produtos que você já tem ou deixe alguns de fora.",
  erroIndisponivel: "A entrada de vários itens ainda não está disponível. Tente de novo em alguns minutos.",
  erroSemResposta: "Não tivemos resposta da Aura. Tente de novo: nada entra em dobro.",
  erroVariante: "Não achamos a cor e o tamanho pelo código de barras. Diga de qual chegou.",
  erroGenerico: "Não conseguimos dar entrada. Nada foi gravado; tente de novo.",

  // ── Fase 3 · As portas no Estoque (A8) ─────────────────────
  // Seção (b) das notas do mockup, "Barra e Estoque" e "+ Produto e
  // Cadastrar vários". O botão da barra usa `titulo` ("Chegou mercadoria").
  // "+ Produto" no celular: ícone de mais e a palavra.
  produtoCelular: "Produto",
  // Leitor de tela dos ícones do celular (o olho já diz "Mostrar valores" /
  // "Ocultar valores" pelo OlhoValores).
  rotuloSelecionar: "Selecionar",
  rotuloSairDaSelecao: "Sair da seleção",
  rotuloConferir: "Conferir estoque",
  // Loja vazia.
  vazioTitulo: "Sua loja ainda não tem produtos",
  vazioApoio: "Comece do jeito que for mais fácil para você. Dá para trocar de ideia depois.",
  vazioApoioCelular: "Comece do jeito que for mais fácil para você.",
  vazioNotaTitulo: "Tenho a nota do fornecedor",
  vazioNotaApoio: "A Aura cadastra os produtos da nota e já dá entrada no estoque, com o custo.",
  vazioNotaApoioCelular: "Cadastra e já dá entrada.",
  vazioPlanilhaTitulo: "Tenho uma planilha",
  vazioPlanilhaApoio: "Excel ou CSV com os seus produtos. Você confere antes de gravar.",
  vazioPlanilhaApoioCelular: "Você confere antes de gravar.",
  vazioPlanilhaBotao: "Escolher planilha",
  vazioMaoTitulo: "Vou cadastrar à mão",
  vazioMaoApoio: "Um de cada vez, ou cole uma lista com vários.",
  vazioMaoProduto: "+ Produto",
  vazioMaoLista: "Colar uma lista",
  // Aviso dentro do "Cadastrar vários" (o "+ Produto").
  avisoNotaTitulo: "Chegou com a nota do fornecedor?",
  avisoNotaAntes: "Use ",
  avisoNotaDepois: ": ele cadastra o que faltar e já dá entrada no estoque, com o custo da nota.",
  avisoNotaBotao: "Ir para Chegou mercadoria",
  avisoNotaCelular: "Use Chegou mercadoria.",
  avisoNotaBotaoCelular: "Ir para lá",

  // ── Fase 4 · Fornecedores (F1 e F2) ────────────────────────
  // Só aparecem com FORNECEDORES_ABREM_O_CHEGOU ligada (portaDoChegou.ts),
  // que o A8 liga junto com a porta do wizard no Estoque.
  darEntrada4: "Dar entrada",
  importarLista: "Importar a lista deste fornecedor",
  fichaProdutoLigado: (q: string, ddmm: string | null) => q + " un" + (ddmm ? " · última entrada " + ddmm : ""),
  // NOVO (fora do mockup): dica no cartão da planilha quando a pessoa veio de
  // "Importar a lista deste fornecedor".
  planilhaDaListaDica: (fornecedor: string) =>
    "Sem a coluna de quantidade, a Aura só liga os produtos à " + fornecedor + ", com o custo de cada um. O estoque não muda.",

  // F2 · planilha sem quantidade (pendência 7).
  soLigarFaixa: (fornecedor: string) =>
    "A planilha não tem quantidade. Os produtos ficam ligados à " + fornecedor + " com o custo dela; o estoque não muda.",
  soLigarAchados: "achados na sua loja",
  soLigarCadastrar: "para cadastrar",
  soLigarFalta: "falta decidir",
  soLigarProblema: "linha com problema",
  ligarN: (n: number, fornecedor: string) => "Ligar " + n + " " + plural(n, "produto", "produtos") + " à " + fornecedor,
  // NOVO (fora do mockup): o botão no celular.
  ligarNCelular: (n: number) => "Ligar " + n + " " + plural(n, "produto", "produtos"),
  // NOVO (fora do mockup): colunas da conferência sem quantidade.
  colItemDaLista: "Item da lista → produto da loja",
  colCustoDoFornecedor: "Custo do fornecedor",
  // NOVO (fora do mockup): o quadro vivo do "Cadastrar novo" sem quantidade.
  vivoNovoSoLigar: (custo: string | null) =>
    "Vai ser cadastrado como produto novo, com estoque zero" + (custo ? " e custo " + custo : "") + ".",
  // NOVO (fora do mockup): o mesmo produto em duas linhas da lista.
  soLigarRepetida: (n: number) => "Este produto já está na linha " + n + " da lista. Vale a primeira; esta fica de fora.",
  // NOVO (fora do mockup): o "Fica de fora" sem entrada.
  vivoForaSoLigar: "Fica de fora. O produto não é ligado ao fornecedor.",
  // NOVO (fora do mockup): gravando e Pronto do modo só ligar.
  ligandoTitulo: "Ligando os produtos…",
  ligandoTexto: (n: number) => n + " " + plural(n, "produto", "produtos") + ". Pode deixar esta tela aberta.",
  ligadosTitulo: (fornecedor: string) => "Os produtos ficaram ligados à " + fornecedor,
  ligadosDetalhe: (x: number, y: number) =>
    x + " que você já tinha" + (y ? " e " + y + " " + plural(y, "cadastrado", "cadastrados") + " agora" : ""),
  ligadosComCusto: "Cada um com o custo desta lista. O estoque não mudou.",
  ligadosSemCusto: "O estoque não mudou.",
  ligadosNaoAchados: (n: number) =>
    n + " " + plural(n, "produto não foi ligado", "produtos não foram ligados") + ": não estão mais na sua loja.",
  ligadosRodape: "Ligar a mesma lista de novo só troca o custo; nada fica em dobro.",
  erroLigarCadastrar: "Não conseguimos cadastrar os produtos novos. Nada foi ligado; tente de novo.",
  erroLigar: "Não conseguimos ligar os produtos. Os novos já cadastrados ficam guardados; tente de novo.",
} as const;

export type TextosChegou = typeof TEXTOS_CHEGOU;
