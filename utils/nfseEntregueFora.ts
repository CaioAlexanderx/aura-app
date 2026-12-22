// ============================================================
// AURA. — "Serviço entregue fora da loja" na nota de serviço (F2-1 entrega B,
// 22/12/2026). Regras puras da caixinha, sem react-native.
//
// Mockup aprovado: reforma-2027/f2-1-entrega-b-mockup (Nina). Textos da
// tabela do mockup, palavra por palavra. Nenhum código fiscal aqui: o
// backend escolhe o indicador da operação; a tela só diz onde o serviço foi
// feito. O endereço digitado vale SÓ para esta nota (como o /completar):
// nada vai para o cadastro do cliente.
// ============================================================
import type { ClienteDaNfse, EnderecoDaNotaNfse } from "@/services/nfseAutomaticaApi";

export const TEXTO_ENTREGUE_FORA = {
  caixinha: "Serviço entregue fora da loja",
  apoio: "Por exemplo, na casa ou na empresa do cliente.",
  trocar: "Quer outro? Toque em \"Trocar o endereço\".",
  faltaEndereco: "Para a nota sair certinha, precisamos saber onde o serviço foi feito.",
  faltaEnderecoResto: "Preencha o CEP e a Aura completa o resto.",
  faltaCep: "Falta o CEP.",
  faltaNumero: "Falta o número.",
  cepNaoAchado: "O CEP não foi encontrado. Confira os números.",
} as const;

/** Fase da busca do CEP. "falhou" = sem internet / ViaCEP fora: o servidor tenta de novo. */
export type FaseDoCep = "vazio" | "buscando" | "achou" | "nao_achou" | "falhou";

export type EnderecoDigitado = {
  cep: string;
  numero: string;
  complemento: string;
  fase: FaseDoCep;
  /** O que o CEP trouxe (rua, bairro, cidade, UF, IBGE). */
  achado: { rua: string; bairro: string; cidade: string; uf: string; ibge: string } | null;
};

export const ENDERECO_DIGITADO_VAZIO: EnderecoDigitado = { cep: "", numero: "", complemento: "", fase: "vazio", achado: null };

const t = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const digitos = (v: unknown) => t(v).replace(/\D/g, "");

/** O cliente da venda já tem endereço completo no cadastro (estado 2 do mockup). */
export function clienteComEndereco(c: ClienteDaNfse | null | undefined): boolean {
  return !!(c && c.endereco_completo && c.endereco);
}

/** "Vamos usar o endereço de {nome}: {rua}, {número}, {bairro}, {cidade}." */
export function fraseDoEnderecoDoCliente(c: ClienteDaNfse | null | undefined): string {
  if (!c || !c.endereco) return "";
  const e = c.endereco;
  const partes = [e.logradouro, e.numero, e.bairro, e.cidade].map(t).filter(Boolean).join(", ");
  const nome = t(c.nome);
  return nome ? `Vamos usar o endereço de ${nome}: ${partes}.` : `Vamos usar o endereço do cliente: ${partes}.`;
}

/** "Rua das Flores, Centro, Campinas - SP": a linha verde debaixo do CEP. */
export function linhaDoCepAchado(e: EnderecoDigitado): string {
  if (e.fase !== "achou" || !e.achado) return "";
  const cidade = [t(e.achado.cidade), t(e.achado.uf)].filter(Boolean).join(" - ");
  return [t(e.achado.rua), t(e.achado.bairro), cidade].filter(Boolean).join(", ");
}

/**
 * Por que o "Completar e emitir" está travado (null = pronto ou buscando).
 * Ordem: CEP, CEP não achado, número.
 */
export function motivoDoEnderecoTravado(e: EnderecoDigitado): string | null {
  if (digitos(e.cep).length !== 8) return TEXTO_ENTREGUE_FORA.faltaCep;
  if (e.fase === "nao_achou") return TEXTO_ENTREGUE_FORA.cepNaoAchado;
  if (!t(e.numero)) return TEXTO_ENTREGUE_FORA.faltaNumero;
  return null;
}

/** CEP de 8 dígitos (achado, ou a busca falhou e o servidor tenta) + número. */
export function enderecoPronto(e: EnderecoDigitado): boolean {
  return motivoDoEnderecoTravado(e) === null && (e.fase === "achou" || e.fase === "falhou");
}

/** Corpo do endereço para /emitir e /completar (formato do backend). */
export function enderecoParaNota(e: EnderecoDigitado): EnderecoDaNotaNfse {
  const a = e.achado;
  const n = (v: unknown) => (t(v) === "" ? null : t(v));
  return {
    cep: digitos(e.cep),
    numero: t(e.numero),
    complemento: n(e.complemento),
    logradouro: n(a && a.rua),
    bairro: n(a && a.bairro),
    cidade: n(a && a.cidade),
    uf: n(a && a.uf),
    cMun: n(a && a.ibge),
  };
}
