// ============================================================
// AURA. — Nota pendente por falta de NCM (22/12/2026)
//
// O mesmo aviso, em âmbar, na venda concluída, no detalhe da venda e na
// troca: não é erro, a venda está registrada e a nota espera o cadastro.
// "Abrir o cadastro" só aparece para quem pode editar o estoque e quando o
// item é um produto do cadastro.
// ============================================================
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { TEXTOS_NOTA_PENDENTE as T, idDoCadastro, motivoDaPendente, rotaDoCadastro, type ProdutoSemNcm } from "@/utils/notaSemNcm";

type AbrirProps = {
  produtos: ProdutoSemNcm[];
  voltaAoCaixa?: boolean;
  /** Antes de sair da tela (fechar o modal, por exemplo). */
  aoSair?: () => void;
  estilo?: any;
};

export function AbrirCadastro({ produtos, voltaAoCaixa, aoSair, estilo }: AbrirProps) {
  const { consulta, carregando } = useEstoqueConsulta();
  const modulos = useVisibleModules();
  const id = produtos.map(p => idDoCadastro(p.product_id)).find(Boolean) || null;
  if (!id || consulta || carregando || !modulos.has("estoque")) return null;
  return (
    <Pressable
      style={[c.btn, c.btnPri, estilo]}
      onPress={() => { aoSair?.(); router.push(rotaDoCadastro(id, voltaAoCaixa) as any); }}
      accessibilityRole="button"
      testID="nota-pendente-cadastro"
    >
      <Text style={c.btnPriT}>{T.abrirCadastro}</Text>
    </Pressable>
  );
}

type Props = AbrirProps & {
  mensagem: string;
  /** Sem isto, a tela já tem o próprio botão de emitir. */
  onEmitir?: () => void;
};

export function NotaPendente({ mensagem, onEmitir, ...abrir }: Props) {
  return (
    <View style={c.box} testID="nota-pendente">
      <View style={c.linha}>
        <Icon name="clock" size={14} color={Colors.amber} />
        <Text style={c.t}>{T.titulo}</Text>
      </View>
      <Text style={c.s}>{motivoDaPendente(mensagem)}</Text>
      <View style={c.acoes}>
        <AbrirCadastro {...abrir} />
        {onEmitir ? (
          <Pressable style={c.btn} onPress={onEmitir} accessibilityRole="button" testID="nota-pendente-emitir">
            <Text style={c.btnT}>{T.emitirDeNovo}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  box: { width: "100%", padding: 14, borderRadius: 12, backgroundColor: Colors.amberD, borderWidth: 1, borderColor: Colors.amber + "44", gap: 8 },
  linha: { flexDirection: "row", alignItems: "center", gap: 8 },
  t: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  s: { fontSize: 12.5, color: Colors.ink, lineHeight: 18 },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { flexGrow: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  btnPri: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  btnT: { fontSize: 12.5, fontWeight: "700", color: Colors.violet3 },
  btnPriT: { fontSize: 12.5, fontWeight: "700", color: "#fff" },
});
