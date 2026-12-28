// "Agora não" lembrado neste aparelho. Sem armazenamento (janela privada), vale
// só enquanto a tela está aberta.
const PREFIXO = "aura.painel.agora_nao.";
export const DIAS_DO_AGORA_NAO = 14;

export function foiAdiado(chave: string, agora: number = Date.now(), dias: number = DIAS_DO_AGORA_NAO): boolean {
  try {
    const em = Number(localStorage.getItem(PREFIXO + chave));
    return em > 0 && agora - em < dias * 86400000;
  } catch { return false; }
}

export function adiar(chave: string, agora: number = Date.now()): void {
  try { localStorage.setItem(PREFIXO + chave, String(agora)); } catch { /* vale só nesta tela */ }
}
