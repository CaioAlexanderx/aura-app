// Quem assina a arte: nome, logotipo, cor e contato, a partir do cadastro da
// loja e do Canal Digital. O contato é o endereço da loja online no ar; sem
// ela, o WhatsApp da loja; sem nenhum dos dois, nada.
import { nomeDaLojaDe, type EmpresaComNome } from "@/utils/nomeDaLoja";
import type { LojaDaArte } from "./tipos";

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "(11) 98765-4321"; número fora do padrão do Brasil não sai. */
export function telefoneNaArte(v: unknown): string {
  let d = String(v == null ? "" : v).replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return "";
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

export function montarLojaDaArte(empresa: { id: string } & NonNullable<EmpresaComNome>, perfil?: any, canal?: any): LojaDaArte {
  const noAr = canal?.exists !== false && canal?.is_published === true && !!txt(canal?.slug);
  const proprio = canal?.custom_domain_status === "active" ? txt(canal?.custom_domain).replace(/^https?:\/\//i, "").replace(/\/+$/, "") : "";
  const endereco = noAr ? proprio || `loja.getaura.com.br/${txt(canal.slug)}` : "";
  // Só o número que a loja pôs como WhatsApp: o telefone do cadastro pode ser pessoal.
  const zap = telefoneNaArte(canal?.whatsapp);
  return {
    id: empresa.id,
    nome: nomeDaLojaDe(perfil) || nomeDaLojaDe(empresa),
    logo: txt(perfil?.logo_url) || txt(canal?.logo_url) || null,
    contato: endereco || (zap ? `WhatsApp ${zap}` : null),
    link: endereco ? `https://${endereco}` : null,
    cor: canal && canal.exists !== false ? txt(canal.primary_color) || null : null,
  };
}
