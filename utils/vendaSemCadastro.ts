// ============================================================
// AURA. — Vender sem cadastrar: a regra da linha (plano 2027, 2B, 30/12/2026)
//
// A loja vende digitando só o valor (e o nome, se quiser) e guarda como
// produto depois. A linha tem marca própria (`semCadastro`), nunca "sem
// product_id": taxa, couvert, mão de obra, frete e item digitado do orçamento
// também não têm produto e seguem como sempre.
//
// O `name` da linha é o que a tela mostra ("sem descrição" quando ninguém
// digitou). O que vai para o servidor é `semCadastro.nome`: vazio vai como
// null, porque a Aura não inventa descrição.
// ============================================================
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import { lerValorDigitado } from "@/utils/valorCombinado";

export const SEM_DESCRICAO = "sem descrição";
export const NOME_MAX = 120;
/** O servidor grava em numeric(10,2). */
const VALOR_MAX = 99_999_999.99;

export type SemCadastro = { nome: string | null };
type ComMarca = { semCadastro?: SemCadastro | null } | null | undefined;

/** A loja vende sem cadastro? Só `true` liga (servidor antigo não manda o campo). */
export function vendaSemCadastroLigada(settings: { venda_sem_cadastro?: unknown } | null | undefined): boolean {
  return !!settings && settings.venda_sem_cadastro === true;
}

export function ehSemCadastro(linha: ComMarca): boolean {
  return !!linha && !!linha.semCadastro;
}

/** O nome como vai ser gravado: sem espaço sobrando, até 120 letras; vazio = null. */
export function nomeDigitado(texto: string | null | undefined): string | null {
  const limpo = String(texto || "").replace(/\s+/g, " ").trim();
  return Array.from(limpo).slice(0, NOME_MAX).join("").trim() || null;
}

/**
 * Oito algarismos seguidos (EAN-8 em diante) são código, não valor. A leitura
 * normal nem chega ao campo; isto segura a do leitor lento ou do computador
 * ocupado, que passa pelo detector como se fosse digitação.
 */
export function pareceCodigo(texto: string): boolean {
  return /\d{8}/.test(String(texto || ""));
}

/** "129", "129,9" ou "1.290,00" → número; zero, vazio, texto e código → null. */
export function valorDaVenda(texto: string): number | null {
  if (pareceCodigo(texto)) return null;
  const n = lerValorDigitado(String(texto || "").replace(/[.,]+$/, ""));
  return n !== null && n > 0 && n <= VALOR_MAX ? n : null;
}

/** Uma por toque: duas peças do mesmo valor são duas linhas. */
export function chaveSemCadastro(): string {
  return "sem-cadastro-" + novaChaveDaVenda();
}

export function reais(n: number): string {
  return "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "vestido, R$ 129,00" · sem nome, só o valor. */
export function nomeEPreco(nome: string | null | undefined, preco: number): string {
  const n = nomeDigitado(nome);
  return n ? n + ", " + reais(preco) : reais(preco);
}

type LinhaDoServidor = { id?: string | null; sem_cadastro?: boolean; product_name_snapshot?: string | null; quantity?: number | string; unit_price?: number | string };
type LinhaDaTela = { semCadastro?: SemCadastro; itemId?: string; price: number; listPrice?: number; qty: number };

/**
 * Liga cada linha sem cadastro da tela à linha gravada (`sale.items`), para a
 * nota e o "Guardar" falarem dela. Resposta sem as linhas: fica como estava.
 */
export function comIdDaVenda<T extends LinhaDaTela>(itens: T[], gravadas: LinhaDoServidor[] | null | undefined): T[] {
  if (!itens.some(ehSemCadastro)) return itens;
  const livres = (Array.isArray(gravadas) ? gravadas : []).filter((g) => g && g.id && g.sem_cadastro === true);
  const centavos = (v: unknown) => Math.round((Number(v) || 0) * 100);
  return itens.map((i) => {
    if (!i.semCadastro) return i;
    const nome = i.semCadastro.nome;
    const k = livres.findIndex((g) => nomeDigitado(g.product_name_snapshot) === nome
      && Number(g.quantity) === i.qty && centavos(g.unit_price) === centavos(i.listPrice ?? i.price));
    if (k < 0) return i;
    return { ...i, itemId: String(livres.splice(k, 1)[0].id) };
  });
}

/** O que os relatórios de produtos trazem à parte (só quando há alguma). */
export type VendasSemCadastro = {
  nome?: string; vendas: number; valor: number;
  itens?: { nome: string | null; preco: number; vendas: number; valor: number }[];
};

export function nVendas(n: number): string {
  return n === 1 ? "1 venda" : n.toLocaleString("pt-BR") + " vendas";
}

export const TEXTOS_SEM_CADASTRO = {
  meta: "Nenhum produto ainda",
  titulo: "Caixa",
  estoqueVazio: "Estoque vazio. Dá para vender mesmo assim.",
  valor: "Valor da venda",
  nome: "O que foi (se quiser)",
  exemplo: "Ex.: vestido",
  forma: "Forma de pagamento",
  cobrar: (v: number | null) => (v ? "Cobrar " + reais(v) : "Cobrar"),
  cadastrar: "Cadastrar um produto",
  mandarFoto: "Mandar foto",
  // Fora do mockup.
  vender: "Vender sem cadastro",
  adicionar: "Adicionar à venda",
  fechar: "Fechar",
  mais: "Desconto, dividir ou mais itens",
  faltaValor: "Digite o valor da venda.",
  credito: "Crédito",
  debito: "Débito",
} as const;
