// Respostas de Comparar no formato do contrato (entrega 4). Dados inventados,
// os mesmos do mockup.
const medida = (chave: string, este: number | null, media: number | null, posicao: number | null, de = 6) => ({ chave, este, media, posicao, de });
const naFila = (posicao: number, id: string, nome: string, valor: number | null, o: any = {}) => ({ posicao, id, nome, categoria: "Vestidos", valor, este: false, loja_id: "L1", por_loja: null, ...o });

export const COMPARAR = (o: any = {}): any => ({
  escopo: "loja", permissoes: { custo: true, clientes: true, vendas: true },
  periodo: { chave: "30", de: "2026-11-29", ate: "2026-12-28", dias: 30, hoje: "2026-12-28" },
  ambito: "categoria", categoria: { id: "K1", nome: "Vestidos", filtro: "K1" }, produtos: 6,
  faturamento_total: 4180.5, fatia: 18.2, medida: "pecas",
  medidas: [medida("pecas", 4, 4.3, 2), medida("faturamento", 759.6, 696.75, 2), medida("lucro", 436.4, 351.2, 2), medida("margem", 57.5, 50.4, 3), medida("ultima_venda", 15, 33, 4), medida("sem_venda", 2, 1.1, 5)],
  fila: [
    naFila(1, "P2", "Vestido longo liso", 9), naFila(2, "P1", "Vestido midi floral", 4, { este: true }), naFila(3, "P3", "Vestido curto xadrez", 3),
    naFila(4, "P4", "Vestido tubinho", 2), naFila(5, "P5", "Vestido de festa", 1),
  ],
  vizinhos: [{ id: "P2", nome: "Vestido longo liso", loja_id: "L1" }, { id: "P3", nome: "Vestido curto xadrez", loja_id: "L1" }, { id: "P4", nome: "Vestido tubinho", loja_id: "L1" }, { id: "P5", nome: "Vestido de festa", loja_id: "L1" }],
  ...o,
});
const lado = (id: string, nome: string, o: any = {}) => ({
  id, nome, categoria: "Vestidos", unidade: "un", loja_id: "L1", pecas: 4, faturamento: 759.6, lucro: 436.4, margem: 57.5, pecas_por_semana: 0.93,
  ultima_venda: 15, sem_venda: 2, preco: 189.9, estoque: 6, ...o,
});
export const PAR = (o: any = {}): any => ({
  escopo: "loja", permissoes: { custo: true }, periodo: COMPARAR().periodo,
  este: lado("P1", "Vestido midi floral"),
  outro: lado("P2", "Vestido longo liso", { pecas: 9, faturamento: 1349.1, lucro: 629.1, margem: 46.6, pecas_por_semana: 2.1, ultima_venda: 1, sem_venda: 0, preco: 149.9, estoque: 11 }),
  barras: { por: "semana", itens: [
    { de: "2026-11-29", ate: "2026-11-30", este: 1, outro: 1 }, { de: "2026-12-01", ate: "2026-12-07", este: 1, outro: 3 },
    { de: "2026-12-08", ate: "2026-12-14", este: 2, outro: 2 }, { de: "2026-12-15", ate: "2026-12-21", este: 0, outro: 1 }, { de: "2026-12-22", ate: "2026-12-28", este: 0, outro: 2 },
  ] },
  ...o,
});
export const LADO = lado;
export const ACHADOS = { itens: [{ id: "P20", nome: "Calça pantalona", categoria: "Calças", loja_id: "L1", vendidas: 22 }, { id: "P21", nome: "Cinto de couro", categoria: null, loja_id: "L1", vendidas: 1 }, { id: "P22", nome: "Bolsa pequena", categoria: "Bolsas", loja_id: "L1", vendidas: 0 }] };
