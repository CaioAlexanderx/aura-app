// ============================================================
// AURA. — Caixa novo no computador (31/12/2026, desenho aprovado)
//
// A venda é a mesma (hooks/usePdvState); muda só a organização da tela, e só
// no layout largo. Aqui moram a trava, a escolha guardada no aparelho e as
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
/** Abaixo disto (notebook com a barra do navegador) as folgas da venda encolhem para sobrar lugar aos itens. */
export const ALTURA_BAIXA = 720;

export function medidasDoCaixaNovo(largura: number, altura: number): { estreito: boolean; baixo: boolean; venda: number } {
  const estreito = largura <= LARGURA_ESTREITA;
  return { estreito, baixo: altura < ALTURA_BAIXA, venda: estreito ? 372 : 408 };
}

export const TEXTOS_DO_CAIXA_NOVO = {
  // Busca
  vazio: "Bipe, digite o código ou o nome",
  comSelo: "Agora o código ou o nome",
  mudandoItem: (n: string) => `Agora ${n}. Digite a nova quantidade`,
  // Topo
  troca: "Troca",
  mais: "Mais",
  comandas: "Comandas",
  vendaSemCadastro: "Venda sem cadastro",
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
  desconto: "Desconto",
  cupom: "Cupom",
  cpf: "CPF na nota",
  frete: "Frete",
  descontoEmReais: "Desconto em R$",
  codigoDoCupom: "Código do cupom",
  cpfOuCnpj: "CPF ou CNPJ",
  valorDoFrete: "Valor do frete em R$",
  aplicar: "Aplicar",
  subtotal: "Subtotal",
  total: "Total",
  dividir: "Dividir",
  orcamento: "Orçamento",
  finalizar: "Finalizar venda",
  // Estado, no fim da barra
  lendo: "Lendo",
  caixaAberto: "Caixa aberto",
  caixaFechado: "Caixa fechado",
  semInternet: "Sem internet, vendas guardadas",
} as const;

/** A barra de teclas da tela nova (as palavras do desenho). */
export const TECLAS_DO_CAIXA_NOVO = {
  quantidadeDoProximo: "quantidade do próximo",
  quantidade: "quantidade",
  receber: "receber",
  mexer: "mexer num item",
  colocar: "colocar",
  escolher: "escolher",
  limpar: "limpar",
  confirmar: "confirmar",
  outroItem: "outro item",
  tirar: "tirar",
  deNovoParaTirar: "de novo para tirar",
  voltar: "voltar",
  forma: "forma",
} as const;
