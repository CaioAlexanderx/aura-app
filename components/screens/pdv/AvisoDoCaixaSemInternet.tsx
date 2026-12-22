// ============================================================
// AURA. — Aviso do caixa sem internet no modal Abrir/Fechar (ap-37, 22/12/2026)
//
// Só no app para PC. Mesma cor pêssego da faixa "Sem internet" (ap-32,
// FaixaDeConexao, visual Vidro): uma caixinha dentro do modal que diz o que
// funciona sem internet e o que não (D7: fechar o caixa é só online).
// Nada depende de passar o mouse (CLAUDE.md, regra 7).
// ============================================================
import React from "react";
import { Text, View } from "react-native";
import { CORES_DA_FAIXA } from "@/components/desktop/FaixaDeConexao";
import { tx } from "@/components/screens/configuracoes/casca/cfgVisual";

/** Textos do caixa sem internet (fora do componente para teste). */
export const TEXTOS_DO_CAIXA_SEM_INTERNET = {
  fecharTitulo: "Fechar o caixa precisa de internet.",
  fecharDetalhe: "Retirada e reforço de troco funcionam sem internet e sobem sozinhos. As vendas continuam.",
  abertoAqui: "Aberto sem internet neste computador. Sobe sozinho quando a conexão voltar.",
  filaTitulo: (n: number) => (n === 1 ? "1 registro deste computador ainda não subiu." : n + " registros deste computador ainda não subiram."),
  filaDetalhe: "Se fechar agora, eles entram depois na sessão certa e o que precisar de conferência aparece em Para conferir.",
  aberturaNaoSubiu: "A abertura feita sem internet ainda não chegou à Aura. Espere a faixa mostrar \"tudo enviado\" e feche de novo.",
  fecharSemInternet: "Sem internet: o caixa não foi fechado. Fechar o caixa precisa de internet; as vendas continuam.",
  abriuSemInternet: "Sem internet: caixa aberto neste computador. Ele sobe sozinho quando a conexão voltar.",
  movimentoSemInternet: (sangria: boolean) => (sangria ? "Retirada guardada" : "Reforço guardado") + " neste computador. Sobe sozinh" + (sangria ? "a" : "o") + " quando a conexão voltar.",
  desfazerSemInternet: "Desfazer precisa de internet.",
  guardado: "guardado",
};

/** Motivo da fila do caixa (caixaLocal.ts) na língua da lojista. */
export function mensagemDoCaixaRecusado(motivo: string | null, mensagem?: string | null): string {
  if (motivo === "LICENCA_VENCIDA") return "Sem internet, e o modo sem internet deste computador venceu. Conecte o computador para usar o caixa.";
  if (motivo === "SEM_COPIA") return "Sem internet, e este computador ainda não tem a cópia da loja para usar o caixa sem internet.";
  if (motivo === "OUTRA_LOJA") return "Sem internet, e a cópia deste computador é de outra loja.";
  if (motivo === "JA_ABERTO") return "O caixa já está aberto neste computador.";
  if (motivo === "SEM_CAIXA_ABERTO") return "Abra o caixa antes.";
  return (mensagem && mensagem.trim()) || "Sem internet: não deu para guardar no computador. Tente de novo com a conexão de volta.";
}

export function AvisoDoCaixaSemInternet({ titulo, detalhe, testID }: { titulo: string; detalhe?: string | null; testID?: string }) {
  const cor = CORES_DA_FAIXA.offline;
  return (
    <View
      testID={testID}
      {...({ role: "status", "aria-live": "polite" } as any)}
      style={{
        flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 10,
        paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1,
        borderColor: cor.linha, backgroundColor: cor.fundo,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cor.ponto, marginTop: 6 }} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={tx(13, cor.tinta, "700", { lineHeight: 19 })}>{titulo}</Text>
        {detalhe ? <Text style={tx(12, cor.tinta, "400", { lineHeight: 18 })}>{detalhe}</Text> : null}
      </View>
    </View>
  );
}
