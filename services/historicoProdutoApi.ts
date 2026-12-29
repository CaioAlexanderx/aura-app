// ============================================================
// AURA. — Histórico do produto: leitura (entrega 2, 28/12/2026)
//
//   GET /companies/:id/products/:pid/historico          resumo do período
//   GET /companies/:id/products/:pid/historico/linhas   o que entrou e saiu, em páginas
//   GET /companies/:id/products/:pid/historico/lista    a lista inteira, para a planilha
//   GET /companies/:id/products/historico/diferencas    "Faltam N" de vários produtos
//   GET /companies/:id/products/historico/nao-fecham    os produtos que não fecham (Alertas e Painel)
//   GET /companies/:id/products/:pid/historico/comparar          este produto perto dos outros (entrega 4)
//   GET /companies/:id/products/:pid/historico/comparar/:outro   lado a lado com um deles
//   GET /companies/:id/products/historico/buscar        qualquer produto da loja, para o lado a lado
//
// Só leitura; o que grava está em historicoProdutoAcoesApi.ts. Custo, lucro e margem só existem na resposta para quem pode ver;
// aqui eles viram null, nunca zero.
// ============================================================
import { request } from "@/services/api";
import type {
  AcoesDoHistorico, FiltroDasLinhas, HistoricoDoProduto, LinhaDoHistorico, PaginaDeLinhas, Pessoa, VendaCurta,
} from "@/components/historico-produto/tipos";
import type { PeriodoDoHistorico } from "@/components/historico-produto/links";
import type { Achado, Ambito, Comparacao, LadoDoPar, Medida, Par, ProdutoCurto } from "@/components/historico-produto/comparar/tipos";

/** De quem é o histórico: a loja, o produto como ele se chama nela, o período e se soma as lojas. */
export type AlvoDoHistorico = { companyId: string; produto: string; periodo: PeriodoDoHistorico; todas: boolean };
export type FiltroDaLista = { tipo: FiltroDasLinhas; cliente?: string | null; vendedor?: string | null };

const n = (v: any): number => { const x = Number(v); return isFinite(x) ? x : 0; };
const ouNull = (v: any): number | null => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Number(v));
const t = (v: any): string | null => { const s = v === null || v === undefined ? "" : String(v).trim(); return s || null; };
const lista = (v: any): any[] => (Array.isArray(v) ? v : []);

function pessoa(v: any): Pessoa | null {
  const nome = v && t(v.nome);
  return nome ? { id: t(v.id), nome } : null;
}
function vendaCurta(v: any): VendaCurta {
  return {
    id: String(v.id), numero: ouNull(v.numero), quando: String(v.quando || ""), loja: t(v.loja_id),
    ...(v.online === true ? { pedido: { numero: t(v.pedido_numero) } } : {}),
  };
}
const vendas = (v: any): VendaCurta[] => lista(v).filter((x) => x && x.id).map(vendaCurta);
const comId = (v: any): { id: string; numero: number | null } | null => (v && v.id ? { id: String(v.id), numero: ouNull(v.numero) } : null);

export function lerLinha(l: any): LinhaDoHistorico {
  // A linha de "sem motivo" do resumo traz a cor em `variacao`; a da lista, em `variacoes`.
  const variacoes = l.variacao ? [{ ...l.variacao, pecas: l.pecas, de: l.de, para: l.para }] : lista(l.variacoes);
  const uma = variacoes.length === 1 ? variacoes[0] : null;
  return {
    id: String(l.id),
    quando: String(l.quando || ""),
    tipo: String(l.tipo || ""),
    grupo: l.grupo || null,
    pecas: n(l.pecas),
    ficou: ouNull(l.estoque_depois),
    variacoes: variacoes.map((v) => ({ id: t(v.id), rotulo: t(v.rotulo) || "", pecas: n(v.pecas), de: ouNull(v.de), para: ouNull(v.para) })),
    de: ouNull(uma ? uma.de : l.de),
    para: ouNull(uma ? uma.para : l.para),
    venda: comId(l.venda) ? { ...comId(l.venda)!, vendedor: t(l.venda.vendedor) } : null,
    devolucao: comId(l.devolucao),
    pedido: l.pedido && l.pedido.id ? { id: String(l.pedido.id), numero: t(l.pedido.numero) } : null,
    loja: t(l.loja_id),
    cliente: l.cliente === undefined ? undefined : pessoa(l.cliente),
    quem: t(l.quem && l.quem.nome),
    notaFiscal: t(l.entrada && l.entrada.nota),
    fornecedor: t(l.entrada && l.entrada.fornecedor && l.entrada.fornecedor.nome),
    outraLoja: t(l.transferencia && (typeof l.transferencia.outra_loja === "object" ? l.transferencia.outra_loja && l.transferencia.outra_loja.nome : l.transferencia.outra_loja)),
    kit: t(l.kit && l.kit.nome),
    observacao: t(l.nota_do_movimento),
    motivo: t(l.motivo && l.motivo.texto),
    motivoChave: t(l.motivo && l.motivo.chave),
    recado: t(l.observacao),
    historicoId: t(l.historico_id),
    podeLancarVenda: l.pode_lancar_venda === true,
    noLugar: l.no_lugar && l.no_lugar.historico_id ? { historicoId: String(l.no_lugar.historico_id), lancadaEm: String(l.no_lugar.lancada_em || l.quando || ""), pecas: ouNull(l.no_lugar.pecas) } : null,
    semMotivo: l.sem_motivo === true,
    cancelada: l.cancelada === true,
    desfeita: l.desfeita === true,
    restrita: l.restrita === true,
    semEstoque: l.sem_estoque === true,
    valor: ouNull(l.valor),
    custo: ouNull(l.custo),
    lucro: ouNull(l.lucro),
    custoUnitario: ouNull(l.custo_unitario),
  };
}

function lerAcoes(a: any): AcoesDoHistorico | null {
  if (!a || typeof a !== "object") return null;
  const comClientes: Record<string, number> = {};
  lista(a.com_clientes).forEach((x) => { if (x && n(x.pecas)) comClientes[t(x.variant_id) || ""] = n(x.pecas); });
  return { dizerMotivo: a.dizer_motivo === true, registrarSaida: a.registrar_saida === true, contar: a.contar === true, lancarVenda: a.lancar_venda === true, comClientes };
}

/** A lista de ids da variação (contrato 2) ou o id sozinho. */
function idsDaVariacao(v: any): string[] {
  const ids = lista(v.variant_ids).map(t).filter(Boolean) as string[];
  return ids.length ? ids : t(v.variant_id) ? [t(v.variant_id) as string] : [];
}

export function lerResumo(r: any): HistoricoDoProduto {
  const p = (r && r.produto) || {};
  const c = r && r.conta;
  const res = (r && r.resultado) || {};
  const per = (r && r.periodo) || {};
  const perm = (r && r.permissoes) || {};
  const pv = r && r.por_variacao;
  const qc = r && r.quem_comprou;
  const sc = qc && qc.sem_cliente;
  const sm = (r && r.sem_motivo) || {};
  const uv = res.ultima_venda;
  const et = p.etiqueta;
  return {
    produto: {
      id: String(p.id || ""), nome: t(p.nome) || "Produto", categoria: t(p.categoria), codigo: t(p.codigo_barras) || t(p.sku), unidade: t(p.unidade),
      etiqueta: et && ouNull(et.menor) != null ? { menor: n(et.menor), maior: n(et.maior ?? et.menor) } : null,
      estoque: n(p.estoque), compartilhado: p.compartilhado === true,
    },
    todas: r.escopo === "todas",
    loja: r.loja && r.loja.company_id ? { id: String(r.loja.company_id), nome: t(r.loja.nome) || "Loja" } : null,
    lojas: lista(r.lojas).filter((l) => l && l.company_id && l.product_id)
      .map((l) => ({ id: String(l.company_id), nome: t(l.nome) || "Loja", produto: String(l.product_id), atual: l.atual === true, estoque: ouNull(l.estoque) })),
    permissoes: { custo: perm.custo === true, clientes: perm.clientes === true, vendas: perm.vendas === true },
    acoes: lerAcoes(r && r.acoes),
    periodo: { de: String(per.de || ""), ate: String(per.ate || ""), hoje: String(per.hoje || per.ate || "") },
    conta: c ? {
      desde: String(c.desde || per.de || ""), limitada: c.limitada === true,
      doCadastro: !!c.inicial && c.inicial.tipo === "cadastro",
      tinhaEm: String((c.inicial && c.inicial.em) || ""), tinha: n(c.inicial && c.inicial.pecas),
      entrou: n(c.entrou), vendeu: n(c.vendeu), voltou: n(c.voltou), outras: n(c.outras_saidas),
      esperado: n(c.era_para_ter), tem: n(c.tem), diferenca: n(c.diferenca),
    } : null,
    semConta: t(r.sem_conta),
    semMotivo: { total: n(sm.total), itens: lista(sm.itens).map((x) => lerLinha({ grupo: "mao", sem_motivo: true, ...x })) },
    resultado: {
      pecas: n(res.vendeu), voltaram: n(res.voltou), vendas: n(res.vendas), faturamento: n(res.faturou), precoMedio: ouNull(res.preco_medio),
      ultima: uv && uv.dia ? { dia: String(uv.dia), diasSemVender: n(uv.dias_sem_vender), venda: uv.venda && uv.venda.id ? vendaCurta(uv.venda) : null, vendedor: t(uv.vendedor) } : null,
      custo: perm.custo === true && "tem_custo" in res
        ? { tem: res.tem_custo === true, total: ouNull(res.custo), medio: ouNull(res.custo_medio), lucro: ouNull(res.lucro), margem: ouNull(res.margem) } : null,
      barras: lista(res.barras && res.barras.itens).map((b) => ({ de: String(b.de || ""), ate: String(b.ate || ""), pecas: n(b.pecas) })),
      barrasPor: res.barras && res.barras.por === "mes" ? "mes" : "semana",
      ritmo: res.ritmo ? { porSemana: n(res.ritmo.pecas_por_semana) } : null,
    },
    grade: pv ? lista(pv.itens).map((v, i) => ({
      id: idsDaVariacao(v)[0] || "v" + i, variantes: idsDaVariacao(v), ativa: v.ativa !== false, cor: t(v.cor), corHex: t(v.cor_hex), tamanho: t(v.tamanho), rotulo: t(v.rotulo) || "", vendidas: n(v.vendeu), tem: n(v.tem),
    })) : null,
    semVariacao: n(pv && pv.sem_variacao),
    compraram: qc ? {
      lista: lista(qc.clientes).map((x) => ({ id: String(x.id), nome: t(x.nome) || "Cliente", pecas: n(x.pecas), vendas: vendas(x.vendas), total: n(x.total_vendas) })),
      semCliente: sc && n(sc.total_vendas) > 0 ? { pecas: n(sc.pecas), vendas: vendas(sc.vendas), total: n(sc.total_vendas) } : null,
    } : null,
    venderam: lista(r && r.quem_vendeu).map((x) => ({
      chave: String(x.chave || "sem"), nome: t(x.nome), pecas: n(x.pecas), faturamento: n(x.faturou), vendas: vendas(x.vendas), total: n(x.total_vendas),
    })),
  };
}

export function lerPagina(r: any): PaginaDeLinhas {
  const linhas = lista(r && r.linhas).map(lerLinha);
  return {
    linhas, contagem: (r && r.filtros) || {}, total: r && r.total != null ? n(r.total) : linhas.length,
    proximo: t(r && r.proximo), truncada: !!r && r.truncada === true,
  };
}

function query(p: Array<[string, string | number | null | undefined]>): string {
  const q = p.filter((x) => x[1] !== null && x[1] !== undefined && x[1] !== "").map((x) => x[0] + "=" + encodeURIComponent(String(x[1])));
  return q.length ? "?" + q.join("&") : "";
}
function comuns(a: AlvoDoHistorico): Array<[string, string | null]> {
  const per = a.periodo;
  return [
    ["periodo", per.tipo === "faixa" ? null : per.tipo],
    ["de", per.tipo === "faixa" ? per.de : null],
    ["ate", per.tipo === "faixa" ? per.ate : null],
    ["escopo", a.todas ? "todas" : null],
  ];
}
const base = (a: AlvoDoHistorico) => "/companies/" + a.companyId + "/products/" + encodeURIComponent(a.produto) + "/historico";
const filtro = (f: FiltroDaLista): Array<[string, string | null | undefined]> =>
  [["tipo", f.tipo === "tudo" ? null : f.tipo], ["cliente", f.cliente], ["vendedor", f.vendedor]];

export type ProdutoQueNaoFecha = {
  produto: string; loja: string; nomeDaLoja: string | null; nome: string; diferenca: number;
  ultima: { tipo: string; quando: string } | null;
};
export type NaoFecham = { total: number; itens: ProdutoQueNaoFecha[] };

function lerNaoFecham(r: any): NaoFecham {
  if (!r || !Array.isArray(r.itens)) throw new Error("resposta sem itens");
  const itens = lista(r.itens).filter((i) => i && i.product_id && i.company_id && n(i.diferenca)).map((i): ProdutoQueNaoFecha => ({
    produto: String(i.product_id), loja: String(i.company_id), nomeDaLoja: t(i.loja), nome: t(i.nome) || "Produto", diferenca: n(i.diferenca),
    ultima: i.ultima && i.ultima.quando ? { tipo: String(i.ultima.tipo || ""), quando: String(i.ultima.quando) } : null,
  }));
  return { itens, total: Math.max(n(r.total), itens.length) };
}

// ── Comparar (entrega 4) ────────────────────────────────────
const MEDIDAS: Medida[] = ["pecas", "faturamento", "lucro", "margem", "ultima_venda", "sem_venda"];
const curto = (v: any): ProdutoCurto => ({ id: String(v.id), nome: t(v.nome) || "Produto" });
/** Resposta sem o que a seção precisa vale o mesmo que servidor sem a rota. */
const semRota = () => Object.assign(new Error("resposta sem comparação"), { status: 404 });

export function lerComparacao(r: any): Comparacao {
  const veCusto = !!r && !!r.permissoes && r.permissoes.custo === true;
  const existe = (m: any): boolean => MEDIDAS.includes(m) && (veCusto || (m !== "lucro" && m !== "margem"));
  const medidas = lista(r && r.medidas).filter((x) => x && existe(x.chave))
    .map((x) => ({ chave: x.chave as Medida, este: ouNull(x.este), media: ouNull(x.media), posicao: ouNull(x.posicao), de: n(x.de) }));
  if (!medidas.length) throw semRota();
  const per = r.periodo || {};
  const cat = r.categoria && t(r.categoria.nome);
  return {
    todas: r.escopo === "todas",
    periodo: { de: String(per.de || ""), ate: String(per.ate || "") },
    ambito: r.ambito === "categoria" && cat ? "categoria" : "loja",
    categoria: cat ? { nome: cat, filtro: t(r.categoria.filtro) || t(r.categoria.id) || cat } : null,
    produtos: n(r.produtos), faturamentoTotal: n(r.faturamento_total), fatia: ouNull(r.fatia),
    unidadesMisturadas: r.unidades_misturadas === true,
    medida: existe(r.medida) ? r.medida : "pecas", medidas,
    fila: lista(r.fila).filter((l) => l && l.id && ouNull(l.posicao)).map((l) => {
      const lojas = lista(l.por_loja).filter((x) => x && t(x.nome)).map((x) => ({ nome: t(x.nome) as string, valor: n(x.valor) }));
      return { ...curto(l), lugar: n(l.lugar) || n(l.posicao), posicao: n(l.posicao), categoria: t(l.categoria), unidade: t(l.unidade), valor: ouNull(l.valor), este: l.este === true, loja: t(l.loja_id), porLoja: lojas.length ? lojas : null };
    }),
    vizinhos: lista(r.vizinhos).filter((v) => v && v.id).map(curto),
  };
}

function lerLado(l: any): LadoDoPar {
  return {
    ...curto(l), unidade: t(l.unidade), loja: t(l.loja_id),
    pecas: n(l.pecas), faturamento: n(l.faturamento), lucro: ouNull(l.lucro), margem: ouNull(l.margem), porSemana: n(l.pecas_por_semana),
    ultimaVenda: ouNull(l.ultima_venda), semVenda: n(l.sem_venda), preco: ouNull(l.preco), precoMaior: ouNull(l.preco_maior), estoque: ouNull(l.estoque),
  };
}
export function lerPar(r: any): Par {
  if (!r || !r.este || !r.outro || !r.outro.id) throw new Error("resposta sem os dois produtos");
  return {
    custo: !!r.permissoes && r.permissoes.custo === true, este: lerLado(r.este), outro: lerLado(r.outro),
    barrasPor: r.barras && r.barras.por === "mes" ? "mes" : "semana",
    barras: lista(r.barras && r.barras.itens).map((b) => ({ de: String(b.de || ""), ate: String(b.ate || ""), este: n(b.este), outro: n(b.outro) })),
  };
}

export const historicoProdutoApi = {
  resumo: (a: AlvoDoHistorico): Promise<HistoricoDoProduto> =>
    request<any>(base(a) + query(comuns(a)), { retry: 1, timeout: 20000 }).then(lerResumo),
  linhas: (a: AlvoDoHistorico, f: FiltroDaLista, p: { limite: number; cursor?: string | null }): Promise<PaginaDeLinhas> =>
    request<any>(base(a) + "/linhas" + query([...comuns(a), ...filtro(f), ["limite", p.limite], ["cursor", p.cursor]]), { retry: 1, timeout: 20000 }).then(lerPagina),
  lista: (a: AlvoDoHistorico, f: FiltroDaLista): Promise<PaginaDeLinhas> =>
    request<any>(base(a) + "/lista" + query([...comuns(a), ...filtro(f)]), { retry: 1, timeout: 60000 }).then(lerPagina),
  /** produto → diferença; só quem não fecha. Servidor antigo: 404 (quem chama trata). */
  diferencas: (companyId: string, ids: string[]): Promise<Record<string, number>> =>
    request<any>("/companies/" + companyId + "/products/historico/diferencas" + query([["ids", ids.join(",")]]), { retry: 0, timeout: 20000 })
      .then((r) => {
        if (!r || !Array.isArray(r.itens)) throw new Error("resposta sem itens");
        const mapa: Record<string, number> = {};
        r.itens.forEach((i: any) => { if (i && i.product_id && n(i.diferenca)) mapa[String(i.product_id)] = n(i.diferenca); });
        return mapa;
      }),
  /** Servidor antigo responde 404: quem chama trata como "nada a mostrar". */
  naoFecham: (companyId: string, p: { todas: boolean; limite: number }): Promise<NaoFecham> =>
    request<any>("/companies/" + companyId + "/products/historico/nao-fecham" + query([["escopo", p.todas ? "todas" : "loja"], ["periodo", "30"], ["limite", p.limite]]), { retry: 0, timeout: 20000 }).then(lerNaoFecham),
  /** Servidor antigo: 404 sem código, ou 503 (quem chama trata). */
  comparar: (a: AlvoDoHistorico, p: { ambito: Ambito; medida: Medida }): Promise<Comparacao> =>
    request<any>(base(a) + "/comparar" + query([...comuns(a), ["ambito", p.ambito], ["medida", p.medida]]), { retry: 0, timeout: 20000 }).then(lerComparacao),
  compararCom: (a: AlvoDoHistorico, outro: string): Promise<Par> =>
    request<any>(base(a) + "/comparar/" + encodeURIComponent(outro) + query(comuns(a)), { retry: 1, timeout: 20000 }).then(lerPar),
  /** Sem texto, os que mais venderam. */
  buscar: (a: AlvoDoHistorico, texto: string): Promise<Achado[]> =>
    request<any>("/companies/" + a.companyId + "/products/historico/buscar" + query([["q", texto], ["fora", a.produto], ...comuns(a)]), { retry: 0, timeout: 20000 })
      .then((r) => lista(r && r.itens).filter((i) => i && i.id).map((i) => ({ ...curto(i), categoria: t(i.categoria), unidade: t(i.unidade), vendidas: n(i.vendidas) }))),
};
