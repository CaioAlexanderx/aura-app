// ============================================================
// AURA. — Nota com cores e tamanhos: o jeito de cada fornecedor (28/12/2026)
//
//   GET /products/supplier-reading?cnpj=   → { regras: {...} | null }
//   PUT /products/supplier-reading { cnpj, supplier_id?, regras }
//
// É uma ajuda: servidor sem a rota, rede ruim ou resposta estranha nunca
// atrapalham a entrada (null e false, sem erro).
// ============================================================
import { request } from "@/services/api";
import type { LeituraParaGuardar, RegrasDoFornecedor } from "./tipos";

const rota = (companyId: string) => "/companies/" + companyId + "/products/supplier-reading";
const soNumeros = (v: string | null | undefined) => String(v || "").replace(/\D/g, "");

export async function buscarLeitura(companyId: string, cnpj: string | null | undefined): Promise<RegrasDoFornecedor | null> {
  const d = soNumeros(cnpj);
  if (!companyId || !d) return null;
  try {
    const r = await request<{ regras: RegrasDoFornecedor | null }>(rota(companyId) + "?cnpj=" + d, { retry: 0, timeout: 5000 });
    const regras = r && r.regras;
    return regras && typeof regras === "object" && !Array.isArray(regras) ? regras : null;
  } catch {
    return null;
  }
}

/** true = guardou. Chame depois de dar entrada, sem esperar. */
export async function guardarLeitura(companyId: string, leitura: LeituraParaGuardar): Promise<boolean> {
  const cnpj = soNumeros(leitura.cnpj);
  if (!companyId || !cnpj) return false;
  try {
    const body: Record<string, unknown> = { cnpj, regras: leitura.regras };
    if (leitura.supplier_id) body.supplier_id = leitura.supplier_id;
    await request(rota(companyId), { method: "PUT", body, retry: 0 });
    return true;
  } catch {
    return false;
  }
}
