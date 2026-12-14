import { request } from "./api";
// ap-29b (14/12/2026): vendedoras pela cópia local no app para PC sem servidor.
import { comRespostaLocal, vendedoresNoFormatoDaApi } from "@/lib/offline/respostasLocais";

export var employeesApi = {
  list: function(companyId: string, includeInactive?: boolean) {
    return comRespostaLocal<{ total: number; employees: any[] }>(
      function() { return request<{ total: number; employees: any[] }>("/companies/" + companyId + "/employees" + (includeInactive ? "?include_inactive=true" : "")); },
      function(db) { return vendedoresNoFormatoDaApi(db); },
    );
  },
  create: function(companyId: string, body: any) { return request<any>("/companies/" + companyId + "/employees", { method: "POST", body: body }); },
  update: function(companyId: string, eid: string, body: any) { return request<any>("/companies/" + companyId + "/employees/" + eid, { method: "PATCH", body: body }); },
  remove: function(companyId: string, eid: string) { return request<any>("/companies/" + companyId + "/employees/" + eid, { method: "DELETE" }); },
};
