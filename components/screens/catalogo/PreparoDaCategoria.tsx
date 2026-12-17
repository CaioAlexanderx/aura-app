// ============================================================
// AURA. — "Preparo: Bar / Cozinha / Direto" na categoria (Adegas e Bares,
// fase 2, 17/12/2026)
//
// O produto vai para a tela do bar e da cozinha pela categoria: `bar`,
// `cozinha` ou `direto` (padrão: garrafa fechada, lata, não aparece na
// tela). O seletor fica em cada categoria de "Organizar categorias" e só
// aparece com o plano que tem o Bar e cozinha (Negócio; override de módulo
// antes do plano, a mesma conta do menu) E com as comandas ligadas na loja.
// No Essencial, ou sem comandas, some (sem cadeado).
//
// O conteúdo de "Organizar categorias" também é montado em testes sem
// QueryClient: sem ele, o seletor simplesmente não aparece.
// ============================================================
import { useContext, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { QueryClientContext, useQueryClient } from "@tanstack/react-query";
import { useColors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { lerComandaEnabled } from "@/utils/comanda";
import { categoriesApi, type Category } from "@/services/categoriesApi";
import { toast } from "@/components/Toast";

export type SetorDaCategoria = "bar" | "cozinha" | "direto";

export const OPCOES_DE_PREPARO: { v: SetorDaCategoria; l: string }[] = [
  { v: "bar", l: "Bar" },
  { v: "cozinha", l: "Cozinha" },
  { v: "direto", l: "Direto" },
];

/** O setor gravado na categoria; sem nada (ou valor estranho) = direto. */
export function setorDaCategoria(cat: Pick<Category, "preparo_setor"> | null | undefined): SetorDaCategoria {
  const v = cat ? cat.preparo_setor : null;
  return v === "bar" || v === "cozinha" ? v : "direto";
}

export function PreparoDaCategoria({ cat }: { cat: Category }) {
  // Testes que mockam o react-query inteiro não têm o contexto: a condição
  // é fixa por módulo, então a ordem dos hooks não muda entre renders.
  const client = QueryClientContext ? useContext(QueryClientContext) : undefined;
  const company = useAuthStore((st) => st.company);
  const temBarCozinha = useMemo(
    () => computeVisibleModules(company?.plan, (company as any)?.module_overrides, null).has("bar_cozinha"),
    [company?.plan, (company as any)?.module_overrides]
  );
  if (!client || !temBarCozinha || !company?.id) return null;
  return <SeletorDePreparo cat={cat} companyId={company.id} />;
}

function SeletorDePreparo({ cat, companyId }: { cat: Category; companyId: string }) {
  const C = useColors();
  const qc = useQueryClient();
  const { settings } = usePdvSettings();
  const gravado = setorDaCategoria(cat);
  const [valor, setValor] = useState<SetorDaCategoria>(gravado);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setValor(gravado); }, [gravado]);

  if (!lerComandaEnabled(settings)) return null;
  const s = estilos(C);

  async function escolher(v: SetorDaCategoria) {
    if (salvando || v === valor) return;
    const antes = valor;
    setValor(v);
    setSalvando(true);
    try {
      await categoriesApi.setPreparoSetor(companyId, cat.id, v);
      qc.invalidateQueries({ queryKey: ["categories", companyId] });
    } catch {
      setValor(antes);
      toast.error("Não deu para salvar o preparo de " + cat.name + ".");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={s.linha} testID={`preparo-categoria-${cat.id}`} accessibilityRole={"radiogroup" as any}>
      <Text style={s.rot}>Preparo:</Text>
      {OPCOES_DE_PREPARO.map((o) => {
        const on = valor === o.v;
        return (
          <Pressable
            key={o.v}
            onPress={() => escolher(o.v)}
            disabled={salvando}
            style={[s.op, on && s.opOn]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Preparo de ${cat.name}: ${o.l}`}
            testID={`preparo-categoria-${cat.id}-${o.v}`}
          >
            <Text style={[s.opTxt, on && s.opTxtOn]}>{o.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Mesmo vocabulário das ações da categoria (Renomear, Mover): alvo de 32 px.
function estilos(C: any) {
  return StyleSheet.create({
    linha: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6, marginLeft: 32 },
    rot:   { fontSize: 12, color: C.ink3, fontWeight: "700", marginRight: 2 },
    op:    { minHeight: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: C.border2, justifyContent: "center" },
    opOn:  { backgroundColor: C.violet, borderColor: C.violet },
    opTxt: { fontSize: 12, color: C.ink, fontWeight: "700" },
    opTxtOn: { color: "#fff" },
  });
}
