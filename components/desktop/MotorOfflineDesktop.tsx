// ============================================================
// AURA. — Liga o motor da sincronização no app para PC (ap-29b, 14/12/2026)
//
// Montado no _layout raiz, ao lado do aviso de atualização. Fora do app
// para PC (navegador, celular), sem login ou sem banco local: não faz nada.
// Com a loja logada, liga o motor (lib/offline/motor.ts): cadastra o PC,
// sobe a fila e baixa as novidades sozinho. Não desenha nada (a faixa de
// conexão é do ap-32).
// ============================================================
import { useEffect } from "react";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { ehDesktop, versaoDesktop } from "@/lib/desktop";
import { abrirBancoDoDesktop } from "@/lib/offline/bancoDoDesktop";
import { criarServidorDoMotor, definirMotorAtivo, iniciarMotor, plataformaDoPc, ResultadoDaRodada } from "@/lib/offline/motor";

/** Último resultado do motor (para a faixa do ap-32 e para o suporte). */
export let ultimaRodadaDoMotor: ResultadoDaRodada | null = null;

export function MotorOfflineDesktop() {
  const token = useAuthStore((s) => s.token);
  const companyId = useAuthStore((s) => s.company?.id ?? null);
  const isDemo = useAuthStore((s) => s.isDemo);

  useEffect(() => {
    if (!ehDesktop() || !token || !companyId || isDemo) return;
    const db = abrirBancoDoDesktop();
    if (!db) return;
    const plataforma = plataformaDoPc((typeof window !== "undefined" && (window as any).auraDesktop?.plataforma) || "");
    const nomes: Record<string, string> = { windows: "Windows", mac: "Mac", linux: "Linux" };
    const motor = iniciarMotor(
      db,
      criarServidorDoMotor(request as any, companyId),
      companyId,
      { nome: "Computador (" + (nomes[plataforma] || plataforma) + ")", plataforma, appVersion: versaoDesktop() },
      {
        aoRodar: (r) => {
          ultimaRodadaDoMotor = r;
          if (r.estado !== "pronto" && r.estado !== "sem_conexao") console.warn("[motor offline]", r.estado, r.erro);
        },
      },
    );
    definirMotorAtivo(motor);
    return () => { definirMotorAtivo(null); motor.parar(); };
  }, [token, companyId, isDemo]);

  return null;
}
