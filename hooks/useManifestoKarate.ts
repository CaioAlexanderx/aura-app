// ============================================================
// useManifestoKarate — identidade PRÓPRIA do app instalado do Karatê
// (#1521, 09/12/2026).
//
// O problema: o site tem UM manifesto (public/manifest.webmanifest), o do
// varejo: nome "Aura.", texto de loja, tela de abertura escura e ícone da
// Aura. Quem instalava pelo dojô ganhava tudo isso.
//
// A saída: enquanto a pessoa está em /karate, trocamos no <head> o link do
// manifesto por public/manifest-karate.webmanifest e as metas do iPhone
// (nome, ícone). O manifesto do Karatê tem `id` PRÓPRIO ("/karate"), então
// para o navegador é OUTRO app: não briga com o "Aura." de quem já instalou
// o varejo. start_url "/karate" abre direto no Dojô (ou na federação, que
// divide o mesmo índice).
//
// Ao sair de /karate tudo volta ao que era (mesmo padrão do favicon em
// app/karate/_layout.tsx). Não troca no portal público em subdomínio
// (isMicrositeHost): lá não se oferece instalação.
// ============================================================
import { useEffect } from "react";
import { Platform } from "react-native";
import { isMicrositeHost } from "@/utils/microsite";

export const MANIFESTO_KARATE = "/manifest-karate.webmanifest";
export const ICONE_IPHONE_KARATE = "/karate-icone-180.png";
export const NOME_APP_KARATE = "Aura Karatê";

type Troca = { sel: string; attr: "href" | "content"; valor: string };

export const TROCAS_KARATE: Troca[] = [
  { sel: 'link[rel="manifest"]', attr: "href", valor: MANIFESTO_KARATE },
  { sel: 'link[rel="apple-touch-icon"]', attr: "href", valor: ICONE_IPHONE_KARATE },
  { sel: 'meta[name="apple-mobile-web-app-title"]', attr: "content", valor: NOME_APP_KARATE },
  { sel: 'meta[name="application-name"]', attr: "content", valor: NOME_APP_KARATE },
  // Barra de status do iPhone instalado: texto escuro sobre o papel.
  { sel: 'meta[name="apple-mobile-web-app-status-bar-style"]', attr: "content", valor: "default" },
];

/** Aplica as trocas e devolve a função que desfaz. Exportada para teste. */
export function aplicarManifestoKarate(doc: Document): () => void {
  const anteriores: Array<[Element, Troca, string | null]> = [];
  for (const t of TROCAS_KARATE) {
    const el = doc.querySelector(t.sel);
    if (!el) continue;
    anteriores.push([el, t, el.getAttribute(t.attr)]);
    el.setAttribute(t.attr, t.valor);
  }
  return () => {
    for (const [el, t, antes] of anteriores) {
      if (antes == null) el.removeAttribute(t.attr);
      else el.setAttribute(t.attr, antes);
    }
  };
}

export function useManifestoKarate() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (isMicrositeHost()) return;
    return aplicarManifestoKarate(document);
  }, []);
}
