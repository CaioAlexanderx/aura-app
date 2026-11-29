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
  /** O carrinho é uma comanda sendo cobrada: a comanda segue aberta com as mesmas peças, então "Condicional" não vale. */
  comandaNoCarrinho?: boolean;
};

/**
 * "Condicional" no menu Opções do Caixa: interruptor da loja ligado, trava
 * liberada, módulo no plano e permissão, uma loja escolhida e fora da
 * demonstração. Qualquer um faltando = a opção some (sem cadeado nem aviso).
 */
export function condicionalNoMenuDoCaixa({ liberadaComModulo, settings, companyId, consolidado, isDemo, comandaNoCarrinho }: Contexto): boolean {
  if (!liberadaComModulo) return false;
  // Comanda virando condicional deixaria a comanda aberta com as mesmas peças (e depois venderia o que está com a cliente).
  if (comandaNoCarrinho) return false;
  if (!companyId || consolidado || isDemo) return false;
  return lerCondicionalEnabled(settings);
}

/** A linha do carrinho do Caixa, na parte que a condicional lê. */
export type LinhaDoCaixa = { productId: string; name: string; price: number; qty: number; cashPrice?: number; unit?: string | null };

/** Unidades que se vendem por medida (peso, volume, comprimento, área): não são "peça" da condicional. */
const UNIDADES_FRACIONADAS = new Set(["kg", "g", "mg", "t", "ton", "l", "lt", "ml", "m", "mt", "cm", "m2", "m²", "m3", "m³", "mlh"]);

function ehUnidadeFracionada(unit: string | null | undefined): boolean {
  return UNIDADES_FRACIONADAS.has(String(unit || "").trim().toLowerCase());
}

/**
 * A linha do carrinho pode virar peça da condicional? Só peça de cadastro, em unidades inteiras:
 * produto vendido por peso/medida (kg, m², litro, ou quantidade quebrada como 0,350) fica FORA, e
 * linha avulsa (frete, taxa) também. As que ficam fora seguem no carrinho depois de guardar.
 */
export function linhaEhPecaDaCondicional(l: LinhaDoCaixa, ehIdDeCatalogo: (id: string) => boolean): boolean {
  const { pid } = separar(String(l.productId || ""));
  if (!ehIdDeCatalogo(pid)) return false;
  const q = Number(l.qty);
  if (!(q >= 1) || !Number.isInteger(q)) return false;
  return !ehUnidadeFracionada(l.unit);
}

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
    if (!linhaEhPecaDaCondicional(l, ehIdDeCatalogo)) continue;
    const { pid, vid } = separar(String(l.productId || ""));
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

/**
 * Depois de escolher a cliente (passo 1): vinda do Caixa as peças JÁ vieram preenchidas, então o
 * primeiro passo que falta é o Prazo (3), ou Peças (2) se alguma não puder sair. Na Nova de
 * Vendas (sem Caixa), o passo seguinte é sempre Peças (2).
 */
export function passoDepoisDaCliente(veioDoCaixa: boolean, algumaPecaNaoPodeSair: boolean): PassoDaNova {
  if (!veioDoCaixa) return 2;
  return algumaPecaNaoPodeSair ? 2 : 3;
}

/** "Veio do Caixa: Marina Duarte e 2 peças (R$ 319,80)". */
export function frasePecasDoCaixa(n: number): string {
  return `${n} ${n === 1 ? "peça" : "peças"}`;
}
