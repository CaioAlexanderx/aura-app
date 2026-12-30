// ============================================================
// AURA. — NF-e modelo 55 de VENDA (emissão própria). 14/11/2026 — CP4.
// Rotas do backend (Aura-backend#1017 e #1018), sempre na loja DA VENDA
// (multi-CNPJ: no consolidado, o company_id da venda):
//   GET|POST /companies/:id/nfe55/venda/:saleId/previa
//   POST     /companies/:id/nfe55/venda/:saleId/emitir
//   GET      /companies/:id/nfe55/:emissaoId/danfe.pdf   (Bearer → blob)
//   GET      /companies/:id/nfe55/:emissaoId/xml         (Bearer → blob)
//   POST     /companies/:id/nfe55/:emissaoId/enviar-email
// ============================================================
import { request } from "./api";

export type Faltante = {
  campo: string;
  mensagem: string;
  tipo: "faltando" | "invalido";
  product_id?: string | null;
  /** 30/12/2026: vendido sem cadastro. Falta o nome (null) e o NCM; resolve na própria tela. */
  sem_cadastro?: boolean;
  item_id?: string | null;
  nome?: string | null;
  preco?: number | string | null;
};

export type EnderecoNfe = {
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  codigo_municipio_ibge?: string | null;
};

export type IndIeDest = 1 | 2 | 9;

export type DestinatarioPrevia = {
  documento: string | null;
  nome: string | null;
  ie: string | null;
  ind_ie_dest: IndIeDest;
  email: string | null;
  endereco: EnderecoNfe;
  origem?: { cadastro: boolean; ibge: string | null };
  customer_id?: string | null;
};

export type ItemPrevia = {
  product_id: string | null;
  nome: string;
  ncm: string | null;
  cest: string | null;
  unidade: string;
  quantidade: number;
  valor_unitario: number;
  valor_bruto: number;
  desconto: number;
  frete: number;
  valor_total: number;
  cfop: string;
  csosn: string;
  origem: number;
};

export type ModFrete = 0 | 1 | 2 | 3 | 4 | 9;

export type Transportadora = {
  documento?: string | null;
  nome?: string | null;
  ie?: string | null;
  endereco?: string | null;
  municipio?: string | null;
  uf?: string | null;
};

export type ResumoNota = {
  id: string;
  tipo: string;
  numero: number | null;
  serie: number | null;
  status: string;
  chave_acesso: string | null;
};

export type Previa = {
  pode_emitir: boolean;
  bloqueio: { code: string; error: string } | null;
  faltantes: Faltante[];
  nota_existente: ResumoNota | null;
  nota_pendente: ResumoNota | null;
  ambiente?: "homologacao" | "producao";
  destinatario?: DestinatarioPrevia;
  operacao?: {
    natureza_operacao: string;
    uf_emitente: string;
    uf_destino: string | null;
    id_dest: 1 | 2;
    ind_final: 0 | 1;
    ind_ie_dest: IndIeDest;
    ind_pres: number;
  };
  itens?: ItemPrevia[];
  pagamentos?: { forma: string; tPag: string; valor: number; a_prazo: boolean }[];
  totais?: { produtos: number; desconto: number; frete: number; nota: number };
  frete?: { modalidade: ModFrete; transportadora: Transportadora | null };
  servicos_fora_da_nota?: { itens: number };
};

export type CorpoNfe55 = {
  destinatario?: {
    documento?: string;
    nome?: string;
    ie?: string;
    ind_ie_dest?: IndIeDest;
    email?: string;
    telefone?: string;
    endereco?: EnderecoNfe;
  };
  natureza_operacao?: string;
  frete?: { modalidade: ModFrete; transportadora?: Transportadora | null };
  observacoes?: string;
  salvar_no_cadastro?: boolean;
  indicador_presenca?: number;
  consumidor_final?: boolean | null;
};

export type RejeicaoAmigavel = {
  cStat: string | null;
  titulo: string;
  acao: string;
  quem: "lojista" | "config" | "aura" | "sefaz";
  conhecida: boolean;
};

export type NotaNfe55 = {
  id: string;
  numero: number;
  serie: number;
  status: string;
  chave_acesso: string | null;
  protocolo: string | null;
  total_nfce?: number;
  authorized_at?: string | null;
  customer_name?: string | null;
};

export type RespostaEmissao = {
  nfe: NotaNfe55;
  status: "autorizada" | "rejeitada" | "processando" | "erro";
  chave_acesso: string | null;
  protocolo: string | null;
  numero: number;
  serie: number;
  cStat: string | null;
  motivo: string | null;
  ambiente: "homologacao" | "producao";
  code?: string;
  error?: string;
  recuperada?: boolean;
  cadastro?: { salvo: boolean; ignored_fields?: string[]; motivo?: string };
  rejeicao_amigavel?: RejeicaoAmigavel;
};

export type CartaCorrecao = { seq: number; texto: string; protocolo: string | null; registrada_em: string | null };

export type SituacaoEventos = {
  status: string;
  pode_cancelar: boolean;
  cancelavel_ate: string | null;
  prazo_horas: number;
  cancelamento: { protocolo: string | null; registrado_em: string | null; justificativa: string | null } | null;
  cartas: CartaCorrecao[];
  pode_corrigir: boolean;
};

// 17/11/2026 (Trocar por NF-e): GET .../venda/:saleId/trocar-nfce (backend
// services/nfe55Venda.situacaoDaTrocaPorNfe). O app só mostra o botão em
// "pode_trocar" e a mensagem em "fora_do_prazo"; o resto é a tela de hoje.
export type SituacaoTrocaPorNfe = {
  situacao: "sem_nfce" | "nfce_pendente" | "ja_tem_nfe" | "fora_da_aura" | "nfe_indisponivel" | "fora_do_prazo" | "pode_trocar";
  // prazo_minutos e uf: o prazo por UF do backend (nfcePrazoCancelamento, #1070).
  nfce: {
    id: string; numero: number | null; serie?: number | null; authorized_at: string | null;
    cancelavel_ate: string | null; prazo_minutos?: number | null; uf?: string | null;
  } | null;
  bloqueio: { code: string; error: string } | null;
};

const base = (companyId: string) => "/companies/" + companyId + "/nfe55";

export const nfe55Api = {
  previa: (companyId: string, saleId: string, corpo?: CorpoNfe55) =>
    corpo
      ? request<Previa>(base(companyId) + "/venda/" + saleId + "/previa", { method: "POST", body: corpo, retry: 0, timeout: 20000 })
      : request<Previa>(base(companyId) + "/venda/" + saleId + "/previa", { retry: 1, timeout: 20000 }),

  // 30 s: a emissão espera a SEFAZ (síncrona). retry 0: nunca repetir sozinho.
  emitir: (companyId: string, saleId: string, corpo: CorpoNfe55) =>
    request<RespostaEmissao>(base(companyId) + "/venda/" + saleId + "/emitir", { method: "POST", body: corpo, retry: 0, timeout: 45000 }),

  // 17/11/2026 (Trocar por NF-e): a venda com NFC-e autorizada pode trocar
  // pela NF-e? Só lê. O cancelamento é a rota de sempre (salesApi.cancelNfce).
  trocarNfce: (companyId: string, saleId: string) =>
    request<SituacaoTrocaPorNfe>(base(companyId) + "/venda/" + saleId + "/trocar-nfce", { retry: 1, timeout: 20000 }),

  enviarEmail: (companyId: string, emissaoId: string, email?: string) =>
    request<{ enviado: boolean; para: string; enviado_em: string }>(
      base(companyId) + "/" + emissaoId + "/enviar-email",
      { method: "POST", body: email ? { email } : {}, retry: 0, timeout: 30000 }
    ),

  // ── CP5 (14/11/2026): cancelamento 110111 e carta de correção 110110 ──
  eventos: (companyId: string, emissaoId: string) =>
    request<SituacaoEventos>(base(companyId) + "/" + emissaoId + "/eventos", { retry: 1 }),

  cancelar: (companyId: string, emissaoId: string, justificativa: string) =>
    request<{ nfe: NotaNfe55; evento: { cStat?: string; protocolo?: string | null; registrado_em?: string | null; ja_cancelada?: boolean }; cancelavel_ate: string | null; idempotente?: boolean }>(
      base(companyId) + "/" + emissaoId + "/cancelar",
      { method: "POST", body: { justificativa }, retry: 0, timeout: 30000 }
    ),

  cartaCorrecao: (companyId: string, emissaoId: string, texto: string) =>
    request<{ carta: CartaCorrecao; cartas: CartaCorrecao[] }>(
      base(companyId) + "/" + emissaoId + "/carta-correcao",
      { method: "POST", body: { texto }, retry: 0, timeout: 30000 }
    ),

  cartaXmlPath: (companyId: string, emissaoId: string, seq: number) =>
    base(companyId) + "/" + emissaoId + "/carta-correcao/" + seq + "/xml",

  danfePath: (companyId: string, emissaoId: string) => base(companyId) + "/" + emissaoId + "/danfe.pdf",
  xmlPath: (companyId: string, emissaoId: string) => base(companyId) + "/" + emissaoId + "/xml",
};
