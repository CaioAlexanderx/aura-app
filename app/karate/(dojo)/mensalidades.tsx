// ============================================================
// Aura Karatê (dojô) — Mensalidades (F3a) + Régua de cobrança (F3c)
//
// Três abas internas, mesmo padrão de app/karate/(dojo)/alunos.tsx:
//   • "Cobranças" — competência selecionada, resumo, gerar cobranças
//     do mês, lista com ações (Pix/Confirmar/Cancelar/WhatsApp vencidas)
//   • "Planos"    — CRUD de planos de mensalidade
//   • "Régua"     — lembretes automáticos por e-mail perto do vencimento
//   • "WhatsApp"  — canal oficial pela Cloud API (Onda 5b): status da
//                   conexão, templates aprovados pela Meta, fila de
//                   envio e envio de teste. A fila manual wa.me segue
//                   morando na aba "Régua" — são canais diferentes.
//
// Rota nova (não existe versão federada equivalente — não entra em
// FEDERATION_SHARED_SECTIONS do _layout do grupo).
// ============================================================
import React, { useState } from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import { KarateColors } from "@/constants/karateTheme";
import { DojoPageHeader } from "@/components/karate/DojoPageHeader";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { CobrancasTab } from "@/components/karate/dojoMensalidades/CobrancasTab";
import { PlanosSection } from "@/components/karate/dojoMensalidades/PlanosSection";
import { ReguaSection } from "@/components/karate/dojoMensalidades/regua/ReguaSection";
import { WhatsAppCloudSection } from "@/components/karate/dojoWhatsapp/WhatsAppCloudSection";
import { useWhatsappOficialVisivel } from "@/hooks/useWhatsappOficialVisivel";

type TabKey = "cobrancas" | "planos" | "regua" | "whatsapp";

const TABS: [TabKey, string][] = [
  ["cobrancas", "Cobranças"],
  ["planos", "Planos"],
  ["regua", "Régua"],
  ["whatsapp", "WhatsApp"],
];

export default function DojoMensalidades() {
  const { dojoName } = useKarateDojo();
  const [tab, setTab] = useState<TabKey>("cobrancas");
  // 18/11/2026 — trava do WhatsApp oficial (utils/whatsappOficialLiberado):
  // a aba "WhatsApp" (Cloud API) só aparece para o dojô que já tem o número
  // conectado. A fila manual (wa.me) segue na aba "Régua".
  const waOficial = useWhatsappOficialVisivel();
  const abas = waOficial ? TABS : TABS.filter(([key]) => key !== "whatsapp");
  const ativa: TabKey = !waOficial && tab === "whatsapp" ? "cobrancas" : tab;

  return (
    <View style={styles.page}>
      {/* #1520: cabeçalho único (compacto no celular, igual ao de antes no computador) */}
      <DojoPageHeader<TabKey>
        eyebrow={dojoName}
        title="Mensalidades"
        lead="Planos, assinaturas e cobranças dos alunos do seu dojô. Pagamento por Pix, direto com você."
        tabs={abas.map(([key, label]) => ({ key, label }))}
        activeTab={ativa}
        onTabChange={setTab}
      />
      <View style={styles.body}>
        {ativa === "cobrancas" ? (
          <CobrancasTab onGoToPlanos={() => setTab("planos")} />
        ) : ativa === "planos" ? (
          <PlanosSection />
        ) : ativa === "regua" ? (
          <ReguaSection />
        ) : (
          <WhatsAppCloudSection />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  body: { flex: 1 } as ViewStyle,
});
