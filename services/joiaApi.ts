// ============================================================
// AURA. — Ficha da peça: API client (Joias e semijoias, fase 0, 18/12/2026)
//
// Rotas /companies/:id/joia/produtos/:pid (Aura-backend, migration 520;
// contrato joias-fase0-contrato.md). Segue o Estoque: quem só consulta lê e
// não grava. Erros: { error, code } e a tela mostra a frase do servidor. Tudo
// em branco vai como { limpar: true } (o servidor não apaga com corpo vazio).
// ============================================================
import { request } from "./api";
import { corpoDoPutDaPeca, type FichaDaPeca, type FichaDaPecaApi } from "@/components/screens/estoque/item-form/joia";

const base = (companyId: string) => "/companies/" + companyId + "/joia";

export const joiaApi = {
  ficha: function (companyId: string, productId: string) {
    return request<{ ficha: FichaDaPecaApi | null }>(base(companyId) + "/produtos/" + productId, { retry: 1 });
  },
  gravarFicha: function (companyId: string, productId: string, ficha: FichaDaPeca) {
    return request<{ ficha: FichaDaPecaApi | null }>(base(companyId) + "/produtos/" + productId, { method: "PUT", body: corpoDoPutDaPeca(ficha), retry: 0 });
  },
};
