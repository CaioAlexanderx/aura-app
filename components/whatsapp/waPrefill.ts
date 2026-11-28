// ============================================================
// waPrefill — monta o `extras.setup` do Embedded Signup com o cadastro
// da loja (doc "Pre-filled data" da Meta).
//
// Regras: campo vazio não vai; nada é inventado; nada é logado. Se faltar
// algo que a Meta exige para criar o portfólio (nome, e-mail, site), a
// janela volta ao fluxo padrão para aquele passo — por isso mandamos só o
// que existe, sem placeholder.
//
// O cadastro (GET /companies/:id/profile) hoje tem nome, e-mail, telefone
// e `address` em texto livre. Endereço estruturado e site ainda não
// existem nele: ficam de fora até o backend expor.
// ============================================================
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export type WaSetup = {
  business?: {
    name?: string;
    email?: string;
    website?: string;
    phone?: { code: number; number: string };
    timezone?: string;
  };
};

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Telefone BR em texto livre -> { code: 55, number } ou null se não der para confiar. */
export function telefoneParaMeta(raw: unknown): { code: number; number: string } | null {
  let d = str(raw).replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return { code: 55, number: d };
}

function siteValido(raw: unknown): string {
  const s = str(raw);
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s) ? s : "";
}

/** Fuso no formato que a Meta pede (offset UTC), pela UF quando houver. */
function fusoDaUf(uf: unknown): string {
  const u = str(uf).toUpperCase();
  if (u === "AC") return "UTC-05:00";
  if (u === "AM" || u === "RO" || u === "RR" || u === "MT" || u === "MS") return "UTC-04:00";
  return "UTC-03:00";
}

export function buildWaSetup(profile: any): WaSetup {
  if (!profile || typeof profile !== "object") return {};
  const business: NonNullable<WaSetup["business"]> = {};
  const name = nomeDaLojaDe(profile).slice(0, 75);
  if (name) business.name = name;
  const email = str(profile.email);
  if (email) business.email = email;
  const website = siteValido(profile.website);
  if (website) business.website = website;
  const phone = telefoneParaMeta(profile.phone);
  if (phone) business.phone = phone;
  if (Object.keys(business).length === 0) return {};
  business.timezone = fusoDaUf(profile.state ?? profile.uf);
  return { business };
}
