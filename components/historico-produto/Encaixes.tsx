// ============================================================
// AURA. — As portas do histórico nas telas que já existem (28/12/2026)
//
// Linha do Estoque, cadastro do produto, venda aberta, compras do cliente e
// Relatório de produtos. Quem decide se a porta existe é a tela de cima
// (useHistoricoNoAr): aqui só se desenha. O link é um <a> de verdade no web, e
// tocar nele não dispara o toque da linha.
// ============================================================
import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { cliqueNormal } from "@/components/screens/configuracoes/casca/cliqueNormal";
import { seloDaConta } from "./regras/conta";

type Link = {
  href: string;
  /** Lido pelo leitor de tela, com o nome do produto. */
  label: string;
  testID?: string;
  /** Antes de sair: fecha a janela aberta. Devolvendo false, não navega. */
  aoAbrir?: () => void | false;
  /** Estilo do bloco (React Native), igual no web e no celular. */
  estilo?: any;
  /** CSS do próprio <a>, nas listas feitas em HTML. */
  css?: any;
  children: ReactNode;
};

export function LinkDoHistorico({ href, label, testID, aoAbrir, estilo, css, children }: Link) {
  function abrir() {
    if (aoAbrir && aoAbrir() === false) return;
    router.push(href as any);
  }
  if (Platform.OS === "web") {
    const A: any = "a";
    return (
      <A href={href} aria-label={label} title={label} data-testid={testID}
        onClick={(e: any) => { e.stopPropagation(); if (!cliqueNormal(e)) return; e.preventDefault(); abrir(); }}
        style={{ display: "inline-flex", alignItems: "center", textDecoration: "none", color: "inherit", minWidth: 0, maxWidth: "100%", boxSizing: "border-box", ...css }}>
        {estilo ? <View pointerEvents="none" style={[{ minWidth: 0 }, estilo]}>{children}</View> : children}
      </A>
    );
  }
  return <Pressable onPress={abrir} accessibilityRole="link" accessibilityLabel={label} testID={testID} style={estilo}>{children}</Pressable>;
}

/** O nome do produto que abre o histórico dele; sem endereço, o texto de sempre. */
export function NomeDoProduto({ href, nome, linhas = 2, estilo, testID, aoAbrir, alto }: {
  href: string | null; nome: string; linhas?: number; estilo: any; testID?: string; aoAbrir?: () => void | false;
  /** Alvo de 44 px, em cartão do celular. */
  alto?: boolean;
}) {
  if (!href) return <Text style={estilo} numberOfLines={linhas}>{nome}</Text>;
  return (
    <LinkDoHistorico href={href} label={"Histórico de " + nome} testID={testID} aoAbrir={aoAbrir} css={{ alignSelf: "flex-start", ...(alto ? { minHeight: 44 } : null) }}>
      <Text style={[estilo, es.sublinhado]} numberOfLines={linhas}>{nome}</Text>
    </LinkDoHistorico>
  );
}

/** "Faltam 2" ao lado do estoque: abre a tela já com a conta à vista. */
export function SeloQueNaoFecha({ diferenca, href, nome, testID, alto }: { diferenca: number | undefined; href: string | null; nome: string; testID?: string; alto?: boolean }) {
  if (!diferenca || !href) return null;
  const texto = seloDaConta(diferenca).texto;
  return (
    <LinkDoHistorico href={href} label={texto + ": ver o histórico de " + nome} testID={testID} estilo={{ minHeight: alto ? 44 : 28, justifyContent: "center" }}>
      <Text style={es.selo}>{texto}</Text>
    </LinkDoHistorico>
  );
}

/** As portas de uma lista de produtos: o endereço de cada um e quem não fecha. */
export type HistoricoDaLista = { rota: (produtoId: string) => string; diferencas: Record<string, number> };

const es = StyleSheet.create({
  sublinhado: { textDecorationLine: "underline" },
  selo: {
    fontSize: 11.5, fontWeight: "700", color: Colors.amber, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(251,191,36,0.35)", backgroundColor: Colors.amberD, ...(Platform.OS === "web" ? ({ whiteSpace: "nowrap" } as any) : {}),
  },
});
