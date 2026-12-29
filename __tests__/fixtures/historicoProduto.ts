// Respostas do histórico no formato do contrato (entrega 2). Dados inventados,
// os mesmos do mockup: 10 peças, 2 vendas, 6 no estoque, "Faltam 2".
const v = (id: string, numero: number, quando: string, loja_id = "L1") => ({ id, numero, quando, pecas: 1, loja_id });
export const RESUMO = (o: any = {}): any => ({
  produto: {
    id: "P1", nome: "Vestido midi floral", categoria: "Vestidos", categoria_id: "K1", codigo_barras: "7891000012345", sku: "VMF", imagem_url: null, unidade: "un",
    etiqueta: { menor: 189.9, maior: 189.9 }, estoque: 6, tem_grade: true, ativo: true, compartilhado: false, kit: null, servico: false, cadastrado_em: "2026-08-14T13:12:00.000Z",
  },
  escopo: "loja",
  loja: { company_id: "L1", nome: "Loja Centro" },
  lojas: [
    { company_id: "L1", nome: "Loja Centro", product_id: "P1", estoque: 6, compartilhado: false, atual: true },
    { company_id: "L2", nome: "Loja Sol", product_id: "P9", estoque: 3, compartilhado: false, atual: false },
  ],
  permissoes: { custo: true, clientes: true, vendas: true },
  periodo: { chave: "30", de: "2026-11-29", ate: "2026-12-28", dias: 30, hoje: "2026-12-28" },
  conta: {
    desde: "2026-11-29", registro_desde: "2026-10-01", limitada: false, inicial: { tipo: "tinha", em: "2026-11-28", pecas: 10 },
    entrou: 0, vendeu: 2, voltou: 0, outras_saidas: 0, era_para_ter: 8, tem: 6, diferenca: -2,
  },
  sem_motivo: {
    total: 1,
    itens: [{ id: "h8123", quando: "2026-12-19T21:40:00.000Z", tipo: "mudado_a_mao", evento: "mudou", variacao: { id: "V1", rotulo: "Azul · M" }, de: 4, para: 2, pecas: -2, quem: { id: "U1", nome: "Bia" }, loja_id: "L1", historico_id: "8123" }],
  },
  resultado: {
    vendeu: 2, vendas: 2, voltou: 0, faturou: 379.8, preco_medio: 189.9, custo: 161.6, custo_medio: 80.8, lucro: 218.2, margem: 57.5, tem_custo: true,
    ultima_venda: { dia: "2026-12-13", dias_sem_vender: 15, venda: { id: "S14", numero: 1322, quando: "2026-12-13T18:02:00.000Z", loja_id: "L1" }, vendedor: "Rafa" },
    barras: { por: "semana", itens: [
      { de: "2026-11-29", ate: "2026-11-30", pecas: 0, faturou: 0 }, { de: "2026-12-01", ate: "2026-12-07", pecas: 1, faturou: 189.9 },
      { de: "2026-12-08", ate: "2026-12-14", pecas: 1, faturou: 189.9 }, { de: "2026-12-15", ate: "2026-12-21", pecas: 0, faturou: 0 }, { de: "2026-12-22", ate: "2026-12-28", pecas: 0, faturou: 0 },
    ] },
    ritmo: { pecas_por_semana: 0.47, media_diaria: 0.07, dura_dias: 88 },
  },
  por_variacao: {
    itens: [
      { variant_id: "V1", rotulo: "Azul · M", cor: "Azul", cor_hex: "#3b82f6", tamanho: "M", vendeu: 1, tem: 2, ativa: true },
      { variant_id: "V2", rotulo: "Azul · P", cor: "Azul", cor_hex: "#3b82f6", tamanho: "P", vendeu: 1, tem: 0, ativa: true },
      { variant_id: "V3", rotulo: "Verde · M", cor: "Verde", cor_hex: "#10b981", tamanho: "M", vendeu: 0, tem: 4, ativa: true },
    ], sem_variacao: 0,
  },
  quem_comprou: {
    total_clientes: 1,
    clientes: [{ id: "C1", nome: "Marina Alves", pecas: 8, faturou: 1519.2, ultima_compra: "2026-12-06T14:14:00.000Z", total_vendas: 8, vendas: [v("S13", 1290, "2026-12-06T14:14:00.000Z")] }],
    sem_cliente: { pecas: 1, faturou: 189.9, total_vendas: 1, vendas: [v("S14", 1322, "2026-12-13T18:02:00.000Z")] },
  },
  quem_vendeu: [
    { chave: "e:E1", nome: "Bia", pecas: 1, faturou: 189.9, total_vendas: 1, vendas: [v("S13", 1290, "2026-12-06T14:14:00.000Z")] },
    { chave: "sem", nome: null, pecas: 1, faturou: 189.9, total_vendas: 1, vendas: [v("S14", 1322, "2026-12-13T18:02:00.000Z")] },
  ],
  ...o,
});
const base = { loja_id: "L1", variacoes: [] };
export const LINHA_A_MAO = { ...base, id: "h8123", quando: "2026-12-19T21:40:00.000Z", tipo: "mudado_a_mao", grupo: "mao", pecas: -2, estoque_depois: 6, variacoes: [{ id: "V1", rotulo: "Azul · M", pecas: -2, de: 4, para: 2 }], quem: { id: "U1", nome: "Bia" }, motivo: null, sem_motivo: true, historico_id: "8123" };
export const LINHA_VENDA = { ...base, id: "h8100", quando: "2026-12-13T18:02:00.000Z", tipo: "venda", grupo: "vendas", pecas: -1, estoque_depois: 8, variacoes: [{ id: "V2", rotulo: "Azul · P", pecas: -1, de: 3, para: 2 }], venda: { id: "S14", numero: 1322, loja_id: "L1", vendedor: "Rafa" }, cliente: null, valor: 189.9, custo: 80.8, lucro: 109.1 };
export const LINHA_VENDA_2 = { ...LINHA_VENDA, id: "h8050", quando: "2026-12-06T14:14:00.000Z", estoque_depois: 9, variacoes: [{ id: "V1", rotulo: "Azul · M", pecas: -1, de: 5, para: 4 }], venda: { id: "S13", numero: 1290, loja_id: "L1", vendedor: "Bia" }, cliente: { id: "C1", nome: "Marina Alves" } };
export const OUTRAS_LINHAS = [
  { ...base, id: "e1", quando: "2026-12-01T12:00:00.000Z", tipo: "entrada", grupo: "entradas", pecas: 6, estoque_depois: 10, entrada: { nota: "4821", fornecedor: { id: "F1", nome: "Malharia Exemplo" } }, quem: { id: "U1", nome: "Bia" }, custo_unitario: 80.8 },
  { ...base, id: "d1", quando: "2026-12-02T12:00:00.000Z", tipo: "devolucao", grupo: "devolucoes", pecas: 1, estoque_depois: 11, venda: { id: "S10", numero: 1201, loja_id: "L1" }, devolucao: { id: "D1", numero: 1205 }, cliente: { id: "C1", nome: "Marina Alves" }, valor: -189.9, quem: { id: "U1", nome: "Bia" } },
  { ...base, id: "t1", quando: "2026-12-03T12:00:00.000Z", tipo: "transferencia_saida", grupo: "saidas", pecas: -3, estoque_depois: 8, transferencia: { id: "T1", numero: 4, outra_loja: "Loja Sol" }, quem: { id: "U1", nome: "Bia" } },
  { ...base, id: "p1", quando: "2026-12-04T12:00:00.000Z", tipo: "pedido_online", grupo: "vendas", pecas: -1, estoque_depois: 7, pedido: { id: "O1", numero: "W-55" }, cliente: { id: null, nome: "Compradora Online" } },
  { ...base, id: "c1", quando: "2026-12-05T12:00:00.000Z", tipo: "contagem", grupo: "mao", pecas: 0, estoque_depois: 7, de: 7, para: 7, motivo: null, sem_motivo: false, quem: { id: "U1", nome: "Bia" } },
  { ...base, id: "r1", quando: "2026-12-05T13:00:00.000Z", tipo: "venda", grupo: "vendas", pecas: -1, estoque_depois: 6, restrita: true },
];
export const PAGINA = (o: any = {}): any => ({
  escopo: "loja", permissoes: { custo: true, clientes: true, vendas: true }, registro_desde: "2026-10-01",
  filtros: { tudo: 3, vendas: 2, entradas: 0, devolucoes: 0, saidas: 0, mao: 1, canceladas: 0 }, total: 3,
  linhas: [LINHA_A_MAO, LINHA_VENDA, LINHA_VENDA_2], proximo: null, ...o,
});

// ── Entrega 3 ───────────────────────────────────────────────
export const ACOES = { dizer_motivo: true, registrar_saida: true, contar: true, lancar_venda: true };
export const RESUMO_3 = (o: any = {}): any => {
  const r = RESUMO();
  return { ...r, acoes: ACOES, sem_motivo: { total: 1, itens: [{ ...r.sem_motivo.itens[0], variacao: undefined, variacoes: [{ id: "V1", rotulo: "Azul · M", pecas: -2, de: 4, para: 2 }], pode_lancar_venda: true }] }, ...o };
};
export const LINHA_SAIDA = { ...base, id: "s1", quando: "2026-12-20T12:00:00.000Z", tipo: "saida_registrada", grupo: "saidas", pecas: -1, estoque_depois: 5, variacoes: [{ id: "V1", rotulo: "Azul · M", pecas: -1, de: 2, para: 1 }], quem: { id: "U1", nome: "Bia" }, motivo: { chave: "brinde", texto: "Brinde ou doação" }, sem_motivo: false, observacao: "Para a vizinha", historico_id: "8200", operacao_id: "OP1" };
