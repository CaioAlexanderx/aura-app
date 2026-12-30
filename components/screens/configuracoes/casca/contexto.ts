// ============================================================
// Configurações: contexto de acesso da casca (PR A, 29/11/2026)
//
// Tudo que decide "esta pessoa vê este ajuste?" cabe neste objeto puro. A
// casca monta o objeto com o que o app já sabe (store, módulos visíveis,
// capacidade de equipe, pdv-settings em cache) e as funções de grupos.ts,
// ajustes.ts e busca.ts só leem dele. Sem React aqui: testa sem montar tela.
//
// Regra do contrato: sem acesso, o ajuste some do menu, do índice, do início
// e da busca. Nada de cadeado. E o estado do ajuste (Ligado, 30 dias...) só
// aparece com o dado já carregado: sem dado, `pdv` e `emails` vêm nulos.
// ============================================================
import type { PdvSettings } from "@/services/api";

export type RelatorioLido = { ligado: boolean; dia: number | null; hora: number | null };

export type ContextoDeAcesso = {
  /** Visão consolidada (várias lojas juntas): ajuste de loja pede para escolher a loja. */
  consolidado: boolean;
  /** Dono da loja ou equipe Aura: vê os e-mails (mesma regra de podeVerEmails). */
  dono: boolean;
  /** Equipe Aura (is_staff). */
  staff: boolean;
  /** Plano ou lugar extra com capacidade de equipe (regra de hoje, calculada na casca). */
  equipe: boolean;
  /** A loja PODE usar a venda condicional (trava liberada + módulo). */
  condicional: boolean;
  /** "Avisos no celular": app instalado e navegador com suporte (regra de hoje). */
  avisoNoCelular: boolean;
  /** "Aviso da manhã" (volta combinada): a pessoa combinou e ainda há manhã por vir. */
  avisoDaManha?: boolean;
  /** O atalho "QR no cupom e no carnê": o WhatsApp aparece para a loja e os papéis existem (PR B). */
  qrNoCupom: boolean;
  /** Pode trocar a frente da loja (dono, admin ou equipe Aura): é por ela que a OS liga. */
  podeTrocarFrente: boolean;
  /** Quantas lojas a pessoa tem como dona (E-mails no consolidado). */
  empresasDoDono: number;
  /** Quantas lojas a pessoa tem. */
  lojas: number;
  /** Frente Food. */
  food: boolean;
  /** Módulos visíveis para a pessoa (useVisibleModules). */
  modulos: ReadonlySet<string>;
  /** pdv_settings da loja, SÓ se já chegou. Nulo = ainda sem dado. */
  pdv: Partial<PdvSettings> | null;
  /** Preferência do relatório da semana, SÓ se os e-mails já foram lidos. */
  relatorio: RelatorioLido | null;
  /** Pessoas da equipe, SÓ se já veio de members/billing. */
  pessoas: number | null;
  /** Ativas e convites pendentes, SÓ se a lista da Equipe já está no cache. */
  equipeLida?: { ativas: number; pendentes: number } | null;
  /** Frente e regime da loja, SÓ com o dado já carregado (etiquetas de "Sua loja"). */
  frente?: string | null;
  regime?: string | null;
  /** Plano atual (essencial, negocio, expansao...). */
  plano: string;
  /** 12/12/2026 (ap-24): aberto no app da Aura para PC (lib/desktop.ts). Só lá aparecem as impressoras deste computador. */
  desktop?: boolean;
};

/** Contexto "vazio": dono de uma loja só, sem dado carregado. Serve de base nos testes. */
export function contextoBase(extra: Partial<ContextoDeAcesso> = {}): ContextoDeAcesso {
  return {
    consolidado: false,
    dono: true,
    staff: false,
    equipe: false,
    condicional: false,
    avisoNoCelular: false,
    qrNoCupom: false,
    podeTrocarFrente: true,
    empresasDoDono: 1,
    lojas: 1,
    food: false,
    modulos: new Set<string>(),
    pdv: null,
    relatorio: null,
    pessoas: null,
    plano: "essencial",
    ...extra,
  };
}

export type EstadoDoAjuste = { texto: string; desligado?: boolean };

/** O grupo mostra "Escolha a loja" no lugar dos ajustes? (visão consolidada, grupo da loja) */
export function mostraEscolhaDaLoja(chave: string, consolidado: boolean, empresasDoDono: number): boolean {
  // Aparelhos (ap-35) mostra todas as lojas de uma vez, uma seção por loja.
  if (!consolidado || chave === "conta" || chave === "aparelhos") return false;
  // E-mails no consolidado: só as lojas de que a pessoa é dona. Sem nenhuma, fica o que o grupo ainda tem (Avisos no celular).
  if (chave === "avisos") return empresasDoDono > 0;
  return true;
}
