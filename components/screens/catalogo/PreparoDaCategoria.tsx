// ============================================================
// AURA. — "Preparo: Bar / Cozinha / Direto" na categoria (Adegas e Bares,
// fase 2, 17/12/2026)
//
// O produto vai para a tela do bar e da cozinha pela categoria: `bar`,
// `cozinha` ou `direto` (garrafa fechada, lata: não aparece na tela). O
// seletor fica em cada categoria de "Organizar categorias" e só aparece com
// o plano que tem o Bar e cozinha (Negócio; override de módulo antes do
// plano, a mesma conta do menu) E com as comandas ligadas na loja. No
// Essencial, ou sem comandas, some (sem cadeado).
//
// 18/12/2026 (revisão) — HERANÇA. Categoria sem setor gravado herda o da
// mãe mais próxima que tenha um (subindo pela árvore que a tela já tem);
// nenhuma tem → Direto. Na tela:
//   · setor GRAVADO: a opção cheia (violeta). Tocar de novo nela manda
//     `null` e a categoria volta a herdar;
//   · setor HERDADO: a opção só com o contorno e a legenda "da categoria
//     Bebidas" (ou "padrão", quando ninguém acima tem setor);
//   · "Direto" grava de verdade (`direto`): é o que corta a herança de uma
//     mãe "Bar" para, por exemplo, as cervejas long neck.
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

/** O setor que vem de cima: qual e de que categoria. */
export type SetorHerdado = { setor: SetorDaCategoria; de: string };

export const OPCOES_DE_PREPARO: { v: SetorDaCategoria; l: string }[] = [
  { v: "bar", l: "Bar" },
  { v: "cozinha", l: "Cozinha" },
  { v: "direto", l: "Direto" },
];

/** O setor GRAVADO na própria categoria; sem nada (ou valor estranho) → null
 *  (herda). */
export function setorGravado(cat: Pick<Category, "preparo_setor"> | null | undefined): SetorDaCategoria | null {
  const v = cat ? cat.preparo_setor : null;
  return v === "bar" || v === "cozinha" || v === "direto" ? v : null;
}

/** O que os filhos desta categoria herdam: o setor dela, se gravado; senão,
 *  o que ela mesma herdou (a mãe mais próxima com setor). */
export function herancaParaFilhos(cat: Pick<Category, "preparo_setor" | "name">, herdado: SetorHerdado | null): SetorHerdado | null {
  const g = setorGravado(cat);
  return g ? { setor: g, de: cat.name } : herdado;
}

/** O setor que vale para a categoria: o gravado, o herdado ou Direto. */
export function setorQueVale(gravado: SetorDaCategoria | null, herdado: SetorHerdado | null): SetorDaCategoria {
  return gravado || (herdado ? herdado.setor : "direto");
}

/** O que gravar ao tocar numa opção: a mesma já gravada volta a herdar
 *  (null); qualquer outra, inclusive "Direto", grava. */
export function proximoSetor(gravado: SetorDaCategoria | null, tocado: SetorDaCategoria): SetorDaCategoria | null {
  return gravado === tocado ? null : tocado;
}

type Props = { cat: Category; herdado?: SetorHerdado | null };

export function PreparoDaCategoria({ cat, herdado }: Props) {
  // Testes que mockam o react-query inteiro não têm o contexto: a condição
  // é fixa por módulo, então a ordem dos hooks não muda entre renders.
  const client = QueryClientContext ? useContext(QueryClientContext) : undefined;
  const company = useAuthStore((st) => st.company);
  const temBarCozinha = useMemo(
    () => computeVisibleModules(company?.plan, (company as any)?.module_overrides, null).has("bar_cozinha"),
    [company?.plan, (company as any)?.module_overrides]
  );
  if (!client || !temBarCozinha || !company?.id) return null;
  return <SeletorDePreparo cat={cat} herdado={herdado || null} companyId={company.id} />;
}

function SeletorDePreparo({ cat, herdado, companyId }: { cat: Category; herdado: SetorHerdado | null; companyId: string }) {
  const C = useColors();
  const qc = useQueryClient();
  const { settings } = usePdvSettings();
  const doServidor = setorGravado(cat);
  const [gravado, setGravado] = useState<SetorDaCategoria | null>(doServidor);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setGravado(doServidor); }, [doServidor]);

  if (!lerComandaEnabled(settings)) return null;
  const s = estilos(C);
  const vale = setorQueVale(gravado, herdado);
  const legenda = gravado ? null : herdado ? "da categoria " + herdado.de : "padrão";

  async function escolher(v: SetorDaCategoria) {
    if (salvando) return;
    const antes = gravado;
    const novo = proximoSetor(gravado, v);
    setGravado(novo);
    setSalvando(true);
    try {
      await categoriesApi.setPreparoSetor(companyId, cat.id, novo);
      qc.invalidateQueries({ queryKey: ["categories", companyId] });
    } catch {
      setGravado(antes);
      toast.error("Não deu para salvar o preparo de " + cat.name + ".");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={s.linha} testID={`preparo-categoria-${cat.id}`} accessibilityRole={"radiogroup" as any}>
      <Text style={s.rot}>Preparo:</Text>
      {OPCOES_DE_PREPARO.map((o) => {
        const cheia = gravado === o.v;
        const herdada = !gravado && vale === o.v;
        return (
          <Pressable
            key={o.v}
            onPress={() => escolher(o.v)}
            disabled={salvando}
            style={[s.op, cheia && s.opOn, herdada && s.opHerdada]}
            accessibilityRole="radio"
            accessibilityState={{ selected: cheia || herdada }}
            accessibilityLabel={`Preparo de ${cat.name}: ${o.l}` + (herdada && legenda ? ` (${legenda})` : "") + (cheia ? ". Toque de novo para voltar a herdar" : "")}
            testID={`preparo-categoria-${cat.id}-${o.v}`}
          >
            <Text style={[s.opTxt, cheia && s.opTxtOn, herdada && s.opTxtHerdada]}>{o.l}</Text>
          </Pressable>
        );
      })}
      {!!legenda && <Text style={s.legenda} testID={`preparo-categoria-${cat.id}-legenda`}>{legenda}</Text>}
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
    opHerdada: { borderWidth: 1.5, borderStyle: "dashed", borderColor: C.violet3, backgroundColor: C.violetD },
    opTxt: { fontSize: 12, color: C.ink, fontWeight: "700" },
    opTxtOn: { color: "#fff" },
    opTxtHerdada: { color: C.violet3 },
    legenda: { fontSize: 11.5, color: C.ink3, fontStyle: "italic" },
  });
}
