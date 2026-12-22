// ============================================================
// AURA. — Regras puras da tela Para conferir (ap-34)
//
// Sem React e sem rede: em que aba cada pendência entra, o texto de cada
// cartão (título, detalhe, ícone, ação) e a linha de baixo da venda
// ("Venda nº 4.812 · Caixa 1 · hoje 15:04 · Loja Centro").
//
// Os códigos vêm do servidor (sync_ops.pendencias, contrato do modo offline,
// seções 3 e 5). Código que esta versão do app não conhece vira um cartão
// genérico ("Algo para conferir nesta venda"), nunca some nem quebra a tela.
//
// Um cartão é uma OPERAÇÃO (uma venda que chegou do computador do caixa), com
// uma ou mais pendências; o "Conferido" vale para a operação inteira.
// ============================================================
import type { ItemParaConferir, Pendencia } from "@/services/paraConferirApi";

export type Categoria = "estoque" | "preco" | "pagamento" | "crediario" | "clientes" | "produtos" | "caixa" | "outros" | "nao_enviadas";
export type Aba = "todos" | Categoria | "conferidos";
export type Tom = "aviso" | "erro" | "acento" | "sync";

export type TextoDaPendencia = {
  titulo: string;
  detalhe: string | null;
  /** Texto curto do quadradinho à esquerda ("−1", "R$", "C", "!"). */
  icone: string;
  tom: Tom;
  /** Instrução que pede ação de alguém (fica em destaque no cartão). */
  instrucao: string | null;
  /** Atalho para a tela que resolve. */
  acao: { rotulo: string; rota: string } | null;
};

const CATEGORIA: Record<string, Categoria> = {
  ESTOQUE_NEGATIVO: "estoque",
  PRECO_DIVERGENTE: "preco",
  PROMOCAO_VENCIDA: "preco",
  PAGAMENTO_DIVERGENTE: "pagamento",
  LIMITE_CREDIARIO: "crediario",
  CLIENTE_BLOQUEADO: "crediario",
  CREDITO_A_FAVOR_NAO_USADO: "crediario",
  PARCELAS_ACIMA_DO_MAXIMO: "crediario",
  CREDIARIO_SEM_CLIENTE: "crediario",
  CLIENTE_APAGADO: "clientes",
  CLIENTE_INDISPONIVEL: "clientes",
  CLIENTE_JUNTADO: "clientes",
  CLIENTE_PARECIDO: "clientes",
  CLIENTE_DADO_INVALIDO: "clientes",
  CLIENTE_LOCAL_DESCONHECIDO: "clientes",
  PRODUTO_APAGADO: "produtos",
  PRODUTO_INDISPONIVEL: "produtos",
  VARIANTE_APAGADA: "produtos",
  FUNCIONARIO_APAGADO: "outros",
  FUNCIONARIO_INDISPONIVEL: "outros",
  VENDA_ONLINE_PARECIDA: "outros",
  RELOGIO: "outros",
  REJEITADA: "nao_enviadas",
  // ap-37: caixa aberto, sangria e suprimento sem internet (Aura-backend caixaOffline.js).
  CAIXA_JUNTADO: "caixa",
  CAIXA_SOBREPOSTO: "caixa",
  CAIXA_DESLIGADO: "caixa",
  CAIXA_DADO_INVALIDO: "caixa",
  SESSAO_FECHADA: "caixa",
  SANGRIA_ACIMA_DO_CAIXA: "caixa",
  SESSAO_LOCAL_DESCONHECIDA: "caixa",
  MOVIMENTO_SEM_SESSAO: "caixa",
  // ap-37: entrada/ajuste de estoque offline de quem não grava estoque (estoqueOffline.js).
  SEM_PERMISSAO_ESTOQUE: "estoque",
  CUSTO_NAO_APLICADO: "estoque",
};

/** Ordem das abas (as de categoria só aparecem com algo dentro). */
export const ABAS: { aba: Aba; rotulo: string }[] = [
  { aba: "todos", rotulo: "Todos" },
  { aba: "estoque", rotulo: "Estoque negativo" },
  { aba: "preco", rotulo: "Preço" },
  { aba: "pagamento", rotulo: "Pagamento" },
  { aba: "crediario", rotulo: "Crediário" },
  { aba: "clientes", rotulo: "Clientes" },
  { aba: "produtos", rotulo: "Produtos apagados" },
  { aba: "caixa", rotulo: "Caixa" },
  { aba: "outros", rotulo: "Outros" },
  { aba: "nao_enviadas", rotulo: "Não enviadas" },
  { aba: "conferidos", rotulo: "Conferidos" },
];

/** O que pede ação de alguém vem primeiro no cartão. */
const PRIORIDADE = [
  "REJEITADA", "CREDIARIO_SEM_CLIENTE", "PAGAMENTO_DIVERGENTE", "LIMITE_CREDIARIO", "CLIENTE_BLOQUEADO",
  "CREDITO_A_FAVOR_NAO_USADO", "PARCELAS_ACIMA_DO_MAXIMO", "ESTOQUE_NEGATIVO", "PRECO_DIVERGENTE", "PROMOCAO_VENCIDA",
  "VENDA_ONLINE_PARECIDA", "PRODUTO_APAGADO", "VARIANTE_APAGADA", "PRODUTO_INDISPONIVEL",
  // ap-37: o que pede lançamento à mão vem antes do que só informa.
  "MOVIMENTO_SEM_SESSAO", "SEM_PERMISSAO_ESTOQUE", "SANGRIA_ACIMA_DO_CAIXA", "SESSAO_FECHADA", "CAIXA_JUNTADO",
  "CAIXA_SOBREPOSTO", "SESSAO_LOCAL_DESCONHECIDA", "CAIXA_DADO_INVALIDO", "CAIXA_DESLIGADO", "CUSTO_NAO_APLICADO",
];

export function categoriaDe(tipo: string): Categoria {
  return CATEGORIA[tipo] || "outros";
}

export function categoriasDoItem(item: ItemParaConferir): Set<Categoria> {
  const s = new Set<Categoria>();
  for (const p of item.pendencias || []) s.add(categoriaDe(p.tipo));
  if (s.size === 0) s.add(item.status === "rejeitada" ? "nao_enviadas" : "outros");
  return s;
}

export function ordenarPendencias(lista: Pendencia[]): Pendencia[] {
  const peso = (t: string) => { const i = PRIORIDADE.indexOf(t); return i < 0 ? PRIORIDADE.length : i; };
  return (lista || []).slice().sort((a, b) => peso(a.tipo) - peso(b.tipo));
}

/**
 * As pendências do cartão, na ordem. O "crediário sem cliente" já explica que
 * a cliente sumiu: a linha "cliente apagada" da mesma venda sai (repetiria).
 */
export function pendenciasParaMostrar(item: ItemParaConferir): Pendencia[] {
  let lista = (item.pendencias || []).slice();
  if (lista.length === 0) lista = [{ tipo: item.status === "rejeitada" ? "REJEITADA" : "?" }];
  if (lista.some((p) => p.tipo === "CREDIARIO_SEM_CLIENTE")) {
    lista = lista.filter((p) => p.tipo !== "CLIENTE_APAGADO" && p.tipo !== "CLIENTE_INDISPONIVEL");
  }
  return ordenarPendencias(lista);
}

/** Contagem por aba a partir da contagem por tipo do servidor (uma operação conta uma vez por tipo). */
export function contagemPorAba(porTipo: Record<string, number> | null | undefined): Partial<Record<Categoria, number>> {
  const out: Partial<Record<Categoria, number>> = {};
  for (const [tipo, n] of Object.entries(porTipo || {})) {
    const c = categoriaDe(tipo);
    out[c] = (out[c] || 0) + (Number(n) || 0);
  }
  return out;
}

export function itemNaAba(item: ItemParaConferir, aba: Aba): boolean {
  if (aba === "todos" || aba === "conferidos") return true;
  return categoriasDoItem(item).has(aba);
}

// ── formatos ────────────────────────────────────────────────────────
export function brl(n: unknown): string {
  const v = Number(n);
  return "R$ " + (Number.isFinite(v) ? v : 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Quantidade sem ",000": 2, 1,5. Negativo com o sinal de menos tipográfico. */
export function qtd(n: unknown): string {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  const s = Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  return v < 0 ? "−" + s : s;
}

export function numeroDaVenda(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(Number(n))) return null;
  return Number(n).toLocaleString("pt-BR");
}

const HORA = 60 * 60 * 1000;
const FUSO_SP = -3 * HORA;

function partesSP(t: number) {
  const d = new Date(t + FUSO_SP);
  return { dia: d.getUTCDate(), mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear(), h: d.getUTCHours(), m: d.getUTCMinutes() };
}

/** "hoje 15:04", "ontem 18:10", "12/12 14:41" (horário de São Paulo). */
export function quando(iso: string | null | undefined, agora: number = Date.now()): string {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return "—";
  const p = partesSP(t);
  const hoje = partesSP(agora);
  const ontem = partesSP(agora - 24 * HORA);
  const hm = String(p.h).padStart(2, "0") + ":" + String(p.m).padStart(2, "0");
  const mesmo = (a: any) => a.dia === p.dia && a.mes === p.mes && a.ano === p.ano;
  if (mesmo(hoje)) return "hoje " + hm;
  if (mesmo(ontem)) return "ontem " + hm;
  return String(p.dia).padStart(2, "0") + "/" + String(p.mes).padStart(2, "0") + " " + hm;
}

// ── textos ──────────────────────────────────────────────────────────
const MOTIVOS_DA_RECUSA: Record<string, string> = {
  PRODUTO_INVALIDO: "Tinha um produto que não é desta loja",
  VARIANTE_INVALIDA: "Tinha uma variação que não é do produto",
  CUPOM_OFFLINE: "Usou cupom de desconto sem internet",
  OP_ID_REUSED: "O computador mandou duas vendas diferentes com o mesmo código",
  PAYLOAD_INVALIDO: "A venda chegou incompleta do computador",
  CLIENTE_INVALIDO: "A cliente não é desta loja",
};

const ROTA_ESTOQUE = "/estoque";
const ROTA_CLIENTES = "/clientes";
const ROTA_CREDIARIO = "/crediario";
const ROTA_CAIXA = "/pdv";
/** ap-37: histórico e sessões do caixa. */
const ROTA_SESSOES_DO_CAIXA = "/caixa";

// ap-37: movimentos do caixa como o servidor manda ("sangria" | "suprimento").
function nomeDoMovimento(m: unknown, maiuscula = true): string {
  const s = m === "suprimento" ? "reforço de troco" : m === "sangria" ? "retirada" : "movimento do caixa";
  return maiuscula ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
function horaCurtaSP(iso: unknown, agora: number): string {
  return typeof iso === "string" && iso ? quando(iso, agora) : "—";
}
// ap-37: estoque offline (estoqueOffline.js): operacao "entrada" | "ajuste".
function nomeDaOperacaoDeEstoque(o: unknown): string {
  return o === "ajuste" ? "Ajuste de estoque" : o === "entrada" ? "Entrada de mercadoria" : "Movimento de estoque";
}

function nomeDoProduto(p: Pendencia): string {
  return (typeof p.nome === "string" && p.nome.trim()) || "Um produto";
}
function nomeDaCliente(p: Pendencia, item?: ItemParaConferir): string {
  return (typeof p.cliente_nome === "string" && p.cliente_nome.trim())
    || (item && item.venda && item.venda.cliente_nome) || "A cliente";
}

// ap-13a: campos do cadastro de cliente como o servidor manda (cliente.criar).
const CAMPO_DA_CLIENTE: Record<string, string> = {
  nome: "nome", telefone: "telefone", email: "e-mail", cpf: "CPF/CNPJ", cpf_cnpj: "CPF/CNPJ", nascimento: "data de nascimento",
};
const CRITERIO_DA_JUNCAO: Record<string, string> = {
  cpf_cnpj: "Mesmo CPF/CNPJ", telefone: "Mesmo telefone", email: "Mesmo e-mail",
};
function campoDaCliente(c: unknown): string {
  return CAMPO_DA_CLIENTE[String(c)] || String(c || "dado");
}
function entreAspas(v: unknown): string {
  return v === null || v === undefined || v === "" ? "vazio" : "“" + String(v) + "”";
}
/** "telefone: no computador “11 98888-0002”, no cadastro “(11) 99999-0001”". */
function diferencasDaJuncao(lista: unknown): string | null {
  if (!Array.isArray(lista) || !lista.length) return null;
  return lista
    .filter((d) => d && typeof d === "object")
    .map((d: any) => campoDaCliente(d.campo) + ": no computador " + entreAspas(d.aparelho) + ", no cadastro " + entreAspas(d.servidor))
    .join("; ");
}

export function textoDaPendencia(p: Pendencia, item?: ItemParaConferir, agora: number = Date.now()): TextoDaPendencia {
  const base = { detalhe: null, instrucao: null, acao: null } as const;
  switch (p.tipo) {
    case "ESTOQUE_NEGATIVO":
      return {
        ...base,
        titulo: nomeDoProduto(p) + " ficou com estoque " + qtd(p.saldo_depois),
        detalhe: (Number(p.quantidade) === 1 ? "Saiu 1" : "Saíram " + qtd(p.quantidade)) + " nesta venda; tinha " + qtd(p.saldo_antes) + " quando ela chegou. Lance a entrada ou conte a prateleira.",
        icone: qtd(p.saldo_depois), tom: "aviso",
        acao: { rotulo: "Abrir estoque", rota: ROTA_ESTOQUE },
      };
    case "PRECO_DIVERGENTE": {
      const vendido = p.preco_venda ?? p.preco_unit ?? p.vendido_por;
      const cadastro = p.preco_cadastro ?? p.preco_atual;
      return {
        ...base,
        titulo: vendido != null && cadastro != null
          ? nomeDoProduto(p) + " vendido por " + brl(vendido) + "; o cadastro diz " + brl(cadastro)
          : nomeDoProduto(p) + " foi vendido com preço diferente do cadastro",
        detalhe: "O preço mudou enquanto o computador estava sem internet. A venda ficou com o preço que a cliente viu.",
        icone: "R$", tom: "aviso",
      };
    }
    case "PROMOCAO_VENCIDA":
      return { ...base, titulo: nomeDoProduto(p) + " saiu com uma promoção já vencida", detalhe: "A venda ficou com o preço da promoção.", icone: "%", tom: "aviso" };
    case "PAGAMENTO_DIVERGENTE": {
      const dif = Number(p.diferenca) || 0;
      return {
        ...base,
        titulo: "Pagamento de " + brl(p.pago) + " para uma venda de " + brl(p.total),
        detalhe: "Diferença de " + brl(Math.abs(dif)) + (dif > 0 ? " a mais" : " a menos") + ". Confira o caixa com o Financeiro.",
        icone: "R$", tom: "aviso",
      };
    }
    case "LIMITE_CREDIARIO":
      return {
        ...base,
        titulo: nomeDaCliente(p, item) + " passou " + brl(p.excedente) + " do limite do crediário",
        detalhe: "Limite " + brl(p.limite) + " · compra a prazo de " + brl(p.valor) + " · deve " + brl(p.saldo_depois) + " agora. O computador usava o limite que tinha guardado.",
        icone: "C", tom: "acento",
        acao: { rotulo: "Abrir crediário", rota: ROTA_CREDIARIO },
      };
    case "CLIENTE_BLOQUEADO":
      return {
        ...base,
        titulo: nomeDaCliente(p, item) + " comprou a prazo com o crédito bloqueado",
        detalhe: (p.motivo ? "Motivo do bloqueio: " + p.motivo + ". " : "") + "O crediário foi lançado; decida se mantém.",
        icone: "C", tom: "acento",
        acao: { rotulo: "Abrir crediário", rota: ROTA_CREDIARIO },
      };
    case "CREDITO_A_FAVOR_NAO_USADO":
      return {
        ...base,
        titulo: nomeDaCliente(p, item) + " tinha " + brl(p.saldo_a_favor) + " de crédito a favor e comprou a prazo",
        detalhe: "A compra de " + brl(p.valor_crediario) + " foi para o crediário sem usar o crédito. Veja se vale abater.",
        icone: "C", tom: "acento",
        acao: { rotulo: "Abrir crediário", rota: ROTA_CREDIARIO },
      };
    case "PARCELAS_ACIMA_DO_MAXIMO":
      return {
        ...base,
        titulo: "Venda em " + (p.parcelas ?? "?") + "× passou do máximo de " + (p.maximo ?? "?") + "× da loja",
        detalhe: "As parcelas foram gravadas como foram combinadas no caixa.",
        icone: "C", tom: "acento",
        acao: { rotulo: "Abrir crediário", rota: ROTA_CREDIARIO },
      };
    case "CREDIARIO_SEM_CLIENTE": {
      const parc = Number(p.parcelas) > 1 ? " em " + p.parcelas + "×" : "";
      return {
        titulo: "Crediário de " + brl(p.valor) + " ficou sem cliente",
        detalhe: "A cliente desta venda não existe mais no sistema (ou a venda chegou sem cliente). A venda entrou, mas o valor a prazo não foi lançado em ficha nenhuma.",
        instrucao: "Alguém precisa lançar à mão os " + brl(p.valor) + parc + " no crediário da cliente certa. Até isso ser feito, esse valor não está sendo cobrado de ninguém.",
        icone: "!", tom: "erro",
        acao: { rotulo: "Abrir crediário", rota: ROTA_CREDIARIO },
      };
    }
    case "CLIENTE_APAGADO":
      return { ...base, titulo: "A cliente desta venda foi apagada antes de a venda chegar", detalhe: "A venda entrou sem cliente.", icone: "C?", tom: "sync" };
    case "CLIENTE_INDISPONIVEL":
      return { ...base, titulo: "A cliente desta venda não está mais disponível nesta loja", detalhe: "Era de outra loja do grupo, que deixou de compartilhar. A venda entrou sem cliente.", icone: "C?", tom: "sync" };
    // ap-13a: payloads de Aura-backend src/services/sync/clienteOffline.js.
    case "CLIENTE_JUNTADO": {
      // { customer_local_id, customer_id, criterio, diferencas: [{ campo, aparelho, servidor }] } (+ cliente_nome da lista)
      const criterio = CRITERIO_DA_JUNCAO[String(p.criterio)] || null;
      const difs = diferencasDaJuncao(p.diferencas);
      return {
        ...base,
        titulo: "Cliente cadastrada sem internet foi juntada com " + (p.cliente_nome ? "“" + p.cliente_nome + "”" : "uma que já existia"),
        detalhe: [
          criterio ? criterio + "." : null,
          difs ? "Diferente do cadastro: " + difs + "." : null,
          "O cadastro não foi mudado; corrija à mão se o do computador estiver certo.",
        ].filter(Boolean).join(" "),
        icone: "2→1", tom: "sync",
        acao: { rotulo: "Abrir clientes", rota: ROTA_CLIENTES },
      };
    }
    case "CLIENTE_PARECIDO": {
      // { customer_local_id, customer_id (o cadastro novo), parecido_com, criterio }
      const criterio = CRITERIO_DA_JUNCAO[String(p.criterio)] || "Contato igual";
      return {
        ...base,
        titulo: (p.cliente_nome ? "“" + p.cliente_nome + "”" : "Cliente cadastrada sem internet") + " parece com uma cliente que já existia",
        detalhe: criterio + ", mas não deu para ter certeza de que é a mesma pessoa: foi criado um cadastro novo. Se for a mesma, junte em Clientes > duplicados.",
        icone: "≈", tom: "sync",
        acao: { rotulo: "Abrir clientes", rota: ROTA_CLIENTES },
      };
    }
    case "CLIENTE_DADO_INVALIDO": {
      // { customer_local_id, campo, valor, motivo }
      const campo = campoDaCliente(p.campo);
      const semNome = p.campo === "nome";
      return {
        ...base,
        titulo: semNome
          ? "Cliente cadastrada sem internet chegou sem nome"
          : "O " + campo + " da cliente cadastrada sem internet não foi aceito",
        detalhe: semNome
          ? "Ficou como “Cliente sem nome”. Complete o cadastro em Clientes."
          : "Veio " + entreAspas(p.valor) + (p.motivo ? " (" + String(p.motivo).replace(/\.$/, "") + ")" : "") + ". A cliente foi cadastrada sem esse dado.",
        icone: "C!", tom: "aviso",
        acao: { rotulo: "Abrir clientes", rota: ROTA_CLIENTES },
      };
    }
    case "CLIENTE_LOCAL_DESCONHECIDO":
      // { customer_local_id } (+ customer_id e resolvida_em quando o cadastro chegou depois)
      if (p.resolvida_em || p.customer_id) {
        return {
          ...base,
          titulo: "A venda chegou antes do cadastro da cliente" + (p.cliente_nome ? " “" + p.cliente_nome + "”" : ""),
          detalhe: "O cadastro chegou depois e a venda já foi ligada a ela.",
          icone: "C✓", tom: "sync",
        };
      }
      return {
        ...base,
        titulo: "A venda chegou antes do cadastro da cliente feito sem internet",
        detalhe: "A venda entrou sem cliente. Quando o cadastro chegar do computador, ela é ligada sozinha.",
        icone: "C?", tom: "sync",
      };
    case "PRODUTO_APAGADO":
      return {
        ...base,
        titulo: nomeDoProduto(p) + " foi apagado antes de a venda chegar",
        detalhe: (p.quantidade != null ? qtd(p.quantidade) + "× entrou" : "Entrou") + " na venda sem ligação com o cadastro, sem baixar estoque.",
        icone: "!", tom: "aviso",
      };
    case "PRODUTO_INDISPONIVEL":
      return {
        ...base,
        titulo: nomeDoProduto(p) + " não está mais disponível nesta loja",
        detalhe: "Era de outra loja do grupo, que deixou de compartilhar. Entrou na venda sem baixar estoque.",
        icone: "!", tom: "aviso",
      };
    case "VARIANTE_APAGADA":
      return {
        ...base,
        titulo: "A variação vendida de " + nomeDoProduto(p) + " foi apagada antes de a venda chegar",
        detalhe: "Entrou na venda sem baixar estoque.",
        icone: "!", tom: "aviso",
      };
    case "FUNCIONARIO_APAGADO":
    case "FUNCIONARIO_INDISPONIVEL":
      return {
        ...base,
        titulo: p.tipo === "FUNCIONARIO_APAGADO" ? "A vendedora desta venda foi apagada" : "A vendedora desta venda foi para outra loja",
        detalhe: "A venda entrou sem vendedora: confira a comissão.",
        icone: "V?", tom: "sync",
      };
    case "VENDA_ONLINE_PARECIDA": {
      const n = numeroDaVenda(p.sale_number);
      return {
        ...base,
        titulo: "Parecida com " + (n ? "a venda nº " + n : "uma venda") + " feita com internet",
        detalhe: "As duas entraram. Veja se não é a mesma venda registrada duas vezes.",
        icone: "2×", tom: "sync",
      };
    }
    case "RELOGIO":
      return {
        ...base,
        titulo: "O relógio do computador estava errado",
        detalhe: "A venda ficou com a hora em que chegou (" + quando(p.recebido_em, agora) + "), não com a do computador (" + quando(p.feito_em, agora) + ").",
        icone: "h", tom: "sync",
      };
    // ap-37: caixa sem internet (Aura-backend src/services/sync/caixaOffline.js).
    case "CAIXA_JUNTADO":
      // { sessao_local_id, sessao_id, aberta_em, troco_aparelho, troco_sessao }
      return {
        ...base,
        titulo: "Caixa aberto sem internet entrou no caixa que já estava aberto",
        detalhe: "O caixa já estava aberto desde " + horaCurtaSP(p.aberta_em, agora) + " (troco " + brl(p.troco_sessao) + "). O troco de " + brl(p.troco_aparelho) + " deste computador não foi somado.",
        instrucao: "Se são duas gavetas, lance o troco deste computador como reforço de troco. Se é a mesma gaveta, nada a fazer.",
        icone: "2→1", tom: "sync",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    case "CAIXA_SOBREPOSTO":
      // { sessao_local_id, feito_em, aberta_em }
      return {
        ...base,
        titulo: "Caixa aberto sem internet antes do último fechamento",
        detalhe: "Foi aberto às " + horaCurtaSP(p.feito_em, agora) + ", mas outro caixa fechou depois disso. Ficou aberto a partir de " + horaCurtaSP(p.aberta_em, agora) + " para não contar a mesma venda em dois fechamentos.",
        icone: "h", tom: "sync",
        acao: { rotulo: "Ver os caixas", rota: ROTA_SESSOES_DO_CAIXA },
      };
    case "CAIXA_DESLIGADO":
      return {
        ...base,
        titulo: "Caixa aberto sem internet com o controle de caixa desligado na loja",
        detalhe: "A sessão foi aberta assim mesmo, para as vendas dela terem um fechamento. Feche o caixa quando terminar.",
        icone: "!", tom: "aviso",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    case "CAIXA_DADO_INVALIDO":
      // { sessao_local_id, campo, valor }
      return {
        ...base,
        titulo: "O troco do caixa aberto sem internet não foi aceito",
        detalhe: "Veio " + entreAspas(p.valor) + ". O caixa abriu com troco R$ 0,00.",
        instrucao: "Se havia troco na gaveta, lance como reforço de troco.",
        icone: "R$", tom: "aviso",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    case "SESSAO_FECHADA":
      // { movimento, sessao_id, fechada_em, valor }
      return {
        ...base,
        titulo: nomeDoMovimento(p.movimento) + " de " + brl(p.valor) + " chegou depois do fechamento do caixa",
        detalhe: "O caixa fechou " + horaCurtaSP(p.fechada_em, agora) + ". O movimento entrou na sessão dele, mas o relatório do fechamento não muda: confira a diferença da gaveta.",
        icone: "R$", tom: "aviso",
        acao: { rotulo: "Ver os caixas", rota: ROTA_SESSOES_DO_CAIXA },
      };
    case "SANGRIA_ACIMA_DO_CAIXA":
      // { sessao_id, valor, em_caixa }
      return {
        ...base,
        titulo: "Retirada de " + brl(p.valor) + " maior que o dinheiro da gaveta",
        detalhe: "Quando chegou, o sistema via " + brl(p.em_caixa) + " em dinheiro no caixa. A retirada entrou assim mesmo; confira a contagem.",
        icone: "R$", tom: "aviso",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    case "SESSAO_LOCAL_DESCONHECIDA":
      // { movimento, sessao_local_id, sessao_id }
      return {
        ...base,
        titulo: nomeDoMovimento(p.movimento) + " de um caixa que a Aura não conhecia",
        detalhe: "Entrou no caixa que estava aberto quando chegou. Confira se é o caixa certo.",
        icone: "?", tom: "sync",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    case "MOVIMENTO_SEM_SESSAO":
      // { movimento, sessao_local_id, valor, motivo, feito_em }
      return {
        titulo: nomeDoMovimento(p.movimento) + " de " + brl(p.valor) + " não entrou em nenhum caixa",
        detalhe: "Foi feito " + horaCurtaSP(p.feito_em, agora) + (p.motivo ? " (" + String(p.motivo) + ")" : "") + ", mas não havia caixa aberto quando chegou.",
        instrucao: "Lance à mão a " + nomeDoMovimento(p.movimento, false) + " no caixa certo. Até isso ser feito, ela não conta em fechamento nenhum.",
        icone: "!", tom: "erro",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    // ap-37: estoque offline enviado por quem não grava estoque (estoqueOffline.js).
    case "SEM_PERMISSAO_ESTOQUE":
      // { operacao, product_id, variant_id, nome, delta }
      return {
        titulo: nomeDaOperacaoDeEstoque(p.operacao) + " de " + nomeDoProduto(p) + (p.operacao === "entrada" ? " não foi aplicada" : " não foi aplicado"),
        detalhe: "Quem fez no computador não tem permissão para mexer no estoque" + (p.delta != null ? " (" + qtd(p.delta) + ")" : "") + ".",
        instrucao: "Alguém com permissão de Estoque precisa lançar de novo, se estiver certo.",
        icone: "!", tom: "erro",
        acao: { rotulo: "Abrir estoque", rota: ROTA_ESTOQUE },
      };
    case "CUSTO_NAO_APLICADO":
      // { operacao, product_id, variant_id, nome }
      return {
        ...base,
        titulo: "Entrada de " + nomeDoProduto(p) + " entrou sem o custo",
        detalhe: "Quem fez no computador não pode gravar custo. A quantidade entrou; o custo ficou como estava.",
        icone: "R$", tom: "aviso",
        acao: { rotulo: "Abrir estoque", rota: ROTA_ESTOQUE },
      };
    case "REJEITADA": {
      const total = item && item.resumo && item.resumo.total != null ? " de " + brl(item.resumo.total) : "";
      const motivo = (p.code && MOTIVOS_DA_RECUSA[p.code]) || p.mensagem || (p.code ? "Código " + p.code : null);
      const itens = item && item.resumo && item.resumo.itens.length
        ? "Itens: " + item.resumo.itens.map((i) => qtd(i.quantidade ?? 1) + "× " + (i.nome || "produto")).join(", ") + "."
        : null;
      // ap-37: abrir caixa, retirada ou reforço feitos sem internet.
      if (item && (item.tipo === "caixa.abrir" || item.tipo === "caixa.sangria" || item.tipo === "caixa.suprimento")) {
        const oQue = item.tipo === "caixa.abrir" ? "Abertura de caixa feita" : item.tipo === "caixa.sangria" ? "Retirada feita" : "Reforço de troco feito";
        return {
          titulo: oQue + " sem internet não pôde ser " + (item.tipo === "caixa.suprimento" ? "gravado" : "gravada"),
          detalhe: motivo ? motivo + "." : null,
          instrucao: item.tipo === "caixa.abrir"
            ? "Confira se o caixa está aberto. Depois marque como conferido."
            : "Se o dinheiro saiu ou entrou na gaveta, lance de novo no Caixa. Depois marque como conferido.",
          icone: "!", tom: "erro",
          acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
        };
      }
      if (item && item.tipo === "cliente.criar") {
        return {
          titulo: "Cliente cadastrada sem internet não pôde ser gravada",
          detalhe: motivo ? motivo + "." : null,
          instrucao: "Cadastre a cliente de novo em Clientes. Depois marque como conferido.",
          icone: "!", tom: "erro",
          acao: { rotulo: "Abrir clientes", rota: ROTA_CLIENTES },
        };
      }
      return {
        titulo: "Venda" + total + " não pôde ser gravada",
        detalhe: [motivo ? motivo + "." : null, itens].filter(Boolean).join(" ") || null,
        instrucao: "Se a venda aconteceu, registre de novo no Caixa. Depois marque como conferido.",
        icone: "!", tom: "erro",
        acao: { rotulo: "Abrir o Caixa", rota: ROTA_CAIXA },
      };
    }
    default:
      return {
        ...base,
        titulo: "Algo para conferir nesta venda",
        detalhe: "Esta versão do app ainda não sabe descrever este aviso (" + String(p.tipo || "sem código") + "). Abra a venda para conferir.",
        icone: "?", tom: "sync",
      };
  }
}

/** Linha de baixo do cartão: "Venda nº 4.812 · Caixa 1 · hoje 15:04 (sem internet) · Loja Centro". */
export function linhaDaVenda(item: ItemParaConferir, loja?: string | null, agora: number = Date.now()): string {
  const partes: string[] = [];
  const n = item.venda ? numeroDaVenda(item.venda.numero) : null;
  if (n) partes.push("Venda nº " + n);
  else if (item.status === "rejeitada") partes.push("Não gravada");
  if (item.venda && item.venda.total != null && !n) partes.push(brl(item.venda.total));
  if (item.aparelho && item.aparelho.nome) partes.push(item.aparelho.nome);
  partes.push(quando(item.feito_em || item.recebido_em, agora) + " (sem internet)");
  if (loja) partes.push(loja);
  return partes.join(" · ");
}

/** Quem pode marcar como conferido (o mesmo do backend): dono, admin ou Estoque. */
export const QUEM_CONFERE = "Só o dono, um admin ou quem tem a permissão de Estoque marca como conferido.";

export function mensagemDoErroAoConferir(err: any): string {
  const code = err && err.data && err.data.code;
  if (code === "SEM_PERMISSAO") return QUEM_CONFERE;
  if (code === "MIGRATION_PENDENTE") return "A conferência ainda não está disponível. Tente de novo em alguns minutos.";
  if (err && err.status === 404) return "Esta pendência não existe mais. Atualize a lista.";
  return "Não deu para marcar agora. Tente de novo.";
}
