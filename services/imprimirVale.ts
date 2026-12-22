// ============================================================
// AURA. — Imprimir o vale-presente (22/12/2026)
//
// O papel que vai de presente: só os vales da venda, sem os preços da
// compra. Serve para o botão da venda concluída e para a 2ª via em Vendas.
// O HTML vem do servidor (GET /print/vale-presente/:saleId); a impressão é
// a térmica de sempre (services/printWindow).
//
// Chamar de forma SÍNCRONA no clique: a janela abre antes de buscar o papel.
// ============================================================
import { Platform } from "react-native";
import { toast } from "@/components/Toast";
import { openPrintWindow, type PrintOutcome } from "@/services/printWindow";
import { valePresenteApi } from "@/services/valePresenteApi";

export function imprimirPapelDoVale(companyId: string, saleId: string, token: string | null): Promise<PrintOutcome> {
  if (!token || !companyId) { toast.error("Sessão expirada"); return Promise.resolve("error"); }
  if (Platform.OS !== "web" || typeof window === "undefined") {
    toast.info("Impressão disponível apenas na versão web");
    return Promise.resolve("error");
  }
  return openPrintWindow(async () => {
    // Sem internet também cai na mensagem: a venda já está registrada, falta só o papel.
    const r = await valePresenteApi.papelHtml(companyId, saleId, token, { autoprint: true }).catch(() => ({ ok: false as const, status: 0 }));
    if (!r.ok) return { ok: false as const, error: r.status === 404 ? "Esta venda não tem vale-presente." : "Não deu para imprimir o vale-presente. A venda está salva. Tente de novo." };
    return { ok: true as const, html: r.html };
  }, undefined, { tipoNoDesktop: "cupom" }).then((r) => {
    if (r === "blocked") toast.error("Pop-up bloqueado. Permita pop-ups para imprimir.");
    return r;
  });
}
