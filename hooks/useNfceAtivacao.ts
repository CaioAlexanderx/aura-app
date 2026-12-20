// ============================================================
// AURA. — Cupom fiscal (NFC-e): a loja liga a própria emissão (F1-8)
//
// Contrato: backend, docs/CONTRACT_NFCE_ATIVACAO.md. Tudo por company_id;
// não há rota do grupo, então o consolidado faz uma leitura por empresa.
// ============================================================
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/services/api";
import { rotaAindaNaoExiste, type DadosDaEmpresa, type Prontidao, type RegimeDiverge, type ResultadoDoTeste } from "@/utils/nfceAtivacao";

export type RespostaDadosDoCnpj = {
  dados: DadosDaEmpresa;
  origem: { ie: "cnpj" | "cadastro" | null; endereco: "cnpj" | "cadastro" | null };
  consulta: "ok" | "falhou";
  ie_inativa: boolean;
  /** A Receita afirma um regime diferente do gravado na Aura. */
  regime_diverge?: RegimeDiverge | null;
};

export type CorpoDaNumeracao =
  | { modo: "nova" }
  | { modo: "continua"; serie: number; ultimo_numero: number }
  | { modo: "serie_propria"; serie: number };

const base = (cid: string) => `/companies/${cid}/nfce/ativacao`;

export const nfceAtivacaoApi = {
  ler: (cid: string) => request<Prontidao>(base(cid), { retry: 0 }),
  dadosDoCnpj: (cid: string) => request<RespostaDadosDoCnpj>(base(cid) + "/dados-do-cnpj", { retry: 0, timeout: 30000 }),
  salvarDados: (cid: string, body: Record<string, unknown>) =>
    request<Prontidao>(base(cid) + "/dados", { method: "PUT", body, retry: 0, timeout: 20000 }),
  // O código vai só aqui, no corpo, e nunca volta: a resposta traz os 4 últimos.
  salvarCsc: (cid: string, body: { csc_id?: string; csc_token?: string; producao_liberada?: boolean }) =>
    request<Prontidao>(base(cid) + "/csc", { method: "PUT", body, retry: 0 }),
  salvarNumeracao: (cid: string, body: CorpoDaNumeracao) =>
    request<Prontidao>(base(cid) + "/numeracao", { method: "PUT", body, retry: 0 }),
  // Fala com a Sefaz: pode levar até uns 35 segundos. Sem retentativa aqui.
  testar: (cid: string) =>
    request<{ resultado: ResultadoDoTeste; prontidao: Prontidao }>(base(cid) + "/testar", { method: "POST", body: {}, retry: 0, timeout: 60000 }),
  ligar: (cid: string, emissao_automatica: boolean) =>
    request<{ ligada: boolean; ja_estava: boolean; prontidao: Prontidao }>(base(cid) + "/ligar", { method: "POST", body: { emissao_automatica }, retry: 0 }),
  pedir: (cid: string) =>
    request<{ pedido: { em: string; status: string }; ja_existia: boolean; prontidao: Prontidao }>(base(cid) + "/pedir", { method: "POST", body: {}, retry: 0 }),
};

export const chaveDaAtivacao = (cid: string | null | undefined) => ["nfce-ativacao", cid];

const tentarDeNovo = (n: number, e: any) => n < 1 && !rotaAindaNaoExiste(e) && e?.status !== 403;

export function useNfceAtivacao(cid: string | null | undefined, ativo = true) {
  const qc = useQueryClient();
  const consulta = useQuery({
    queryKey: chaveDaAtivacao(cid),
    queryFn: () => nfceAtivacaoApi.ler(cid!),
    enabled: !!cid && ativo,
    staleTime: 30_000,
    retry: tentarDeNovo,
  });
  /** Toda gravação devolve a prontidão inteira: vai direto para o cache. */
  function atualizar(p: Prontidao) {
    qc.setQueryData(chaveDaAtivacao(cid), p);
    qc.invalidateQueries({ queryKey: ["nfce-ativacao-grupo"] });
  }
  /** Ligou: o Caixa e as Vendas leem a config da NFC-e de outra chave. */
  function avisarQueLigou() {
    qc.invalidateQueries({ queryKey: ["nfce-config"] });
  }
  return { consulta, atualizar, avisarQueLigou };
}

export type EmpresaDoGrupo = { id: string; nome: string; cnpj: string; prontidao: Prontidao | null };

/** Uma leitura por empresa, em paralelo; a que falha não derruba as outras. */
export function useNfceAtivacaoDoGrupo(lojas: { id: string; nome: string; cnpj: string }[], ativo: boolean) {
  const ids = lojas.map((l) => l.id).sort().join(",");
  return useQuery({
    queryKey: ["nfce-ativacao-grupo", ids],
    queryFn: async (): Promise<EmpresaDoGrupo[]> => {
      let semRota: unknown = null;
      const r = await Promise.all(lojas.map(async (l) => {
        try { return { ...l, prontidao: await nfceAtivacaoApi.ler(l.id) }; }
        catch (e) { if (rotaAindaNaoExiste(e)) semRota = e; return { ...l, prontidao: null }; }
      }));
      if (semRota && r.every((l) => !l.prontidao)) throw semRota;
      return r;
    },
    enabled: ativo && lojas.length > 0,
    staleTime: 30_000,
    retry: tentarDeNovo,
  });
}
