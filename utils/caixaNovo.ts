// ============================================================
// AURA. — Caixa novo (31/12/2026, desenho aprovado)
//
// A venda é a mesma (hooks/usePdvState); muda só a organização da tela, no
// computador, no tablet e no celular. Aqui moram a trava, a escolha guardada no aparelho e as
// medidas que dependem do tamanho da janela.
// ============================================================
import { empresaSandbox } from "@/utils/whatsappOficialLiberado";

/**
 * A trava: false = só a empresa de teste (is_sandbox) vê a tela nova. Para
 * abrir a todas as lojas, trocar para true e publicar o app.
 */
export const CAIXA_NOVO_LIBERADO = false;

/** `liberado` existe para os testes ligarem a trava. No consolidado a empresa de teste não conta. */
export function caixaNovoLiberado(company: unknown, consolidado: boolean = false, liberado: boolean = CAIXA_NOVO_LIBERADO): boolean {
  return liberado === true || empresaSandbox(company, consolidado);
}

const CHAVE = "aura:caixa-tela-de-antes";

/** "Usar a tela de antes" vale neste computador. Sem onde guardar, vale até fechar. */
export function lerTelaDeAntes(): boolean {
  try { return window.localStorage.getItem(CHAVE) === "1"; } catch { return false; }
}
export function guardarTelaDeAntes(antes: boolean): void {
  try {
    if (antes) window.localStorage.setItem(CHAVE, "1");
    else window.localStorage.removeItem(CHAVE);
  } catch { /* vale só até fechar */ }
}

/** Até aqui a venda fica com 372 px e as folgas encolhem. */
export const LARGURA_ESTREITA = 1140;
/** Até aqui é o celular: uma coluna, e a venda numa folha que sobe. */
export const LARGURA_DO_CELULAR = 720;
/** Abaixo disto (notebook com a barra do navegador) as folgas da venda encolhem para sobrar lugar aos itens. */
export const ALTURA_BAIXA = 720;

export function medidasDoCaixaNovo(largura: number, altura: number): { estreito: boolean; baixo: boolean; venda: number } {
  const estreito = largura <= LARGURA_ESTREITA;
  return { estreito, baixo: altura < ALTURA_BAIXA, venda: estreito ? 372 : 408 };
}

export const ehCelularNoCaixa = (largura: number): boolean => largura <= LARGURA_DO_CELULAR;

/** O app troca para a casca do celular até 768 px. O Caixa novo é de tablet a partir de 721: ali ele fica com o menu recolhido. */
export const LARGURA_DA_CASCA_DO_CELULAR = 768;

/** A lista nunca passa disto, por mais larga que a tela seja. */
export const MAXIMO_DE_COLUNAS = 6;
/** Quantas colunas cabem, com o cartão no tamanho mínimo de cada loja. */
export function colunasDaLista(largura: number, comFoto: boolean, folga: number): number {
  const minimo = comFoto ? 130 : 158;
  return Math.max(1, Math.min(MAXIMO_DE_COLUNAS, Math.floor((largura + folga) / (minimo + folga))));
}
/** Sempre linhas completas. Com foto, no mínimo 12 produtos e 3 linhas; sem nenhuma foto, 6 linhas. */
export function produtosPorPagina(colunas: number, comFoto: boolean): number {
  return colunas * (comFoto ? Math.max(3, Math.ceil(12 / colunas)) : 6);
}

const HORA = 3_600_000;
/** Caixa aberto há mais de 24 horas: em dias ("há 10 dias"). null = até ali vale o texto de sempre. */
export function haDias(desde: string | null | undefined, agora: number = Date.now()): string | null {
  const horas = desde ? (agora - Date.parse(desde)) / HORA : NaN;
  if (!(horas >= 24)) return null;
  const dias = Math.floor(horas / 24);
  return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export const TEXTOS_DO_CAIXA_NOVO = {
  // Busca
  vazio: "Bipe, digite o código ou o nome",
  vazioNoCelular: "Produto ou código",
  comSelo: "Agora o código ou o nome",
  mudandoItem: (n: string) => `Agora ${n}. Digite a nova quantidade`,
  // Topo
  troca: "Troca",
  trocaOuDevolucao: "Troca ou devolução",
  umaMao: "Caixa de uma mão",
  mais: "Mais",
  comandas: "Comandas",
  vendaSemCadastro: "Venda sem cadastro",
  digitarCodigo: "Digitar código",
  notaAutomatica: "NFC-e auto",
  telaDeAntes: "Usar a tela de antes",
  telaNova: "Usar a tela nova",
  abrirCaixa: "Abrir caixa",
  fecharCaixa: "Fechar caixa",
  // Venda
  venda: "Venda",
  itens: (n: number) => n.toLocaleString("pt-BR") + (n === 1 ? " item" : " itens"),
  limpar: "Limpar",
  limparMesmo: "Limpar mesmo?",
  cliente: "Cliente",
  vendedora: "Vendedora",
  quemVendeu: "Quem vendeu?",
  vazia: "Venda vazia",
  comece: "Bipe um produto ou clique na lista.",
  comeceNoCelular: "Toque num produto para começar.",
  verAVenda: "ver a venda",
  receber: "Receber",
  voltarAosProdutos: "Voltar aos produtos",
  desconto: "Desconto",
  cupom: "Cupom",
  cpf: "CPF na nota",
  frete: "Frete",
  tirarDesconto: "Tirar o desconto",
  tirarFrete: "Tirar o frete",
  descontoEmReais: "Desconto em R$",
  descontoEmPorcento: "Desconto em %",
  codigoDoCupom: "Código do cupom",
  valorDoFrete: "Valor do frete em R$",
  aplicar: "Aplicar",
  subtotal: "Subtotal",
  total: "Total",
  dividir: "Dividir",
  cancelarDivisao: "Cancelar divisão",
  adicionarPagamento: "Adicionar pagamento",
  adicionarAComanda: "Adicionar à comanda",
  orcamento: "Orçamento",
  salvarOrcamento: "Salvar orçamento",
  finalizar: "Finalizar venda",
  // Receber
  voltar: "Voltar",
  registrar: "Registrar venda",
  // Venda registrada
  vendaNumero: (n: string) => "Venda " + n,
  registrada: "Venda registrada",
  podeBipar: "Pode bipar o próximo produto. A venda nova começa sozinha.",
  // Estado, no fim da barra
  lendo: "Lendo",
  caixaAberto: "Caixa aberto",
  caixaFechado: "Caixa fechado",
  semInternetCurto: "Sem internet",
  semInternet: (vendas: number) => "Sem internet, " + (vendas > 0 ? vendas.toLocaleString("pt-BR") + (vendas === 1 ? " venda guardada" : " vendas guardadas") : "pode vender"),
  naoRegistraVendas: "Sem internet, não registra vendas",
  porqueNaoRegistra: "Este computador ainda não tem os dados da loja guardados, por isso não registra vendas sem internet. Os itens continuam aqui. Quando a internet voltar, é só finalizar.",
  naoRegistrou: "Sem internet, a venda não foi registrada. Os itens continuam aqui.",
  // Convite da nota fiscal, na placa
  verComo: "Ver como",
  // Quem indicou a venda
  quemIndicou: "+ Quem indicou",
  // Faixa da venda que acabou de sair
  vendaAnteriorRegistrada: (rotulo: string) => "Venda " + rotulo + " registrada",
  // Barra de teclas, com itens na venda
  quantidade: "quantidade",
  // …e no passo Receber: uma linha só
  forma: "forma",
  voltarBarra: "voltar",
  // …com um produto de tamanho ou cor na busca
  abrirAEscolha: "abrir a escolha",
  // Produtos
  semEstoque: "Sem estoque",
  restam: (n: number, quanto: string = String(n)) => (n > 1 ? "Restam " : "Resta ") + quanto,
  anterior: "Anterior",
  proxima: "Próxima",
  ver: "Ver",
} as const;
