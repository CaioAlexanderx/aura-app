// Manda de novo o e-mail que confirma a conta. Uma função só para a fila de
// avisos do Painel e o Painel de estreia (30/12/2026).
import { authApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/components/Toast";

export const FALHA_AO_REENVIAR = "Erro ao enviar código";

/** Lança quando o e-mail não saiu; quem chama mostra o erro. */
export async function reenviarConfirmacao(): Promise<void> {
  const r = await authApi.sendEmailVerification();
  if (r?.already_verified) {
    const user: any = useAuthStore.getState().user;
    useAuthStore.setState({ user: { ...user, email_verified: true } });
    toast.success("E-mail já verificado!");
    return;
  }
  if (r?.sent === false) throw new Error(FALHA_AO_REENVIAR);
  toast.success("Código enviado! Verifique seu e-mail.");
}
