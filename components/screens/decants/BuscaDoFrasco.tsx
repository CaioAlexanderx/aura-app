// ============================================================
// Decants: a busca do frasco ou da embalagem (Perfumaria, fase 3)
//
// Mesma busca dos kits (catálogo da loja ativa, nome/código/marca). Produto
// sem apresentação entra direto; com apresentações, a lojista toca na que
// quer. O tester ("Não vende") não é escolhível, mas vai junto na escolha
// (para "Abrir como tester"). Kit, serviço e produto de outra loja do grupo
// ficam de fora.
// ============================================================
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { useProducts } from "@/hooks/useProducts";
import { buildProductHaystack, matchesQuery, normalizeText } from "@/utils/productSearch";
import { rotuloDaVariante } from "@/utils/nomeDaCor";
import { varianteNaoVende } from "@/utils/testerNoCaixa";
import { podeSerComponente } from "@/utils/kits";
import { num } from "@/utils/decants";
import { C, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Entrada } from "@/components/screens/kits/pecas";

const MAX_RESULTADOS = 8;

export type Escolha = {
  product_id: string;
  variant_id: string | null;
  nome: string;
  preco: number;
  estoque: number;
  testers: { id: string; rotulo: string }[];
};

function Apresentacoes({ companyId, produto, prefixo, aoEscolher }: { companyId: string; produto: any; prefixo: string; aoEscolher: (e: Escolha) => void }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["kit-variantes", companyId, produto.id],
    queryFn: () => companiesApi.variants(companyId, produto.id),
    staleTime: 30_000,
    retry: false,
  });
  const todas: any[] = (Array.isArray((data as any)?.variants) ? (data as any).variants : []).filter((v: any) => v.is_active !== false);
  const testers = todas.filter((v) => varianteNaoVende(v)).map((v) => ({ id: String(v.id), rotulo: rotuloDaVariante(v) || "Tester" }));
  const lista = todas.filter((v) => !varianteNaoVende(v));
  if (isLoading) return <View style={{ padding: 10 }}><ActivityIndicator color={C.acc} /></View>;
  if (isError || !lista.length) {
    return <Text style={tx(13, C.ink3, "400", { paddingHorizontal: 14, paddingBottom: 10 })}>Nenhuma apresentação para escolher.</Text>;
  }
  return (
    <View style={{ paddingLeft: 14, paddingBottom: 6 }}>
      {lista.map((v) => {
        const rotulo = rotuloDaVariante(v) || "Apresentação";
        return (
          <Pressable
            key={v.id}
            testID={prefixo + "-variante-" + v.id}
            accessibilityRole="button"
            accessibilityLabel={"Escolher " + produto.name + " " + rotulo}
            onPress={() => aoEscolher({
              product_id: String(produto.id), variant_id: String(v.id), nome: produto.name + " · " + rotulo,
              preco: num(v.price_override) > 0 ? num(v.price_override) : num(produto.price), estoque: num(v.stock_qty), testers,
            })}
            style={({ hovered }: any) => ({ minHeight: alvo(40), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: hovered ? C.sel : "transparent" })}
          >
            <Text style={tx(14, C.ink, "600", { flex: 1 })} numberOfLines={1}>{rotulo}</Text>
            <Text style={tx(13, C.ink3, "400", { fontVariant: ["tabular-nums"] })}>{num(v.stock_qty)} em estoque</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BuscaDoFrasco({ companyId, prefixo, placeholder, aoEscolher }: {
  companyId: string; prefixo: string; placeholder: string; aoEscolher: (e: Escolha) => void;
}) {
  const { products } = useProducts();
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const candidatos = useMemo(() => (products as any[]).filter((p) => !p.decant && podeSerComponente(p, companyId, null)), [products, companyId]);
  const resultados = useMemo(() => {
    const q = normalizeText(texto);
    if (!q) return [];
    return candidatos.filter((p) => matchesQuery(buildProductHaystack(p), q)).slice(0, MAX_RESULTADOS);
  }, [candidatos, texto]);

  function escolher(e: Escolha) {
    aoEscolher(e);
    setTexto("");
    setAberto(null);
  }

  return (
    <View style={{ gap: 8 }}>
      <Entrada testID={prefixo} label={placeholder} placeholder={placeholder} value={texto} onChangeText={(t) => { setTexto(t); setAberto(null); }} />
      {texto.trim() ? (
        <View style={[superficie("solid", 16), { paddingVertical: 6 }]}>
          {resultados.length === 0 ? (
            <Text style={tx(14, C.ink3, "400", { padding: 12 })}>Nenhum produto com esse nome.</Text>
          ) : resultados.map((p) => (
            <View key={p.id}>
              <Pressable
                testID={prefixo + "-produto-" + p.id}
                accessibilityRole="button"
                accessibilityLabel={p.has_variants ? "Ver as apresentações de " + p.name : "Escolher " + p.name}
                onPress={() => {
                  if (p.has_variants) setAberto(aberto === p.id ? null : p.id);
                  else escolher({ product_id: String(p.id), variant_id: null, nome: p.name, preco: num(p.price), estoque: num(p.stock), testers: [] });
                }}
                style={({ hovered }: any) => ({ minHeight: alvo(44), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: hovered ? C.sel : "transparent" })}
              >
                <Text style={tx(15, C.ink, "700", { flex: 1 })} numberOfLines={1}>{p.name}</Text>
                <Text style={tx(13, C.ink3, "400")}>{p.has_variants ? (aberto === p.id ? "Escolha a apresentação" : "Ver apresentações") : num(p.stock) + " em estoque"}</Text>
              </Pressable>
              {aberto === p.id ? <Apresentacoes companyId={companyId} produto={p} prefixo={prefixo} aoEscolher={escolher} /> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
