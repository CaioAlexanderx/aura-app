// ============================================================
// AURA. — Frente Mecânica e Autopeças (fase 1, 19/12/2026)
//
// Contrato mecanica-fase1-contrato.md. O mesmo teste da fase 2
// (utils/aplicacoes.pecasPorVeiculoLigado): company.segment === 'mecanica',
// lido do banco (/auth/me). Fora da frente: nenhuma query nova, telas iguais.
// O que é só de oficina (OS de veículo) ainda depende do extra "Ordem de
// Serviço" (pdv_settings.os_enabled), que já existe.
// ============================================================
import { pecasPorVeiculoLigado } from "./aplicacoes";

export function frenteMecanica(segment: string | null | undefined): boolean {
  return pecasPorVeiculoLigado(segment);
}

/** A OS de veículo: frente mecanica E Ordem de Serviço ligada. */
export function osDeVeiculoLigada(segment: string | null | undefined, osEnabled: boolean | null | undefined): boolean {
  return frenteMecanica(segment) && osEnabled === true;
}
