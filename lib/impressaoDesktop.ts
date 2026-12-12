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
//
// ap-24c (12/12/2026, modelos de impressão; checklist em
// docs/impressao-modelos.md):
//   - etiquetas: paginaDoCss() tira a página exata do @page do
//     buildLabelHtml (99x21, 94x27, 72x82,5...) e ela vai junto do pedido;
//     página A4 (folha de etiquetas "Minha medida") vai para a impressora A4.
//     Lote acima de ETIQUETAS_SEM_CONFIRMAR pede confirmação antes;
//   - documentos com a barra "Imprimir / Salvar PDF" (fechamento de caixa,
//     orçamento, DRE, holerite): a janela de revisão continua; no PC o botão
//     manda direto para a impressora A4 (ligarBarraNoDesktop) e ganha ao
//     lado "Outra impressora ou PDF", a caixa de diálogo de sempre;
//   - tipoDoCarne(): carnê em A4 vai para a A4; bobina e 58 mm, para a de cupom.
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

/** Página exata de um papel de etiqueta, em mm (ap-24c). */
export type PaginaEmMm = { larguraMm: number; alturaMm: number };

export type PedidoDeImpressao = { tipo: TipoDeImpressao; html?: string; url?: string; copias?: number; pagina?: PaginaEmMm };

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

// ─── ap-24c: modelos de impressão ──────────────────────────────────────────

/**
 * Página do primeiro @page com `size: <largura>mm <altura>mm` do HTML, ou
 * null (size em A4, auto, sem @page...). É o mesmo número que a caixa de
 * diálogo do navegador usa como "Tamanho do papel" na etiqueta.
 */
export function paginaDoCss(html: string | null | undefined): PaginaEmMm | null {
  const texto = String(html == null ? "" : html);
  const re = /@page\s*\{([^}]*)\}/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) {
    const size = /(?:^|;|\s)size\s*:\s*([\d.]+)mm\s+([\d.]+)mm/i.exec(m[1]);
    if (size) {
      const larguraMm = Number(size[1]);
      const alturaMm = Number(size[2]);
      if (Number.isFinite(larguraMm) && Number.isFinite(alturaMm) && larguraMm > 0 && alturaMm > 0) return { larguraMm, alturaMm };
    }
  }
  return null;
}

/** 210 x 297 mm (tolerância de 0,5 mm): papel A4, vai para a impressora A4. */
export function ehFolhaA4(p: PaginaEmMm | null | undefined): boolean {
  return !!p && Math.abs(p.larguraMm - 210) <= 0.5 && Math.abs(p.alturaMm - 297) <= 0.5;
}

// Os mesmos limites do processo principal (desktop/src/impressao/pagina.js).
const ETIQUETA_MIN_MM = 10;
const ETIQUETA_LARGURA_MAX_MM = 330;
const ETIQUETA_ALTURA_MAX_MM = 5000;

/** A página cabe no que a impressão direta aceita para etiqueta. */
export function paginaDeEtiquetaAceita(p: PaginaEmMm | null | undefined): boolean {
  return !!p && p.larguraMm >= ETIQUETA_MIN_MM && p.alturaMm >= ETIQUETA_MIN_MM && p.larguraMm <= ETIQUETA_LARGURA_MAX_MM && p.alturaMm <= ETIQUETA_ALTURA_MAX_MM;
}

/**
 * Acima disto, o lote de etiquetas pede confirmação antes de ir direto para
 * a impressora. Por quê 50: a reposição do dia-a-dia (algumas peças, uma
 * grade) fica abaixo e sai com um clique; um lote grande é onde um engano
 * custa caro (quantidade do estoque inteiro, modelo errado, rolo
 * desalinhado) e, sem a janela de impressão, nada mais pararia o papel.
 */
export const ETIQUETAS_SEM_CONFIRMAR = 50;

export function precisaConfirmarEtiquetas(total: number): boolean {
  return Number(total) > ETIQUETAS_SEM_CONFIRMAR;
}

/** Pedido direto de um papel de etiqueta, ou null (fica na janela de sempre). */
export function pedidoDeEtiqueta(html: string): PedidoDeImpressao | null {
  const pagina = paginaDoCss(html);
  if (!pagina) return null;
  if (ehFolhaA4(pagina)) return { tipo: "a4", html };
  if (!paginaDeEtiquetaAceita(pagina)) return null;
  return { tipo: "etiqueta", html, pagina };
}

/**
 * Etiquetas direto na impressora deste computador. "navegador": quem chama
 * abre a janela de sempre (navegador, casca velha, sem impressora de
 * etiqueta escolhida, página fora da medida).
 */
export async function imprimirEtiquetasDireto(html: string, w?: any): Promise<DesfechoDireto> {
  if (!podeImprimirDireto(w)) return "navegador";
  const pedido = pedidoDeEtiqueta(html);
  if (!pedido) return "navegador";
  return tentarImprimirDireto(pedido, w);
}

/** Carnê: A4 vai para a impressora A4; bobina (padrão) e 58 mm, para a de cupom. */
export function tipoDoCarne(formato: string | null | undefined): TipoDeImpressao {
  return String(formato || "").toLowerCase() === "a4" ? "a4" : "cupom";
}

/**
 * Documento já aberto numa janela de revisão com a barra "Imprimir / Salvar
 * PDF" (utils/printBar: auraImprimir). No app para PC:
 *   - "Imprimir" manda a página direto para a impressora `tipo` (A4);
 *   - um botão "Outra impressora ou PDF" ao lado chama o auraImprimir de
 *     sempre (caixa de diálogo, que também salva em PDF);
 *   - sem impressora escolhida (SEM_IMPRESSORA), o "Imprimir" cai no
 *     auraImprimir de sempre.
 * No navegador não faz nada (false) e a janela fica byte a byte igual.
 * Chamar DEPOIS do document.write/close (o auraImprimir já existe).
 */
export function ligarBarraNoDesktop(win: any, tipo: TipoDeImpressao = "a4", w?: any): boolean {
  if (!win || !podeImprimirDireto(w)) return false;
  let doc: any;
  let original: any;
  try {
    doc = win.document;
    original = win.auraImprimir;
  } catch {
    return false;
  }
  if (!doc || typeof original !== "function") return false;
  const botao = doc.querySelector ? doc.querySelector('button[onclick^="auraImprimir"]') : null;
  if (!botao || !botao.parentNode) return false;
  // "Outra impressora ou PDF": a caixa de diálogo de sempre.
  const outra = doc.createElement("button");
  outra.type = "button";
  outra.textContent = "Outra impressora ou PDF";
  outra.setAttribute("data-aura-dialogo", "1");
  // Nunca no papel (mesma regra da barra: utils/printBar).
  outra.className = "no-print";
  // Botão solto (holerite: o próprio botão é .no-print, em bloco) ou numa barra.
  const solto = !!(botao.classList && botao.classList.contains("no-print"));
  outra.setAttribute("style", "background:#fff;color:#6d28d9;border:1px solid #c4b5fd;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;font-size:12px;" + (solto ? "display:block;margin:0 auto 16px" : "margin-left:8px"));
  outra.addEventListener("click", function () { original.call(win, outra); });
  botao.parentNode.insertBefore(outra, botao.nextSibling);
  botao.textContent = "Imprimir";

  let enviando = false;
  win.auraImprimir = function (btn: any) {
    if (enviando) return;
    enviando = true;
    botao.textContent = "Enviando…";
    // A página como está na tela (a barra some no papel pelo @media print).
    const html = "<!DOCTYPE html>" + doc.documentElement.outerHTML;
    imprimirDireto({ tipo, html }, w).then(function (r) {
      enviando = false;
      try {
        if (r.ok) {
          botao.textContent = "Enviado para a impressora";
          setTimeout(function () { try { botao.textContent = "Imprimir"; } catch { /* janela fechada */ } }, 2500);
          return;
        }
        botao.textContent = "Imprimir";
        // Sem impressora A4 escolhida neste computador: a caixa de diálogo.
        if (r.codigo === "SEM_IMPRESSORA") { original.call(win, btn); return; }
        // A mensagem aparece na própria janela (o toast fica atrás dela).
        win.alert(r.mensagem);
      } catch { /* janela fechada no meio */ }
    });
  };
  return true;
}
