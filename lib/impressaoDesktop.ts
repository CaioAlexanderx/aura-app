// ============================================================
// AURA. — imprimir direto pelo app para PC (ap-24a), sem caixa de diálogo.
//
// Criado: 12/12/2026 (ap-24a, impressão direta; ap-25, gaveta)
//
// No app para PC (desktop/, Electron) o preload põe
// window.auraDesktop.impressao (desktop/src/preload.js). O papel vai
// direto para a impressora escolhida NESTE computador para aquele tipo
// (cupom, etiqueta, A4), sem janela nenhuma.
//
// No navegador e no celular nada disso existe: podeImprimirDireto() é
// false e quem chama segue no caminho de sempre (printWindow, quadro
// oculto, printThermal). NADA muda fora do app para PC.
//
// Regra da volta (tentarImprimirDireto):
//   - SEM_IMPRESSORA (o computador ainda não escolheu impressora para o
//     papel) ou a casca sem a impressão (versão velha do app) → "navegador":
//     quem chama abre a janela de impressão de sempre;
//   - qualquer outro erro → aviso claro (toast) e "erro". Não abrimos a
//     janela por cima: a impressora escolhida existe e falhou, e a janela
//     mandaria para a mesma impressora (ou para a errada).
//
// Gaveta (ap-25): abrirGaveta() e, depois da venda em dinheiro,
// abrirGavetaUmaVezPorVenda() — só se ESTE computador ligou a opção.
// ============================================================
import { ehDesktop } from "@/lib/desktop";
import { toast } from "@/components/Toast";

export type TipoDeImpressao = "cupom" | "etiqueta" | "a4";

export type CodigoDaImpressao =
  | "SEM_IMPRESSORA"
  | "IMPRESSORA_NAO_ENCONTRADA"
  | "IMPRESSORA_OFFLINE"
  | "TEMPO_ESGOTADO"
  | "PEDIDO_INVALIDO"
  | "GAVETA_DESLIGADA"
  | "FALHOU";

export type ResultadoDaImpressao =
  | { ok: true }
  | { ok: false; codigo: CodigoDaImpressao; mensagem: string; detalhe?: string };

export type ImpressoraDoComputador = {
  nome: string;
  nomeExibicao: string;
  padrao: boolean;
  status: "pronta" | "offline" | "desconhecida";
  ehTermica: boolean;
  ehEtiqueta: boolean;
  ehVirtual: boolean;
};

/** O impressao.json deste computador (desktop/src/impressao/configuracao.js). */
export type ConfiguracaoDaImpressao = {
  versao: number;
  detectada: boolean;
  impressoras: Record<TipoDeImpressao, string | null>;
  cupom: { papel: 80 | 58; copias: number; ajuste: "conteudo" | "impressora" };
  gaveta: {
    ligada: boolean;
    impressora: string | null;
    rede: { host: string; porta: number } | null;
    pino: 0 | 1;
    abrirNaVendaEmDinheiro: boolean;
  };
};

export type PedidoDeImpressao = { tipo: TipoDeImpressao; html?: string; url?: string; copias?: number };

/** A ponte do preload, se existir. Só o que a tela de Impressão (ap-24c) vai usar. */
export type PonteDaImpressao = {
  listar: () => Promise<{ ok: true; impressoras: ImpressoraDoComputador[] } | ResultadoDaImpressao>;
  configuracao: () => Promise<{ ok: true; configuracao: ConfiguracaoDaImpressao } | ResultadoDaImpressao>;
  salvarConfiguracao: (mudancas: Partial<ConfiguracaoDaImpressao> | Record<string, unknown>) => Promise<{ ok: true; configuracao: ConfiguracaoDaImpressao } | ResultadoDaImpressao>;
  imprimir: (pedido: PedidoDeImpressao) => Promise<ResultadoDaImpressao>;
  imprimirTeste: (pedido: { tipo: TipoDeImpressao; nomeDaLoja?: string }) => Promise<ResultadoDaImpressao>;
  abrirGaveta: () => Promise<ResultadoDaImpressao>;
};

function janelaPadrao(w?: any): any {
  return w !== undefined ? w : typeof window !== "undefined" ? window : undefined;
}

/** window.auraDesktop.impressao, ou null (navegador, celular, casca velha). */
export function ponteDaImpressao(w?: any): PonteDaImpressao | null {
  const janela = janelaPadrao(w);
  if (!ehDesktop(janela)) return null;
  try {
    const p = janela.auraDesktop.impressao;
    return p && typeof p.imprimir === "function" ? (p as PonteDaImpressao) : null;
  } catch {
    return null;
  }
}

/** Está no app para PC, com a impressão direta. */
export function podeImprimirDireto(w?: any): boolean {
  return ponteDaImpressao(w) !== null;
}

function falha(codigo: CodigoDaImpressao, mensagem: string, detalhe?: string): ResultadoDaImpressao {
  return detalhe ? { ok: false, codigo, mensagem, detalhe } : { ok: false, codigo, mensagem };
}

function resultadoValido(r: any): ResultadoDaImpressao {
  if (r && r.ok === true) return { ok: true };
  if (r && r.ok === false && typeof r.codigo === "string") {
    return falha(r.codigo as CodigoDaImpressao, typeof r.mensagem === "string" && r.mensagem ? r.mensagem : "A impressão falhou.", typeof r.detalhe === "string" ? r.detalhe : undefined);
  }
  return falha("FALHOU", "A impressão falhou. Confira a impressora e tente de novo.");
}

/** Manda o papel direto para a impressora deste computador. Nunca lança. */
export async function imprimirDireto(pedido: PedidoDeImpressao, w?: any): Promise<ResultadoDaImpressao> {
  const ponte = ponteDaImpressao(w);
  if (!ponte) return falha("SEM_IMPRESSORA", "Impressão direta só no app da Aura para PC.");
  try {
    return resultadoValido(await ponte.imprimir(pedido));
  } catch (e: any) {
    return falha("FALHOU", "A impressão falhou. Confira a impressora e tente de novo.", String((e && e.message) || e));
  }
}

export type DesfechoDireto = "impresso" | "navegador" | "erro";

/**
 * Tenta a impressão direta e diz a quem chama o que fazer:
 *   "impresso"  pronto, nada a fazer;
 *   "navegador" seguir no caminho de sempre (janela/quadro do navegador);
 *   "erro"      já avisamos o lojista (toast); não abrir janela.
 */
export async function tentarImprimirDireto(pedido: PedidoDeImpressao, w?: any): Promise<DesfechoDireto> {
  if (!podeImprimirDireto(w)) return "navegador";
  const r = await imprimirDireto(pedido, w);
  if (r.ok) return "impresso";
  if (r.codigo === "SEM_IMPRESSORA") return "navegador";
  toast.error(r.mensagem);
  return "erro";
}

/** Abre a gaveta de dinheiro (ap-25). Nunca lança. */
export async function abrirGaveta(w?: any): Promise<ResultadoDaImpressao> {
  const ponte = ponteDaImpressao(w);
  if (!ponte) return falha("SEM_IMPRESSORA", "Gaveta só no app da Aura para PC.");
  try {
    return resultadoValido(await ponte.abrirGaveta());
  } catch (e: any) {
    return falha("FALHOU", "Não deu para abrir a gaveta.", String((e && e.message) || e));
  }
}

/** A venda teve dinheiro (forma única ou uma das formas da venda dividida). */
export function vendaTeveDinheiro(forma: string | null | undefined, pagamentos?: Array<{ method?: string | null }> | null): boolean {
  if (Array.isArray(pagamentos) && pagamentos.length > 0) return pagamentos.some((p) => p && p.method === "dinheiro");
  return forma === "dinheiro";
}

/**
 * Depois de uma venda com dinheiro: abre a gaveta se ESTE computador ligou
 * "abrir a gaveta na venda em dinheiro". Silencioso quando desligado; avisa
 * só quando estava ligado e falhou.
 */
export async function abrirGavetaDaVenda(forma: string | null | undefined, pagamentos?: Array<{ method?: string | null }> | null, w?: any): Promise<"aberta" | "nao_precisa" | "erro"> {
  if (!vendaTeveDinheiro(forma, pagamentos)) return "nao_precisa";
  const ponte = ponteDaImpressao(w);
  if (!ponte) return "nao_precisa";
  try {
    const c: any = await ponte.configuracao();
    const g = c && c.ok && c.configuracao && c.configuracao.gaveta;
    if (!g || !g.ligada || !g.abrirNaVendaEmDinheiro) return "nao_precisa";
  } catch {
    return "nao_precisa";
  }
  const r = await abrirGaveta(w);
  if (r.ok) return "aberta";
  toast.error(r.ok === false ? r.mensagem : "Não deu para abrir a gaveta.");
  return "erro";
}

// Uma vez por venda nesta aba: voltar à tela final não abre a gaveta de novo.
const vendasComGaveta = new Set<string>();

/** abrirGavetaDaVenda, uma vez só por venda. */
export function abrirGavetaUmaVezPorVenda(saleId: string, forma: string | null | undefined, pagamentos?: Array<{ method?: string | null }> | null, w?: any): Promise<"aberta" | "nao_precisa" | "erro"> {
  if (!saleId || vendasComGaveta.has(saleId) || !podeImprimirDireto(w) || !vendaTeveDinheiro(forma, pagamentos)) return Promise.resolve("nao_precisa");
  vendasComGaveta.add(saleId);
  if (vendasComGaveta.size > 500) {
    const primeira = vendasComGaveta.values().next().value;
    if (primeira !== undefined) vendasComGaveta.delete(primeira);
  }
  return abrirGavetaDaVenda(forma, pagamentos, w);
}

export function __zerarGavetaParaTestes(): void {
  vendasComGaveta.clear();
}
