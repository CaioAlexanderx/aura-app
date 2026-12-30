// ============================================================
// AURA. — A loja online como link da bio (30/12/2026)
// Mockup aprovado: F4-Link-da-bio.
//
// As regras da tela, sem tela: o endereço de verdade da loja e o que falta
// para ele servir. Tudo vem do GET /digital-channel, que o Canal Digital já lê.
//
// `/bio` abre a loja com "Chamar no WhatsApp" no topo (Aura-backend,
// routes/storefront.js e templates/storefront/parts/link_da_bio.js). A pessoa
// cola este endereço no Instagram e ele fica lá: não mudar o formato.
// ============================================================

/** Módulo próprio da tela (hooks/useVisibleModules.ts); plano do Canal Digital. */
export const MOD_LINK_DA_BIO = "canal.link_da_bio";
export const ROTA_LINK_DA_BIO = "/canal/link-da-bio";
export const ROTA_MEU_SITE = "/canal?tab=site";

const BASE_DA_LOJA = "https://loja.getaura.com.br";
const FIM = "/bio";

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * O endereço para colar na bio, com https. Domínio próprio só quando já
 * responde pela loja (custom_domain_status "active"). Sem endereço: null.
 */
export function enderecoDaBio(canal: any): string | null {
  const dominio = texto(canal?.custom_domain).replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (dominio && canal?.custom_domain_status === "active") return `https://${dominio}${FIM}`;
  const slug = texto(canal?.slug);
  return slug ? `${BASE_DA_LOJA}/${encodeURIComponent(slug)}${FIM}` : null;
}

/** Como o endereço aparece na tela: sem o https. */
export const enderecoCurto = (endereco: string): string => endereco.replace(/^https?:\/\//, "");

/** A frase da amostra. A loja de personalizados não muda de ordem: sem frase. */
export function fraseDaOrdem(pdvSettings: any, moda: boolean): string | null {
  const sim = (v: unknown) => v === true || v === "true";
  if (sim(pdvSettings?.studio_enabled) && !sim(pdvSettings?.loja_unica)) return null;
  return moda ? "As peças mais novas aparecem primeiro." : "Os produtos mais novos aparecem primeiro.";
}

export type SituacaoDaBio = {
  /** null: a loja não está publicada; não há endereço para divulgar. */
  endereco: string | null;
  /** "Chamar no WhatsApp" aparece para quem abre. */
  comWhatsapp: boolean;
  /** Loja no ar, sem receber pedido novo. */
  pausa: "atraso" | "teste" | null;
};

export function situacaoDaBio(canal: any): SituacaoDaBio {
  const noAr = !!canal && canal.exists !== false && canal.is_published === true;
  const pausa = canal?.acesso_pausado;
  return {
    endereco: noAr ? enderecoDaBio(canal) : null,
    comWhatsapp: /\d/.test(texto(canal?.whatsapp)),
    pausa: noAr && (pausa === "atraso" || pausa === "teste") ? pausa : null,
  };
}
