// ============================================================
// AURA. — Caixa · "Parecido com" / "Pode gostar" e "Combina com a compra"
// (Perfumaria, fase 5, 18/12/2026)
//
// Mockup perfumaria.html, tela 5. Contrato: perfumaria-fase5-contrato.md.
// Mora logo abaixo de "Do que {nome} gosta" (creditoSlot do carrinho).
//
//   · com perfume no carrinho: "Parecido com {perfume}"; só com cliente:
//     "Pode gostar". Cada linha: nome, o motivo embaixo e o preço à direita;
//   · "Combina com a compra": o que saiu junto nas vendas desta loja.
//
// PREÇO: o servidor não manda preço. O que aparece é o preço do cadastro, o
// mesmo da grade (com a promoção que a própria loja lançou, se houver).
// Carrinho mudando: espera ~400 ms e cancela a leitura anterior (signal).
// Tocar põe no carrinho pelo mesmo caminho da grade (apresentação, tester,
// lote e reserva valem igual). Nada sugere preço ou desconto.
//
// PLANO: o servidor decide (lê plano e frente do banco). Com 403 de plano
// ou de frente a caixa some e a loja não é mais consultada nesta sessão.
// 403 ESTOQUE_SO_CONSULTA é da pessoa: some só para ela, naquela loja.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { olfativoApi, type Recomendacao } from "@/services/olfativoApi";
import { promoDoItem } from "@/utils/precoEfetivo";
import { fmtCurrency } from "./types";

type ProdutoDoCaixa = { id: string; name?: string; price?: number | string | null; [k: string]: any };

type Props = {
  companyId: string;
  /** Quem está no Caixa: "estoque só consulta" é por pessoa, não por loja. */
  userId?: string | null;
  customerId: string | null;
  /** Ids dos produtos do carrinho, na ordem em que entraram. */
  carrinho: string[];
  /** Os produtos do Caixa (nome e preço vêm daqui, como na grade). */
  produtos: ProdutoDoCaixa[];
  disabled?: boolean;
  onAdd: (p: any) => void;
};

// Lojas em que o servidor disse "não é do plano/frente": não pergunta de novo.
const lojasSemRecomendador = new Set<string>();
const CODIGOS_FORA = ["PLANO_SEM_RECOMENDADOR", "RECOMENDADOR_SO_PERFUMARIA"];
// "Estoque só consulta" é da PESSOA naquela loja: lembra por usuário + loja
// (outra pessoa no mesmo Caixa continua vendo).
const pessoasEmConsulta = new Set<string>();
const CODIGO_CONSULTA = "ESTOQUE_SO_CONSULTA";
const chaveDaPessoa = (userId: string | null | undefined, companyId: string) => (userId || "?") + "|" + companyId;
/** Só para os testes. */
export function _esquecerLojasSemRecomendador() { lojasSemRecomendador.clear(); pessoasEmConsulta.clear(); }

/** Preço do cadastro, como a grade mostra (com a promoção da loja, se houver). */
export function precoDoCadastro(p: ProdutoDoCaixa): number {
  const promo = promoDoItem(p);
  if (promo) return promo.por;
  const n = Number(p && p.price);
  return Number.isFinite(n) ? n : 0;
}

/** "Parecido com Noite de Âmbar" (perfume no carrinho) ou "Pode gostar". */
export function tituloDaLista(nomeDaBase: string | null | undefined): string {
  return nomeDaBase ? "Parecido com " + nomeDaBase : "Pode gostar";
}

/** Espera o carrinho parar de mudar (bipe em sequência) antes de perguntar. */
function useAssentado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

export function PodeGostarBox({ companyId, userId, customerId, carrinho, produtos, disabled, onAdd }: Props) {
  const chaveDoCarrinho = useAssentado(carrinho.join(","), 400);
  // Lido a cada render da loja ATUAL (trocar de loja não herda o "fora" da
  // anterior); o contador só força o render depois de anotar um 403.
  const [, setAnotado] = useState(0);
  const fora = lojasSemRecomendador.has(companyId) || pessoasEmConsulta.has(chaveDaPessoa(userId, companyId));
  const ligado = !fora && (!!customerId || chaveDoCarrinho.length > 0);

  const { data, error } = useQuery<Recomendacao>({
    queryKey: ["olfativo-recomendar", companyId, customerId || "", chaveDoCarrinho, userId || ""],
    // O React Query aborta o `signal` quando a chave muda (carrinho ou
    // cliente novo) ou a caixa sai da tela: a leitura velha é cancelada.
    queryFn: ({ signal }) => olfativoApi.recomendar(companyId, {
      produtos: chaveDoCarrinho ? chaveDoCarrinho.split(",") : [],
      cliente: customerId,
      signal,
    }),
    enabled: ligado,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    // Trocar o carrinho não pisca a caixa: a lista anterior fica até a nova
    // chegar (sem isso o Pagamento/Finalizar pulava para cima e para baixo).
    placeholderData: keepPreviousData,
    retry: (n: number, err: any) => n < 1 && !(err && (err.status === 403 || err.status === 404)),
  });

  useEffect(() => {
    const code = (error as any)?.code || (error as any)?.data?.code;
    if (code && CODIGOS_FORA.includes(code)) {
      lojasSemRecomendador.add(companyId);
      setAnotado((n) => n + 1);
    } else if (code === CODIGO_CONSULTA) {
      pessoasEmConsulta.add(chaveDaPessoa(userId, companyId));
      setAnotado((n) => n + 1);
    }
  }, [error, companyId, userId]);

  const porId = useMemo(() => new Map(produtos.map((p) => [String(p.id), p])), [produtos]);

  if (!ligado || !data) return null; // a venda segue; a lista é ajuda, não trava

  const parecidos = (data.parecidos || []).map((i) => ({ ...i, p: porId.get(i.product_id) })).filter((i) => !!i.p);
  const junto = (data.junto || []).map((i) => ({ ...i, p: porId.get(i.product_id) })).filter((i) => !!i.p);
  if (parecidos.length === 0 && junto.length === 0) return null;
  const base = data.base ? porId.get(data.base) : null;

  return (
    <View style={s.box} testID="pode-gostar">
      {parecidos.length > 0 ? (
        <>
          <View style={s.head}>
            <Icon name="star" size={14} color={Colors.violet3} />
            <Text style={s.titulo} numberOfLines={1} testID="pode-gostar-titulo">{tituloDaLista(base?.name || null)}</Text>
          </View>
          {parecidos.map((i) => (
            <Linha key={i.product_id} nome={i.p!.name || i.nome} motivo={i.motivo} preco={precoDoCadastro(i.p!)}
              disabled={disabled} onPress={() => onAdd(i.p)} testID={"pode-gostar-" + i.product_id} />
          ))}
        </>
      ) : null}
      {junto.length > 0 ? (
        <>
          <Text style={[s.sub, parecidos.length > 0 && { marginTop: 10 }]}>Combina com a compra</Text>
          {junto.map((i) => (
            <Linha key={i.product_id} nome={i.p!.name || i.nome} motivo={i.motivo} preco={precoDoCadastro(i.p!)}
              disabled={disabled} onPress={() => onAdd(i.p)} testID={"combina-" + i.product_id} />
          ))}
        </>
      ) : null}
    </View>
  );
}

function Linha({ nome, motivo, preco, disabled, onPress, testID }: {
  nome: string; motivo: string; preco: number; disabled?: boolean; onPress: () => void; testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }: any) => [s.it, pressed && { opacity: 0.7 }, disabled && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={"Pôr " + nome + " na venda"}
      testID={testID}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.nome} numberOfLines={1}>{nome}</Text>
        {motivo ? <Text style={s.motivo} numberOfLines={2}>{motivo}</Text> : null}
      </View>
      <Text style={s.preco}>{fmtCurrency(preco)}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 12, marginBottom: 10, backgroundColor: Colors.bg3 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { flex: 1, fontSize: 13, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 11, fontWeight: "700", color: Colors.ink3, letterSpacing: 0.8, textTransform: "uppercase" },
  it: {
    flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border, marginTop: 8, minHeight: 44,
  },
  nome: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  motivo: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  preco: { fontSize: 13, fontWeight: "700", color: Colors.amber },
});

export default PodeGostarBox;
