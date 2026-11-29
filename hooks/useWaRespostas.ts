// useWaRespostas — o contador de respostas do mês pela Aura (GET /companies/:id/whatsapp/respostas).
// Liga a loja ao store da tela nova (a conversa e o cabeçalho leem de lá) e relê de tempos em tempos.
// Servidor antigo (rota ausente) ou erro: sem retrato, sem contador e sem freio na tela; o servidor segue sendo quem recusa.
import { useEffect } from "react";
import { hubApi } from "@/services/hubApi";
import { normalizarRespostas, useWaRespostasDaLoja, useWaRespostasStore, type Respostas } from "@/stores/waRespostas";

const RELER_MS = 60000;

export function useWaRespostas(companyId: string | null | undefined, enabled: boolean = true): Respostas | null {
  const ativo = !!companyId && enabled;
  useEffect(() => {
    if (!ativo) return;
    const id = companyId as string;
    useWaRespostasStore.getState().ativar(id);
    let vivo = true;
    const ler = async () => {
      try {
        const r = normalizarRespostas(await hubApi.respostas(id));
        if (vivo && r) useWaRespostasStore.getState().definir(id, r);
      } catch { /* rota ausente ou rede: segue sem contador */ }
    };
    ler();
    const timer = setInterval(ler, RELER_MS);
    return () => { vivo = false; clearInterval(timer); useWaRespostasStore.getState().desativar(); };
  }, [ativo, companyId]);
  return useWaRespostasDaLoja(ativo ? companyId : null);
}
