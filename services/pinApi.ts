// ============================================================
// AURA. — PIN do operador do Caixa (ap-33, 14/12/2026)
//
// As rotas do Aura-backend (src/routes/syncPins.js, migration 505), sempre em
// /companies/:id/sync/pins:
//
//   GET    /                { pronto, pode_gerir, vendedoras: [...] }
//   PUT    /:employeeId     { pin: "4 dígitos" } → { employee_id, tem_pin: true }
//   DELETE /:employeeId     → { employee_id, tem_pin: false }
//
// Quem pode mexer: a própria vendedora ou o dono/admin. Erros com `code`:
// PIN_INVALIDO, PIN_FRACO, SOMENTE_PROPRIA_OU_DONO, VENDEDORA_NAO_ENCONTRADA,
// MIGRATION_PENDENTE (503). O PIN nunca volta do servidor.
// ============================================================
import { request } from "./api";

export type VendedoraDoPin = {
  employee_id: string;
  nome: string;
  eu: boolean;
  pode_mexer: boolean;
  tem_pin: boolean;
  pin_definido_em: string | null;
};

export type ListaDePins = { pronto: boolean; pode_gerir: boolean; vendedoras: VendedoraDoPin[] };

function rota(companyId: string, resto = ""): string {
  return "/companies/" + encodeURIComponent(companyId) + "/sync/pins" + resto;
}

export const pinApi = {
  listar: async (companyId: string): Promise<ListaDePins> => {
    const r = await request<Partial<ListaDePins>>(rota(companyId), { retry: 1 });
    return {
      pronto: r?.pronto !== false,
      pode_gerir: !!r?.pode_gerir,
      vendedoras: Array.isArray(r?.vendedoras) ? (r!.vendedoras as VendedoraDoPin[]) : [],
    };
  },
  definir: (companyId: string, employeeId: string, pin: string) =>
    request<{ employee_id: string; tem_pin: true }>(rota(companyId, "/" + encodeURIComponent(employeeId)), { method: "PUT", body: { pin }, retry: 0 }),
  apagar: (companyId: string, employeeId: string) =>
    request<{ employee_id: string; tem_pin: false }>(rota(companyId, "/" + encodeURIComponent(employeeId)), { method: "DELETE", retry: 0 }),
};

/** A frase para a pessoa, pelo `code` do servidor. */
export function mensagemDoPin(e: any): string {
  const code = e?.data?.code || e?.code;
  switch (code) {
    case "PIN_INVALIDO": return "O PIN tem de ter 4 números.";
    case "PIN_FRACO": return "Esse PIN é fácil demais de adivinhar (1111, 1234...). Escolha outro.";
    case "SOMENTE_PROPRIA_OU_DONO": return "Só a própria vendedora ou o dono da loja mexe neste PIN.";
    case "VENDEDORA_NAO_ENCONTRADA": return "Essa vendedora não está mais ativa na loja.";
    case "MIGRATION_PENDENTE": return "O PIN ainda não está pronto no servidor. Tente mais tarde.";
    default:
      if (e?.isNetworkError || !(Number(e?.status) > 0)) return "Sem internet: definir o PIN precisa de conexão.";
      return "Não deu para salvar o PIN agora. Tente de novo.";
  }
}
