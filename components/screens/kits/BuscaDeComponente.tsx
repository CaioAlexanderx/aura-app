// ============================================================
// Kits: a busca do componente (Perfumaria, fase 2, 18/12/2026)
//
// Busca no catálogo da loja ativa (useProducts) pelo nome, código ou marca.
// Produto sem apresentação entra direto; produto com apresentações abre a
// lista delas (GET /products/:id/variants) e a lojista toca na que vai no
// kit. A quantidade se ajusta depois, na linha do item.
//
// Ficam de fora (contrato, fora da fase 2): kit dentro de kit, o próprio
// kit e produto de outra loja do grupo. Serviço não tem estoque. O tester
// (apresentação "Não vende") também não entra.
// ============================================================
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { useProducts } from "@/hooks/useProducts";
import { buildProductHaystack, matchesQuery, normalizeText } from "@/utils/productSearch";
import { rotuloDaVariante } from "@/utils/nomeDaCor";
import { varianteNaoVende } from "@/utils/testerNoCaixa";
import { brl, itemDoProduto, num, podeSerComponente, qtd, type ItemNoEditor } from "@/utils/kits";
import { C, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Entrada } from "./pecas";

const MAX_RESULTADOS = 8;

function Apresentacoes({ companyId, produto, aoEscolher }: { companyId: string; produto: any; aoEscolher: (i: ItemNoEditor) => void }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["kit-variantes", companyId, produto.id],
    queryFn: () => companiesApi.variants(companyId, produto.id),
    staleTime: 30_000,
    retry: false,
  });
  const lista: any[] = (Array.isArray((data as any)?.variants) ? (data as any).variants : [])
    .filter((v: any) => v.is_active !== false && !varianteNaoVende(v));
  if (isLoading) return <View style={{ padding: 10 }}><ActivityIndicator color={C.acc} /></View>;
  if (isError || !lista.length) {
    return <Text testID="kit-busca-sem-apresentacao" style={tx(13, C.ink3, "400", { paddingHorizontal: 14, paddingBottom: 10 })}>Nenhuma apresentação para pôr no kit.</Text>;
  }
  return (
    <View style={{ paddingLeft: 14, paddingBottom: 6 }}>
      {lista.map((v) => {
        const rotulo = rotuloDaVariante(v) || "Apresentação";
        return (
          <Pressable
            key={v.id}
            testID={"kit-busca-variante-" + v.id}
            accessibilityRole="button"
            accessibilityLabel={"Pôr no kit: " + produto.name + " " + rotulo}
            onPress={() => aoEscolher(itemDoProduto(produto, v, rotulo, 1))}
            style={({ hovered }: any) => ({ minHeight: alvo(40), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: hovered ? C.sel : "transparent" })}
          >
            <Text style={tx(14, C.ink, "600", { flex: 1 })} numberOfLines={1}>{rotulo}</Text>
            <Text style={tx(13, C.ink3, "400", { fontVariant: ["tabular-nums"] })}>{qtd(num(v.stock_qty))} em estoque</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BuscaDeComponente({ companyId, kitId, aoAdicionar }: {
  companyId: string; kitId: string | null; aoAdicionar: (i: ItemNoEditor) => void;
}) {
  const { products } = useProducts();
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);

  const candidatos = useMemo(() => (products as any[]).filter((p) => podeSerComponente(p, companyId, kitId)), [products, companyId, kitId]);
  const resultados = useMemo(() => {
    const q = normalizeText(texto);
    if (!q) return [];
    return candidatos.filter((p) => matchesQuery(buildProductHaystack(p), q)).slice(0, MAX_RESULTADOS);
  }, [candidatos, texto]);

  function escolher(i: ItemNoEditor) {
    aoAdicionar(i);
    setTexto("");
    setAberto(null);
  }

  return (
    <View style={{ gap: 8 }}>
      <Entrada
        testID="kit-busca"
        label="Buscar produto ou apresentação"
        placeholder="Buscar produto ou apresentação para pôr no kit"
        value={texto}
        onChangeText={(t) => { setTexto(t); setAberto(null); }}
      />
      {texto.trim() ? (
        <View testID="kit-busca-resultados" style={[superficie("solid", 16), { paddingVertical: 6 }]}>
          {resultados.length === 0 ? (
            <Text testID="kit-busca-vazia" style={tx(14, C.ink3, "400", { padding: 12 })}>Nenhum produto com esse nome.</Text>
          ) : resultados.map((p) => (
            <View key={p.id}>
              <Pressable
                testID={"kit-busca-produto-" + p.id}
                accessibilityRole="button"
                accessibilityLabel={p.has_variants ? "Ver as apresentações de " + p.name : "Pôr no kit: " + p.name}
                onPress={() => {
                  if (p.has_variants) setAberto(aberto === p.id ? null : p.id);
                  else escolher(itemDoProduto(p, null, null, 1));
                }}
                style={({ hovered }: any) => ({ minHeight: alvo(44), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: hovered ? C.sel : "transparent" })}
              >
                <Text style={tx(15, C.ink, "700", { flex: 1 })} numberOfLines={1}>{p.name}</Text>
                <Text style={tx(13, C.ink3, "400", { fontVariant: ["tabular-nums"] })}>
                  {p.has_variants ? (aberto === p.id ? "Escolha a apresentação" : "Ver apresentações") : qtd(num(p.stock)) + " em estoque · " + brl(p.price)}
                </Text>
              </Pressable>
              {aberto === p.id ? <Apresentacoes companyId={companyId} produto={p} aoEscolher={escolher} /> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
