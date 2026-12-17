// ============================================================
// AURA. — Porta das telas do Salão (Adegas e Bares, fase 1, 16/12/2026)
//
// 1. Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md: plano e módulos
//    do JWT podem estar velhos) e só decide depois dele.
// 2. Sem o módulo da tela (`salao` ou `salao.rodada`: plano Negócio,
//    override ou permissão do Caixa), volta para o Painel.
// 3. No consolidado multi-CNPJ, pergunta qual loja antes: o salão é sempre
//    de uma loja (a mesa de uma loja nunca aparece em outra).
// 4. Com as comandas desligadas na loja, um aviso curto (o item do menu
//    nem aparece; aqui é quem chegou pela URL).
// 17/12/2026 (fase 2): a mesma porta serve a tela Bar e cozinha (módulo
// `bar_cozinha`), com a pergunta da loja e o aviso dela.
// ============================================================
import type { ReactNode } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Redirect } from "expo-router";
import { Colors } from "@/constants/colors";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { lerComandaEnabled } from "@/utils/comanda";

export const MOD_SALAO = "salao";
export const MOD_SALAO_RODADA = "salao.rodada";
export const MOD_BAR_COZINHA = "bar_cozinha";

const AVISO_DO_SALAO = "O Salão usa as comandas do Caixa. Ligue as comandas nas configurações do Caixa para abrir as mesas.";

type PropsDaPorta = {
  mod: string;
  children: ReactNode;
  /** Contexto lembrado da escolha da loja no consolidado (padrão: o do Salão). */
  escopo?: string;
  /** "Para <acao>, é preciso escolher uma empresa." */
  acao?: string;
  /** O aviso de quem chegou com as comandas desligadas. */
  avisoSemComanda?: string;
};

export function PortaDoSalao({ mod, children, escopo, acao, avisoSemComanda }: PropsDaPorta) {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(mod)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={escopo || MOD_SALAO} actionLabel={acao || "abrir o salão"}>
      <ComComandaLigada aviso={avisoSemComanda || AVISO_DO_SALAO}>{children}</ComComandaLigada>
    </RequireCompanyScope>
  );
}

function ComComandaLigada({ children, aviso }: { children: ReactNode; aviso: string }) {
  const { settings, isLoading } = usePdvSettings();
  if (isLoading) return null;
  if (!lerComandaEnabled(settings)) {
    return (
      <View style={s.aviso} testID="salao-comanda-desligada">
        <Text style={s.txt}>{aviso}</Text>
      </View>
    );
  }
  return <>{children}</>;
}

const s = StyleSheet.create({
  aviso: { margin: 24, padding: 22, borderRadius: 18, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, maxWidth: 640 },
  txt: { fontSize: 15, color: Colors.ink2, lineHeight: 22 },
});
