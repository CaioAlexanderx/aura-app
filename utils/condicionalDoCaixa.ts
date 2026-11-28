// ============================================================
// AURA. — Condicional a partir do Caixa (pedido do Caio, 29/11/2026)
//
// Canvas "Condicional no Caixa" (Nina): um interruptor "Venda condicional"
// nas Políticas do Caixa (pdv_settings.condicional_enabled, desligado por
// padrão) e, ligado, Opções › Condicional no Caixa, que abre a "Nova
// condicional" que já existe, com a cliente e as peças do carrinho.
//
// Este arquivo só tem regra (sem React), para testar sem render.
// ============================================================
import type { ClienteDaCondicional, PecaDaCondicional } from "@/components/screens/vendas/condicionais/nova/busca";

type ComAChave = { condicional_enabled?: unknown } | null | undefined;

/** A loja ligou a venda condicional? Só `true` liga (undefined = backend antigo). */
export function lerCondicionalEnabled(settings: ComAChave): boolean {
  return !!settings && (settings as any).condicional_enabled === true;
}

type Contexto = {
  /** Trava CONDICIONAL_LIBERADA (ou equipe/sandbox) + módulo vendas.condicionais (useAbaCondicionais). */
  liberadaComModulo: boolean;
  settings: ComAChave;
  /** Loja do Caixa (null no consolidado). */
  companyId: string | null | undefined;
  consolidado?: boolean;
  isDemo?: boolean;
};

/**
 * "Condicional" no menu Opções do Caixa: interruptor da loja ligado, trava
 * liberada, módulo no plano e permissão, uma loja escolhida e fora da
 * demonstração. Qualquer um faltando = a opção some (sem cadeado nem aviso).
 */
export function condicionalNoMenuDoCaixa({ liberadaComModulo, settings, companyId, consolidado, isDemo }: Contexto): boolean {
  if (!liberadaComModulo) return false;
  if (!companyId || consolidado || isDemo) return false;
  return lerCondicionalEnabled(settings);
}

/** A linha do carrinho do Caixa, na parte que a condicional lê. */
export type LinhaDoCaixa = { productId: string; name: string; price: number; qty: number; cashPrice?: number };

function separar(chave: string): { pid: string; vid: string | null } {
  const i = chave.indexOf("__");
  return i < 0 ? { pid: chave, vid: null } : { pid: chave.slice(0, i), vid: chave.slice(i + 2) };
}

let contador = 0;

/**
 * O carrinho vira a lista de peças da condicional: uma unidade por linha
 * (a quantidade 3 vira 3 peças). Linha avulsa, sem cadastro (taxa, frete),
 * não é peça e fica de fora. O preço é o do dinheiro, como no Pedido.
 */
export function pecasDoCarrinho(linhas: LinhaDoCaixa[], ehIdDeCatalogo: (id: string) => boolean): PecaDaCondicional[] {
  const out: PecaDaCondicional[] = [];
  for (const l of linhas || []) {
    const { pid, vid } = separar(String(l.productId || ""));
    if (!ehIdDeCatalogo(pid)) continue;
    const n = Math.max(1, Math.round(Number(l.qty) || 1));
    for (let k = 0; k < n; k++) {
      out.push({
        chave: `caixa-${Date.now().toString(36)}-${++contador}`,
        productId: pid,
        variantId: vid || null,
        nome: l.name,
        cor: null,
        tamanho: null,
        preco: Number(l.cashPrice ?? l.price) || 0,
        semLivre: false,
      });
    }
  }
  return out;
}

export type PassoDaNova = 1 | 2 | 3;

/**
 * Em qual passo a "Nova condicional" abre, vinda do Caixa (canvas, regra 3):
 *   - ninguém escolhido: Cliente;
 *   - alguma peça não pode sair (sob encomenda, ou sem livre numa loja que
 *     controla estoque): Peças, com o aviso na linha;
 *   - senão: Prazo e conferência.
 */
export function primeiroPassoDoCaixa(cliente: ClienteDaCondicional | null | undefined, algumaPecaNaoPodeSair: boolean): PassoDaNova {
  if (!cliente) return 1;
  return algumaPecaNaoPodeSair ? 2 : 3;
}

/** "Veio do Caixa: Marina Duarte e 2 peças (R$ 319,80)". */
export function frasePecasDoCaixa(n: number): string {
  return `${n} ${n === 1 ? "peça" : "peças"}`;
}
