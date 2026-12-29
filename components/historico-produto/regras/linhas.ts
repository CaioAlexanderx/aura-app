// "Tudo o que entrou e saiu": o texto de cada linha e os filtros.
// Só vira link o que abre aquele acontecimento; o resto é texto.
import type { AcoesDoHistorico, FiltroDasLinhas, LinhaDoHistorico, VendaCurta } from "../tipos";
import { rotaDaVenda, rotaDoCliente, rotaDoPedidoOnline } from "../links";
import { botaoDoMotivo, podeDizerMotivo } from "./acoes";
import { brl, comSinal, contaPorPeca, diaCurto, diaSP, horaCurta, num, pecas as textoDasPecas } from "./textos";

export const FILTROS: Array<[FiltroDasLinhas, string]> = [
  ["tudo", "Tudo"], ["vendas", "Vendas"], ["entradas", "Entradas"], ["devolucoes", "Devoluções"],
  ["saidas", "Outras saídas"], ["mao", "À mão e contagem"], ["canceladas", "Canceladas"],
];

/** Os filtros com a contagem; o que não tem nada some, menos "Tudo". */
export function filtrosComContagem(contagem: Partial<Record<FiltroDasLinhas, number>>): Array<{ chave: FiltroDasLinhas; texto: string }> {
  return FILTROS.filter(([k]) => k === "tudo" || (contagem[k] || 0) > 0)
    .map(([k, t]) => ({ chave: k, texto: t + " · " + num(contagem[k] || 0) }));
}

/** O que a pessoa pode abrir. */
export type Portas = { vendas: boolean; clientes: boolean; pedidos?: boolean };
/** `rotaEmTodas`: o endereço quando o app está em "Todas as lojas", dizendo de que loja é. */
/** `soNaLoja`: a tela não existe em "Todas as lojas"; o app entra na loja antes. */
export type Destino = { texto: string; rota: string; rotaEmTodas: string; loja: string | null; soNaLoja?: boolean };
export function destinoDaVenda(id: string, loja: string | null, texto = "Abrir a venda"): Destino {
  return { texto, rota: rotaDaVenda(id), rotaEmTodas: rotaDaVenda(id, loja), loja };
}
function destinoDoPedido(id: string, loja: string | null): Destino {
  const rota = rotaDoPedidoOnline(id);
  return { texto: "Abrir o pedido", rota, rotaEmTodas: rota, loja, soNaLoja: true };
}
/** Onde abre cada compra de "Quem comprou", "Quem vendeu" e "Última venda"; null = a pessoa não abre essa tela. */
export function destinoDaCompra(v: VendaCurta, portas: Portas): Destino | null {
  if (v.pedido) return portas.pedidos ? destinoDoPedido(v.id, v.loja) : null;
  return portas.vendas ? destinoDaVenda(v.id, v.loja) : null;
}
export function destinoDoCliente(id: string, loja: string | null, nome: string): Destino {
  return { texto: nome, rota: rotaDoCliente(id), rotaEmTodas: rotaDoCliente(id), loja };
}

export type LinhaPronta = {
  id: string;
  /** A venda, a devolução ou o pedido desta linha: serve para destacar a de onde a pessoa veio. */
  vendas: string[];
  quando: string;
  titulo: string;
  sub: string;
  pecas: string;
  tom: "entrou" | "saiu" | "aviso" | "neutro";
  ficou: string;
  quem: string;
  valor: string;
  extra: string;
  cliente: { nome: string; destino: Destino | null } | null;
  destino: Destino | null;
  aviso: boolean;
  /** "Dizer o que houve" / "Dizer de onde veio"; null = esta linha não aceita, ou o servidor ainda não faz. */
  dizer: { texto: string; aria: string; linha: LinhaDoHistorico } | null;
};

const JUNTAS = "várias cores e tamanhos";
type Texto = { titulo: string; verbo: string };

/** O nome de cada coisa que mexe no estoque e o verbo de quem fez. */
export function nomeDaLinha(l: LinhaDoHistorico): Texto {
  const nv = l.venda && l.venda.numero != null ? " nº " + l.venda.numero : "";
  const nd = l.devolucao && l.devolucao.numero != null ? " nº " + l.devolucao.numero : "";
  const np = l.pedido && l.pedido.numero ? " nº " + l.pedido.numero : "";
  const daVenda = nv ? " da venda" + nv : "";
  switch (l.tipo) {
    case "venda": return { titulo: "Venda" + nv, verbo: "vendeu" };
    case "venda_item_incluido": return { titulo: "Item incluído na venda" + nv, verbo: "incluiu" };
    case "venda_item_tirado": return { titulo: "Item tirado da venda" + nv, verbo: "tirou" };
    case "venda_cancelada": return { titulo: "Venda" + nv + " cancelada", verbo: "cancelou" };
    case "venda_em_kit": return { titulo: (l.pedido && !l.venda ? "Pedido" + np + " da loja online" : "Venda" + nv) + ", dentro de um kit", verbo: "vendeu" };
    case "pedido_online": return { titulo: "Pedido" + np + " da loja online", verbo: "vendeu" };
    case "pedido_online_cancelado": return { titulo: "Pedido" + np + " da loja online cancelado", verbo: "cancelou" };
    case "entrada": return { titulo: "Entrada de mercadoria", verbo: "lançou" };
    case "cadastro": return { titulo: "Cadastro do produto", verbo: "cadastrou" };
    case "transferencia_entrada": return { titulo: "Veio" + (l.outraLoja ? " de " + l.outraLoja : " de outra loja"), verbo: "transferiu" };
    case "transferencia_saida": return { titulo: "Foi para " + (l.outraLoja || "outra loja"), verbo: "transferiu" };
    case "unificado": return { titulo: "Cadastros unificados", verbo: "unificou" };
    case "kit_montado": return { titulo: "Kit montado", verbo: "montou" };
    case "kit_desmontado": return { titulo: "Kit desmontado", verbo: "desmontou" };
    case "devolucao": return { titulo: "Devolução" + (daVenda || nd), verbo: "recebeu" };
    case "troca_entrada": return { titulo: "Voltou na troca" + (daVenda || nd), verbo: "recebeu" };
    case "troca_saida": return { titulo: "Saiu na troca" + nd, verbo: "trocou" };
    case "devolucao_desfeita": return { titulo: "Devolução" + nd + " desfeita", verbo: "desfez" };
    case "saida_registrada": return { titulo: l.desfeita ? "Saída desfeita" : "Saída registrada", verbo: "registrou" };
    case "lote_baixado": case "saida": return { titulo: "Saída registrada", verbo: "registrou" };
    case "condicional_baixada": return { titulo: "Saiu em condicional", verbo: "registrou" };
    case "usado_no_servico": return { titulo: "Usado em serviço", verbo: "registrou" };
    case "contagem": return { titulo: l.desfeita ? "Contagem desfeita" : "Contagem", verbo: "contou" };
    case "grade": return { titulo: "Cores e tamanhos mudados", verbo: "mudou" };
    case "mudado_a_mao": return { titulo: "Mudado à mão", verbo: "mudou" };
    default: break;
  }
  // Tipo que esta versão do app não conhece: vale o grupo.
  if (l.grupo === "vendas" || l.grupo === "canceladas") return { titulo: "Venda" + nv, verbo: "vendeu" };
  if (l.grupo === "devolucoes") return { titulo: "Devolução" + (daVenda || nd), verbo: "recebeu" };
  if (l.grupo === "entradas") return { titulo: "Entrada de mercadoria", verbo: "lançou" };
  if (l.grupo === "saidas") return { titulo: "Saída registrada", verbo: "registrou" };
  return { titulo: "Mudado à mão", verbo: "mudou" };
}

export function variacaoDaLinha(l: LinhaDoHistorico): string {
  return l.variacoes.length > 1 ? JUNTAS : l.variacoes.length ? l.variacoes[0].rotulo : "";
}

/** A devolução e a troca abrem a própria folha; o resto, a venda ou o pedido da loja online. Entrada ainda não tem endereço próprio. */
function destinoDaLinha(l: LinhaDoHistorico, portas: Portas): Destino | null {
  if (l.restrita) return null;
  if (l.pedido && !l.venda && !l.devolucao) {
    return portas.pedidos ? destinoDoPedido(l.pedido.id, l.loja) : null;
  }
  if (!portas.vendas) return null;
  if (l.devolucao) return destinoDaVenda(l.devolucao.id, l.loja, /^troca/.test(l.tipo) ? "Abrir a troca" : "Abrir a devolução");
  return l.venda ? destinoDaVenda(l.venda.id, l.loja) : null;
}

export function prepararLinha(l: LinhaDoHistorico, p: { portas: Portas; lojaDe: (id: string | null) => string | null; acoes?: AcoesDoHistorico | null; unidade?: string | null }): LinhaPronta {
  const { titulo, verbo } = nomeDaLinha(l);
  const variacao = variacaoDaLinha(l);
  const partes: string[] = [];
  let valor = l.valor != null ? brl(l.valor) : "";
  let extra = "";

  if (l.tipo === "entrada") {
    partes.push(l.notaFiscal ? "Nota " + l.notaFiscal : "", l.fornecedor || "");
    if (!l.notaFiscal && !l.fornecedor) partes.push(variacao);
    if (l.custoUnitario != null) valor = brl(l.custoUnitario) + " cada";
  } else if (l.tipo === "cadastro") {
    partes.push("Estoque inicial");
  } else if (l.grupo === "mao") {
    const mudou = l.de != null && l.para != null && l.de !== l.para ? "de " + num(l.de) + " para " + num(l.para) : "";
    if (l.pecas === 0 && l.tipo === "contagem" && !l.desfeita) partes.push(variacao, "Bateu com a Aura");
    else partes.push(variacao, mudou, l.semMotivo ? "sem motivo" : l.motivo || "", l.recado || "");
  } else {
    partes.push(variacao, l.kit ? "kit " + l.kit : "", l.semMotivo ? "sem motivo" : l.motivo || l.observacao || "", l.recado || "");
    if (l.noLugar) partes.push(textoNoLugar(l, p.unidade));
    if (l.cancelada) partes.push("venda cancelada depois");
    if (l.grupo === "vendas" && l.cliente === null && !l.restrita) partes.push("sem cliente identificado");
    if (l.semEstoque) partes.push("não mexeu no estoque");
    if (!valor && l.grupo === "saidas" && l.custo != null) valor = "custo " + brl(l.custo);
    if (l.lucro != null && (l.tipo === "venda" || l.tipo === "pedido_online")) extra = "lucro " + brl(l.lucro);
  }
  if (l.restrita) partes.push("em outra loja");
  else { const loja = p.lojaDe(l.loja); if (loja) partes.push(loja); }

  const quem = l.quem || (l.grupo === "vendas" && l.venda ? l.venda.vendedor : null);
  return {
    id: l.id,
    vendas: [l.venda?.id, l.devolucao?.id, l.pedido?.id].filter(Boolean) as string[],
    quando: diaCurto(l.quando) + " · " + horaCurta(l.quando),
    titulo,
    sub: partes.filter(Boolean).join(" · "),
    pecas: comSinal(l.pecas),
    tom: l.semMotivo ? "aviso" : l.pecas > 0 ? "entrou" : l.pecas < 0 ? "saiu" : "neutro",
    ficou: l.ficou != null ? "ficou com " + num(l.ficou) : "",
    quem: quem ? verbo + " " + quem : "",
    valor, extra,
    cliente: l.cliente ? { nome: l.cliente.nome, destino: l.cliente.id && p.portas.clientes ? destinoDoCliente(l.cliente.id, l.loja, l.cliente.nome) : null } : null,
    destino: destinoDaLinha(l, p.portas),
    aviso: l.semMotivo,
    dizer: podeDizerMotivo(l, { acoes: p.acoes || null })
      ? { texto: botaoDoMotivo(l.pecas), aria: botaoDoMotivo(l.pecas) + ": " + [titulo, variacao, diaCurto(l.quando)].filter(Boolean).join(", "), linha: l } : null,
  };
}

/** A venda lançada depois: "lançada hoje, no lugar de uma mudança à mão". */
export function textoNoLugar(l: LinhaDoHistorico, unidade?: string | null): string {
  if (!l.noLugar) return "";
  const { lancadaEm, pecas } = l.noLugar;
  const total = Math.abs(l.pecas);
  // Na data da própria venda (a mudança é de antes do período), o dia não se repete.
  const lancada = lancadaEm && diaSP(lancadaEm) !== diaSP(l.quando) ? "lançada " + (diaSP(lancadaEm) === diaSP(new Date().toISOString()) ? "hoje" : "em " + diaCurto(lancadaEm)) + ", " : "";
  const quantas = pecas != null && total > 1 && pecas < total ? num(pecas) + (contaPorPeca(unidade) ? " das " : " de ") + textoDasPecas(total, unidade) + " " : "";
  return lancada + quantas + "no lugar de uma mudança à mão";
}

/** "Venda nº 1290 · 06/12"; na loja online, "Pedido nº 0012 · 06/12". */
export function eloDaVenda(v: VendaCurta): { texto: string; dia: string; aria: string } {
  const dia = diaCurto(v.quando);
  if (v.pedido) {
    const texto = v.pedido.numero ? "Pedido nº " + v.pedido.numero : "Pedido da loja online";
    return { texto, dia, aria: "Abrir o p" + texto.slice(1) + (v.pedido.numero ? " da loja online" : "") + ", de " + dia };
  }
  const texto = v.numero != null ? "Venda nº " + v.numero : "Venda";
  return { texto, dia, aria: "Abrir a " + texto.charAt(0).toLowerCase() + texto.slice(1) + ", de " + dia };
}
