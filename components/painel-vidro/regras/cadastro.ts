// O que ainda falta no cadastro da loja (as mesmas seis conferências de sempre).
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export function faltaNoCadastro(p: { perfil: any; company: any; email?: string | null; logo?: string | null }): string[] {
  const f = p.perfil || {};
  const nome = nomeDaLojaDe(f) || nomeDaLojaDe(p.company);
  const conferencias: [boolean, string][] = [
    [!!nome && nome !== "Minha Empresa", "Nome da empresa"],
    // Conta com CPF: o documento já está lá.
    [!!f.cnpj || !!f.cpf, "CNPJ"],
    [!!(f.email || p.email), "E-mail"],
    [!!f.phone, "Telefone"],
    [!!f.address, "Endereço"],
    [!!(f.logo_url || p.logo), "Logo"],
  ];
  return conferencias.filter(([ok]) => !ok).map(([, rotulo]) => rotulo);
}

export function textoDoCadastro(falta: string[]): string {
  return "Complete seu cadastro. " + (falta.length <= 3 ? "Falta: " + falta.join(", ") + "." : falta.length + " informações pendentes.");
}
