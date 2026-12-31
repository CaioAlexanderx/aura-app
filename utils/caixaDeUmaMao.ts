// ============================================================
// AURA. — Caixa de uma mão (31/12/2026, desenho aprovado F5)
//
// Uma forma de mostrar o Caixa no celular: câmera, a peça lida e três botões
// grandes. A venda é a mesma (hooks/usePdvState); aqui moram os textos, a
// escolha guardada no aparelho e as contas de tela.
// ============================================================
import { ehTamanhoConhecido } from "@/utils/ordemDeTamanhos";
import { SEM_DESCRICAO, reais } from "@/utils/vendaSemCadastro";

const CHAVE = "aura:caixa-de-uma-mao";

/** A escolha é do aparelho. Sem onde guardar (aba anônima), vale o Caixa de hoje. */
export function lerUmaMao(): boolean {
  try { return window.localStorage.getItem(CHAVE) === "1"; } catch { return false; }
}
export function guardarUmaMao(ligada: boolean): void {
  try {
    if (ligada) window.localStorage.setItem(CHAVE, "1");
    else window.localStorage.removeItem(CHAVE);
  } catch { /* vale só até fechar */ }
}

/** Por que a leitura não deu em nada. */
export type Problema = "naoAchei" | "rede" | "negada" | "semCamera" | "emUso" | "falhou";
/** De onde veio a última peça. */
export type Origem = "etiqueta" | "nome" | "valor" | null;
export type FormaDeUmaMao = "pix" | "debito" | "cartao" | "dinheiro";

export function problemaDaCamera(e: any): Problema {
  const nome = e?.name || "";
  return nome === "NotAllowedError" || nome === "SecurityError" ? "negada"
    : nome === "NotFoundError" || nome === "OverconstrainedError" ? "semCamera"
    : nome === "NotReadableError" ? "emUso"
    : "falhou";
}

type Linha = { productId: string; name: string; price: number; qty: number };

const variacao = (p: string) => (ehTamanhoConhecido(p) ? "tamanho " + p : p);

/** "Vestido midi linho (M)" → "Vestido midi linho" e "tamanho M · lido da etiqueta". */
export function partesDaPeca(item: Linha, origem: Origem = null): { nome: string; detalhe: string } {
  const m = item.productId.includes("__") ? /^([\s\S]*) \(([^()]*)\)$/.exec(item.name) : null;
  const partes = m ? m[2].split(" · ").map(variacao) : [];
  if (item.productId.startsWith("sem-cadastro-")) partes.push("valor digitado");
  else if (origem === "etiqueta") partes.push("lido da etiqueta");
  const nome = m ? m[1] : item.name;
  return { nome: nome === SEM_DESCRICAO ? "Sem descrição" : nome, detalhe: partes.join(" · ") };
}

/** "1 peça", "3 produtos". Com quantidade quebrada (metro, quilo), conta as linhas. */
export function quantas(itens: Linha[], moda: boolean): string {
  const inteiras = itens.every((i) => Number.isInteger(i.qty));
  const n = inteiras ? itens.reduce((t, i) => t + i.qty, 0) : itens.length;
  return n.toLocaleString("pt-BR") + " " + (moda ? (n === 1 ? "peça" : "peças") : n === 1 ? "produto" : "produtos");
}

/** "2 × R$ 189,90" ou só o preço. */
export function precoDaLinha(i: Linha): string {
  return i.qty === 1 ? reais(i.price) : i.qty.toLocaleString("pt-BR") + " × " + reais(i.price);
}

export const TEXTOS_DE_UMA_MAO = {
  titulo: "Caixa de uma mão",
  aponte: "Aponte para a etiqueta",
  aponteSoQr: "Aponte para o QR Code da etiqueta. Código de barras, só no Chrome do Android.",
  abrindo: "Abrindo a câmera…",
  procurando: "Procurando a etiqueta…",
  parada: "Toque para ler uma etiqueta",
  vazio: (moda: boolean) => (moda ? "A peça lida aparece aqui." : "O produto lido aparece aqui."),
  forma: "Forma de pagamento",
  pix: "Pix",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
  debito: "Débito",
  credito: "Crédito",
  mais: (moda: boolean) => (moda ? "Mais uma peça" : "Mais um produto"),
  ler: "Ler etiqueta",
  digitar: "Digitar o valor",
  procurar: "Procurar pelo nome",
  completo: "Abrir o Caixa completo",
  ver: "Ver e tirar",
  problema: {
    naoAchei: "Não achei esta etiqueta: procure pelo nome.",
    rede: "Sem conexão para consultar esta etiqueta: tente de novo ou procure pelo nome.",
    negada: "A câmera está bloqueada: libere nas configurações do navegador ou procure pelo nome.",
    semCamera: "Este aparelho está sem câmera: procure pelo nome.",
    emUso: "Outro app está usando a câmera: feche o outro e tente de novo, ou procure pelo nome.",
    falhou: "A câmera não abriu: tente de novo ou procure pelo nome.",
  } as Record<Problema, string>,
  tentar: "Tentar de novo",
  caixaFechado: "O caixa está fechado. Abra para vender.",
  abrirCaixa: "Abrir o caixa",
  falta: (o: string) => `${o}. Resolva no Caixa completo.`,
  registrando: "Registrando a venda…",
  debitoOuCredito: "Débito ou crédito?",
  receber: { pix: "Receber no Pix", debito: "Receber no débito", cartao: "Receber no crédito", dinheiro: "Receber em dinheiro" } as Record<FormaDeUmaMao, string>,
  confirmar: "Confirmar venda",
  voltar: "Voltar",
  doisPrecos: (dinheiro: number, cartao: number) => `Dinheiro ou Pix ${reais(dinheiro)} · Cartão ${reais(cartao)}`,
  cliente: (nome: string) => `Cliente: ${nome}`,
  desconto: (v: number) => `Desconto de ${reais(v)}`,
  frete: (v: number) => `Frete de ${reais(v)}`,
  vale: (v: number) => `Vale-presente de ${reais(v)}`,
  jaPago: (v: number) => `Total de ${reais(v)}, com crédito ou vale abatido`,
  naVenda: "Nesta venda",
  tirar: "Tirar",
  tirarUma: (moda: boolean) => (moda ? "Tirar uma" : "Tirar um"),
  tirarRotulo: (nome: string) => `Tirar ${nome}`,
  buscaDica: (moda: boolean) => (moda ? "Nome da peça" : "Nome do produto"),
  buscaVazia: "Não achei com esse nome.",
  buscaMostra: (n: number, total: number) => `Mostrando ${n} de ${total}. Escreva mais do nome para achar.`,
  semEstoque: (moda: boolean) => (moda ? "Mostrar também as peças sem estoque" : "Mostrar também os produtos sem estoque"),
  estoque: (n: number) => (n > 0 ? n.toLocaleString("pt-BR") + " no estoque" : "sem estoque"),
  escolher: "escolher o tamanho",
} as const;
