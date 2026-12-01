// ============================================================
// waConexaoErros — o erro da conexão vira UMA causa, e cada causa tem o
// seu quadro (artboard "Conexao", momento "Se der errado").
//
// A lojista lê o que aconteceu e o que fazer, em palavras dela. O código
// técnico nunca aparece na tela: só vai dentro da mensagem do "Chamar a
// Aura", junto com o passo em que ela parou, para ela não ter de explicar
// nada.
// ============================================================
import { waAura } from "@/constants/suporteAura";

export type WaConexaoCausa =
  | "janela_fechou"
  | "janela_nao_abriu"
  | "celular_nao_confirmou"
  | "numero_em_outro_sistema"
  | "numero_whatsapp_comum"
  | "numero_nao_elegivel"
  | "facebook_sem_pagina"
  | "conexao_caiu"
  | "outro";

/** O que o botão principal do quadro faz. */
export type WaConexaoSaida = "continuar" | "tentar_de_novo" | "reconectar" | "chamar";

export interface WaConexaoQuadro {
  causa: WaConexaoCausa;
  titulo: string;
  texto: string;
  /** Botão principal. */
  saida: WaConexaoSaida;
  rotulo: string;
  /** Quadros que mandam a lojista para a Aura mostram só "Chamar a Aura". */
  tambemChamar: boolean;
  /** Mostra os três passos para passar o número para o WhatsApp Business. */
  passos?: boolean;
}

/** Os três passos para passar do WhatsApp comum para o Business (mesmo celular, mesmo número). */
export const PASSOS_BUSINESS = [
  "Instale o WhatsApp Business no celular da loja.",
  "Abra e confirme o número da loja. Ele oferece trazer as conversas do WhatsApp comum: aceite.",
  "Volte aqui e toque em Ligar o WhatsApp.",
];

export const QUADROS: Record<WaConexaoCausa, WaConexaoQuadro> = {
  janela_fechou: {
    causa: "janela_fechou",
    titulo: "A janela fechou antes do fim",
    texto: "A conexão não terminou e nada mudou no seu WhatsApp. Dá para continuar de onde parou.",
    saida: "continuar", rotulo: "Continuar", tambemChamar: false,
  },
  janela_nao_abriu: {
    causa: "janela_nao_abriu",
    titulo: "A janela do Facebook não abriu",
    texto: "Se você usa bloqueador de anúncios, desligue nesta página e tente de novo.",
    saida: "tentar_de_novo", rotulo: "Tentar de novo", tambemChamar: false,
  },
  celular_nao_confirmou: {
    causa: "celular_nao_confirmou",
    titulo: "O celular não confirmou a tempo",
    texto: "Abra o WhatsApp da loja no celular, deixe aberto e tente de novo. O aviso chega em segundos.",
    saida: "tentar_de_novo", rotulo: "Tentar de novo", tambemChamar: false,
  },
  numero_em_outro_sistema: {
    causa: "numero_em_outro_sistema",
    titulo: "Este número está ligado em outro sistema",
    texto: "Desligue o número no outro sistema e volte aqui. Se preferir, a Aura faz isso junto com você.",
    saida: "chamar", rotulo: "Chamar a Aura", tambemChamar: false,
  },
  numero_whatsapp_comum: {
    causa: "numero_whatsapp_comum",
    titulo: "Esse número está no WhatsApp comum",
    texto: "Para ligar na Aura, ele precisa estar no WhatsApp Business. As conversas vêm junto.",
    saida: "tentar_de_novo", rotulo: "Tentar de novo", tambemChamar: true, passos: true,
  },
  numero_nao_elegivel: {
    causa: "numero_nao_elegivel",
    titulo: "Esse número ainda não pode ser ligado",
    texto: "Ele precisa de um tempo de uso no WhatsApp Business. Continue usando por alguns dias e tente de novo. Enquanto isso, tudo segue normal no celular.",
    saida: "tentar_de_novo", rotulo: "Tentar de novo", tambemChamar: true,
  },
  facebook_sem_pagina: {
    causa: "facebook_sem_pagina",
    titulo: "Este Facebook não tem acesso ao WhatsApp da loja",
    texto: "Se o WhatsApp da loja já foi ligado com outro Facebook, entre com ele. Se não lembra qual foi, a gente procura com você.",
    saida: "chamar", rotulo: "Chamar a Aura", tambemChamar: false,
  },
  conexao_caiu: {
    causa: "conexao_caiu",
    titulo: "A conexão do número caiu",
    texto: "Acontece se a senha do Facebook muda. Reconectar leva um minuto, com o mesmo número; nada se perde.",
    saida: "reconectar", rotulo: "Reconectar", tambemChamar: true,
  },
  // Causa que o artboard não desenha: rede de proteção para o que não
  // reconhecemos. Mesmo tom, e a saída é tentar ou chamar.
  outro: {
    causa: "outro",
    titulo: "Não deu para ligar agora",
    texto: "Tente de novo em alguns minutos; se continuar, chame a Aura.",
    saida: "chamar", rotulo: "Chamar a Aura", tambemChamar: false,
  },
};

const CAUSAS = new Set<string>(Object.keys(QUADROS));

export function ehCausa(v: unknown): v is WaConexaoCausa {
  return typeof v === "string" && CAUSAS.has(v);
}

/**
 * O que a conexão sabe quando falha → causa.
 * - `causa` do servidor (já classificada) manda;
 * - SDK que não carregou = a janela não abriu;
 * - janela fechada: se parou na etapa do celular, é o celular.
 */
/**
 * Códigos do cadastro da Meta para "número no WhatsApp comum": 3441069 (já
 * registrado no WhatsApp; passe para o Business) e 3441070 (em uso no
 * WhatsApp ou no Business).
 */
const COD_WHATSAPP_COMUM = /(^|\D)(3441069|3441070)(\D|$)/;

const COD_NAO_ELEGIVEL = /(^|\D)(3441045|3441077)(\D|$)/;

export function causaDoErroDaConexao(e: any, opts?: { sdkFalhou?: boolean; etapaCancelada?: string | null; janelaFechada?: boolean; codigoMeta?: string | null }): WaConexaoCausa {
  if (opts?.sdkFalhou) return "janela_nao_abriu";
  const doServidor = e?.data?.causa;
  if (ehCausa(doServidor)) return doServidor;
  if (e?.data?.code === "TOKEN_EXPIRADO") return "conexao_caiu";
  if (COD_WHATSAPP_COMUM.test(`${opts?.codigoMeta || ""} ${e?.data?.codigo || ""} ${e?.data?.code || ""}`)) return "numero_whatsapp_comum";
  if (COD_NAO_ELEGIVEL.test(`${opts?.codigoMeta || ""} ${e?.data?.codigo || ""} ${e?.data?.code || ""}`)) return "numero_nao_elegivel";
  if (opts?.janelaFechada) {
    const etapa = String(opts.etapaCancelada || "").toLowerCase();
    if (/qr|phone|app|confirm|celular|device/.test(etapa)) return "celular_nao_confirmou";
    return "janela_fechou";
  }
  return "outro";
}

/** Código curto que acompanha o "Chamar a Aura": causa + o que o servidor mandou. */
export function codigoDaConexao(causa: WaConexaoCausa, e?: any, extra?: string | null): string {
  const doServidor = typeof e?.data?.codigo === "string" ? e.data.codigo : "";
  return [causa, doServidor, extra || ""].filter(Boolean).join("/");
}

export type WaConexaoPassoTela = "comecar" | "janela" | "terminando";

const PASSO_EM_PALAVRAS: Record<WaConexaoPassoTela, string> = {
  comecar: "ao abrir a conexão",
  janela: "na janela do Facebook",
  terminando: "no fim, quando a Aura arruma tudo",
};

/** Link do WhatsApp da Aura com a conversa já escrita: passo e código vão junto. */
export function linkChamarAura(passo: WaConexaoPassoTela, codigo: string): string {
  return waAura(`Oi, Aura! Travei ao ligar o WhatsApp da loja ${PASSO_EM_PALAVRAS[passo]}. Código: ${codigo || "sem-codigo"}.`);
}
