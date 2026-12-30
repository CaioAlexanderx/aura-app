// ============================================================
// AURA. — Comprovante no WhatsApp: a regra e os textos (plano 2027, 4B)
//
// Mockup aprovado: F4-Mandar-comprovante. A Aura não envia nada: monta a
// mensagem e abre o WhatsApp da loja. Por isso a tela diz "pronto para
// enviar", nunca "enviado".
// ============================================================
import { ERRO_TELEFONE_LONGO, normalizarTelefone } from "@/utils/telefone";
import { buildWhatsAppUrl } from "@/utils/whatsapp";

/** Só `true` liga (servidor antigo não manda o campo). */
export function comprovanteLigado(settings: { comprovante?: unknown } | null | undefined): boolean {
  return !!settings && settings.comprovante === true;
}

/** "livia  souza" → "Livia". Vazio quando não há nome. */
export function primeiroNomeDe(nome: string | null | undefined): string {
  const p = String(nome || "").trim().split(/\s+/)[0] || "";
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : "";
}

/** O que falta no WhatsApp digitado, ou null. Vazio pode: a pessoa escolhe a conversa no próprio WhatsApp. */
export function erroDoWhatsapp(v: string): string | null {
  const { digitos, erro } = normalizarTelefone(v);
  if (erro) return ERRO_TELEFONE_LONGO;
  if (!digitos || (/^[1-9][1-9]/.test(digitos) && (digitos.length === 10 || digitos.length === 11))) return null;
  return TEXTOS_COMPROVANTE.faltaNumero;
}

export function mensagemDoComprovante({ nome, loja, url }: { nome?: string | null; loja?: string | null; url: string }): string {
  const p = primeiroNomeDe(nome);
  // Sem nome fantasia, a razão social do MEI traz o CPF no fim: ele não vai na mensagem.
  const l = String(loja || "").replace(/[\d./-]{8,}/g, "").trim().replace(/[\s.]+$/, "");
  return `${p ? `Oi, ${p}!` : "Oi!"}${l ? ` Aqui é ${l}.` : ""} Este é o comprovante da sua compra: ${url}`;
}

/** Sem número, abre o WhatsApp para a pessoa escolher a conversa. */
export function enderecoDoWhatsapp(whatsapp: string, mensagem: string): string {
  return buildWhatsAppUrl(whatsapp, mensagem) || `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
}

export const TEXTOS_COMPROVANTE = {
  convite: "Mandar comprovante",
  titulo: "Para quem vai o comprovante?",
  campoNome: "Primeiro nome",
  campoWhatsapp: "WhatsApp",
  exemploWhatsapp: "(11) 90000-0000",
  ficaSalva: (nome: string) => `${nome} fica nos seus clientes.`,
  mandar: "Mandar pelo meu WhatsApp",
  preparando: "Preparando o comprovante",
  agoraNao: "Agora não",
  faltaNumero: "Confira o WhatsApp, por favor: é o DDD e o número, como (11) 90000-0000.",
  pronto: "Pronto para enviar",
  confira: "A mensagem está aberta no seu WhatsApp. Confira e toque em enviar.",
  falta: "O comprovante está pronto. Toque para abrir o seu WhatsApp com a mensagem escrita.",
  abrir: "Abrir o WhatsApp",
  abrirDeNovo: "Abrir de novo",
  copiar: "Copiar o endereço",
  copiado: "Endereço copiado",
  novaVenda: "Nova venda",
  fechar: "Fechar",
  salva: (nome: string) => `${nome} está nos seus clientes.`,
  jaExistia: (nome: string) => `Este WhatsApp já estava nos seus clientes, com o nome ${nome}. A compra entrou nessa ficha.`,
  naoSalvou: (nome: string) => `Não deu para salvar ${nome} nos clientes.`,
  salvarDeNovo: "Tentar de novo",
  erroTitulo: "O comprovante não ficou pronto",
  erroRede: "Confira a internet e tente de novo. A venda já está registrada.",
  tentar: "Tentar de novo",
} as const;
