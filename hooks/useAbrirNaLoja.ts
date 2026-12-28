// ============================================================
// AURA. — Troca para uma loja e abre uma rota nela
//
// O mesmo switchCompany do seletor do cabeçalho. No web a troca recarrega a
// página, e o redirect pós-troca (aura_post_switch_redirect, lido em
// stores/auth.ts) leva direto à rota: nada da loja anterior sobra na memória.
//
// Nasceu na visão consolidada dos Personalizados (p-187). 28/12/2026: saiu de
// PartesDoConsolidado para servir também ao aviso de outra loja no calendário.
// ============================================================
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";

const CHAVE_DO_REDIRECT = "aura_post_switch_redirect";

/** Troca para a loja e abre `rota` nela. `abrindo` é a chave do item em curso. */
export function useAbrirNaLoja() {
  const switchCompany = useAuthStore((st) => st.switchCompany);
  const router = useRouter();
  const [abrindo, setAbrindo] = useState<string | null>(null);

  const abrir = useCallback(async (companyId: string, rota: string, chave: string) => {
    if (abrindo || !companyId) return;
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) {
      try { window.sessionStorage.setItem(CHAVE_DO_REDIRECT, rota); } catch {}
    }
    setAbrindo(chave);
    try {
      await switchCompany(companyId);
      // No celular não há recarga: o estado troca e a rota abre aqui.
      if (!web) {
        router.replace(rota as any);
        setAbrindo(null);
      }
    } catch {
      if (web) {
        try { window.sessionStorage.removeItem(CHAVE_DO_REDIRECT); } catch {}
      }
      setAbrindo(null);
      toast.error("Não foi possível abrir a loja. Troque pelo seletor de empresa.");
    }
  }, [abrindo, switchCompany, router]);

  return { abrir, abrindo };
}
