// ============================================================
// waEnviadas — o histórico "Enviadas" em português simples
//
// GET /whatsapp/outbox devolve só o que a fila guarda: telefone, tipo, nome do
// template, estado, motivo (código), tentativas, erro cru e data. NÃO devolve o nome
// da cliente nem um motivo legível para falha (last_error vem cru da Meta). Esta camada
// só traduz o que existe: não inventa campo. A cliente aparece pelo telefone até o
// backend mandar o nome (customer_name).
// ============================================================
import type { WaOutboxItem } from "@/services/waApi";
import type { WaModeloRaw } from "@/services/waConfigApi";
import { fmtPhoneBR, fmtWhenBR, waSkipReasonLabel } from "./waGuards";

/** Só o que é do varejo (aniversário, Venda+ e crediário). O resto da fila é de outras verticais. */
export function ehEnviadaDoVarejo(i: WaOutboxItem | null | undefined): boolean {
  const s = String(i?.source_type || "");
  return s === "aniversario" || s === "venda_mais" || s.startsWith("crediario");
}

const GRUPO: Record<string, string> = { aniversario: "Aniversário", venda_mais: "Venda+", crediario: "Crediário" };

function grupoDaFonte(source: string | null | undefined): string {
  const s = String(source || "");
  if (s.startsWith("crediario")) return GRUPO.crediario;
  return GRUPO[s] || "Mensagem";
}

/** "aura_aniv_carinhoso_com_v2" e "aura_cred_dia_pix" voltam para a chave do modelo. */
export function chaveDoTemplate(nome: string | null | undefined): string | null {
  const n = String(nome || "");
  if (!n.startsWith("aura_")) return null;
  return n.slice(5).replace(/_v\d+$/, "").replace(/_pix$/, "") || null;
}

export function mensagemDaLinha(i: WaOutboxItem, modelos: WaModeloRaw[] | null | undefined): string {
  const grupo = grupoDaFonte(i.source_type);
  const chave = chaveDoTemplate(i.template_name);
  const mod = chave ? (modelos || []).find((m) => m && m.key === chave) : null;
  return mod?.titulo ? `${grupo} · ${mod.titulo}` : grupo;
}

// Motivos em português simples (sem "template", "Meta" nem "fila"). O que não está aqui cai no texto do waGuards.
const MOTIVOS: Record<string, string> = {
  saldo_esgotado: "As mensagens do mês acabaram.",
  saldo_indisponivel: "Não consegui ler o saldo de mensagens agora.",
  numero_em_atencao: "O WhatsApp pediu cuidado com o número da loja e pausou as novidades.",
  opt_out: "A cliente pediu para não receber.",
  opted_out: "A cliente pediu para não receber.",
  no_opt_in: "A cliente ainda não autorizou receber.",
  sem_telefone: "Sem telefone no cadastro.",
  no_phone: "Sem telefone no cadastro.",
  telefone_invalido: "O telefone do cadastro não parece certo.",
  invalid_phone: "O telefone do cadastro não parece certo.",
  telefone_invalido_meta: "Esse número não recebe WhatsApp.",
  ja_enviado: "Ela já recebeu essa mensagem.",
  already_sent: "Ela já recebeu essa mensagem.",
  duplicate: "Ela já recebeu essa mensagem.",
  limite_por_contato: "Ela já recebeu mensagem da loja há pouco tempo.",
  template_nao_aprovado: "O texto ainda não foi aprovado pelo WhatsApp.",
  template_not_approved: "O texto ainda não foi aprovado pelo WhatsApp.",
  not_connected: "O WhatsApp da loja não estava conectado.",
  nao_conectado: "O WhatsApp da loja não estava conectado.",
  pausado: "Os envios estavam pausados.",
};

export type TomEstado = "ok" | "warn" | "danger" | "neutro";
export interface LinhaEnviada {
  id: string;
  cliente: string;
  mensagem: string;
  quando: string;
  estado: { texto: string; tom: TomEstado };
  /** Só quando não saiu. */
  motivo: string | null;
}

function estadoDe(status: string | null | undefined): { texto: string; tom: TomEstado } {
  switch (String(status || "")) {
    case "read": return { texto: "Lida", tom: "ok" };
    case "delivered": return { texto: "Entregue", tom: "ok" };
    case "sent": return { texto: "Enviada", tom: "neutro" };
    case "pending": return { texto: "Vai sair", tom: "neutro" };
    case "failed": return { texto: "Não saiu", tom: "danger" };
    case "skipped": return { texto: "Não saiu", tom: "warn" };
    default: return { texto: "Conferindo", tom: "neutro" };
  }
}

function motivoDe(i: WaOutboxItem): string | null {
  const status = String(i.status || "");
  if (status === "skipped") {
    const cod = String(i.skip_reason || "").trim().toLowerCase();
    return MOTIVOS[cod] || waSkipReasonLabel(i.skip_reason) || "Não foi enviada.";
  }
  if (status === "failed") {
    // last_error é texto cru da Meta (em inglês, às vezes JSON): nada disso vai para a tela.
    if (/131026|not a valid whatsapp|undeliverable/i.test(String(i.last_error || ""))) return MOTIVOS.telefone_invalido_meta;
    return "O WhatsApp não aceitou o envio.";
  }
  return null;
}

export function linhasEnviadas(items: WaOutboxItem[] | null | undefined, modelos: WaModeloRaw[] | null | undefined): LinhaEnviada[] {
  return (Array.isArray(items) ? items : []).filter(ehEnviadaDoVarejo).map((i) => ({
    id: String(i.id),
    cliente: fmtPhoneBR(i.to_phone),
    mensagem: mensagemDaLinha(i, modelos),
    quando: fmtWhenBR(i.created_at).replace(" ", " às "),
    estado: estadoDe(i.status),
    motivo: motivoDe(i),
  }));
}