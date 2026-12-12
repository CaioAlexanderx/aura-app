// ============================================================
// AURA. — o painel está dentro do app para PC?
//
// Criado: 12/12/2026 (ap-23, casca Electron)
//
// O app para PC (desktop/, Electron) põe window.auraDesktop na página:
// { plataforma, versao, ehDesktop: true } (desktop/src/preload.js). No
// navegador e no celular ele não existe, e tudo aqui devolve false/null.
//
// Sem react-native aqui de propósito: services/api.ts importa este módulo
// para o cabeçalho X-Aura-App, e ele é carregado antes de tudo.
// ============================================================

export type AuraDesktop = {
  plataforma: string;
  versao: string;
  ehDesktop: true;
  /** Microsoft Store (MSIX) ou instalador próprio. Ausente nas cascas antigas. */
  distribuicao?: "loja" | "instalador";
};

function lerAuraDesktop(w?: any): AuraDesktop | null {
  const janela = w !== undefined ? w : typeof window !== "undefined" ? window : undefined;
  try {
    const d = janela && janela.auraDesktop;
    return d && d.ehDesktop === true ? (d as AuraDesktop) : null;
  } catch {
    return null;
  }
}

/** Abriu pelo app da Aura para PC. */
export function ehDesktop(w?: any): boolean {
  return lerAuraDesktop(w) !== null;
}

/**
 * Versão do app para PC ("0.1.0"), ou null fora dele. Só caracteres de
 * versão: o backend recusa o resto (Aura-backend#1230).
 */
export function versaoDesktop(w?: any): string | null {
  const d = lerAuraDesktop(w);
  if (!d) return null;
  const v = typeof d.versao === "string" ? d.versao.trim() : "";
  return /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/.test(v) ? v : null;
}

/** Valor do X-Aura-App do app para PC: "desktop/0.1.0" (ou "desktop"). */
export function cabecalhoDoDesktop(w?: any): string | null {
  if (!ehDesktop(w)) return null;
  const v = versaoDesktop(w);
  return v ? "desktop/" + v : "desktop";
}

/**
 * De onde veio o app para PC: "loja" (Microsoft Store, quem atualiza é a
 * loja) ou "instalador" (NSIS / .dmg, quem atualiza é o ap-26). null fora
 * do app para PC. Casca antiga, sem o campo, conta como "instalador".
 */
export function distribuicaoDesktop(w?: any): "loja" | "instalador" | null {
  const d = lerAuraDesktop(w);
  if (!d) return null;
  return d.distribuicao === "loja" ? "loja" : "instalador";
}
