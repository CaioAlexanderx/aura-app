// ============================================================
// AURA. — Trava da Venda condicional (C4, 25/11/2026)
//
// Nada da condicional aparece para lojista até o Caio ligar a trava, num PR
// próprio, com guardar, decidir e cobrar no ar (C1 a C14). Sem isso a
// lojista veria uma aba que ainda não guarda nada.
//
// Mesmo desenho da trava do Pedido (utils/pedidoLiberado.ts): desligada, só
// a equipe Aura (is_staff que o backend devolve no usuário) vê, para QA em
// produção.
//
// 28/11/2026 — a empresa de teste (companies.is_sandbox, a loja "Aura" da QA
// da Nina) também vê, no mesmo desenho do WhatsApp (#1400): `sandbox` vem de
// empresaSandbox(company, consolidado) e nunca vale no consolidado. Os
// componentes leem pelo hook useCondicionalLiberada.
//
// Além da trava, a aba confere o próprio módulo (vendas.condicionais, regra
// 3 do CLAUDE.md) em useVisibleModules: no plano ou na permissão sem a
// chave, a condicional some (sem aba, botão, selo nem cadeado).
// ============================================================
import { ehEquipeAura } from "@/utils/equipeAura";

// 30/11/2026 (Caio): LIGADA para todas as lojas, junto com CONDICIONAL_LIBERADA no servidor. O Caixa só
// muda para quem liga a condicional nas Políticas do Caixa. Como voltar: false aqui e publicar.
export const CONDICIONAL_LIBERADA = true;

/** A trava lida por função: os testes ligam pelo segundo argumento. */
export function condicionalLiberada(
  user: unknown,
  liberada: boolean = CONDICIONAL_LIBERADA,
  sandbox: boolean = false,
): boolean {
  if (liberada === true) return true;
  if (sandbox === true) return true;
  return ehEquipeAura(user);
}

/** Chave do módulo da aba Condicionais (em Vendas). */
export const MODULO_CONDICIONAIS = "vendas.condicionais";
