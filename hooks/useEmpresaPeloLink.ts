// ============================================================
// AURA. — ?empresa=<company_id> troca a empresa antes da tela (tq-92)
//
// Montado uma vez, no AuthGuard (app/_layout.tsx). Devolve true enquanto a
// troca está pendente ou em curso: o AuthGuard mostra o carregamento neutro
// no lugar da tela, para a loja não ver os números da empresa errada.
//
// - Lê o parâmetro com useGlobalSearchParams: vale para o link aberto com
//   sessão e para a volta do login (tq-91 guarda caminho + query).
// - Tira o parâmetro da URL com history.replaceState (não com setParams,
//   que grava "undefined" na URL; ver memória do Matcon 23/09).
// - Cada id é tratado uma vez por montagem: o estado interno do router ainda
//   guarda o parâmetro depois do replaceState, e isso não pode virar laço.
// - No web o switch recarrega a página na mesma URL (stores/auth,
//   reloadAfterSwitch); no nativo o estado novo basta.
// - 26/10/2026: ?empresa=todas (ou all) abre o consolidado
//   (switchCompany("all")), só para quem tem mais de uma empresa. Com uma
//   empresa só, o parâmetro é ignorado: tira da URL e segue na empresa.
// - 31/12/2026: durante a troca a tela sai do lugar, o router volta o endereço
//   para "/" e a página recarregava no Painel. O caminho do link fica guardado
//   em aura_post_switch_redirect, que o reloadAfterSwitch já lê.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { useGlobalSearchParams } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/components/Toast";
import {
  CONSOLIDADO, lerEmpresaDoLink, precisaTrocarEmpresa, podeAbrirConsolidado, urlSemEmpresa, avisoSemAcesso,
} from "@/utils/empresaPeloLink";

/** Tira o parâmetro e devolve o caminho do link (null: não há o que guardar). */
function limparEmpresaDaUrl(): string | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try {
    const limpa = urlSemEmpresa(window.location.href);
    if (limpa) window.history.replaceState(window.history.state, "", limpa);
    return limpa;
  } catch { return null; /* URL fica com o parâmetro; nada quebra */ }
}

const DEPOIS_DA_TROCA = "aura_post_switch_redirect";
function guardarDestino(caminho: string | null): void {
  if (!caminho) return;
  try { window.sessionStorage.setItem(DEPOIS_DA_TROCA, caminho); } catch { /* recarrega no Painel */ }
}
function esquecerDestino(caminho: string | null): void {
  if (!caminho) return;
  try { window.sessionStorage.removeItem(DEPOIS_DA_TROCA); } catch { /* sem armazenamento */ }
}

export function useEmpresaPeloLink(): boolean {
  const params = useGlobalSearchParams<{ empresa?: string | string[] }>();
  const token = useAuthStore((s) => s.token);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const companyId = useAuthStore((s) => (s.company as any)?.id ?? null);
  const consolidatedView = useAuthStore((s) => s.consolidatedView);
  const companyCount = useAuthStore((s) => s.companyCount);
  const tratadas = useRef<Set<string>>(new Set());
  const [trocando, setTrocando] = useState(false);

  const id = lerEmpresaDoLink(params?.empresa);
  // Consolidado só para quem tem mais de uma empresa; com uma, ignora.
  const aceito = id !== CONSOLIDADO || podeAbrirConsolidado(companyCount);
  const pendente = !!(
    id && token && isHydrated && aceito && !tratadas.current.has(id) &&
    precisaTrocarEmpresa(id, { companyId, consolidatedView })
  );

  useEffect(() => {
    if (!id || !token || !isHydrated) return;
    if (tratadas.current.has(id)) return;
    tratadas.current.add(id);
    const caminho = limparEmpresaDaUrl();
    const st = useAuthStore.getState();
    if (id === CONSOLIDADO && !podeAbrirConsolidado(st.companyCount)) return;
    if (!precisaTrocarEmpresa(id, { companyId: (st.company as any)?.id, consolidatedView: st.consolidatedView })) return;

    let vivo = true;
    let folga: ReturnType<typeof setTimeout> | null = null;
    setTrocando(true);
    guardarDestino(caminho);
    st.switchCompany(id)
      .then(() => {
        if (Platform.OS !== "web") { if (vivo) setTrocando(false); return; }
        // Web: a página recarrega em ~200 ms. Se por algum motivo não
        // recarregar, a tela não fica presa no carregamento.
        folga = setTimeout(() => { if (vivo) setTrocando(false); }, 4000);
      })
      .catch((err: any) => {
        esquecerDestino(caminho);
        if (vivo) setTrocando(false);
        toast.info(avisoSemAcesso(err?.status));
      });
    return () => { vivo = false; if (folga) clearTimeout(folga); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token, isHydrated]);

  return pendente || trocando;
}
