// ============================================================
// AURA. — Mudança: regras e textos das telas (30/12/2026)
//
// Mockups aprovados: F3-Mudanca-chegou e F3-Mudanca-carnes. Sempre "produto" e
// "cliente": serve a qualquer ramo. O motivo de cada recusa é o do servidor.
// ============================================================
import { ddmm, ddmmaaaa, hojeEmSaoPaulo, reais, somarDias } from "@/components/calendario-financeiro/regras";
import { formatarTelefone } from "@/utils/telefone";
import type { ContagemDeCadastros, ItemCadastro, ItemCarne, Mudanca, ParcelaDoCarne, SituacaoDoCrediario, TipoDeCadastro } from "@/services/mudancaApi";

export const MOD_MUDANCA = "mudanca";
export const MOD_MUDANCA_CARNES = "mudanca.carnes";
export const MOD_MUDANCA_CADASTROS = "mudanca.cadastros";
export const ROTA_MUDANCA = "/mudanca";
export const ROTA_MUDANCA_CARNES = "/mudanca/carnes";
export const rotaDosCadastros = (tipo: TipoDeCadastro) => "/mudanca/cadastros?tipo=" + tipo;
export const ROTA_LIGAR_CREDIARIO = "/configuracoes/funcoes?foco=crediario";

// ── Números e listas ────────────────────────────────────────
export const milhar = (n: number) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const quantos = (n: number, um: string, varios: string) => milhar(n) + " " + (n === 1 ? um : varios);
export function juntar(partes: string[]): string {
  return partes.length < 2 ? partes[0] || "" : partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1];
}

export const PALAVRA = {
  produto: { um: "produto", varios: "produtos" },
  cliente: { um: "cliente", varios: "clientes" },
  carne: { um: "carnê", varios: "carnês" },
} as const;

export const cadastros = (m: Mudanca, tipo: TipoDeCadastro): ContagemDeCadastros | null => (tipo === "produto" ? m.produtos : m.clientes);
/** O que já dá para trazer agora: o que falta, fora o que está incompleto. */
export const prontosPara = (c: ContagemDeCadastros | null) => (c ? Math.max(0, c.faltam - c.incompletos) : 0);
/** Quantos do arquivo já estão na loja. */
export const naLoja = (c: ContagemDeCadastros | null) => (c ? c.trazidos + c.ja_existiam : 0);

/** O que esta pessoa ainda tem para conferir, na ordem da tela. */
export function oQueFalta(m: Mudanca, crediario?: SituacaoDoCrediario | null): { tipo: "carne" | TipoDeCadastro; n: number }[] {
  if (m.situacao !== "pronta") return [];
  // Sem o Crediário no plano, os carnês não têm como entrar: não viram cobrança.
  const carnes = crediario?.code === "PLANO_SEM_CREDIARIO" ? 0 : m.carnes?.faltam || 0;
  return [
    { tipo: "produto" as const, n: m.produtos?.faltam || 0 },
    { tipo: "cliente" as const, n: m.clientes?.faltam || 0 },
    { tipo: "carne" as const, n: carnes },
  ].filter((x) => x.n > 0);
}

/** Alguma coisa da mudança já entrou na loja? */
export const jaEntrouAlgo = (m: Mudanca) => naLoja(m.produtos) + naLoja(m.clientes) + (m.carnes?.conferidos || 0) > 0;

/** O texto do aviso no Painel; null = nada a avisar. */
export function textoDoAviso(m: Mudanca | null | undefined, crediario?: SituacaoDoCrediario | null): string | null {
  const falta = m ? oQueFalta(m, crediario) : [];
  if (!m || !falta.length) return null;
  const lista = juntar(falta.map((x) => quantos(x.n, PALAVRA[x.tipo].um, PALAVRA[x.tipo].varios)));
  if (!jaEntrouAlgo(m)) return "Importação pronta. Confira " + lista + ".";
  return (falta.length === 1 && falta[0].n === 1 ? "Falta" : "Faltam") + " " + lista + " da sua importação.";
}

// ── "Importação pronta" ─────────────────────────────────────
/** "que você mandou ontem": o dia em que a importação foi aberta, em São Paulo. */
export function quandoMandou(criadoEm: string | null | undefined, agora: Date = new Date()): string {
  const d = criadoEm ? new Date(criadoEm) : null;
  if (!d || !Number.isFinite(d.getTime())) return "";
  const dia = hojeEmSaoPaulo(d);
  const hoje = hojeEmSaoPaulo(agora);
  if (dia === hoje) return " hoje";
  if (dia === somarDias(hoje, -1)) return " ontem";
  return " em " + (dia.slice(0, 4) === hoje.slice(0, 4) ? ddmm(dia) : ddmmaaaa(dia));
}

export function textoDaChegada(m: Mudanca, agora?: Date): string {
  const partes = [
    m.produtos?.total ? "produtos" : "", m.clientes?.total ? "clientes" : "", m.carnes?.total ? "carnês" : "",
  ].filter(Boolean);
  return "Trouxemos " + juntar(partes) + " do arquivo que você mandou" + quandoMandou(m.criado_em, agora) + ". Confira antes de começar a usar.";
}

export const TEXTOS_MUDANCA = {
  pronta: "Importação pronta",
  concluida: "Importação concluída",
  concluidaApoio: "O que veio do seu arquivo já está na loja.",
  conferirCarnes: "Conferir os carnês",
  umPorUm: "Confira um por um, com o seu arquivo ao lado.",
  verProdutos: "Ver os produtos",
  verClientes: "Ver os clientes",
  conferirProdutos: "Conferir os produtos",
  conferirClientes: "Conferir os clientes",
  verCarnes: "Ver os carnês",
  olheELeve: "Olhe a lista e traga para a loja.",
  nadaEntra: "Nada entra na loja sem a sua confirmação.",
  desfazer: "Desfazer a importação",
  irAoPainel: "Ir para o Painel",
  tentar: "Tentar de novo",
  // carnês
  confereTitulo: "Confere com o seu arquivo?",
  emConferencia: "em conferência",
  pulado: "pulado",
  noArquivo: "No seu arquivo",
  naAura: "Na Aura",
  confere: "Confere, próximo",
  corrigir: "Corrigir este carnê",
  pular: "Pular",
  naoFecha: "Este carnê ainda não fecha",
  deQuem: "De quem é este carnê?",
  parecidos: "Há mais de um cliente parecido na loja. Escolha para continuar.",
  outraPessoa: "É outra pessoa: cadastrar como cliente novo",
  ligarCrediario: "Ligar o Crediário",
  verPlanos: "Ver os planos",
  quemConfigura: "Peça a quem cuida das configurações da loja.",
  semRedeNoCarne: "Sem resposta agora. Este carnê continua aqui. Toque outra vez: ele não entra em dobro.",
  semRede: "Sem resposta agora. Nada se perdeu. Tente de novo.",
  semRedeAoTrazer: "Sem resposta agora. Toque outra vez: o que já entrou não entra em dobro.",
  naoDeu: "Não deu certo agora. Tente de novo.",
} as const;

// ── Erros ───────────────────────────────────────────────────
export type ErroDaMudanca = { code: string; texto: string; status: number; data: any; rede: boolean; /** Esta tela não tem como continuar. */ fim: boolean };
const FIM = ["MUDANCA_DESLIGADA", "MUDANCA_DESFEITA", "MUDANCA_NAO_PRONTA", "SEM_PERMISSAO", "NAO_ENCONTRADO"];

export function lerErro(e: any, semRede: string = TEXTOS_MUDANCA.semRede): ErroDaMudanca {
  const status = Number(e?.status) || 0;
  const data = e?.data || {};
  const code = String(data.code || e?.code || "");
  const rede = !!e?.isNetworkError || status === 0;
  const doServidor = typeof data.error === "string" && data.error ? data.error : "";
  return { code, status, data, rede, fim: FIM.includes(code), texto: rede ? semRede : doServidor || TEXTOS_MUDANCA.naoDeu };
}

/** Para onde a recusa leva, quando dá para resolver noutra tela. */
export function caminhoDaRecusa(code: string | null | undefined, podeConfigurar: boolean): { texto: string; rota: string } | null {
  if (code === "CREDIARIO_DESLIGADO") return podeConfigurar ? { texto: TEXTOS_MUDANCA.ligarCrediario, rota: ROTA_LIGAR_CREDIARIO } : null;
  if (code === "PLANO_SEM_CREDIARIO" || code === "LIMITE_DE_CLIENTES" || code === "LIMITE_DE_PRODUTOS") {
    return podeConfigurar ? { texto: TEXTOS_MUDANCA.verPlanos, rota: "/planos" } : null;
  }
  return null;
}

// ── Um carnê, nos dois quadros ──────────────────────────────
export type Linha = { rotulo: string; valor: string };
const NUMERO = /^\d{1,3}(\.\d{3})*,\d{2}$|^\d+([.,]\d{1,2})?$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** O valor como o arquivo dizia; só o dia vindo ao contrário é virado. */
export function comoVeio(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (Array.isArray(v)) return v.map(comoVeio).filter(Boolean).join(" · ");
  if (typeof v === "object") return Object.entries(v as object).map(([k, x]) => (comoVeio(x) ? k.replace(/_/g, " ") + " " + comoVeio(x) : "")).filter(Boolean).join(", ");
  const t = String(v).trim();
  return ISO.test(t) ? ddmmaaaa(t) : t;
}
const emReais = (v: unknown) => {
  if (typeof v === "number") return reais(v);
  const t = comoVeio(v);
  return NUMERO.test(t) ? "R$ " + t : t;
};
const comInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const NAO_DIZIA = "não dizia";

export function linhasDoArquivo(no: Record<string, unknown>): { nome: string; linhas: Linha[] } {
  const a = no || {};
  const usadas = ["cliente", "nome", "compra_em", "valor", "parcelas", "pagas", "proxima"];
  const conhecidas = ["compra_em", "valor", "parcelas", "pagas", "proxima"].some((k) => comoVeio(a[k]));
  const linhas: Linha[] = [];
  if (conhecidas) {
    const compra = comoVeio(a.compra_em);
    linhas.push({ rotulo: !compra ? "Compra" : /^compra/i.test(compra) ? compra : "Compra de " + compra, valor: emReais(a.valor) || NAO_DIZIA });
    const m = /^(\d+)\s*(?:de|x)\s*(\d[\d.]*,\d{2})$/i.exec(comoVeio(a.parcelas));
    linhas.push({ rotulo: "Parcelas", valor: m ? m[1] + " de R$ " + m[2] : comoVeio(a.parcelas) || NAO_DIZIA });
    linhas.push({ rotulo: "Pagas", valor: comoVeio(a.pagas) || NAO_DIZIA });
    linhas.push({ rotulo: "Próxima", valor: comoVeio(a.proxima) || NAO_DIZIA });
  }
  for (const [k, v] of Object.entries(a)) {
    if (usadas.includes(k) || !comoVeio(v)) continue;
    linhas.push({ rotulo: comInicial(k.replace(/_/g, " ")), valor: comoVeio(v) });
  }
  return { nome: comoVeio(a.cliente) || comoVeio(a.nome), linhas };
}

export function linhasNaAura(item: ItemCarne): Linha[] {
  const { na_aura: c, resumo: r } = item;
  const pagasInteiras = c.parcelas.filter((p) => p.paga).reduce((s, p) => s + Math.round((p.valor || 0) * 100), 0);
  const linhas = [
    { rotulo: c.compra_em ? "Compra de " + ddmmaaaa(c.compra_em) : "Compra, sem o dia", valor: c.valor ? reais(c.valor) : "sem valor" },
    { rotulo: "Parcelas", valor: !r.parcelas ? "nenhuma" : r.valor_da_parcela ? r.parcelas + " de " + reais(r.valor_da_parcela) : r.parcelas + ", de valores diferentes" },
    { rotulo: "Pagas", valor: String(r.pagas) },
  ];
  // Uma parte paga não aparece em "Pagas": sem a linha, a pessoa confirmaria sem saber.
  if (Math.round(r.valor_pago * 100) !== pagasInteiras) linhas.push({ rotulo: "Já pago ao todo", valor: reais(r.valor_pago) });
  linhas.push({ rotulo: "Próxima", valor: r.proxima ? ddmmaaaa(r.proxima) : r.parcelas && r.pagas === r.parcelas ? "tudo pago" : "sem o dia" });
  return linhas;
}

export const telefoneBonito = (t: string | null | undefined) => (t ? formatarTelefone(t) || t : "");

// ── O formulário do carnê ───────────────────────────────────
export type FormDaParcela = { valor: string; vence: string; paga: boolean; pagoEm: string; parte: string };
export const valorParaCampo = (n: number | null | undefined) => (n === null || n === undefined ? "" : reais(n).slice(3));
export const diaParaCampo = (iso: string | null | undefined) => (iso ? ddmmaaaa(iso) : "");
export const parcelaParaForm = (p: ParcelaDoCarne): FormDaParcela => ({
  valor: valorParaCampo(p.valor), vence: diaParaCampo(p.vence_em), paga: p.paga, pagoEm: diaParaCampo(p.pago_em), parte: p.paga ? "" : valorParaCampo(p.valor_pago),
});

/** "1.234,5" → 1234.5; vazio → null; o que não é número → undefined. */
export function numeroDigitado(texto: string, casas = 2, negativo = false): number | null | undefined {
  let t = String(texto || "").replace(/R\$/gi, "").replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!(negativo ? /^-?\d+(\.\d*)?$/ : /^\d+(\.\d*)?$/).test(t)) return undefined;
  const n = Number(Number(t).toFixed(casas));
  return Number.isFinite(n) && Math.abs(n) < 1e7 ? n : undefined;
}

/** Um mês depois; 31 vira o último dia do mês seguinte. */
export function mesSeguinte(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

// ── Os campos de produto e cliente ──────────────────────────
export type CampoDoCadastro = { chave: string; rotulo: string; como: "texto" | "dinheiro" | "numero" | "inteiro" | "dia" | "telefone"; max?: number; linhas?: number; meio?: boolean; soComCusto?: boolean };
const t = (chave: string, rotulo: string, max: number, extra: Partial<CampoDoCadastro> = {}): CampoDoCadastro => ({ chave, rotulo, como: "texto", max, ...extra });

export const CAMPOS: Record<TipoDeCadastro, CampoDoCadastro[]> = {
  produto: [
    t("nome", "Nome", 300),
    { chave: "preco", rotulo: "Preço de venda", como: "dinheiro", meio: true },
    { chave: "estoque", rotulo: "Quantidade", como: "numero", meio: true },
    t("cor", "Cor", 60, { meio: true }), t("tamanho", "Tamanho", 40, { meio: true }),
    t("categoria", "Categoria", 120), t("codigo_de_barras", "Código de barras", 60),
    { chave: "preco_no_cartao", rotulo: "Preço no cartão", como: "dinheiro", meio: true },
    { chave: "custo", rotulo: "Custo", como: "dinheiro", meio: true, soComCusto: true },
    { chave: "estoque_minimo", rotulo: "Avisar abaixo de", como: "numero", meio: true },
    t("sku", "Código interno", 80, { meio: true }),
    t("marca", "Marca", 120, { meio: true }), t("unidade", "Unidade", 10, { meio: true }),
    t("ncm", "NCM", 10), t("descricao", "Descrição", 2000, { linhas: 3 }),
  ],
  cliente: [
    t("nome", "Nome", 200),
    { chave: "telefone", rotulo: "Telefone", como: "telefone", max: 25, meio: true }, t("cpf", "CPF ou CNPJ", 30, { meio: true }),
    { chave: "nascimento", rotulo: "Nascimento", como: "dia", meio: true }, t("instagram", "Instagram", 80, { meio: true }),
    t("email", "E-mail", 200), t("rua", "Rua e número", 200),
    t("cidade", "Cidade", 120), t("estado", "Estado (UF)", 2, { meio: true }), t("cep", "CEP", 12, { meio: true }),
    t("observacoes", "Observações", 2000, { linhas: 3 }),
  ],
};

export function valorDoCampo(c: CampoDoCadastro, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (c.como === "dinheiro") return valorParaCampo(Number(v));
  if (c.como === "numero") return String(v).replace(".", ",");
  if (c.como === "dia") return diaParaCampo(String(v));
  if (c.como === "telefone") return telefoneBonito(String(v));
  return String(v);
}

/** A segunda linha de um cadastro na lista. */
export function apoioDoItem(i: ItemCadastro): string {
  const a = i.na_aura;
  if (i.situacao === "conferido" && i.motivo) return i.motivo;
  if (i.tipo === "cliente") return telefoneBonito(a.telefone as string | null) || "sem telefone";
  const qtd = a.estoque === null || a.estoque === undefined ? "sem quantidade" : String(a.estoque).replace(".", ",") + " em estoque";
  return [a.cor, a.tamanho, qtd].filter(Boolean).join(" · ");
}

/** A etiqueta do que falta: "falta o preço". */
export function faltaDoItem(i: ItemCadastro): string | null {
  if (i.situacao === "erro" && i.motivo) return i.motivo;
  const p = i.problemas[0];
  if (!p) return null;
  return p.charAt(0).toLowerCase() + p.slice(1).replace(/\.$/, "").replace(" de venda", "");
}
