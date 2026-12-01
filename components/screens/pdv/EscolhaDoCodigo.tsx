// ============================================================
// AURA. — Caixa · código gravado em mais de um produto (01/12/2026)
//
// O bipe não escolhe por ninguém: mostra os produtos com o código e a pessoa
// toca no certo. Nenhum vem marcado. Mesmo desenho dos avisos do bipe
// (AvisoDeCondicional): WebPortal no web, role="dialog", Esc fecha sem vender.
// ============================================================
import { useEffect } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";
import type { Product } from "@/components/screens/estoque/types";

export type EscolhaDoCodigoDados = { code: string; produtos: Product[] };

function emReais(v: unknown): string {
  const n = Number(v) || 0;
  return "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function EscolhaDoCodigo({ escolha, onEscolher, onFechar }: {
  escolha: EscolhaDoCodigoDados | null;
  onEscolher: (p: Product) => void;
  onFechar: () => void;
}) {
  useEffect(() => {
    if (!escolha || Platform.OS !== "web" || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onFechar();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [escolha, onFechar]);

  if (!escolha) return null;
  const titulo = "Qual produto é este?";
  const dialogo = Platform.OS === "web" ? ({ role: "dialog", "aria-modal": true, "aria-label": titulo } as any) : {};
  const conteudo = (
    <View style={s.fundo} testID="escolha-do-codigo">
      <Pressable style={StyleSheet.absoluteFill} onPress={onFechar} accessibilityLabel="Fechar" />
      <View style={s.caixa} {...dialogo}>
        <View style={s.topo}>
          <Text style={s.tit}>{titulo}</Text>
          <Pressable onPress={onFechar} style={s.fechar} accessibilityRole="button" accessibilityLabel="Fechar" testID="escolha-do-codigo-fechar">
            <Icon name="x" size={16} color={Colors.ink3} />
          </Pressable>
        </View>
        <Text style={s.txt}>
          {"O código " + escolha.code + " está em " + escolha.produtos.length + " produtos. Para o bipe ir direto, deixe o código em um só, no Estoque."}
        </Text>
        <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
          {escolha.produtos.map((p) => (
            <Pressable key={p.id} onPress={() => onEscolher(p)} style={s.linha} testID={"escolha-do-codigo-" + p.id} accessibilityRole="button">
              <Text style={s.nome} numberOfLines={2}>{p.name}</Text>
              <Text style={s.preco}>{emReais(p.emPromocao && p.precoEfetivo != null ? p.precoEfetivo : p.price)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
  return Platform.OS === "web" ? <WebPortal active>{conteudo}</WebPortal> : conteudo;
}

const s = StyleSheet.create({
  fundo: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 120,
    backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: 16,
  },
  caixa: {
    width: "100%", maxWidth: 440, gap: 10, padding: 16, borderRadius: 16,
    backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border2,
  },
  topo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  tit: { flex: 1, fontSize: 17, color: Colors.ink, fontWeight: "700" },
  fechar: { width: 44, height: 44, marginTop: -8, marginRight: -8, alignItems: "center", justifyContent: "center" },
  txt: { fontSize: 13, color: Colors.ink3, lineHeight: 19 },
  linha: {
    minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  nome: { flex: 1, minWidth: 0, fontSize: 14, color: Colors.ink, fontWeight: "600" },
  preco: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
});

export default EscolhaDoCodigo;
