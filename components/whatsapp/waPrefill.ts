// ============================================================
// waPrefill — monta o `extras.setup` do Embedded Signup com o cadastro
// da loja (doc "Pre-filled data" da Meta).
//
// Regras: campo vazio não vai; nada é inventado; nada é logado. Se faltar
// algo que a Meta exige para criar o portfólio (nome, e-mail, site), a
// janela volta ao fluxo padrão para aquele passo — por isso mandamos só o
// que existe, sem placeholder.
//
// O cadastro (GET /companies/:id/profile) expõe nome, e-mail, telefone,
// site e o endereço estruturado (rua, número, cidade, UF, CEP). O endereço
// só vai quando há ao menos rua e cidade: meia morada confunde mais que
// ajuda. País é sempre Brasil.
// ============================================================
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export type WaSetup = {
  business?: {
    name?: string;
    email?: string;
    website?: string;
    phone?: { code: number; number: string };
    timezone?: string;
    address?: { streetAddress1: string; streetAddress2?: string; city?: string; state?: string; zipPostal?: string; country: string };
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

function enderecoParaMeta(profile: any): NonNullable<NonNullable<WaSetup["business"]>["address"]> | null {
  const rua = str(profile.address_street);
  const cidade = str(profile.address_city);
  if (!rua || !cidade) return null;
  const numero = str(profile.address_number);
  const bairro = str(profile.address_district);
  const compl = str(profile.address_complement);
  const uf = str(profile.address_state).toUpperCase();
  const cep = str(profile.address_zip).replace(/\D/g, "");
  const a: NonNullable<NonNullable<WaSetup["business"]>["address"]> = {
    streetAddress1: [rua, numero].filter(Boolean).join(", ").slice(0, 100),
    city: cidade,
    country: "BR",
  };
  const l2 = [compl, bairro].filter(Boolean).join(" - ");
  if (l2) a.streetAddress2 = l2.slice(0, 100);
  if (uf.length === 2) a.state = uf;
  if (cep.length === 8) a.zipPostal = cep;
  return a;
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
  const address = enderecoParaMeta(profile);
  if (address) business.address = address;
  if (Object.keys(business).length === 0) return {};
  business.timezone = fusoDaUf(profile.address_state || profile.state || profile.uf);
  return { business };
}
