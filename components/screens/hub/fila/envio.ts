// ============================================================
// Fila do dia — como o texto chega ao WhatsApp da loja (contrato E2, seção 6)
//
//   Computador: https://web.whatsapp.com/send?phone=…&text=… numa JANELA menor ao lado. PROVADO (29/11): o
//     WhatsApp Web corta o vínculo com quem o abriu (COOP same-origin-allow-popups), então o handle da janela não
//     serve depois da navegação: não se reusa a janela, não se lê `closed`. Só uma coisa depende dele: o
//     about:blank do texto que ainda não está pronto, que se navega ANTES de o WhatsApp assumir a página.
//   Celular: https://wa.me/<tel>?text=… (o WhatsApp da loja abre direto).
//
// O pop-up só abre se `window.open` rodar de forma SÍNCRONA dentro do toque. Por isso `tocarItem` abre a janela
// antes de qualquer `await`. Texto pronto: abre direto e chama `abrir` em paralelo. Sem texto pronto (aniversário
// com presente, cupom nasce no toque): abre about:blank e navega quando `abrir` responder.
// ============================================================
import { Linking, Platform } from "react-native";
import { filaApi, fraseDoErro, type FilaItem } from "@/services/filaApi";
import { digitosDoTelefone, linkDoCelular } from "../ChamarPeloCelular";
import {
  aplicarItem, avisar, comecarMudanca, marcarEnviadaAgora, marcarTocadaAgora, restaurarItem, terminarMudanca,
} from "@/stores/waFila";
import { copyToClipboard } from "@/utils/clipboard";

export const FRASE_BLOQUEADO = "O navegador bloqueou a janela do WhatsApp. Libere os pop-ups da Aura ou copie o texto.";

const WEB = Platform.OS === "web" && typeof window !== "undefined";

/** Aparelho de toque (celular ou tablet): lá o WhatsApp da loja é o do próprio aparelho. */
export function ehCelular(): boolean {
  if (Platform.OS !== "web") return true;
  if (typeof navigator === "undefined") return false;
  try {
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")) return true;
    return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  } catch { return false; }
}

export function urlWeb(telefone: string | null | undefined, texto: string | null | undefined): string | null {
  const d = digitosDoTelefone(telefone);
  if (d.length < 12) return null;
  const t = (texto || "").trim();
  return `https://web.whatsapp.com/send?phone=${d}${t ? `&text=${encodeURIComponent(t)}` : ""}`;
}

export function urlCelular(telefone: string | null | undefined, texto: string | null | undefined): string | null {
  const d = digitosDoTelefone(telefone);
  if (d.length < 12) return null;
  return linkDoCelular(telefone, texto);
}

/** O link certo para o aparelho de agora. */
export function urlDoEnvio(telefone: string | null | undefined, texto: string | null | undefined, celular = ehCelular()): string | null {
  return celular ? urlCelular(telefone, texto) : urlWeb(telefone, texto);
}

/** Janela menor ao lado, no canto direito da tela. */
export function caracteristicasDaJanela(): string {
  const L = 560, A = 760;
  let esq = 0, topo = 40;
  try {
    const s: any = window.screen || {};
    esq = Math.max(0, (s.availLeft || 0) + (s.availWidth || 1280) - L - 8);
    topo = (s.availTop || 0) + 40;
  } catch { /* sem medidas: canto de cima */ }
  return `popup,width=${L},height=${A},left=${esq},top=${topo}`;
}

/** Primeiro nome ("Marta Lins" -> "Marta"). */
export function primeiroNome(nome: string | null | undefined): string {
  return String(nome || "").trim().split(/\s+/)[0] || "";
}

export type Filtro = "tudo" | "parcela" | "aniversario" | "faz_tempo" | "avulso";

export function doFiltro(itens: FilaItem[], filtro: Filtro): FilaItem[] {
  return filtro === "tudo" ? itens : itens.filter((i) => i.tipo === filtro);
}

/** A da vez: a primeira pronta, na ordem em que a fila vem do servidor (parcelas, aniversários, faz tempo, avulsos). */
export function proximaDaVez(itens: FilaItem[]): FilaItem | null {
  return itens.find((i) => i.estado === "pronta") || null;
}

const FEITAS = ["enviada", "respondeu", "paga", "comprou"];
export const estaFeita = (i: FilaItem) => FEITAS.includes(i.estado);

export function contagens(itens: FilaItem[]) {
  const por = (t: string) => itens.filter((i) => i.tipo === t).length;
  return {
    tudo: itens.length, parcela: por("parcela"), aniversario: por("aniversario"), faz_tempo: por("faz_tempo"), avulso: por("avulso"),
    prontas: itens.filter((i) => i.estado === "pronta").length,
    abertas: itens.filter((i) => i.estado === "tocada").length,
    feitas: itens.filter(estaFeita).length,
  };
}

// ── o toque ─────────────────────────────────────────────────
export interface ResultadoToque {
  ok: boolean;
  /** Já havia um toque neste item em andamento: nada foi feito. */
  ignorado?: boolean;
  /** O navegador não deixou abrir a janela. */
  bloqueado?: boolean;
  erro?: string;
}

const emAndamento = new Set<string>();

/**
 * "Enviar esta" / "Enviar a próxima". A janela abre ANTES de qualquer await (o pop-up exige o gesto do toque);
 * a vez avança na hora; se o servidor recusar, o item volta e a frase dele aparece.
 */
export async function tocarItem(companyId: string, item: FilaItem): Promise<ResultadoToque> {
  if (emAndamento.has(item.id)) return { ok: false, ignorado: true };
  const celular = ehCelular();
  const prontoLocal = item.texto_pronto !== false && !!(item.texto || "").trim();
  const urlLocal = prontoLocal ? urlDoEnvio(item.telefone, item.texto, celular) : null;
  if (prontoLocal && !urlLocal) {
    const texto = "O telefone desta cliente não é válido para abrir o WhatsApp.";
    avisar({ tipo: "erro", texto, itemId: item.id });
    return { ok: false, erro: texto };
  }
  emAndamento.add(item.id);

  // 1. A janela, síncrona, dentro do toque.
  let janela: Window | null = null;
  if (WEB) {
    try {
      janela = window.open(urlLocal || "about:blank", "_blank", celular ? undefined : caracteristicasDaJanela());
    } catch { janela = null; }
    if (!janela) {
      emAndamento.delete(item.id);
      avisar({ tipo: "bloqueio", texto: FRASE_BLOQUEADO, itemId: item.id });
      return { ok: false, bloqueado: true, erro: FRASE_BLOQUEADO };
    }
  }

  // 2. A vez avança agora; o servidor confirma depois.
  avisar(null);
  comecarMudanca();
  const antes = marcarTocadaAgora(item.id);
  try {
    const r = await filaApi.abrir(companyId, item.id);
    if (r?.item) aplicarItem(r.item);
    if (!prontoLocal) {
      const url = urlDoEnvio(r?.telefone || item.telefone, r?.texto, celular);
      if (!url) throw { data: { error: "O telefone desta cliente não é válido para abrir o WhatsApp." } };
      if (WEB && janela) { try { janela.location.href = url; } catch { /* a janela já seguiu sozinha */ } }
      else void Linking.openURL(url).catch(() => {});
    } else if (!WEB && urlLocal) {
      void Linking.openURL(urlLocal).catch(() => {});
    }
    return { ok: true };
  } catch (e: any) {
    restaurarItem(antes);
    if (!prontoLocal && janela) { try { janela.close(); } catch { /* ok */ } }
    const texto = fraseDoErro(e, "Não consegui preparar esta mensagem agora. Tente de novo.");
    avisar({ tipo: "erro", texto, itemId: item.id });
    return { ok: false, erro: texto };
  } finally {
    terminarMudanca();
    emAndamento.delete(item.id);
  }
}

/**
 * QR e "Copiar o texto" também carimbam o toque. Devolve o texto e o telefone que o servidor preparou
 * (o do cupom, no aniversário com presente), ou null se não deu.
 */
export async function carimbarToque(companyId: string, item: FilaItem): Promise<{ texto: string; telefone: string } | null> {
  if (emAndamento.has(item.id)) return null;
  emAndamento.add(item.id);
  avisar(null);
  comecarMudanca();
  const antes = marcarTocadaAgora(item.id);
  try {
    const r = await filaApi.abrir(companyId, item.id);
    if (r?.item) aplicarItem(r.item);
    return { texto: r?.texto ?? item.texto, telefone: r?.telefone || item.telefone };
  } catch (e: any) {
    restaurarItem(antes);
    avisar({ tipo: "erro", texto: fraseDoErro(e, "Não consegui preparar esta mensagem agora. Tente de novo."), itemId: item.id });
    return null;
  } finally {
    terminarMudanca();
    emAndamento.delete(item.id);
  }
}

/** "Copiar o texto": carimba o toque e copia o texto que o servidor preparou. */
export async function copiarTexto(companyId: string, item: FilaItem): Promise<boolean> {
  // Texto já pronto: copia dentro do toque (o navegador exige o gesto), carimba em seguida.
  if (item.texto_pronto !== false && (item.texto || "").trim()) {
    const ok = await copyToClipboard(item.texto);
    void carimbarToque(companyId, item);
    return ok;
  }
  const r = await carimbarToque(companyId, item);
  return r ? copyToClipboard(r.texto) : false;
}

/** "Já enviei": marca na hora; se o servidor recusar, volta. */
export async function jaEnviei(companyId: string, id: string): Promise<boolean> {
  if (emAndamento.has("enviada:" + id)) return false;
  emAndamento.add("enviada:" + id);
  avisar(null);
  comecarMudanca();
  const antes = marcarEnviadaAgora(id);
  try {
    const r = await filaApi.enviada(companyId, id);
    if (r?.item) aplicarItem(r.item);
    return true;
  } catch (e: any) {
    restaurarItem(antes);
    avisar({ tipo: "erro", texto: fraseDoErro(e, "Não consegui marcar agora. Tente de novo."), itemId: id });
    return false;
  } finally {
    terminarMudanca();
    emAndamento.delete("enviada:" + id);
  }
}
