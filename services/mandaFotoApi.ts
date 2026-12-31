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
  /** Peças esperando a loja conferir (com ou sem preço). */
  pecas_prontas: number;
  /** Das prontas, as que estão sem preço. */
  faltam_preco: number;
  /** Peças deste lote que já viraram produto. */
  guardadas?: number;
  criado_em?: string | null;
  pronto_em?: string | null;
};

export type SituacaoMandaFoto = {
  /** false = envio desligado: o Estoque fica como era antes. */
  ligado: boolean;
  /** O lote aberto mais recente. */
  lote: LoteMandaFoto | null;
  /**
   * Todos os abertos, do mais novo para o mais antigo: com peças esperando o
   * preço num lote, foto nova abre outro.
   */
  lotes?: LoteMandaFoto[];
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
  /** URL assinada da foto, ou null. */
  foto_url: string | null;
  descartada: boolean;
};

export type PecasDoLote = {
  lote: LoteMandaFoto;
  pecas: PecaMandaFoto[];
  /** Só vêm as que faltam guardar; as guardadas entram nesta conta. */
  guardadas?: number;
  /** Das guardadas, quantas têm alguma quantidade em branco ou zero (não vendem no Caixa com a chave desligada). */
  guardadas_sem_quantidade?: number;
  /** A opção "vender sem estoque" como a loja gravou; null = nunca gravou. */
  vender_sem_estoque?: boolean | null;
};

export type MudancaNaPeca = Partial<
  Pick<PecaMandaFoto, "nome" | "tamanhos" | "cor" | "quantidade" | "preco" | "descartada">
>;

export type RespostaDeGuardar = {
  /** Quantas viraram produto nesta chamada (0 no segundo toque). */
  guardadas: number;
  faltam_preco: number;
  total_guardadas?: number;
  guardadas_sem_quantidade?: number;
  vender_sem_estoque?: boolean | null;
  status?: StatusDoLote;
};

export type LinkDoCelular = {
  token: string;
  url: string;
  vence_em: string;
};

export type FotoParaEnviar = {
  /** base64 sem o prefixo data:. */
  image_base64: string;
  mime: string;
  /** Marca criada no aparelho: a mesma marca não vira outra foto no "Tentar de novo". */
  ref?: string;
};

export type LojaDoLink = { ligado: boolean; loja: string; vence_em?: string | null };

// ─── Equipe ───────────────────────────────────────────────

export type LoteNaFila = {
  id: string;
  loja: { id: string; nome: string };
  /** "caderno": o caderno de fiado, só para a equipe (services/cadernoApi.ts). */
  origem: OrigemDoLote | "caderno";
  status: StatusDoLote;
  fotos: number;
  pecas: number;
  /** Linhas digitadas, só no caderno de fiado. */
  fiados?: number;
  prazo: string | null;
  criado_em: string;
  /** null = sem prazo. Negativo = passou da hora. */
  minutos_para_o_prazo: number | null;
  atrasado: boolean;
  pronto_em?: string | null;
};

export type FotoDoLote = { id: string; ordem: number; url: string | null; tipo?: string };

export type PecaDoRascunho = {
  id?: string;
  nome: string;
  tamanhos: TamanhoDaPeca[];
  cor: string | null;
  /** false = a cor não está na paleta: a peça é guardada com o nome escrito. */
  cor_reconhecida?: boolean;
  quantidade: number | null;
  quantidade_na_lista: number | null;
  preco: number | null;
  confira: boolean;
  foto_id: string | null;
  /** A foto é da peça e pode virar a foto do produto (nunca a do caderno). */
  foto_da_peca: boolean;
};

export type LoteDaEquipe = {
  lote: LoteNaFila;
  /** A lista colada, quando a loja mandou uma. */
  texto: string | null;
  fotos: FotoDoLote[];
  pecas: PecaDoRascunho[];
  /** As linhas, quando o envio é um caderno de fiado. */
  fiados?: Array<{ id?: string; nome: string | null; valor: number | null; vence: string | null; confira: boolean }>;
};

// Foto em base64 é corpo grande: 10 s de padrão derruba envio em 4G.
const PRAZO_DA_FOTO_MS = 60000;

const daLoja = (companyId: string) => "/companies/" + companyId + "/manda-foto";
const publica = (token: string) => "/public/manda-foto/" + encodeURIComponent(token);

export const mandaFotoApi = {
  situacao: (companyId: string) => request<SituacaoMandaFoto>(daLoja(companyId), { retry: 0, timeout: 8000 }),

  /**
   * Uma foto por chamada. Sem lote aberto, o servidor cria. Repetir a mesma
   * foto não duplica: pode tentar de novo.
   */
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
    request<{ recebida: boolean }>(publica(token), { method: "POST", body: foto, token: null, retry: 0, timeout: PRAZO_DA_FOTO_MS }),
};

export const mandaFotoEquipeApi = {
  fila: () => request<{ lotes: LoteNaFila[] }>("/admin/manda-foto", { retry: 1 }),
  lote: (loteId: string) => request<LoteDaEquipe>("/admin/manda-foto/" + loteId, { retry: 1 }),
  gravarPecas: (loteId: string, pecas: PecaDoRascunho[]) =>
    request<{ lote: LoteNaFila; pecas: PecaDoRascunho[] }>("/admin/manda-foto/" + loteId + "/pecas", {
      method: "PUT",
      body: { pecas },
      retry: 0,
      timeout: 30000,
    }),
  /** Envio por engano. Não avisa a loja. */
  cancelar: (loteId: string) =>
    request<{ lote: LoteNaFila }>("/admin/manda-foto/" + loteId + "/cancelar", { method: "POST", body: {}, retry: 0 }),
  /** `fotos`: quantas a tela mostrou. Se chegou outra, volta CHEGOU_FOTO_NOVA e nada é liberado. */
  liberar: (loteId: string, fotos: number) =>
    request<{ lote: LoteNaFila }>("/admin/manda-foto/" + loteId + "/pronto", { method: "POST", body: { fotos }, retry: 0, timeout: 20000 }),
};

/** O servidor devolve o lote solto ou dentro de { lote }. */
export function lerLote(res: unknown): LoteMandaFoto {
  const r = (res || {}) as any;
  return (r.lote && typeof r.lote === "object" ? r.lote : r) as LoteMandaFoto;
}
