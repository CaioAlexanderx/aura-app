// Regras puras da entrada do ChatGPT (30/12/2026).
import { TEXTOS_ENTRADA, TEXTOS_LISTA } from "@/constants/entradaChatgpt";
import type { Duvida, ItemDaLista } from "@/utils/lerLista";

/** Só o Negócio: as outras frentes têm casa e entrada próprias. */
export function frenteComEntrada(company: { vertical_active?: string | null; vertical?: string | null } | null | undefined, vaiParaOStudio: boolean): boolean {
  if (!company || vaiParaOStudio) return false;
  const v = company.vertical_active ?? company.vertical ?? "";
  return !/^(odonto|food|studio|karate)/.test(String(v));
}

/** wa.me para o número da própria pessoa; sem número, o WhatsApp pergunta para quem. */
export function linkParaOMeuWhatsapp(numero: string | null | undefined): string {
  const d = String(numero || "").replace(/\D/g, "");
  const br = /^\d{10,11}$/.test(d) ? "55" + d : /^55\d{10,11}$/.test(d) ? d : "";
  return "https://wa.me/" + br + "?text=" + encodeURIComponent(TEXTOS_ENTRADA.whatsappTexto);
}

/** O texto colado entra no campo; o que já estava lá não some. */
export function juntarColado(antes: string, colado: string): string {
  const novo = colado.replace(/\r\n?/g, "\n");
  if (!antes.trim()) return novo;
  if (!novo.trim() || antes.includes(novo.trim())) return antes;
  return antes.replace(/\s+$/, "") + "\n" + novo;
}

export function motivoEmPalavras(motivo: Duvida, trecho?: string): string {
  switch (motivo) {
    case "sem_nome": return "Falta o nome da peça.";
    case "preco": return "Não deu para ler o preço.";
    case "dois_precos": return "Tem mais de um preço nesta linha.";
    case "preco_ou_quantidade": return trecho + " é o preço ou a quantidade?";
    case "tamanho_ou_quantidade": return trecho + " é o tamanho ou a quantidade?";
    case "colunas": return "Não deu para ler a linha inteira.";
    default: return "Não parece uma peça.";
  }
}

/** Tem algo que a equipe consiga montar? Só conversa do ChatGPT não vai. */
export const temPeca = (itens: ItemDaLista[]): boolean => itens.some((i) => i.tipo === "peca" || (i.tipo === "duvida" && i.motivo !== "nao_parece"));

export function falhaDaLista(e: any): string {
  const codigo = String(e?.data?.code || e?.code || "");
  if (e?.isNetworkError || codigo === "network" || codigo === "timeout") return TEXTOS_LISTA.semConexao;
  // O servidor já responde em português para a pessoa (vazia, grande, sem permissão, desligado).
  const st = Number(e?.status);
  return st >= 400 && st < 500 && typeof e?.message === "string" && e.message ? e.message : TEXTOS_LISTA.naoFoi;
}
