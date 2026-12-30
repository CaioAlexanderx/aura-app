// ============================================================
// AURA. — Manda foto (Fase 1 do plano 2027, 30/12/2026)
//
// A lojista manda fotos das peças, do caderno ou uma lista colada; a equipe
// da Aura monta o rascunho; a lojista confere e guarda. Nada vira produto
// antes de guardar.
//
//   /companies/:id/manda-foto          a loja (permissão do Estoque)
//   /public/manda-foto/:token          o celular que leu o código (sem login)
//   /admin/manda-foto                  a equipe da Aura
//
// As fotos ficam no bucket privado: toda URL daqui é assinada e vence em 15
// minutos. Nunca guardar uma delas.
//
// Multi-CNPJ: o lote é de uma loja só. Em Todas as lojas não há envio.
// ============================================================
import { request } from "@/services/api";

export type StatusDoLote = "recebido" | "montando" | "pronto" | "guardado" | "cancelado";
export type OrigemDoLote = "foto" | "lista";

export type LoteMandaFoto = {
  id: string;
  origem: OrigemDoLote;
  status: StatusDoLote;
  /** Quantas fotos o lote já tem. */
  fotos: number;
  /** Até 4 URLs assinadas. */
  miniaturas: string[];
  /** Quando fica pronto (ISO). null = o prazo está escondido (MANDA_FOTO_PRAZO). */
  prazo: string | null;
  pecas_prontas: number;
  faltam_preco: number;
};

export type SituacaoMandaFoto = {
  /** false = envio desligado: o Estoque fica como era antes. */
  ligado: boolean;
  /** O lote aberto mais recente. */
  lote: LoteMandaFoto | null;
  /**
   * O prazo que uma foto mandada agora teria (ISO). null ou ausente =
   * escondido ou servidor sem o campo: a etiqueta "pronto até" não aparece.
   */
  prazo_se_mandar_agora?: string | null;
};

/** Quantidade null = não informada (nunca zero). */
export type TamanhoDaPeca = { tamanho: string; quantidade: number | null };

export type PecaMandaFoto = {
  id: string;
  ordem: number;
  nome: string;
  tamanhos: TamanhoDaPeca[];
  cor: string | null;
  /** Só para peça sem tamanho. */
  quantidade: number | null;
  /** O total que a lista deu, sem repartir por tamanho. */
  quantidade_na_lista: number | null;
  /** null = não estava na foto. 0 é preço. */
  preco: number | null;
  /** A equipe pede para olhar com calma. */
  confira: boolean;
  /** URL assinada, ou null. */
  miniatura: string | null;
  descartada: boolean;
  /** Já guardada: não se edita mais aqui. */
  product_id: string | null;
};

export type PecasDoLote = {
  lote: LoteMandaFoto;
  pecas: PecaMandaFoto[];
  /** Peças deste lote que já viraram produto. */
  guardadas?: number;
  /** Das guardadas, quantas ficaram sem quantidade. */
  guardadas_sem_quantidade?: number;
  /** A opção "vender sem estoque" como a loja gravou; null = nunca gravou. */
  vender_sem_estoque?: boolean | null;
};

export type MudancaNaPeca = Partial<
  Pick<PecaMandaFoto, "nome" | "tamanhos" | "cor" | "quantidade" | "preco" | "descartada">
>;

export type RespostaDeGuardar = { guardadas: number; faltam_preco: number };

export type LinkDoCelular = {
  token: string;
  /** Endereço pronto; ausente = o app monta com o token (enderecoDoCelular). */
  url?: string | null;
  vence_em: string;
};

export type FotoParaEnviar = {
  /** base64 sem o prefixo data:. */
  image_base64: string;
  mime: string;
  /**
   * Marca da foto, criada no aparelho. Repetir o envio com a mesma marca não
   * pode criar a foto de novo (o servidor pode ignorar o campo).
   */
  ref?: string;
};

export type LojaDoLink = { loja: string; fotos?: number; vence_em?: string | null };

// ─── Equipe ───────────────────────────────────────────────

export type LoteNaFila = {
  id: string;
  company_id: string;
  loja: string;
  origem: OrigemDoLote;
  status: StatusDoLote;
  fotos: number;
  pecas: number;
  prazo: string | null;
  criado_em: string;
};

export type FotoDoLote = { id: string; ordem: number; url: string | null; apagada_em?: string | null };

export type PecaDoRascunho = {
  id?: string;
  nome: string;
  tamanhos: TamanhoDaPeca[];
  cor: string | null;
  quantidade: number | null;
  quantidade_na_lista: number | null;
  preco: number | null;
  confira: boolean;
  foto_id: string | null;
  /** A foto é da peça e pode virar a foto do produto (nunca a do caderno). */
  foto_da_peca: boolean;
};

export type LoteDaEquipe = {
  lote: LoteNaFila & { texto?: string | null };
  fotos: FotoDoLote[];
  pecas: PecaDoRascunho[];
};

// Foto em base64 é corpo grande: 10 s de padrão derruba envio em 4G.
const PRAZO_DA_FOTO_MS = 60000;

const daLoja = (companyId: string) => "/companies/" + companyId + "/manda-foto";
const publica = (token: string) => "/public/manda-foto/" + encodeURIComponent(token);

export const mandaFotoApi = {
  situacao: (companyId: string) => request<SituacaoMandaFoto>(daLoja(companyId), { retry: 1 }),

  /** Uma foto por chamada. Sem lote aberto, o servidor cria. */
  enviarFoto: (companyId: string, foto: FotoParaEnviar, loteId?: string | null) =>
    request<unknown>(daLoja(companyId) + "/fotos", {
      method: "POST",
      body: loteId ? { ...foto, lote_id: loteId } : foto,
      retry: 0,
      timeout: PRAZO_DA_FOTO_MS,
    }).then(lerLote),

  /** A lista colada entra no mesmo lote das fotos. */
  enviarLista: (companyId: string, texto: string) =>
    request<unknown>(daLoja(companyId) + "/lista", { method: "POST", body: { texto }, retry: 0, timeout: 20000 })
      .then(lerLote),

  pecas: (companyId: string, loteId: string) =>
    request<PecasDoLote>(daLoja(companyId) + "/" + loteId + "/pecas", { retry: 1 }),

  mudarPeca: (companyId: string, loteId: string, pecaId: string, mudanca: MudancaNaPeca) =>
    request<unknown>(daLoja(companyId) + "/" + loteId + "/pecas/" + pecaId, {
      method: "PATCH",
      body: mudanca,
      // Gravar o mesmo valor de novo dá no mesmo: pode repetir.
      retry: 1,
    }),

  /** Guarda só as peças com preço. Repetir a chamada não duplica produto. */
  guardar: (companyId: string, loteId: string, venderSemEstoque?: boolean) =>
    request<RespostaDeGuardar>(daLoja(companyId) + "/" + loteId + "/guardar", {
      method: "POST",
      body: venderSemEstoque === undefined ? {} : { vender_sem_estoque: venderSemEstoque },
      retry: 0,
      timeout: 60000,
    }),

  /** Link de 24 horas para mandar do celular, sem entrar de novo. */
  link: (companyId: string) =>
    request<LinkDoCelular>(daLoja(companyId) + "/link", { method: "POST", body: {}, retry: 0 }),

  // Sem login: `token: null` tira o cabeçalho de quem por acaso está logado.
  publicaAbrir: (token: string) => request<LojaDoLink>(publica(token), { token: null, retry: 1 }),
  publicaEnviarFoto: (token: string, foto: FotoParaEnviar) =>
    request<unknown>(publica(token), { method: "POST", body: foto, token: null, retry: 0, timeout: PRAZO_DA_FOTO_MS }),
};

export const mandaFotoEquipeApi = {
  fila: () => request<{ lotes: LoteNaFila[] }>("/admin/manda-foto", { retry: 1 }),
  lote: (loteId: string) => request<LoteDaEquipe>("/admin/manda-foto/" + loteId, { retry: 1 }),
  gravarPecas: (loteId: string, pecas: PecaDoRascunho[]) =>
    request<{ pecas?: PecaDoRascunho[] }>("/admin/manda-foto/" + loteId + "/pecas", {
      method: "PUT",
      body: { pecas },
      retry: 0,
      timeout: 30000,
    }),
  liberar: (loteId: string) =>
    request<unknown>("/admin/manda-foto/" + loteId + "/pronto", { method: "POST", body: {}, retry: 0, timeout: 20000 }),
};

/** O servidor devolve o lote solto ou dentro de { lote }. */
export function lerLote(res: unknown): LoteMandaFoto {
  const r = (res || {}) as any;
  return (r.lote && typeof r.lote === "object" ? r.lote : r) as LoteMandaFoto;
}
