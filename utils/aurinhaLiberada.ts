// ============================================================
// AURA. — Trava da Aurinha no WhatsApp, 28/11/2026
//
// Decisão do Caio: a primeira versão do WhatsApp sai SEM a Aurinha (a IA que
// responde as clientes), porque ainda há teste a fazer. O código fica; a
// lojista não vê nada dela. A equipe Aura e a empresa sandbox continuam
// vendo, para testar. Mesmo desenho de utils/whatsappOficialLiberado.ts.
//
// O backend tem a trava gêmea (env AURINHA_WA_LIBERADA): sem ela o servidor
// não responde por loja nenhuma.
//
// COMO LIGAR: trocar a constante para true e publicar o app (e ligar a env
// no backend).
// ============================================================

import { ehEquipeAura } from "@/utils/equipeAura";
import { empresaSandbox } from "@/utils/whatsappOficialLiberado";

export const AURINHA_WA_LIBERADA = false;

/**
 * A Aurinha aparece? Constante ligada, equipe Aura OU empresa sandbox.
 * `liberada` existe para os testes ligarem a trava.
 */
export function aurinhaVisivel(
  user: unknown,
  company: unknown,
  consolidado: boolean = false,
  liberada: boolean = AURINHA_WA_LIBERADA,
): boolean {
  if (liberada === true) return true;
  if (ehEquipeAura(user)) return true;
  return empresaSandbox(company, consolidado === true);
}
