// Quem mais vendeu no mês: os três primeiros, com a posição em número.
// Só de uma loja (em "Todas as lojas" não há ranking somado).
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { C, MONO, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { NOMES_DOS_MESES, reais } from "@/components/calendario-financeiro/regras";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { enche } from "./movimento";
import { Cartao, LinkTexto, TituloDoCartao, numero } from "./pecas";
import { cheia } from "./tons";

type Ranking = { ranking: { position: number; full_name: string; total_revenue: number }[] };

export function QuemMaisVendeu({ hoje, celular, entra, onVer }: { hoje: string; celular: boolean; entra?: number; onVer?: () => void }) {
  const { company, consolidatedView } = useAuthStore();
  const { ocultos, m } = useValoresOcultos();
  const plano = company?.plan || "";
  const ve = !consolidatedView && !!company?.id && (plano === "negocio" || plano === "expansao" || (plano as string) === "personalizado");
  const { data } = useQuery<Ranking>({
    queryKey: ["employees-ranking", company?.id, "month"],
    queryFn: () => request<Ranking>("/companies/" + company!.id + "/employees/ranking?period=month"),
    enabled: ve,
    staleTime: 300_000,
    retry: 1,
  });
  const top = (data?.ranking || []).slice(0, 3);
  if (!ve || top.length === 0) return null;
  const maior = Math.max(...top.map((e) => Number(e.total_revenue) || 0));

  return (
    <Cartao nivel="segundo" celular={celular} entra={entra} gap={10} rotulo="Quem mais vendeu" testID="painel-ranking">
      <TituloDoCartao mb={0} direita={onVer ? <LinkTexto onPress={onVer} celular={celular} testID="ranking-ver">Ver o ranking</LinkTexto> : undefined}>
        {"Quem mais vendeu em " + NOMES_DOS_MESES[Number(hoje.slice(5, 7)) - 1]}
      </TituloDoCartao>
      {top.map((e, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, flexShrink: 0, backgroundColor: C.chip, alignItems: "center", justifyContent: "center" }}>
            <Text style={tx(11.5, C.chipt, "400", { fontFamily: MONO })}>{e.position || i + 1}</Text>
          </View>
          <Text numberOfLines={1} accessibilityLabel={e.full_name} style={tx(14, C.ink, "600", { width: 62, flexShrink: 0 })}>{(e.full_name || "").trim().split(/\s+/)[0]}</Text>
          <View style={{ flex: 1, minWidth: 0, height: 8, borderRadius: 4, backgroundColor: C.line, flexDirection: "row" }}>
            {/* Olho fechado: a barra também conta o valor. */}
            {!ocultos && maior > 0 ? <View key={company!.id} style={[{ width: `${Math.round(((Number(e.total_revenue) || 0) / maior) * 100)}%`, borderRadius: 4 }, i === 0 ? cheia("acao") : { backgroundColor: C.selb }, enche(0.2 + i * 0.1)]} /> : null}
          </View>
          <Text style={[numero(13.5, 18), { flexShrink: 0 }]}>{m(reais(Number(e.total_revenue) || 0))}</Text>
        </View>
      ))}
    </Cartao>
  );
}
