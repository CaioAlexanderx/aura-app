// "Procurar pelo nome": a busca do Caixa, com o mesmo toque da grade.
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { Product } from "@/components/screens/estoque/types";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { TEXTOS_DE_UMA_MAO as T } from "@/utils/caixaDeUmaMao";
import { promoDoItem } from "@/utils/precoEfetivo";
import { reais } from "@/utils/vendaSemCadastro";
import { Folha, Texto48 } from "./pecas";

export function FolhaDaBusca({ moda, busca, onBusca, achados, total, semEstoqueEscondidos, onMostrarSemEstoque, onEscolher, onLeitura, onFechar }: {
  moda: boolean;
  busca: string;
  onBusca: (t: string) => void;
  achados: Product[];
  total: number;
  semEstoqueEscondidos: boolean;
  onMostrarSemEstoque: () => void;
  onEscolher: (p: Product) => void;
  /** Leitor de código com o cursor no campo: segue para a venda. */
  onLeitura: (code: string) => void;
  onFechar: () => void;
}) {
  const { height } = useWindowDimensions();
  const campo = useRef<any>(null);
  const ligar = useLeitorNoCampo({ escrever: onBusca, onLeitura });
  const juntar = useRef((n: any) => { campo.current = n; ligar(n); }).current;
  useEffect(() => { const t = setTimeout(() => campo.current?.focus?.(), 60); return () => clearTimeout(t); }, []);
  const mostra = busca.trim() ? achados : [];
  return (
    <Folha titulo={T.procurar} onFechar={onFechar} testID="uma-mao-busca">
      <TextInput ref={juntar} value={busca} onChangeText={onBusca} placeholder={T.buscaDica(moda)} placeholderTextColor={C.ink3} accessibilityLabel={T.buscaDica(moda)} testID="uma-mao-busca-campo" autoComplete="off" returnKeyType="search"
        style={[tx(17, C.ink, "600", { lineHeight: undefined }), { minHeight: 54, borderRadius: 16, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld, paddingHorizontal: 16 }, WEB ? ({ outlineStyle: "none" } as any) : null]} />
      <ScrollView keyboardShouldPersistTaps="handled" style={{ height: Math.round(height * 0.42), flexShrink: 1 }}>
        {mostra.map((p, i) => {
          const promo = p.has_variants ? null : promoDoItem(p);
          return (
            <Pressable key={p.id} onPress={() => onEscolher(p)} accessibilityRole="button" testID={"uma-mao-achado-" + p.id}
              style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={tx(15.5, C.ink, "700", { lineHeight: 20 })}>{p.name}</Text>
                <Text style={tx(13, C.ink2, "500", { lineHeight: 18 })}>{T.estoque(Number(p.stock) || 0) + (p.has_variants ? " · " + T.escolher : "")}</Text>
              </View>
              <Text style={tx(15.5, C.ink, "800", WEB ? { whiteSpace: "nowrap" } : undefined)}>{reais(promo ? promo.por : Number(p.price) || 0)}</Text>
            </Pressable>
          );
        })}
        {busca.trim() && !mostra.length ? <Text testID="uma-mao-busca-vazia" style={tx(15, C.ink2, "500", { lineHeight: 22, paddingVertical: 10 })}>{T.buscaVazia}</Text> : null}
        {mostra.length && total > mostra.length ? <Text style={tx(13.5, C.ink2, "500", { lineHeight: 20, paddingVertical: 10 })}>{T.buscaMostra(mostra.length, total)}</Text> : null}
        {busca.trim() && semEstoqueEscondidos ? <Texto48 onPress={onMostrarSemEstoque} testID="uma-mao-sem-estoque">{T.semEstoque(moda)}</Texto48> : null}
      </ScrollView>
      <Texto48 onPress={onFechar} testID="uma-mao-busca-voltar">{T.voltar}</Texto48>
    </Folha>
  );
}
