// ============================================================
// AURA. — Nota com cores e tamanhos: TEXTOS DA TELA (28/12/2026)
//
// Arquivo separado para a revisão do Caio. Origem: o mockup aprovado em
// 28/12 (telas Main e Celular-*). Quando um texto NÃO está no mockup, o
// comentário da linha diz "NOVO (fora do mockup)".
// ============================================================
const pl = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);

/** "2T", "2T e 3T", "P, M e G". */
export function lista(xs: string[]): string {
  if (xs.length <= 1) return xs[0] || "";
  return xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1];
}

const produtos = (n: number) => pl(n, "produto", "produtos");

export const TM = {
  // ── Resumo ─────────────────────────────────────────────────
  resumoTitulo: (itens: number, agrupados: number, modelos: number) =>
    "A nota tem " + pl(itens, "item", "itens") + ". A Aura juntou " + agrupados + " deles em " + pl(modelos, "modelo", "modelos") + ".",
  resumoSemAgrupar: (itens: number) => "A nota tem " + pl(itens, "item", "itens") + ". Cada um entra como um produto.",
  // NOVO (fora do mockup): nota sem nenhuma cor nem tamanho.
  resumoSemModelos: (itens: number) => "A nota tem " + pl(itens, "item", "itens") + ".",
  resumoApoio: "Cada modelo já vem com as cores e os tamanhos. Confira, diga o preço dos novos e dê entrada.",
  // NOVO (fora do mockup): a mesma frase quando a nota não tem modelos.
  resumoApoioSemModelos: "Confira, diga o preço dos novos e dê entrada.",
  tileItens: "Itens na nota",
  tileModelos: "Modelos",
  tileSemCor: "Sem cor e tamanho",
  tileFalta: "Falta decidir",
  tileFora: "Ficam de fora",
  tileTotal: "Total da compra",
  totalBate: (total: string) => "O total bate com o da nota (R$ " + total + ").",
  totalMudou: (aqui: string, nota: string) => "Você mudou quantidade ou custo: aqui soma R$ " + aqui + ", na nota R$ " + nota + ".",
  // NOVO (fora do mockup): a soma dos itens não fecha com o total escrito na nota.
  totalNaoBate: (aqui: string, nota: string) => "Aqui soma R$ " + aqui + ", na nota R$ " + nota + ".",
  notaN: (numero: string) => "Nota " + (numero || "—"),
  aprende: (forn: string) => "A Aura guarda o jeito que a " + forn + " escreve cor e tamanho. A próxima nota dela já chega separada assim.",

  // ── Barra ──────────────────────────────────────────────────
  mostrar: "Mostrar",
  filtros: { tudo: "Tudo", falta: "Falta decidir", prontos: "Prontos" },
  margemTitulo: "Preço dos produtos novos",
  // 30/12/2026: "Markup" (era "Margem"): a conta é sobre o custo, e margem é sobre a venda.
  margemApoio: "Markup sobre o custo",
  margemCampo: "Markup sobre o custo, em por cento",
  aplicar: "Aplicar",
  /**
   * O aviso depois de "Aplicar": quantos preços mudaram, quantos já estavam
   * nesse markup, quantos digitados ficaram e quantos sem custo seguem sem preço.
   */
  margemAplicada: (o: { calculados: number; jaEstavam: number; digitados: number; semCusto: number; pct: string }) => {
    const ps: string[] = [];
    if (o.calculados) ps.push("Preço calculado em " + produtos(o.calculados) + ", com markup de " + o.pct + "%.");
    else if (o.jaEstavam) ps.push("Os preços já estavam com markup de " + o.pct + "%.");
    if (o.digitados) {
      ps.push(o.calculados || o.jaEstavam
        ? (o.digitados === 1 ? "O preço que você digitou em 1 produto ficou como estava." : "Os preços que você digitou em " + o.digitados + " produtos ficaram como estavam.")
        : (o.digitados === 1 ? "O produto novo tem preço digitado por você, e ele ficou como estava." : "Os " + o.digitados + " produtos novos têm preço digitado por você, e eles ficaram como estavam."));
    }
    if (o.semCusto) ps.push(o.semCusto === 1 ? "1 produto está sem custo na nota e continua sem preço." : o.semCusto + " produtos estão sem custo na nota e continuam sem preço.");
    if (o.calculados) ps.push("Você pode mudar cada um.");
    return ps.join(" ") || "Nenhum produto novo para calcular o preço.";
  },
  // A entrada de material de construção só preenche os que estão sem preço.
  markupNosSemPreco: (n: number, pct: string) =>
    n ? "Preço calculado em " + produtos(n) + ", com markup de " + pct + "%. Você pode mudar cada um." : "Todos os produtos novos já têm preço.",
  minimoTitulo: "Estoque mínimo",
  minimoApoio: "De cada cor e tamanho",
  minimoCampo: "Estoque mínimo de cada cor e tamanho",
  pecas: "peças",
  aplicarATodos: "Aplicar a todos",
  minimoAplicado: (v: string, n: number) => "Estoque mínimo de " + v + " em cada cor e tamanho de " + pl(n, "modelo", "modelos") + ". Você pode mudar cada um.",
  // NOVO (fora do mockup): nota só com produtos sem cor e tamanho.
  minimoAplicadoProdutos: (v: string, n: number) => "Estoque mínimo de " + v + " em " + produtos(n) + ". Você pode mudar cada um.",

  // ── Cartão ─────────────────────────────────────────────────
  nome: "Nome na sua loja",
  cores: (n: number) => pl(n, "cor", "cores"),
  tamanhos: (n: number) => pl(n, "tamanho", "tamanhos"),
  nPecas: (n: number, txt: string) => txt + " " + (n === 1 ? "peça" : "peças"),
  nProdutos: produtos,
  produtoNovo: "Produto novo",
  jaNaLoja: "Já está na sua loja",
  achado: {
    codigo_fornecedor: ["achado pelo código do fornecedor", "achados pelo código do fornecedor"],
    codigo_barras: ["achado pelo código de barras", "achados pelo código de barras"],
    nome: ["achado pelo nome", "achados pelo nome"],
  } as Record<"codigo_fornecedor" | "codigo_barras" | "nome", [string, string]>,
  tamanhosNovos: (ts: string[]) => (ts.length > 1 ? "tamanhos novos: " : "tamanho novo: ") + lista(ts),
  precoVenda: "Preço de venda R$",
  precoCurto: "Preço R$",
  precoDe: (nome: string) => "Preço de venda de " + nome,
  pronto: "Pronto",
  perguntas: (n: number) => pl(n, "pergunta", "perguntas"),
  faltaPreco: "Falta o preço",
  ficaDeFora: "Fica de fora",
  // NOVO (fora do mockup): o servidor recusou algo neste modelo.
  conferir: "Confira",
  abrir: (nome: string) => "Abrir " + nome,
  fechar: (nome: string) => "Fechar " + nome,
  mudar: "Mudar",
  mudarResposta: (pergunta: string) => "Mudar a resposta: " + pergunta,

  avisoFora: "Fica de fora desta entrada. A nota continua guardada.",
  trazerDeVolta: "Trazer de volta",
  avisoSolto: (n: number) =>
    "Sem agrupar: " + (n === 1 ? "o item entra como 1 produto" : "os " + n + " itens entram como " + n + " produtos") + ", um para cada cor e tamanho. O preço vale para todos.",
  agruparDeNovo: "Agrupar de novo",
  avisoSeparado: (vals: string[]) =>
    lista(vals) + (vals.length > 1 ? " saíram deste modelo e viraram" : " saiu deste modelo e virou") + " outro produto, logo abaixo.",
  juntarDeVolta: "Juntar de volta",
  avisoJuntado: (nome: string) => "Juntado com " + nome + ".",
  separarDeNovo: "Separar de novo",

  // ── Leitura da nota ────────────────────────────────────────
  comoLeu: "Como a Aura leu a nota",
  papel: { nome: "Nome", tamanho: "Tamanho", cor: "Cor", codigo: "Código, não aparece", ignorar: "Não aparece" } as Record<string, string>,
  papelOpcao: {
    nome: "Nome do modelo", tamanho: "Tamanho", cor: "Cor ou estampa", codigo: "Código (fica guardado, não aparece)",
  } as Record<string, string>,
  ajustar: "Ajustar a leitura",
  ajustarTitulo: "Clique num pedaço e diga o que ele é",
  ajustarTituloCelular: "O que é cada pedaço?",
  ajustarToque: "Toque num pedaço da linha da nota",
  pedacoE: (txt: string) => "\"" + txt + "\" é:",
  estePedacoE: "Este pedaço é",
  ajustarApoio: (forn: string) => "Vale para todos os itens desta nota e para as próximas notas da " + forn + ".",
  usarLeitura: "Usar esta leitura",
  cancelar: "Cancelar",
  leituraAjustada: (forn: string) => "Leitura ajustada. A Aura guarda para as próximas notas da " + forn + ".",

  // ── Grade ──────────────────────────────────────────────────
  soltos: (n: number, comCor: boolean) =>
    "Você já tem " + (n === 1 ? "este tamanho" : "estes " + n + (comCor ? " itens" : " tamanhos")) + ", um produto para cada. A entrada soma no estoque de cada um.",
  jaLoja: "Pode mudar tudo. O que você mudar aqui vale também para o produto que já está na sua loja.",
  oQueMostra: "O que a grade mostra",
  modoQuantidade: "Quantidade",
  modoQuantidadeLoja: "Quantidade que chegou",
  modoBarras: "Código de barras",
  modoCodigo: "Código interno",
  // NOVO (fora do mockup): só com o controle de lote e validade ligado.
  modoLote: "Lote e validade",
  tudoMuda: "Tudo pode ser mudado: nome, cor, tamanho, quantidade, custo e código.",
  // NOVO (fora do mockup): o que esta entrada não grava aparece só para ler.
  mudaNosSoltos: "O nome, a cor, o tamanho e o código de cada produto você muda no cadastro dele.",
  mudaSemAgrupar: "Sem agrupar, cada produto entra com o nome que está na nota. Para mudar cor e tamanho, agrupe de novo.",
  // Perguntas acrescentadas na execução, aprovadas pela Nina (MOCKUP-NINA.md); não estão desenhadas.
  verTodas: (n: number) => "Ver todas (" + n + ")",
  // NOVO (fora do mockup): a grade aberta para responder.
  toqueNaQueChegou: "Toque na que chegou.",
  temNaLoja: (n: string) => "tem " + n,
  digaQuantas: "Diga quantas chegaram de cada cor e tamanho.",
  soTrouxe: (n: number, txt: string) => "Este item da nota trouxe " + txt + " " + (n === 1 ? "peça" : "peças") + ".",
  // NOVO (fora do mockup): no resumo e no rodapé, a linha que não trava a entrada.
  esperando: (n: number) => (n === 1 ? "1 item espera a sua resposta e fica" : n + " itens esperam a sua resposta e ficam") + " de fora do estoque até lá. O resto pode entrar.",
  esperandoCurto: (n: number) => pl(n, "item fica", "itens ficam") + " de fora até você responder.",
  // NOVO (fora do mockup): um toque que não muda nada também responde.
  jaTemEste: (nome: string) => "Este modelo já tem " + nome.trim() + ".",
  naoAcrescentou: "Não dá para acrescentar neste modelo.",
  ligarNaoServe: "Este produto não tem as mesmas opções de cor e tamanho deste modelo.",
  juntarNaoServe: "Estes dois modelos não podem ser juntados.",
  // NOVO (fora do mockup): a busca achou, mas nenhum serve.
  ligarNenhumServe: "Os produtos com esse nome não têm as mesmas opções de cor e tamanho deste modelo.",
  // NOVO (fora do mockup): as grades de um produto da loja ainda chegando.
  buscandoGrade: "Buscando as cores e os tamanhos da sua loja…",
  // NOVO (fora do mockup): quem não vê custo.
  tudoMudaSemCusto: "Tudo pode ser mudado: nome, cor, tamanho, quantidade e código.",
  maisTamanho: "+ Tamanho",
  maisCor: "+ Cor",
  gradeDe: (nome: string) => "Cores e tamanhos de " + nome,
  colCor: "Cor",
  colPecas: "Peças",
  nomeDaCor: "Nome da cor",
  nomeDoTamanho: "Nome do tamanho",
  novo: "novo",
  semCodigo: "sem código",
  // NOVO (fora do mockup): modelo que só tem tamanho, ou só tem cor.
  corUnica: "Sem cor",
  tamanhoUnico: "Único",
  quantidadeDe: (quem: string) => "Quantidade de " + quem,
  barrasDe: (quem: string) => "Código de barras de " + quem,
  custoLinha: "Custo de cada peça R$",
  custoDoTamanho: (t: string) => "Custo do tamanho " + t,
  // NOVO (fora do mockup): modelo sem tamanho.
  custoDaPeca: "Custo de cada peça",
  custoUm: (v: string) => "Custo de cada peça: R$ " + v + ".",
  custoFaixa: (de: string, a: string) => "Custo de cada peça: de R$ " + de + " a R$ " + a + ", conforme o tamanho.",
  // NOVO (fora do mockup): as cores do mesmo tamanho têm custos diferentes.
  custoVaria: "varia",

  ncm: "NCM",
  ncmDo: (faixa: string) => "NCM " + faixa,
  ncmDaNota: "Veio da nota.",
  ncmPorTamanho: "A Aura guarda o de cada tamanho.",
  // NOVO (fora do mockup): NCM digitado pela metade.
  ncmCurto: "O NCM tem 8 números.",
  // Texto do painel de hoje; NOVO nesta tela (fora do mockup).
  categoria: "Categoria",
  categoriaExemplo: "Opcional",

  margemUma: (pct: number) => "Markup de " + pct + "% sobre o custo da nota",
  margemFaixa: (de: number, a: number) => "Markup de " + de + "% a " + a + "%, conforme o tamanho",
  outroPreco: "Outro preço para alguns tamanhos",
  umPreco: "Usar um preço só",
  quaisPreco: "Quais tamanhos têm outro preço?",
  tamanhosOutroPreco: "Tamanhos com outro preço",
  // NOVO (fora do mockup): um segundo preço (ou mínimo) para outros tamanhos.
  maisUmPreco: "+ Outro preço",
  maisUmMinimo: "+ Outro mínimo",
  grupoDeValor: (ts: string[], valor: string) => lista(ts) + ": " + valor,
  precoDestes: "Preço destes R$",
  // NOVO (fora do mockup): valor digitado sem tamanho escolhido não vale para ninguém.
  precoSemTamanho: "Escolha acima os tamanhos que têm este preço.",
  minimoSemTamanho: "Escolha acima os tamanhos que têm este mínimo.",
  precoDestesCampo: "Preço de venda destes tamanhos",

  avisarQuando: "Avisar quando um tamanho chegar a",
  // NOVO (fora do mockup): modelo sem tamanho e item único.
  avisarQuandoCor: "Avisar quando uma cor chegar a",
  avisarQuandoProduto: "Avisar quando chegar a",
  minimoDe: (nome: string) => "Estoque mínimo de cada tamanho de " + nome,
  outroMinimo: "Outro mínimo para alguns tamanhos",
  umMinimo: "Usar um mínimo só",
  quaisMinimo: "Quais tamanhos têm outro mínimo?",
  tamanhosOutroMinimo: "Tamanhos com outro mínimo",
  minimoDestes: "Mínimo destes",
  minimoOpcional: "Opcional. Vale para cada cor e tamanho, e não trava nada.",

  // ── Ações ──────────────────────────────────────────────────
  separarAcao: "Separar tamanho ou cor",
  juntarAcao: "Juntar com outro modelo",
  naoAgrupar: "Não agrupar",
  deixarDeFora: "Deixar de fora",
  // Textos de hoje; NOVOS nesta tela (fora do mockup).
  ligar: "Ligar a um produto",
  trocar: "Trocar produto",
  // NOVO (fora do mockup): desfaz o produto que a Aura achou.
  eProdutoNovo: "É produto novo",
  separarTitulo: "O que sai deste modelo?",
  tamanhosRotulo: "Tamanhos",
  coresRotulo: "Cores",
  separarApoio: "O que sair vira outro produto, com as quantidades da nota.",
  separar: "Separar",
  separou: (vals: string[]) => lista(vals) + (vals.length > 1 ? " viraram" : " virou") + " outro produto, logo abaixo.",
  juntarTitulo: "Juntar com qual modelo?",
  modelosDaNota: "Modelos desta nota",
  juntarApoio: "Os dois viram um só, com as cores e os tamanhos somados.",
  juntar: "Juntar",
  juntou: "Os dois modelos viraram um só.",
  // NOVO (fora do mockup): a nota só tem este modelo.
  juntarVazio: "Não há outro modelo para juntar nesta nota.",
  soltou: "Sem agrupar: cada item deste modelo vira um produto.",
  deixou: (nome: string) => nome + " fica de fora desta entrada.",

  // ── Sem cores e tamanhos ───────────────────────────────────
  unicosTitulo: "Sem cores e tamanhos",
  unicosApoio: "Estes itens entram como produto único, como hoje.",
  // NOVO (30/12/2026): item solto que a Aura não leu.
  darCorETamanho: "Dar cor e tamanho",
  corETamanhoTitulo: "Qual cor e tamanho é este item?",
  corETamanhoApoio: "Vira um modelo com esta cor e este tamanho. Depois dá para juntar a outro modelo da nota, e a próxima nota com outro tamanho entra no mesmo produto.",
  corRotulo: "Cor",
  tamanhoRotulo: "Tamanho",
  corExemplo: "Ex.: Cinza",
  tamanhoExemplo: "Ex.: 42",
  usarCorETamanho: "Usar",
  deuCorETamanho: (nome: string) => nome + " agora tem cor e tamanho. Para somar a outro modelo, use Juntar com outro modelo.",
  custoCada: "custo de cada R$",
  // NOVO (fora do mockup): o resto que se edita num item único.
  maisCampos: "Mudar outros dados",
  menosCampos: "Esconder outros dados",
  estoqueVai: (antes: string, depois: string) => "estoque\u00a0" + antes + "\u00a0→\u00a0" + depois,

  geral: "Prefere um produto para cada cor e tamanho, como era antes?",
  naoAgruparNada: "Não agrupar nada desta nota",
  geralSolto: "Sem agrupar: cada item da nota vira um produto.",
  outrosModelos: (n: number) => "Mostrar os outros " + n + " modelos, já prontos",

  // ── Rodapé ─────────────────────────────────────────────────
  desfazer: "Desfazer",
  faltam: (respostas: number, precos: number) => {
    const partes: string[] = [];
    if (respostas) partes.push(pl(respostas, "resposta", "respostas"));
    if (precos) partes.push(pl(precos, "preço", "preços"));
    return (respostas + precos === 1 ? "Falta " : "Faltam ") + partes.join(" e ");
  },
  tudoConferido: "Tudo conferido.",
  nadaParaEntrar: "Nenhum item para dar entrada",
  // NOVO (fora do mockup): validade digitada errada trava a entrada, como hoje.
  loteErrado: (nome: string) => "Confira a validade de " + nome,
  // NOVO (fora do mockup): o que cada mudança diz ao lado de "Desfazer".
  mudou: {
    nome: "Nome mudado.",
    categoria: "Categoria mudada.",
    cor: "Nome da cor mudado.",
    corJuntou: "As duas cores tinham o mesmo nome e viraram uma só.",
    tamanho: "Tamanho mudado.",
    tamanhoJuntou: "Os dois tamanhos tinham o mesmo nome e viraram um só.",
    quantidade: "Quantidade mudada.",
    custo: "Custo mudado.",
    ncm: "NCM mudado.",
    barras: "Código de barras mudado.",
    codigoInterno: "Código interno mudado.",
    lote: "Lote e validade mudados.",
    preco: "Preço mudado.",
    minimo: "Estoque mínimo mudado.",
    maisCor: (nome: string) => "Cor " + nome + " acrescentada.",
    maisTamanho: (t: string) => "Tamanho " + t + " acrescentado.",
    respondeu: "Resposta guardada.",
    perguntaVoltou: "A pergunta voltou.",
    juntouDeVolta: "O modelo voltou a ser um só.",
    separouDeNovo: "Os dois modelos voltaram a ser separados.",
    agrupou: "Agrupado de novo.",
    voltou: (nome: string) => nome + " volta para esta entrada.",
    ligou: (nome: string) => "Ligado a " + nome + ".",
    virouNovo: "Vai ser cadastrado como produto novo.",
    desfez: "Mudança desfeita.",
    nadaMudou: "Nada mudou.",
  },

  // ── Carregando e erros ─────────────────────────────────────
  // NOVO (fora do mockup).
  gradeNaoVeio: "Não conseguimos carregar as cores e os tamanhos que você já tem.",
  lendo: "Lendo a nota",
  filtroVazio: "Nada por aqui.",
  tentarDeNovo: "Tentar de novo",
  erroServidorAntigo:
    "A entrada com cores e tamanhos não respondeu agora. Nada foi gravado e o que você mudou continua aqui. Tente de novo em alguns minutos, ou toque em \"Não agrupar nada desta nota\".",
  // NOVO (fora do mockup): o mesmo, quando só há mudança em produto da loja.
  erroServidorAntigoNaLoja:
    "Mudar cor, tamanho, nome ou preço por aqui não funcionou agora. Nada foi gravado e o que você mudou continua aqui. Tente de novo em alguns minutos.",
  // NOVO (fora do mockup): preço de vários produtos soltos da loja.
  precoDeHoje: "o de hoje",
  erroModelos: "Alguns itens voltaram com problema. Nada foi gravado: confira os que estão em vermelho e dê entrada de novo.",
  oErroEm: (quem: string, texto: string) => (quem ? quem + ": " : "") + texto,

  // ── Pronto ─────────────────────────────────────────────────
  prontoTitulo: "A mercadoria entrou no estoque",
  prontoTituloCelular: "Entrou no estoque",
  prontoNota: (numero: string, forn: string, total: string | null) =>
    "Nota " + (numero || "—") + (forn ? " da " + forn : "") + (total ? " · R$ " + total : ""),
  prontoNovos: (n: number) => pl(n, "modelo novo cadastrado", "modelos novos cadastrados") + ", com as cores e os tamanhos de cada um",
  prontoUm: (nome: string, ts: string[]) =>
    nome + " recebeu entrada" + (ts.length ? (ts.length > 1 ? " e ganhou os tamanhos " : " e ganhou o tamanho ") + lista(ts) : ""),
  prontoVarios: (n: number) => n + " modelos que você já tinha receberam entrada",
  prontoSoltos: (n: number) => pl(n, "produto que você já tinha recebeu entrada", "produtos que você já tinha receberam entrada"),
  prontoMinimo: (n: number) => pl(n, "modelo com estoque mínimo", "modelos com estoque mínimo") + ": a Aura avisa quando um tamanho chegar lá",
  prontoSemGrade: (n: number) => pl(n, "produto cadastrado", "produtos cadastrados") + " sem cor e tamanho",
  prontoFora: (n: number) =>
    n === 1
      ? "1 item ficou de fora. Se chegou, dê entrada pela linha dele no Estoque."
      : n + " itens ficaram de fora. Se algum chegou, dê entrada pela linha dele no Estoque.",
  prontoAprende: (forn: string) => "Na próxima nota da " + forn + ", a Aura já separa as cores e os tamanhos do mesmo jeito.",
} as const;
