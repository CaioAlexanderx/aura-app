// ============================================================
// AURA. — Mudança (Fase 3 do plano 2027, 30/12/2026)
//
// A equipe da Aura lê o arquivo do outro sistema; a loja confere e só então
// produtos, clientes e carnês entram. Tudo mora no servidor: parar no meio e
// voltar, em outro aparelho também, continua de onde estava.
//
//   /companies/:id/mudanca     permissão de cada parte: Estoque, Clientes, Vendas
//
// Os valores chegam e vão como número (360.5); datas, AAAA-MM-DD.
// Multi-CNPJ: a mudança é de uma loja só.
// ============================================================
import { request } from "@/services/api";

export type TipoDeCadastro = "produto" | "cliente";
export type VerDaLista = "faltam" | "pulados" | "conferidos" | "todos";
export type SituacaoDoItem = "em_espera" | "conferido" | "pulado" | "corrigido" | "erro";

export type ContagemDeCadastros = {
  total: number; faltam: number; pulados: number;
  /** Sem o que é obrigatório (o preço, o nome). Contam em `faltam`. */
  incompletos: number; com_erro: number; trazidos: number; ja_existiam: number;
};
export type ContagemDeCarnes = { total: number; faltam: number; pulados: number; conferidos: number; com_problema: number; falta_pagar: number };

export type Mudanca = {
  id: string;
  origem: string | null;
  situacao: "pronta" | "concluida";
  criado_em: string;
  pronta_em: string | null;
  concluida_em: string | null;
  /** null = o acesso desta pessoa não inclui a parte. */
  produtos: ContagemDeCadastros | null;
  clientes: ContagemDeCadastros | null;
  carnes: ContagemDeCarnes | null;
};
export type SituacaoDoCrediario = { pode: boolean; code: "CREDIARIO_DESLIGADO" | "PLANO_SEM_CREDIARIO" | null; motivo: string | null };
export type RespostaDaMudanca = { ligada: boolean; mudanca: Mudanca | null; crediario?: SituacaoDoCrediario | null };

type ItemBase = {
  id: string;
  linha: number;
  situacao: SituacaoDoItem;
  motivo: string | null;
  avisos: string[];
  /** O que impede de entrar, em português. [] = pode. */
  problemas: string[];
  /** Como o arquivo dizia: textos e números soltos. */
  no_arquivo: Record<string, unknown>;
  registro_id: string | null;
  conferido_em: string | null;
  posicao?: number;
  total?: number;
};

export type ClienteParecido = { id: string; nome: string; telefone: string | null };
export type ClienteDoCarne = { nome: string | null; telefone: string | null; cpf: string | null; codigo?: string | null; id?: string | null; novo?: boolean | null };
export type ParcelaDoCarne = {
  valor: number | null; vence_em: string | null; paga: boolean; pago_em: string | null;
  /** Só quando uma parte da parcela foi paga. */
  valor_pago: number | null;
};
export type ItemCarne = ItemBase & {
  tipo: "carne";
  na_aura: { cliente: ClienteDoCarne; compra_em: string | null; valor: number | null; parcelas: ParcelaDoCarne[] };
  resumo: { parcelas: number; valor_da_parcela: number | null; pagas: number; valor_pago: number; falta_pagar: number; proxima: string | null };
  cliente_na_loja: { situacao: "novo" | "ja_existe" | "escolher"; id: string | null; nome: string | null; telefone: string | null; opcoes: ClienteParecido[] } | null;
};
export type ItemCadastro = ItemBase & { tipo: TipoDeCadastro; na_aura: Record<string, string | number | null> };

export type Pagina<T> = { itens: T[]; proximo_cursor: string | null };
export type RespostaDoItem<T> = { item: T; faltam: number; situacao: Mudanca["situacao"] };
export type CorrecaoDoCarne = Partial<{ cliente: Partial<ClienteDoCarne>; compra_em: string | null; valor: number | null; parcelas: ParcelaDoCarne[] }>;
export type RespostaDeConferir = {
  /** true = já tinha entrado (segundo toque, outro aparelho). */
  ja_conferido: boolean;
  carne: { id: string; nome: string; status: string; cliente_id: string } | null;
  cliente: { id: string; nome: string; telefone: string | null } | null;
  saldo_do_cliente: number;
  faltam: number;
  situacao: Mudanca["situacao"];
};
export type RespostaDeTrazer = { produtos_criados: number; clientes_criados: number; mudanca: Mudanca };
export type RespostaDeDesfazer = { ja_desfeita: boolean; produtos: number; clientes: number; carnes: number };
export type ItemEmUso = { tipo: "produto" | "cliente" | "carne"; nome: string; motivo: string };

const base = (companyId: string) => "/companies/" + companyId + "/mudanca";
const daLista = (companyId: string, lote: string) => base(companyId) + "/" + lote;
const consulta = (p: Record<string, string | number | null | undefined>) => {
  const q = Object.entries(p).filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => k + "=" + encodeURIComponent(String(v)));
  return q.length ? "?" + q.join("&") : "";
};
// Milhares de linhas numa transação só: 10 s de padrão não chega.
const PRAZO_DE_TRAZER_MS = 180_000;
// Quem repete é a pessoa, tocando de novo: o servidor não duplica.
const acao = (method: "POST" | "PATCH", body: unknown = {}, timeout = 30_000) => ({ method, body, retry: 0, timeout } as any);

export const mudancaApi = {
  /** Leitura leve (uma linha no servidor). Servidor antigo responde 404. */
  situacao: (companyId: string) => request<RespostaDaMudanca>(base(companyId), { retry: 0, timeout: 8000 }),

  carnes: (companyId: string, lote: string, p: { ver: VerDaLista; cursor?: string | null; limite?: number }) =>
    request<Pagina<ItemCarne>>(daLista(companyId, lote) + "/carnes" + consulta(p), { retry: 1 }),
  corrigirCarne: (companyId: string, lote: string, item: string, corpo: CorrecaoDoCarne) =>
    request<RespostaDoItem<ItemCarne>>(daLista(companyId, lote) + "/carnes/" + item, acao("PATCH", corpo)),
  conferirCarne: (companyId: string, lote: string, item: string) =>
    request<RespostaDeConferir>(daLista(companyId, lote) + "/carnes/" + item + "/conferir", acao("POST")),
  pularCarne: (companyId: string, lote: string, item: string) =>
    request<RespostaDoItem<ItemCarne>>(daLista(companyId, lote) + "/carnes/" + item + "/pular", acao("POST")),

  itens: (companyId: string, lote: string, tipo: TipoDeCadastro, p: { ver: VerDaLista; cursor?: string | null; limite?: number }) =>
    request<Pagina<ItemCadastro>>(daLista(companyId, lote) + "/itens" + consulta({ tipo, ...p }), { retry: 1 }),
  corrigirItem: (companyId: string, lote: string, tipo: TipoDeCadastro, item: string, corpo: Record<string, unknown>) =>
    request<RespostaDoItem<ItemCadastro>>(daLista(companyId, lote) + "/itens/" + item + "?tipo=" + tipo, acao("PATCH", corpo)),
  pularItem: (companyId: string, lote: string, tipo: TipoDeCadastro, item: string) =>
    request<RespostaDoItem<ItemCadastro>>(daLista(companyId, lote) + "/itens/" + item + "/pular?tipo=" + tipo, acao("POST")),

  /** Até 6.000 produtos por chamada. Repetir não duplica. */
  trazer: (companyId: string, lote: string, tipo: TipoDeCadastro) =>
    request<RespostaDeTrazer>(daLista(companyId, lote) + "/trazer", acao("POST", { tipo }, PRAZO_DE_TRAZER_MS)),
  desfazer: (companyId: string, lote: string) =>
    request<RespostaDeDesfazer>(daLista(companyId, lote) + "/desfazer", acao("POST", {}, PRAZO_DE_TRAZER_MS)),
};
