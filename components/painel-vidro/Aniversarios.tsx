// ============================================================
// AURA. — Aniversários da semana (28/12/2026)
//
// "Dar parabéns" abre a conversa com o texto pronto; quem envia é a lojista.
// Quem pediu para não receber mensagem, ou está sem telefone, fica sem o
// botão. Em "Todas as lojas" a lista não traz esse pedido, então o botão leva
// à loja da cliente, onde o dado vem certo.
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { companiesApi, type BirthdayCustomer } from "@/services/api";
import { meAggregatesApi } from "@/services/meAggregates";
import { useAuthStore } from "@/stores/auth";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { buildWhatsAppUrl, openWhatsApp } from "@/utils/whatsapp";
import { Cartao, TituloDoCartao } from "./pecas";
import {
  birthdaysFromConsolidatedCustomers, mensagemDeParabens, quandoFazAniversario, veAniversarios, type ConsolidatedBirthdayCustomer,
} from "./regras/aniversarios";

const DIAS = 7;
const A_VISTA = 5;

export function Aniversarios({ hoje, celular, onAbrirNaLoja }: {
  hoje: string;
  celular: boolean;
  /** Consolidado: vai para a loja da cliente. */
  onAbrirNaLoja: (lojaId: string) => void;
}) {
  const { company, consolidatedView, availableCompanies } = useAuthStore();
  const [todos, setTodos] = useState(false);
  const consolidado = !!consolidatedView;
  const ve = veAniversarios({ consolidado, company, lojas: availableCompanies || [] });

  const daLoja = useQuery({
    queryKey: ["birthdays", company?.id, DIAS],
    queryFn: () => companiesApi.birthdays(company!.id, DIAS),
    enabled: ve && !consolidado && !!company?.id,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  // A mesma chave da tela de Clientes em "Todas as lojas": um cache só.
  const doGrupo = useQuery({
    queryKey: ["customers", "me", "name"],
    queryFn: () => meAggregatesApi.customers(),
    enabled: ve && consolidado,
    staleTime: 30_000,
  });
  if (!ve) return null;

  const lista: BirthdayCustomer[] = consolidado
    ? birthdaysFromConsolidatedCustomers(doGrupo.data?.customers ?? [], DIAS)
    : daLoja.data?.customers ?? [];
  if (lista.length === 0) return null;
  const visiveis = todos ? lista : lista.slice(0, A_VISTA);
  const resto = lista.length - visiveis.length;

  return (
    <Cartao nivel="segundo" celular={celular} entra={0.3} gap={8} rotulo="Aniversários da semana" testID="painel-aniversarios">
      <TituloDoCartao mb={0}>Aniversários da semana</TituloDoCartao>
      {visiveis.map((c) => {
        const { company_id: lojaId, company_name: loja } = c as ConsolidatedBirthdayCustomer;
        const podeFalar = consolidado ? !!lojaId : !c.marketing_opt_out && !!buildWhatsAppUrl(c.phone);
        return (
          <View key={c.id} testID={"aniversario-" + c.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text numberOfLines={1} style={tx(14, C.ink, "600")}>{c.name}</Text>
              <Text style={tx(12.5, C.ink3)}>{quandoFazAniversario(c.days_until, hoje) + (consolidado && loja ? " · " + loja : "")}</Text>
            </View>
            {podeFalar ? (
              <Pilula peq={!celular} label={"Dar parabéns para " + c.name} testID={"parabens-" + c.id}
                onPress={() => {
                  // Síncrono no clique: depois de uma espera o navegador bloqueia a aba.
                  if (consolidado) onAbrirNaLoja(lojaId as string);
                  else openWhatsApp(c.phone, mensagemDeParabens(c.name, nomeDaLojaDe(company)));
                }}>Dar parabéns</Pilula>
            ) : null}
          </View>
        );
      })}
      {/* NOVO (fora do mockup): semana cheia não estica o Painel. */}
      {resto > 0 ? <Pilula peq={!celular} onPress={() => setTodos(true)} testID="aniversarios-mais" estilo={{ alignSelf: "flex-start" }}>{"Ver mais " + resto}</Pilula> : null}
    </Cartao>
  );
}
