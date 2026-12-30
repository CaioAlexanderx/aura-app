// ============================================================
// AURA. — Caderno de fiado por foto (Fase 5 do plano 2027, 30/12/2026)
//
// A loja manda a foto do caderno; a equipe da Aura digita quem, quanto e
// quando vence; a loja confere e salva, e cada linha vira um fiado.
//
//   /companies/:id/credit/caderno      a loja (acesso ao Crediário)
//   /admin/manda-foto/:lote/fiados     a equipe (mesma fila do Manda foto)
//
// Tem nome e dívida de cliente. Nada daqui fica guardado no aparelho, e o
// endereço da foto vence em 15 minutos: nunca guardar um deles.
// ============================================================
import { request } from "@/services/api";
import type { FotoParaEnviar, LoteNaFila, StatusDoLote } from "@/services/mandaFotoApi";

export type LoteDoCaderno = {
  id: string;
  status: StatusDoLote;
  fotos: number;
  /** Quando fica pronto (ISO). null = o prazo está escondido. */
  prazo: string | null;
  /** Linhas esperando a loja conferir. */
  linhas: number;
  salvos: number;
};
export type SituacaoDoCaderno = { ligado: boolean; lotes: LoteDoCaderno[]; prazo_se_mandar_agora: string | null };

/** Quem a linha pode ser: alguém do cadastro, ou a pessoa de outra linha deste caderno. */
type ParecidoDoCadastro = { customer_id: string; nome: string; telefone: string | null; linha_id?: undefined };
type ParecidoDeOutraLinha = { linha_id: string; linha: number; nome: string; customer_id?: undefined };
export type Parecido = ParecidoDoCadastro | ParecidoDeOutraLinha;
export const deOutraLinha = (p: Parecido): p is ParecidoDeOutraLinha => !!p.linha_id;

export type LinhaDoCaderno = {
  id: string;
  /** null = não deu para ler. */
  nome: string | null;
  valor: number | null;
  /** AAAA-MM-DD */
  vence: string | null;
  confira: boolean;
  customer_id: string | null;
  mesma_da_linha: string | null;
  outra_pessoa: boolean;
  cliente: { id: string; nome: string; telefone: string | null } | null;
  parecidos: Parecido[];
  /** O nome já existe e a loja ainda não disse se é a mesma pessoa. */
  escolher: boolean;
};
export type CadernoAberto = { lote: LoteDoCaderno; paginas: string[]; linhas: LinhaDoCaderno[]; hoje: string };

export type MudancaNaLinha = { id: string; tirada?: boolean }
  & Partial<Pick<LinhaDoCaderno, "nome" | "valor" | "vence" | "customer_id" | "mesma_da_linha" | "outra_pessoa">>;
export type FaltaNaLinha = { linha: string; campo: "nome" | "valor" | "vence" | "pessoa"; code: string; mensagem: string };
export type CadernoSalvo = { status: StatusDoLote; salvos: number; total: number; repetido?: boolean };

/** Uma linha enquanto a equipe digita. */
export type FiadoDoRascunho = { id?: string; nome: string | null; valor: number | null; vence: string | null; confira: boolean };

const base = (companyId: string) => "/companies/" + companyId + "/credit/caderno";

export const cadernoApi = {
  situacao: (companyId: string) => request<SituacaoDoCaderno>(base(companyId), { retry: 0, timeout: 8000 }),
  /** Uma foto por chamada; repetir a mesma não duplica. */
  enviarFoto: (companyId: string, foto: FotoParaEnviar) =>
    request<{ lote: LoteDoCaderno }>(base(companyId) + "/fotos", { method: "POST", body: foto, retry: 0, timeout: 60000 }),
  abrir: (companyId: string, loteId: string) => request<CadernoAberto>(base(companyId) + "/" + encodeURIComponent(loteId), { retry: 1 }),
  /** Grava o que ela corrigiu. Não anota nada no Crediário. */
  mudar: (companyId: string, loteId: string, linhas: MudancaNaLinha[]) =>
    request<{ linhas: LinhaDoCaderno[] }>(base(companyId) + "/" + loteId + "/linhas", { method: "PUT", body: { linhas }, retry: 1 }),
  /** Todos os fiados ou nenhum. Repetir a chamada não duplica. */
  salvar: (companyId: string, loteId: string, linhas: MudancaNaLinha[]) =>
    request<CadernoSalvo>(base(companyId) + "/" + loteId + "/salvar", { method: "POST", body: { linhas }, retry: 0, timeout: 90000 }),
};

export const cadernoEquipeApi = {
  gravar: (loteId: string, fiados: FiadoDoRascunho[]) =>
    request<{ lote: LoteNaFila; fiados: Array<FiadoDoRascunho & { id: string }> }>("/admin/manda-foto/" + loteId + "/fiados", {
      method: "PUT", body: { fiados }, retry: 0, timeout: 30000,
    }),
};
