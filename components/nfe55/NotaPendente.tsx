// ============================================================
// AURA. — Nota pendente por falta de NCM (22/12/2026)
//
// O mesmo aviso, em âmbar, na venda concluída, na faixa, no detalhe da venda
// e na troca: não é erro, a venda está registrada e a nota espera o produto.
//   - um produto: a frase e "Preencher o NCM";
//   - dois ou mais: uma linha por produto, cada uma com o seu botão;
//   - quem não edita o estoque lê a quem pedir, sem botão.
// ============================================================
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import {
  TEXTOS_NOTA_PENDENTE as T, idDoCadastro, motivoDaPendente, produtosDoAviso, rotaDoCadastro, soOQueFalta,
  type ProdutoSemNcm,
} from "@/utils/notaSemNcm";

type Props = {
  mensagem: string;
  produtos: ProdutoSemNcm[];
  /** Salvar o produto volta para o Caixa. */
  voltaAoCaixa?: boolean;
  /** Antes de sair da tela (fechar o modal, por exemplo). */
  aoSair?: () => void;
  /** Sem isto, a tela já tem o próprio botão de emitir. */
  onEmitir?: () => void;
  /** Emitindo agora: o botão espera. */
  emitindo?: boolean;
  /** Faixa do Caixa no computador: botões mais baixos. */
  baixo?: boolean;
};

export function OQueFalta({ mensagem, produtos, voltaAoCaixa, aoSair, onEmitir, emitindo, baixo }: Props) {
  const { consulta, carregando } = useEstoqueConsulta();
  const modulos = useVisibleModules();
  const semPermissao = !carregando && (consulta || !modulos.has("estoque"));
  const { linhas, resto } = produtosDoAviso(produtos, mensagem);
  const varios = linhas.length + resto > 1;
  const altura = baixo ? c.btnBaixo : null;

  const preencher = (p: ProdutoSemNcm | undefined, estilo?: any) => {
    const id = idDoCadastro(p?.product_id);
    if (!id || carregando || semPermissao) return null;
    return (
      <Pressable
        style={[c.btn, c.btnPri, altura, estilo]}
        onPress={() => { aoSair?.(); router.push(rotaDoCadastro(id, voltaAoCaixa) as any); }}
        accessibilityRole="button"
        accessibilityLabel={`${T.preencher}: ${p!.nome}`}
        testID="nota-pendente-cadastro"
      >
        <Text style={c.btnPriT}>{T.preencher}</Text>
      </Pressable>
    );
  };

  return (
    <>
      {varios ? (
        <>
          <Text style={c.s}>{T.destes}</Text>
          {linhas.map((p, i) => (
            <View key={p.product_id || p.nome + i} style={c.produto} testID="nota-pendente-produto">
              <View style={c.nome}>
                <Text style={[c.s, c.forte]}>{p.nome}</Text>
                {idDoCadastro(p.product_id) ? null : <Text style={c.s}>{T.semCadastro}</Text>}
              </View>
              {preencher(p, c.btnDaLinha)}
            </View>
          ))}
          {resto > 0 ? <Text style={c.s}>{T.eMais(resto)}</Text> : null}
        </>
      ) : (
        <Text style={c.s}>{semPermissao ? soOQueFalta(mensagem) : motivoDaPendente(mensagem)}</Text>
      )}
      {semPermissao ? <Text style={c.s} testID="nota-pendente-sem-permissao">{T.semPermissao}</Text> : null}
      <View style={c.acoes}>
        {varios ? null : preencher(linhas[0], baixo ? c.semCrescer : null)}
        {onEmitir ? (
          <Pressable style={[c.btn, altura, baixo && c.semCrescer, emitindo && { opacity: 0.6 }]} onPress={onEmitir} disabled={!!emitindo} accessibilityRole="button" testID="nota-pendente-emitir">
            <Text style={c.btnT}>{T.emitir}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

export function NotaPendente(props: Props) {
  return (
    <View style={c.box} testID="nota-pendente">
      <View style={c.linha}>
        <Icon name="alert" size={14} color={Colors.amber} />
        <Text style={c.t}>{T.titulo}</Text>
      </View>
      <OQueFalta {...props} />
    </View>
  );
}

const c = StyleSheet.create({
  box: { width: "100%", padding: 14, borderRadius: 12, backgroundColor: Colors.amberD, borderWidth: 1, borderColor: Colors.amber + "44", gap: 8 },
  linha: { flexDirection: "row", alignItems: "center", gap: 8 },
  t: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  s: { fontSize: 12.5, color: Colors.ink, lineHeight: 18 },
  forte: { fontWeight: "700" },
  produto: { flexDirection: "row", alignItems: "center", gap: 10 },
  nome: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: { flexGrow: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  btnPri: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  btnDaLinha: { flexGrow: 0, flexShrink: 0 },
  btnBaixo: { minHeight: 30, borderRadius: 8 },
  semCrescer: { flexGrow: 0 },
  btnT: { fontSize: 12.5, fontWeight: "700", color: Colors.violet3 },
  btnPriT: { fontSize: 12.5, fontWeight: "700", color: "#fff" },
});
