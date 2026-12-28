// ============================================================
// AURA. — Nota com cores e tamanhos: o servidor já entende a grade? (28/12/2026)
//
// O servidor antigo recusa a grade em produto novo e IGNORA, calado, o
// tamanho novo e a mudança em produto que já existe. Por isso a pergunta vem
// antes de enviar: a rota da leitura do fornecedor nasceu junto com a grade
// (404 = servidor antigo). Se mesmo assim a recusa chegar, ela é reconhecida.
// ============================================================
import { request } from "@/services/api";
import type { ItemDosModelos, ParteDosModelos } from "./tipos";

const DO_NCM = ["ncm", "cest", "ncm_origem"];
/** Só o NCM guardado por tamanho não basta para segurar a entrada. */
const alemDoNcm = (o: any) => !!o && Object.keys(o).some((k) => !DO_NCM.includes(k));

/** Este item só entra certo num servidor que conhece a grade? */
export function pedeGrade(i: Pick<ItemDosModelos, "corpo">): boolean {
  const c: any = i.corpo || {};
  return (Array.isArray(c.new_variants) && c.new_variants.length > 0)
    || (Array.isArray(c.variants) && c.variants.some((v: any) => alemDoNcm(v.changes)))
    || alemDoNcm(c.product_changes);
}

let entende = false;
/** Só para os testes. */
export function esquecerServidor() { entende = false; }

/** false = servidor antigo. Sem resposta (rede), segue: quem responde é a entrada. */
export async function servidorEntendeGrade(companyId: string, cnpj: string | null | undefined): Promise<boolean> {
  if (entende) return true;
  const d = String(cnpj || "").replace(/\D/g, "");
  try {
    await request("/companies/" + companyId + "/products/supplier-reading?cnpj=" + d, { retry: 0 });
    entende = true;
  } catch (e: any) {
    if (e && e.status === 404) return false;
    if (e && e.status === 400) entende = true;
  }
  return true;
}

/** O 400 do servidor antigo: pede quantidade (ou recusa a grade) num item que mandou a grade. */
export function recusaDeServidorAntigo(erro: any, parte: ParteDosModelos | null | undefined): boolean {
  // Servidor que já respondeu pela rota nova não é o antigo: a recusa é do modelo.
  if (entende) return false;
  const lines = erro && erro.status === 400 && erro.data && Array.isArray(erro.data.lines) ? erro.data.lines : [];
  return !!parte && lines.some((l: any) => {
    const it = parte.itens[Number(l.index)];
    const novas = it && (it.corpo as any).new_variants;
    return Array.isArray(novas) && novas.length > 0 && l.new_variant == null && !l.variant_id
      && /^(informe a quantidade|produto novo entra sem cor e tamanho)/i.test(String(l.error || ""));
  });
}
