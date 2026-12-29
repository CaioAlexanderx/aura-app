// ============================================================
// AURA. — Cupons › Cupom de aniversário (28/12/2026)
//
// Morava no cartão "Aniversariantes" do Painel antigo; o Painel no Vidro só
// dá os parabéns. A janela é a mesma (BirthdayCouponModal) e pede uma pessoa,
// então a linha abre a lista de quem faz aniversário em 7 dias.
// Mesma régua de quem vê os aniversários no Painel. Em "Todas as lojas" o
// cupom nasce dentro da loja da pessoa: o botão leva até lá.
// ============================================================
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { BirthdayCouponModal } from "@/components/BirthdayCouponModal";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import {
  birthdaysFromConsolidatedCustomers, quandoFazAniversario, veAniversarios, type ConsolidatedBirthdayCustomer,
} from "@/components/painel-vidro/regras/aniversarios";
import { useAbrirNaLoja } from "@/hooks/useAbrirNaLoja";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { birthdayApi, companiesApi, type BirthdayCustomer } from "@/services/api";
import { normalizeBrPhone } from "@/services/messaging";
import { meAggregatesApi } from "@/services/meAggregates";
import { useAuthStore } from "@/stores/auth";

const DIAS = 7;

export function CupomDeAniversario() {
  const { company, consolidatedView, availableCompanies, isDemo } = useAuthStore();
  const visiveis = useVisibleModules();
  const { abrir: abrirNaLoja, abrindo } = useAbrirNaLoja();
  const [aberto, setAberto] = useState(false);
  const [pessoa, setPessoa] = useState<BirthdayCustomer | null>(null);
  const consolidado = !!consolidatedView;
  const ve = !isDemo && visiveis.has("clientes") && veAniversarios({ consolidado, company, lojas: availableCompanies || [] });

  const daLoja = useQuery({
    queryKey: ["birthdays", company?.id, DIAS],
    queryFn: () => companiesApi.birthdays(company!.id, DIAS),
    enabled: ve && aberto && !consolidado && !!company?.id,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const enviados = useQuery({
    queryKey: ["birthday-sent", company?.id],
    queryFn: () => birthdayApi.sentThisYear(company!.id),
    enabled: ve && aberto && !consolidado && !!company?.id,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const doGrupo = useQuery({
    queryKey: ["customers", "me", "name"],
    queryFn: () => meAggregatesApi.customers(),
    enabled: ve && aberto && consolidado,
    staleTime: 30_000,
  });
  if (!ve) return null;

  const busca = consolidado ? doGrupo : daLoja;
  const lista: BirthdayCustomer[] = consolidado
    ? birthdaysFromConsolidatedCustomers(doGrupo.data?.customers ?? [], DIAS)
    : daLoja.data?.customers ?? [];
  const jaEnviado = new Set((enviados.data?.sent || []).map((e) => e.customer_id));
  const hoje = hojeEmSaoPaulo();

  return (
    <View style={s.cartao}>
      <Pressable onPress={() => setAberto((v) => !v)} accessibilityRole="button" testID="cupom-aniversario"
        {...(Platform.OS === "web" ? ({ "aria-expanded": aberto } as any) : null)} style={s.linha}>
        <Icon name="gift" size={18} color={Colors.violet3} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titulo}>Cupom de aniversário</Text>
          <Text style={s.sub}>Aniversariantes nos próximos 7 dias</Text>
        </View>
        <Icon name={aberto ? "chevron_up" : "chevron_down"} size={16} color={Colors.ink3} />
      </Pressable>

      {aberto && busca.isLoading ? <View style={s.centro}><ActivityIndicator color={Colors.violet3} /></View> : null}
      {aberto && busca.isError && !busca.isLoading ? (
        <View style={s.centro}>
          <Text style={s.sub}>Não foi possível carregar a lista.</Text>
          <Pressable onPress={() => busca.refetch()} accessibilityRole="button" style={s.contorno}><Text style={s.contornoTxt}>Tentar novamente</Text></Pressable>
        </View>
      ) : null}
      {aberto && busca.isSuccess && lista.length === 0 ? (
        <View style={s.centro}>
          <Text style={s.nome}>Ninguém faz aniversário nos próximos 7 dias.</Text>
          <Text style={[s.sub, { textAlign: "center" }]}>Quando aparecer alguém aqui, você pode mandar um cupom em 1 clique.</Text>
        </View>
      ) : null}

      {aberto ? lista.map((c) => {
        const { company_id: lojaId, company_name: loja } = c as ConsolidatedBirthdayCustomer;
        const avisos = [
          consolidado ? loja : null,
          !c.phone ? "sem fone" : !normalizeBrPhone(c.phone) ? "fone inválido" : null,
          c.marketing_opt_out ? "não quer receber mensagem" : null,
          jaEnviado.has(c.id) ? "Enviado" : null,
        ].filter(Boolean);
        return (
          <View key={c.id} style={s.pessoa}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.nome} numberOfLines={1}>{c.name}</Text>
              <Text style={s.sub}>{[quandoFazAniversario(c.days_until, hoje), ...avisos].join(" · ")}</Text>
            </View>
            <Pressable testID={"cupom-para-" + c.id} accessibilityRole="button" accessibilityLabel={(consolidado ? "Ir para a loja de " : "Cupom para ") + c.name}
              disabled={!!abrindo || (consolidado && !lojaId)} style={s.contorno}
              onPress={() => { if (consolidado) abrirNaLoja(lojaId as string, "/cupons", c.id); else setPessoa(c); }}>
              <Text style={s.contornoTxt}>{consolidado ? "Ir para a loja" : "Cupom"}</Text>
            </Pressable>
          </View>
        );
      }) : null}

      <BirthdayCouponModal visible={!!pessoa} onClose={() => setPessoa(null)} customer={pessoa}
        onSuccess={() => { daLoja.refetch(); enviados.refetch(); }} />
    </View>
  );
}

const s = StyleSheet.create({
  cartao: { backgroundColor: Colors.bg3, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 16, paddingVertical: 4, marginBottom: 20 },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  titulo: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 12.5, color: Colors.ink3, marginTop: 2 },
  centro: { alignItems: "center", gap: 8, paddingVertical: 16 },
  pessoa: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderTopWidth: 1, borderTopColor: Colors.border, paddingVertical: 6 },
  nome: { fontSize: 13.5, fontWeight: "600", color: Colors.ink },
  contorno: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2 },
  contornoTxt: { fontSize: 13, fontWeight: "600", color: Colors.violet3 },
});
