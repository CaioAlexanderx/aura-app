// ============================================================
// Atalhos do Caixa num mapa só (17/11/2026, p-153 / A1; teclas novas p-154 / A2)
//
// Antes cada tecla morava dentro do botão (6 listeners espalhados pela barra
// de ações e pela busca). Quando a barra não estava na tela, a tecla voltava
// a ser do navegador: na tela de venda concluída o F5 recarregava a página.
// E nenhum listener olhava se havia janela aberta: com a Troca aberta, F2/F3
// abriam o seletor por baixo dela.
//
// Agora: esta tabela é a única fonte (o listener lê daqui; etiquetas e
// legenda vão ler também), e `resolverAtalho` decide, sem DOM, o que uma
// tecla faz no estado atual do Caixa. Quem escuta é hooks/useAtalhosDoCaixa.
//
// Regras fixas (decisões do Caio, 17/11):
//   - Teclas fixas; o lojista não escolhe.
//   - F1–F5 e Ctrl/⌘+K ficam como estão; cada ação ganha uma alternativa com
//     Alt (⌥ no Mac) ou Ctrl/⌘, porque no Mac e em muito notebook a tecla F
//     pede Fn.
//   - Finalizar é F9 ou Ctrl/⌘+Enter, NUNCA Enter sozinho: o leitor de
//     código de barras manda Enter no fim de cada bipe.
//   - Nunca tecla solta (letra ou número) fora de campo, nunca Tab. Os dois
//     detectores do leitor ignoram tecla com Ctrl/Alt/Meta, então um atalho
//     com modificador nunca dispara no meio de uma rajada.
//   - Enter e Esc sozinhos só valem onde o leitor está desligado: na tela de
//     venda concluída (Nova venda) e, o Esc, para fechar popover/janela. O
//     Enter do troco mora no CashChangeModal, com a mesma guarda do seletor
//     de tamanho (250 ms depois de abrir, sem `repeat`, sem rajada).
//   - Alt exige altKey && !ctrlKey: no teclado ABNT2 o AltGr chega como
//     Ctrl+Alt (AltGr+Q é a barra "/").
//   - Alt compara por e.code (posição da tecla): no Mac ⌥+letra muda o
//     e.key ("⌥C" chega como "ç").
//
// 30/12/2026 (pedido de loja que quer o Caixa inteiro sem mouse; decisão do
// Caio): a quantidade do carrinho pelo teclado. É a única exceção à regra da
// tecla solta, e por isso vem cercada:
//   - ↑ ↓ escolhem o item do carrinho (o último que entrou já vem escolhido);
//     + e − do TECLADO NUMÉRICO mudam a quantidade dele. Alt+↑ / Alt+↓ (⌥ no
//     Mac) fazem o mesmo + e − em notebook sem numérico.
//   - Só fora de campo de texto ou com o cursor na busca VAZIA (com texto, as
//     setas são da busca: trocam o destaque). Nunca com janela aberta, nunca
//     com o carrinho vazio.
//   - O + e o − são os do numérico (NumpadAdd / NumpadSubtract), nunca os da
//     fileira de cima: leitor de código manda as teclas da fileira de cima.
//   - E mesmo assim um bipe nunca muda a quantidade: um + ou − colado numa
//     rajada é ignorado, e o + / − sozinho só vale depois de OCIOSO_MS sem
//     outra tecla rápida atrás dele (criarEsperaDoLeitor). O leitor recebe a
//     tecla do mesmo jeito; o código chega inteiro.
//   - O − para no 1: tirar o item continua sendo F8 duas vezes (ou a lixeira).
//   - Alt+Q abre o campo da quantidade do item escolhido, com o número
//     selecionado: digita-se "50" e Enter (50 pregos sem 49 toques no +). Com
//     o cursor no campo, um bipe continua indo para o carrinho
//     (useLeitorNoCampo no CartPanel), nunca vira quantidade.
//
// 31/12/2026: o * NÃO é mais atalho. Ele abria a quantidade do último item, e
// uma loja que queria três do próximo produto mudou o que já tinha entrado.
// Agora ele é um caractere da busca: "3*" é a quantidade do próximo produto
// (utils/quantidadeNaBusca). O item que já entrou se muda com ↑, que diz no
// campo qual é, com + / − ou com Alt+Q.
// ============================================================
import { criarDetector, LIMITE_ENTRE_TECLAS_MS, OCIOSO_MS } from "@/utils/leituraRapida";

export type AcaoDoCaixa =
  | "codigoManual"
  | "vendedora"
  | "cliente"
  | "cupom"
  | "troca"
  | "busca"
  | "legenda"
  | "desconto"
  | "removerUltimo"
  | "finalizar"
  | "pagamento1" | "pagamento2" | "pagamento3" | "pagamento4" | "pagamento5"
  | "fechar"
  | "novaVenda"
  | "imprimir"
  | "imprimirAnterior"
  // 30/12/2026: quantidade do carrinho pelo teclado.
  | "itemAcima"
  | "itemAbaixo"
  | "maisUm"
  | "menosUm"
  | "digitarQuantidade";

/** Uma combinação de teclas. `code` é o KeyboardEvent.code. */
export type Combinacao =
  /** Tecla de função sozinha (F1…). */
  | { tipo: "funcao"; code: string }
  /** Alt (⌥) + tecla, sem Ctrl. */
  | { tipo: "alt"; code: string }
  /** Ctrl (Windows) ou ⌘ (Mac) + tecla, sem Alt. */
  | { tipo: "ctrlOuCmd"; code: string }
  /** Enter ou Esc sem modificador. Só onde o leitor não lê (ver regras). */
  | { tipo: "solta"; code: string }
  /** 30/12/2026: o caractere que saiu (e.key), de qualquer tecla, com ou sem
   *  Shift, sem Ctrl/Alt/⌘. Aqui `code` guarda o caractere ("*"). Só para
   *  teclas `foraDeCampo`, que passam pela guarda do leitor. */
  | { tipo: "caractere"; code: string };

/** Onde o atalho vale: no Caixa (carrinho e grade) ou na venda concluída. */
export type OndeVale = "caixa" | "telaFinal";

export type AtalhoDoCaixa = {
  acao: AcaoDoCaixa;
  /** A primeira é a principal; as outras, alternativas. */
  teclas: Combinacao[];
  /** O que a ação faz, para leitor de tela, etiqueta e legenda. */
  texto: string;
  onde: OndeVale;
  /** Só com item no carrinho. */
  comItens?: boolean;
  /** Vale também com janela aberta por cima do Caixa (o Esc que fecha). */
  comJanela?: boolean;
  /** Só com a faixa da venda anterior na tela (p-147). Sem ela, a tecla é
   *  do navegador. */
  comVendaAnterior?: boolean;
  /** 30/12/2026: só fora de campo de texto (ou na busca vazia), sem janela
   *  nem menu aberto e com item no carrinho. Fora disso a tecla segue para
   *  quem estiver com ela (o campo, a janela, a página). */
  foraDeCampo?: boolean;
  /** Segurar a tecla repete a ação (andar pelo carrinho com ↓ segurado). */
  repete?: boolean;
};

const F = (code: string): Combinacao => ({ tipo: "funcao", code });
const ALT = (code: string): Combinacao => ({ tipo: "alt", code });
const CMD = (code: string): Combinacao => ({ tipo: "ctrlOuCmd", code });
const SOLTA = (code: string): Combinacao => ({ tipo: "solta", code });

/**
 * 17/11/2026 (p-147): Ctrl/⌘+P com a faixa da venda anterior na tela imprime
 * o cupom dela. É pendência do mockup (decisão 12, pendência 3): para
 * desligar, false aqui — a tecla volta a ser do navegador no Caixa.
 */
export const CTRL_P_IMPRIME_VENDA_ANTERIOR = true;

/** Mapa de teclas do Caixa (tabela 1.4 do mapa de 17/11). */
export const ATALHOS_DO_CAIXA: AtalhoDoCaixa[] = [
  { acao: "codigoManual", onde: "caixa", teclas: [F("F1"), ALT("KeyM")], texto: "Digitar código à mão" },
  { acao: "vendedora",    onde: "caixa", teclas: [F("F2"), ALT("KeyV")], texto: "Vendedora" },
  { acao: "cliente",      onde: "caixa", teclas: [F("F3"), ALT("KeyC")], texto: "Cliente" },
  { acao: "cupom",        onde: "caixa", teclas: [F("F4"), ALT("KeyU")], texto: "Cupom de desconto" },
  { acao: "troca",        onde: "caixa", teclas: [F("F5"), ALT("KeyT")], texto: "Troca ou devolução" },
  { acao: "busca",        onde: "caixa", teclas: [F("F6"), CMD("KeyK")], texto: "Buscar produto" },
  // 17/11/2026 (p-155): a legenda "Atalhos" (abre e fecha; o Esc também fecha).
  { acao: "legenda",      onde: "caixa", teclas: [ALT("KeyA")], texto: "Abrir e fechar esta legenda" },
  { acao: "desconto",     onde: "caixa", comItens: true, teclas: [F("F7"), ALT("KeyS")], texto: "Desconto" },
  { acao: "removerUltimo", onde: "caixa", comItens: true, teclas: [F("F8"), ALT("KeyX")], texto: "Tirar o último item (duas vezes)" },
  { acao: "finalizar",    onde: "caixa", comItens: true, teclas: [F("F9"), CMD("Enter"), CMD("NumpadEnter")], texto: "Finalizar a venda" },
  // Ordem de PAYMENTS (hooks/useCart): Dinheiro, PIX, Débito, Crédito, Crediário.
  { acao: "pagamento1",   onde: "caixa", comItens: true, teclas: [ALT("Digit1"), ALT("Numpad1")], texto: "Dinheiro" },
  { acao: "pagamento2",   onde: "caixa", comItens: true, teclas: [ALT("Digit2"), ALT("Numpad2")], texto: "PIX" },
  { acao: "pagamento3",   onde: "caixa", comItens: true, teclas: [ALT("Digit3"), ALT("Numpad3")], texto: "Débito" },
  { acao: "pagamento4",   onde: "caixa", comItens: true, teclas: [ALT("Digit4"), ALT("Numpad4")], texto: "Crédito" },
  { acao: "pagamento5",   onde: "caixa", comItens: true, teclas: [ALT("Digit5"), ALT("Numpad5")], texto: "Crediário" },
  { acao: "fechar",       onde: "caixa", comJanela: true, teclas: [SOLTA("Escape")], texto: "Fechar" },
  { acao: "novaVenda",    onde: "telaFinal", teclas: [SOLTA("Enter"), SOLTA("NumpadEnter"), SOLTA("Escape"), F("F9")], texto: "Começar a próxima venda" },
  { acao: "imprimir",     onde: "telaFinal", teclas: [CMD("KeyP")], texto: "Imprimir o cupom" },
  ...(CTRL_P_IMPRIME_VENDA_ANTERIOR
    ? [{ acao: "imprimirAnterior" as const, onde: "caixa" as const, comVendaAnterior: true, teclas: [CMD("KeyP")], texto: "Imprimir o cupom da venda anterior" }]
    : []),
  // 30/12/2026: quantidade do carrinho pelo teclado (regras no topo).
  { acao: "itemAcima",  onde: "caixa", foraDeCampo: true, repete: true, teclas: [SOLTA("ArrowUp")],   texto: "Escolher o item de cima no carrinho" },
  { acao: "itemAbaixo", onde: "caixa", foraDeCampo: true, repete: true, teclas: [SOLTA("ArrowDown")], texto: "Escolher o item de baixo no carrinho" },
  { acao: "maisUm",     onde: "caixa", foraDeCampo: true, teclas: [SOLTA("NumpadAdd"), ALT("ArrowUp")],        texto: "Mais um do item escolhido" },
  { acao: "menosUm",    onde: "caixa", foraDeCampo: true, teclas: [SOLTA("NumpadSubtract"), ALT("ArrowDown")], texto: "Menos um do item escolhido" },
  { acao: "digitarQuantidade", onde: "caixa", foraDeCampo: true, teclas: [ALT("KeyQ")], texto: "Digitar a quantidade do item escolhido" },
];

/** A ordem das formas de pagamento no Alt+1…5. */
export const PAGAMENTO_DO_ATALHO: Record<string, number> = {
  pagamento1: 0, pagamento2: 1, pagamento3: 2, pagamento4: 3, pagamento5: 4,
};

/** Na tela final, Enter/Esc/F9 só valem depois disto (o Enter que confirmou
 *  o troco, o F9 segurado ou o CR+LF do leitor não pulam a tela). */
export const TELA_FINAL_GUARDA_MS = 250;

/** O que o Caixa está mostrando, do ponto de vista dos atalhos. */
export type EstadoDosAtalhos = {
  /** Tela de venda concluída na frente (a barra e a busca não estão montadas). */
  telaFinal: boolean;
  /** Alguma janela por cima do Caixa: Troca, troco, seletor de tamanho,
   *  cadastro rápido, abrir/fechar caixa, comandas, crediário… */
  janelaAberta: boolean;
  /** Carrinho com pelo menos um item (padrão: true). */
  temItens?: boolean;
  /** Quando a tela final apareceu (ms, mesmo relógio de `agora`). */
  telaFinalDesde?: number | null;
  /** A faixa da venda anterior está na tela (p-147). */
  temVendaAnterior?: boolean;
  /** 30/12/2026: um menu ou diálogo da página está aberto (o Guardar, por
   *  exemplo, anda pelas opções com ↑ ↓). Só as teclas `foraDeCampo` olham. */
  dialogoNaTela?: boolean;
};

/** O pedaço do KeyboardEvent que importa (dá para testar sem DOM). */
export type TeclaDoCaixa = {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  /** O foco está num campo de texto (input, textarea, select, contenteditable). */
  emCampo?: boolean;
  /** O foco está num botão ou link: o Enter é dele (aperta o botão). */
  emBotao?: boolean;
  /** 30/12/2026: o foco está na busca do Caixa e ela está vazia. Aí as
   *  setas e o + / − do numérico são do carrinho (com texto, são da busca). */
  naBuscaVazia?: boolean;
};

export type DecisaoDoAtalho = {
  /** A ação a executar agora (null = nenhuma). */
  acao: AcaoDoCaixa | null;
  /** Segurar a tecla (preventDefault) já: é do Caixa, mesmo sem ação agora.
   *  Com `segurar` false e uma ação, quem executa decide (o Esc só é
   *  segurado se fechou alguma coisa). */
  segurar: boolean;
  /** 30/12/2026: o + / − do numérico. Quem escuta só executa se a tecla não
   *  for o começo de uma rajada do leitor (criarEsperaDoLeitor). */
  esperarOLeitor?: boolean;
};

const NADA: DecisaoDoAtalho = { acao: null, segurar: false };

/** A letra/dígito que a tecla física `code` produz sem modificador. */
function caractereDoCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^(Digit|Numpad)[0-9]$/.test(code)) return code.slice(-1);
  return null;
}

/** e.code às vezes falta (teclado virtual, navegador antigo): cai no e.key. */
function codeDaTecla(t: TeclaDoCaixa): string {
  if (t.code) return t.code;
  const k = t.key || "";
  if (/^F([1-9]|1[0-2])$/.test(k)) return k;
  if (/^[a-z]$/i.test(k)) return "Key" + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return "Digit" + k;
  if (k === "Esc") return "Escape";
  return k;
}

function casa(c: Combinacao, t: TeclaDoCaixa): boolean {
  const code = codeDaTecla(t);
  const ctrl = !!t.ctrlKey, alt = !!t.altKey, meta = !!t.metaKey;
  if (c.tipo === "funcao") {
    return !ctrl && !alt && !meta && (code === c.code || t.key === c.code);
  }
  if (c.tipo === "solta") {
    return !ctrl && !alt && !meta && !t.shiftKey && code === c.code;
  }
  if (c.tipo === "caractere") {
    return !ctrl && !alt && !meta && t.key === c.code;
  }
  if (c.tipo === "alt") {
    // AltGr = Ctrl+Alt no Windows: nunca é atalho.
    if (!alt || ctrl || meta || code !== c.code) return false;
    // Dentro de um campo, ⌥+letra no Mac escreve um caractere ("⌥C" = "ç"):
    // aí a tecla é do texto, não do Caixa. No Windows o Alt não escreve nada
    // e o e.key é a própria letra.
    const base = caractereDoCode(c.code);
    if (t.emCampo && base && (t.key || "").length === 1 && t.key.toLowerCase() !== base) return false;
    return true;
  }
  // Ctrl/⌘: compara pela letra que saiu (layout do teclado) ou pela posição.
  if (!(ctrl || meta) || alt) return false;
  const base = caractereDoCode(c.code);
  return code === c.code || (!!base && (t.key || "").toLowerCase() === base);
}

/** O atalho da tabela que esta tecla aciona em `onde`, ou null. */
export function atalhoDaTecla(
  t: TeclaDoCaixa, onde: OndeVale = "caixa", mapa: AtalhoDoCaixa[] = ATALHOS_DO_CAIXA,
): { atalho: AtalhoDoCaixa; combinacao: Combinacao } | null {
  for (const a of mapa) {
    if (a.onde !== onde) continue;
    for (const c of a.teclas) {
      if (casa(c, t)) return { atalho: a, combinacao: c };
    }
  }
  return null;
}

/** Tecla de função que o mapa usa em algum lugar (F1…F9). */
function ehTeclaFDoMapa(t: TeclaDoCaixa, mapa: AtalhoDoCaixa[]): boolean {
  return mapa.some(a => a.teclas.some(c => c.tipo === "funcao" && casa(c, t)));
}

/**
 * O que a tecla faz no estado atual do Caixa.
 *
 * - Tecla de função do mapa: sempre segurada na tela do Caixa (inclusive na
 *   tela final e com janela aberta — o F5 não recarrega a página no meio da
 *   venda). Só age onde vale e com o Caixa livre.
 * - Alt e Ctrl/⌘: só seguram quando agem. Com janela aberta a tecla segue
 *   para quem estiver nela.
 * - Esc: vai para "fechar" (popover ou janela) e só é segurado se fechou.
 * - Tela final: Enter/Esc/F9 começam a próxima venda depois de
 *   TELA_FINAL_GUARDA_MS, fora de campo e (o Enter) fora de botão.
 * - Tecla segurada (repeat): segura e não repete a ação.
 */
export function resolverAtalho(
  t: TeclaDoCaixa,
  estado: EstadoDosAtalhos,
  agora: number = Date.now(),
  mapa: AtalhoDoCaixa[] = ATALHOS_DO_CAIXA,
): DecisaoDoAtalho {
  const onde: OndeVale = estado.telaFinal ? "telaFinal" : "caixa";
  const achado = atalhoDaTecla(t, onde, mapa);
  const seguraF: DecisaoDoAtalho = ehTeclaFDoMapa(t, mapa) ? { acao: null, segurar: true } : NADA;
  if (!achado) return seguraF;
  const { atalho, combinacao } = achado;
  const funcao = combinacao.tipo === "funcao";
  const solta = combinacao.tipo === "solta";

  // 30/12/2026: quantidade do carrinho (regras no topo do arquivo).
  if (atalho.foraDeCampo) {
    if (t.emCampo && !t.naBuscaVazia) return NADA;
    if (estado.janelaAberta || estado.dialogoNaTela) return NADA;
    if (estado.temItens === false) return NADA;
    if (t.repeat && !atalho.repete) return { acao: null, segurar: true };
    // + e − do numérico escrevem um caractere: o leitor pode estar por trás.
    const escreve = (solta || combinacao.tipo === "caractere") && (t.key || "").length === 1;
    return escreve ? { acao: atalho.acao, segurar: true, esperarOLeitor: true } : { acao: atalho.acao, segurar: true };
  }

  if (onde === "telaFinal") {
    // Janela por cima da tela final: a tecla é dela.
    if (estado.janelaAberta) return seguraF;
    if (solta) {
      // Enter num campo é do campo; num botão, aperta o botão. Esc num
      // campo também fica com ele.
      if (t.emCampo) return NADA;
      if (t.emBotao && combinacao.code !== "Escape") return NADA;
    }
    if (t.repeat) return { acao: null, segurar: funcao || solta };
    if (atalho.acao === "novaVenda") {
      const desde = estado.telaFinalDesde;
      if (desde != null && agora - desde < TELA_FINAL_GUARDA_MS) return { acao: null, segurar: true };
    }
    return { acao: atalho.acao, segurar: true };
  }

  if (estado.janelaAberta && !atalho.comJanela) return funcao ? { acao: null, segurar: true } : NADA;
  if (atalho.comVendaAnterior && !estado.temVendaAnterior) return funcao ? { acao: null, segurar: true } : NADA;
  if (atalho.comItens && estado.temItens === false) return funcao ? { acao: null, segurar: true } : NADA;
  if (t.repeat) return { acao: null, segurar: funcao || !solta };
  return { acao: atalho.acao, segurar: !solta };
}

/** Foco num campo de texto? (input, textarea, select, contenteditable) */
export function focoEmCampo(alvo: EventTarget | null | undefined): boolean {
  const el = alvo as HTMLElement | null | undefined;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || !!el.isContentEditable;
}

/** 30/12/2026: o foco está na busca do Caixa, vazia? */
export function focoNaBuscaVazia(alvo: EventTarget | null | undefined): boolean {
  const el = alvo as HTMLInputElement | null | undefined;
  if (!el || !el.tagName || el.tagName.toLowerCase() !== "input") return false;
  const id = typeof el.getAttribute === "function" ? el.getAttribute("data-testid") : null;
  return id === "pdv-busca" && String(el.value ?? "").trim() === "";
}

/** Foco num botão ou link (o Enter aperta ele)? */
export function focoEmBotao(alvo: EventTarget | null | undefined): boolean {
  const el = alvo as HTMLElement | null | undefined;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "button" || tag === "a") return true;
  const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : null;
  return role === "button" || role === "link";
}

/**
 * Confirmação em dois toques (F8 / Alt+X tiram o último item): o primeiro
 * arma, o segundo dentro de `janelaMs` confirma — a mesma regra da lixeira do
 * carrinho (dois cliques em 2 s). Outro item no meio desarma.
 */
export function criarDoisToques(janelaMs = 2000) {
  let armado: { id: string; em: number } | null = null;
  return {
    tocar(id: string, agora: number): "armou" | "confirmou" {
      if (armado && armado.id === id && agora - armado.em <= janelaMs) {
        armado = null;
        return "confirmou";
      }
      armado = { id, em: agora };
      return "armou";
    },
    desarmar() { armado = null; },
    armadoEm(): string | null { return armado ? armado.id : null; },
  };
}

// ─── Etiquetas e legenda (17/11/2026, p-155 / A3) ─────────────────────────
// As etiquetas dos botões e a legenda "Atalhos" leem a tecla daqui. Decisão
// 4 do mockup (pendência): no Windows a etiqueta mostra a tecla F; no Mac, a
// que funciona de primeira (⌘ ou ⌥), porque lá a tecla F pede fn. A tecla F
// continua valendo nos dois e aparece na legenda.

export type SistemaDoTeclado = "windows" | "mac";

/** Mac (⌘/⌥) ou o resto (Ctrl/Alt), pelo navegador. */
export function sistemaDoTeclado(nav: any = typeof navigator !== "undefined" ? navigator : null): SistemaDoTeclado {
  try {
    const p = String((nav && ((nav.userAgentData && nav.userAgentData.platform) || nav.platform)) || "");
    return /mac|iphone|ipad|ipod/i.test(p) ? "mac" : "windows";
  } catch { return "windows"; }
}

/** Teclas que os campos tratam sozinhos (busca, troco). Não passam pelo
 *  listener do Caixa (resolverAtalho); estão aqui só para a legenda e as
 *  etiquetas lerem do mesmo lugar. */
export type TeclaDeCampo = "adicionarDestacado" | "trocarDestaque" | "limparBusca" | "confirmarTroco"
  | "quantidadeDoProximo" | "tirarItem" | "abrirReceber" | "escolherForma" | "confirmarForma";
export const TECLAS_DE_CAMPO: Record<TeclaDeCampo, Combinacao[]> = {
  // SearchBox (p-156): Enter coloca o destacado; ↑ ↓ trocam; Esc limpa.
  adicionarDestacado: [SOLTA("Enter")],
  trocarDestaque: [SOLTA("ArrowUp"), SOLTA("ArrowDown")],
  limparBusca: [SOLTA("Escape")],
  // 31/12/2026: a quantidade antes do produto e o Del de quem está mudando um item.
  quantidadeDoProximo: [{ tipo: "caractere", code: "3*" }],
  tirarItem: [SOLTA("Delete")],
  // hooks/useReceber (31/12/2026): Enter com a busca vazia; no passo, 1 a 5 e Enter.
  abrirReceber: [SOLTA("Enter")],
  escolherForma: [{ tipo: "caractere", code: "1 a 5" }],
  confirmarForma: [SOLTA("Enter")],
  // CashChangeModal (p-154): Enter confirma o troco.
  confirmarTroco: [SOLTA("Enter")],
};

function nomeDaTecla(code: string, so: SistemaDoTeclado, comModificador: boolean): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^(Digit|Numpad)[0-9]$/.test(code)) return code.slice(-1);
  if (code === "Enter" || code === "NumpadEnter") return comModificador && so === "mac" ? "↵" : "Enter";
  if (code === "Escape") return "Esc";
  if (code === "ArrowUp") return "↑";
  if (code === "ArrowDown") return "↓";
  if (code === "NumpadAdd") return "+";
  if (code === "NumpadSubtract") return "−";
  if (code === "Delete") return "Del";
  return code;
}

/** O texto de uma combinação: "F3", "Alt+C" / "⌥C", "Ctrl+K" / "⌘K", "Enter". */
export function textoDaCombinacao(c: Combinacao, so: SistemaDoTeclado): string {
  if (c.tipo === "caractere") return c.code;
  if (c.tipo === "funcao" || c.tipo === "solta") return nomeDaTecla(c.code, so, false);
  const tecla = nomeDaTecla(c.code, so, true);
  if (c.tipo === "alt") return so === "mac" ? "⌥" + tecla : "Alt+" + tecla;
  return so === "mac" ? "⌘" + tecla : "Ctrl+" + tecla;
}

/** A combinação que a etiqueta do botão mostra (decisão 4 do mockup): a
 *  principal; no Mac, se a principal é tecla F, a primeira alternativa. */
export function combinacaoDaEtiqueta(teclas: Combinacao[], so: SistemaDoTeclado): Combinacao | null {
  if (!teclas.length) return null;
  if (so === "mac" && teclas[0].tipo === "funcao") return teclas.find(c => c.tipo !== "funcao") || teclas[0];
  return teclas[0];
}

/** A etiqueta do botão da ação, no sistema do aparelho. */
export function etiquetaDoAtalho(
  acao: AcaoDoCaixa, so: SistemaDoTeclado, mapa: AtalhoDoCaixa[] = ATALHOS_DO_CAIXA,
): string | null {
  const a = mapa.find(x => x.acao === acao);
  const c = a ? combinacaoDaEtiqueta(a.teclas, so) : null;
  return c ? textoDaCombinacao(c, so) : null;
}

/** A etiqueta de uma tecla de campo (Enter do troco, Enter da busca). */
export function etiquetaDaTeclaDeCampo(t: TeclaDeCampo, so: SistemaDoTeclado): string {
  return textoDaCombinacao(TECLAS_DE_CAMPO[t][0], so);
}

/** Todas as teclas da ação para a legenda, principal primeiro, sem as
 *  repetidas do teclado numérico ("Enter" e "Enter do numérico" são uma só). */
export function teclasDaLegenda(
  acao: AcaoDoCaixa, so: SistemaDoTeclado, mapa: AtalhoDoCaixa[] = ATALHOS_DO_CAIXA,
): string[] {
  const a = mapa.find(x => x.acao === acao);
  if (!a) return [];
  const out: string[] = [];
  for (const c of a.teclas) {
    // O 1 e o Enter do numérico repetem os da fileira de cima; o + e o −
    // do numérico (30/12) são os únicos e ficam.
    if (/^Numpad([0-9]|Enter)$/.test(c.code)) continue;
    const t = textoDaCombinacao(c, so);
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** A forma de pagamento (chave de PAYMENTS) e o seu Alt+1…5. */
const ORDEM_DOS_PAGAMENTOS = ["dinheiro", "pix", "debito", "cartao", "crediario"];
export function acaoDoPagamento(key: string): AcaoDoCaixa | null {
  const i = ORDEM_DOS_PAGAMENTOS.indexOf(key);
  if (i < 0) return null;
  return (["pagamento1", "pagamento2", "pagamento3", "pagamento4", "pagamento5"] as AcaoDoCaixa[])[i];
}


// ─── Quantidade do carrinho pelo teclado (30/12/2026) ─────────────────────

/** O item que a tecla move, entre os do carrinho (na ordem da tela). Sem
 *  escolha (ou com a escolha fora do carrinho) começa pelo último. Não dá a
 *  volta: no primeiro, ↑ fica no primeiro. */
export function moverEscolha(ids: string[], atual: string | null | undefined, passo: number): string | null {
  if (!ids.length) return null;
  const i = atual != null ? ids.indexOf(atual) : -1;
  if (i < 0) return ids[ids.length - 1];
  return ids[Math.max(0, Math.min(ids.length - 1, i + passo))];
}

/** A escolha que vale agora: a guardada, se o item ainda está no carrinho;
 *  senão o último item. */
export function escolhaValida(ids: string[], atual: string | null | undefined): string | null {
  if (atual != null && ids.includes(atual)) return atual;
  return ids.length ? ids[ids.length - 1] : null;
}

/** O item que acabou de entrar ou ganhou quantidade (o bipe, o clique na
 *  grade, o Enter da busca). Fica escolhido sozinho. Nenhum: null. */
export function itemQueEntrou(
  antes: { productId: string; qty: number }[],
  depois: { productId: string; qty: number }[],
): string | null {
  const qtd = new Map(antes.map(i => [i.productId, Number(i.qty) || 0]));
  let achado: string | null = null;
  for (const i of depois) {
    const a = qtd.get(i.productId);
    if (a === undefined || (Number(i.qty) || 0) > a) achado = i.productId;
  }
  return achado;
}

/** O que o + / − faz no item:
 *  - "passo": soma ou tira 1 (o stepper de sempre);
 *  - "digitar": a quantidade se digita (metro, m², kg, milheiro): o + / −
 *    abre o campo da quantidade com o número selecionado;
 *  - "nada": a linha não tem quantidade (taxa de serviço, couvert) ou o − já
 *    está no 1 (tirar é no F8 duas vezes ou na lixeira). */
export type MudancaDaQuantidade = "passo" | "digitar" | "nada";
export function mudancaDaQuantidade(p: {
  passo: 1 | -1;
  qty: number;
  /** A linha mostra campo decimal ou peças do milheiro (sem − e +). */
  seDigita: boolean;
  /** Taxa de serviço ou couvert da comanda. */
  semQuantidade?: boolean;
}): MudancaDaQuantidade {
  if (p.semQuantidade) return "nada";
  if (p.seDigita) return "digitar";
  if (p.passo < 0 && (Number(p.qty) || 0) <= 1) return "nada";
  return "passo";
}

/**
 * A guarda do leitor para o + / − do numérico. O leitor de código "digita"
 * em rajada (LIMITE_ENTRE_TECLAS_MS entre teclas); uma pessoa, não.
 *
 * - `tecla(key, agora)`, em captura, para todo caractere: devolve true se ele
 *   continua uma rajada (aí o + / − é parte de um código e não vale). Se havia
 *   um + / − esperando e esta tecla chegou colada nele, ele era o começo de
 *   uma rajada: cancela. Se chegou depois, era gente: executa já.
 * - `esperar(executar, agora)`: guarda o + / − por `esperaMs`; sem tecla
 *   colada atrás dele, executa.
 */
export function criarEsperaDoLeitor(esperaMs: number = OCIOSO_MS, limiteMs: number = LIMITE_ENTRE_TECLAS_MS) {
  const det = criarDetector();
  let pendente: { executar: () => void; em: number; timer: any } | null = null;
  function largar(executa: boolean) {
    const p = pendente;
    pendente = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (executa) p.executar();
  }
  return {
    tecla(key: string, agora: number): boolean {
      if (pendente) largar(agora - pendente.em > limiteMs);
      const continua = det.continua(agora);
      det.tecla(key, agora);
      return continua;
    },
    esperar(executar: () => void, agora: number) {
      largar(false);
      pendente = { executar, em: agora, timer: setTimeout(() => largar(true), esperaMs) };
    },
    cancelar() { largar(false); det.reset(); },
    esperando(): boolean { return !!pendente; },
  };
}
