import { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, Platform, StyleSheet, Linking } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useQuery } from "@tanstack/react-query";
import { billingApi } from "@/services/api";
import { discountInEffectText, pickOpenInvoice } from "@/components/billing/couponText";
import { MensalidadeEmAberto, deveMostrarMensalidade, abrirFatura } from "@/components/billing/MensalidadeEmAberto";
import { FaixaDoTrial } from "@/components/billing/FaixaDoTrial";
import { planoDoGrupo } from "@/utils/planoDoGrupo";
import { router } from "expo-router";
import { waAura } from "@/constants/suporteAura";
import { useWaRespostasAura } from "@/stores/waRespostasAura";
import { whatsappOficialLiberadoPara } from "@/utils/whatsappOficialLiberado";
import { PRECO_MENSAL } from "@/constants/precoDosPlanos";
import { useLimiteDeNotas } from "@/hooks/useLimiteDeNotas";
import { LINHA_DO_ESSENCIAL, SELO_DO_NEGOCIO, passouDoLimite } from "@/utils/limiteDeNotas";

const IS = typeof window !== "undefined" ? window.innerWidth > 768 : false;
const AURA_WHATSAPP = waAura("Olá, gostaria de saber mais sobre a consultoria da Aura");

// PLAN-01/02 (12/05/2026): feature list expandida pra refletir tudo
// que cada plano entrega. Decisao comercial: percepcao do consumidor
// e dirigida por contagem visual de bullets -- concorrentes (Bling/Tiny/
// ContaAzul) listam 12-18 features por plano. Antes tinhamos 7/9/9, o
// que parecia magro em comparativo direto.
//
// Regra: so feature REAL que existe no produto -- nada inventado.
// Estrutura: cada plano tem "core" (categorias principais com 1-2 linhas
// cada) cobrindo Vendas/Estoque/Fiscal/Financeiro/Clientes/Equipe/etc.
//
// Fase 8b (14/09/2026): a vitrine passou a ter DOIS planos. Expansão sai
// da página — o plano continua existindo no código e no banco para quem
// já está nele (aparece no banner de status no topo, como hoje), mas
// ninguém novo escolhe por aqui. Ver PLANOS_VISIVEIS abaixo.
const PLANS = [
  {
    key: "essencial", name: "Essencial", subtitle: "Para comecar",
    monthly: PRECO_MENSAL.essencial, features: [
      // Vendas (PDV)
      "PDV completo no celular ou computador",
      "Cupom fiscal e cancelamento de venda",
      "Troca de produtos e descontos por cupom",
      // Estoque
      "Estoque com código de barras e scanner",
      "Variantes (cor, tamanho, sabor, voltagem)",
      "Importação em massa via CSV (até 1.000)",
      "Etiquetas para impressão com código de barras",
      // Fiscal
      // F1-4 (21/12/2026): texto N7; se passar, nada trava.
      LINHA_DO_ESSENCIAL,
      "Importação de NF-e via XML",
      // Clientes (PLAN-01)
      "Clientes (até 1.000 cadastros)",
      "Histórico de compras por cliente",
      // Equipe (PLAN-02)
      "Equipe (até 3 vendedores)",
      "Atribuicao de vendas por vendedor no caixa",
      // Financeiro
      "Financeiro completo (contas a pagar e receber)",
      "Conciliação bancária (OFX)",
      "DRE básica e categorização automática",
      "Lancamentos recorrentes",
      "Recebimento por Pix com QR Code",
      // Fase 8b: no Essencial a cobrança por WhatsApp continua existindo —
      // é o wa.me manual, que é grátis e não passa pela Meta.
      "Cobrança pelo WhatsApp: manual (wa.me)",
      // Contabil
      "Apoio contábil guiado (MEI e Simples Nacional)",
      "Cálculo de DAS-MEI e guias fiscais",
      // Suporte
      "Só o seu acesso",
      "Suporte via chat com Analista de Negócios",
    ],
  },
  {
    key: "negocio", name: "Negócio", subtitle: "Para crescer", popular: true,
    monthly: PRECO_MENSAL.negocio, features: [
      "Tudo do Essencial, e mais:",
      // Clientes
      "Clientes (até 5.000 cadastros)",
      "CRM avancado: ranking de clientes por LTV",
      "Retenção: clientes em risco e perdidos",
      // O gate real da reativação é Negócio+ (requirePlan no backend e a aba
      // Retenção). Antes a linha estava no Expansão — ver app#872.
      "Reativação automática de clientes inativos pelo WhatsApp oficial",
      "Aniversariantes com cupom automático",
      "Avaliações de clientes pos-venda",
      "Crediário (fiado) por cliente",
      // Equipe
      "Equipe (até 50 funcionarios)",
      "Folha de pagamento (INSS, IRRF, FGTS)",
      "Holerite individual por e-mail",
      "Ranking de vendas por vendedor",
      "Comissões automáticas por venda",
      // Fiscal
      "NF-e e NFC-e ilimitadas",
      "NFS-e (serviços) ilimitada",
      // Operacao
      "Agenda online para serviços",
      "Estoque com baixa automática via PDV",
      // Canais
      "Canal Digital: loja online inclusa",
      "Domínio personalizado .com.br opcional",
      // Fase 8b: o WhatsApp oficial (Cloud API) deixou de ser adicional e
      // entrou no plano — cobrança sem contagem e 100 promocionais/mês.
      "Cobranças automáticas pelo WhatsApp oficial da sua loja: inclusas",
      "100 mensagens promocionais por mês inclusas (pacotes extras de 100 por R$ 49)",
      // Verticais
      "Módulo Vertical incluso: Odonto, Beauty, Food ou Pet",
      // Acessos e gestao
      "O seu acesso e mais 2 de funcionário",
      "Gestão de equipe com perfis de acesso",
      // Financeiro avancado
      "Fluxo de caixa projetado",
      "Categorização com IA",
      // Suporte
      "Suporte prioritario com Analista de Negócios",
    ],
  },
  {
    key: "expansao", name: "Expansão", subtitle: "Para escalar",
    monthly: PRECO_MENSAL.expansao, features: [
      "Tudo do Negócio, e mais:",
      // Limites
      "Clientes e funcionarios ilimitados",
      "O seu acesso e mais 4 de funcionário",
      // Multi-CNPJ
      "Multi-CNPJ: gerencie vários negócios",
      "Visão consolidada de todas as suas empresas",
      "Lista única de clientes entre os CNPJs",
      // IA avancada
      "5 agentes de IA: vendas, estoque, fiscal, marketing, financeiro",
      "Insights prescritivos por IA",
      "Alertas inteligentes (anomalias de despesa)",
      // Financeiro premium
      "Projeção de fluxo de caixa com cenarios",
      "DRE Simples para o contador",
      "Metas de vendas por vendedor com acompanhamento",
      "Margem por produto e ranking de lucratividade",
      // Verticais
      "Todos os módulos verticais inclusos (Odonto, Beauty, Food, Pet, e mais)",
      // Integracoes
      "Gateway de pagamento personalizado (use sua maquininha)",
      "Multi-gateway: Asaas, Stone, Cielo, etc.",
      "API completa para integrações",
      "HUB Social: Instagram e WhatsApp em automação",
      // Atendimento
      "Customer Success dedicado",
      "Onboarding personalizado",
    ],
  },
];

/**
 * O que a página mostra. Expansão fica fora da vitrine (Fase 8b) sem
 * sumir do código: quem já assinou continua no plano, e o banner de
 * status no topo segue dizendo qual é.
 */
const PLANOS_OCULTOS = ["expansao"];
const PLANOS_VISIVEIS = PLANS.filter((p) => !PLANOS_OCULTOS.includes(p.key));

// Trava do WhatsApp (utils/whatsappOficialLiberado). A página tem dois estados e o texto muda inteiro entre eles:
//   - trava FECHADA ("antes"): a vitrine de hoje. Fica a cobrança manual do Essencial e o cupom de aniversário do
//     Negócio, que existem hoje; as linhas do envio automático e os pacotes ficam de fora;
//   - trava ABERTA ("depois", texto final aprovado pelo Caio em 28/11): as linhas que descrevem o antes saem e entram
//     as do hub do WhatsApp da loja na Aura: conversas, fila do dia, respostas da Aura e até 1.000 respostas por mês.
// Cada troca é uma entrada de TROCAS_WHATSAPP: `saem` só some com a trava aberta; `entram` só aparece com ela aberta,
// na posição da primeira linha que saiu.
const FEATURES_WHATSAPP_OFICIAL = new Set<string>([
  "Reativação automática de clientes inativos pelo WhatsApp oficial",
  "Cobranças automáticas pelo WhatsApp oficial da sua loja: inclusas",
  "100 mensagens promocionais por mês inclusas (pacotes extras de 100 por R$ 49)",
]);

const TROCAS_WHATSAPP: Record<string, { saem: string[]; entram: string[] }> = {
  essencial: {
    saem: ["Cobrança pelo WhatsApp: manual (wa.me)"],
    entram: [
      "Chamar a cliente no WhatsApp do celular, com um toque",
      "Ao assinar, 15 dias do WhatsApp da loja na Aura, com tudo do Negócio",
      "Depois dos 15 dias, fica o botão de chamar pelo celular",
    ],
  },
  negocio: {
    saem: [
      "Reativação automática de clientes inativos pelo WhatsApp oficial",
      "Aniversariantes com cupom automático",
      "Cobranças automáticas pelo WhatsApp oficial da sua loja: inclusas",
      "100 mensagens promocionais por mês inclusas (pacotes extras de 100 por R$ 49)",
    ],
    entram: [
      "WhatsApp da loja dentro da Aura: as conversas com a ficha de cada cliente, e produto, orçamento e Pix em um toque",
      "A Aura responde sozinha quando a cliente pergunta das parcelas, do Pix ou do comprovante",
      "Fila do dia: parcelas, aniversários e quem sumiu, com o texto pronto para enviar",
      "QR no cupom, no carnê e na vitrine para a cliente chamar a loja",
      "Até 1.000 respostas pela Aura por mês; pelo celular, sem limite",
    ],
  },
};

// E10: enquanto as respostas da Aura não estão ligadas para a loja (sem dado do servidor vale desligado), a vitrine não promete
// a resposta automática nem o QR no papel (o limite das respostas pela tela fica sempre); fica o QR na vitrine.
const FRASES_DAS_RESPOSTAS = new Set<string>([
  "A Aura responde sozinha quando a cliente pergunta das parcelas, do Pix ou do comprovante",
]);
const QR_COM_PAPEL = "QR no cupom, no carnê e na vitrine para a cliente chamar a loja";
const QR_SO_VITRINE = "QR na vitrine para a cliente chamar a loja";

function featuresDaVitrine(features: string[], liberado: boolean, planKey: string = "", respostas: boolean = false): string[] {
  const lista = featuresDaVitrineBase(features, liberado, planKey);
  if (!liberado || respostas) return lista;
  return lista.filter((f) => !FRASES_DAS_RESPOSTAS.has(f)).map((f) => (f === QR_COM_PAPEL ? QR_SO_VITRINE : f));
}

function featuresDaVitrineBase(features: string[], liberado: boolean, planKey: string = ""): string[] {
  if (!liberado) return features.filter((f) => !FEATURES_WHATSAPP_OFICIAL.has(f));
  const troca = TROCAS_WHATSAPP[planKey];
  if (!troca) return features;
  const out: string[] = [];
  let entrou = false;
  for (const f of features) {
    if (troca.saem.includes(f)) {
      if (!entrou) { out.push(...troca.entram); entrou = true; }
      continue;
    }
    out.push(f);
  }
  return out;
}

const ADDONS_BASE = [
  { name: "Acesso de funcionário adicional", price: "R$ 19/mês", desc: "Cada acesso de funcionário adicional custa R$ 19 por mês, em qualquer plano" },
  { name: "Módulo vertical extra", price: "R$ 39/mês", desc: "A partir do Negócio. Adicione um setor especializado (Odonto, Beauty, Food, Pet, etc.) além do incluso no seu plano" },
  { name: "Consultoria sob medida", price: "Sob consulta", desc: "Configuração, treinamento, automações e integrações personalizadas para o seu negócio", cta: true },
];
/** Sem adicionais do WhatsApp (saldos e pacotes saíram do desenho): os mesmos adicionais com a trava fechada ou aberta. */
function addonsDaVitrine(_liberado: boolean) {
  return ADDONS_BASE;
}

const fmtR = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

export default function PlanosScreen() {
  const [annual, setAnnual] = useState(false);
  const { company, token, isDemo, refreshMe, user, consolidatedView, availableCompanies } = useAuthStore();
  // Trava do WhatsApp oficial: ligada ou equipe Aura (26/11/2026).
  const waOficial = whatsappOficialLiberadoPara(user);
  // E10: só lê as respostas da Aura quando a trava de tela está aberta e há uma loja (sem loja/sessão: desligado, nada quebra).
  const respostasLidas = useWaRespostasAura(company?.id, waOficial && !!company?.id && !isDemo && consolidatedView !== true);
  const respostasDaAura = waOficial && respostasLidas.estado === "ok";
  // 28/12/2026 (pv-01): em "Todas as lojas" só marca "Plano atual" se todas têm
  // o mesmo; senão nenhum cartão fica marcado (o checkout pede a empresa).
  const currentPlan = (company?.plan as string) || (consolidatedView ? planoDoGrupo(availableCompanies) : "essencial");
  const discount = 1 / 6;

  const { data: billingStatus } = useQuery({
    queryKey: ["billing-status", company?.id],
    queryFn: () => billingApi.status(company!.id),
    enabled: !!company?.id && !!token && !isDemo,
    retry: 1, staleTime: 60000,
  });

  // 08/12/2026: mensalidade em aberto para todos (mesma consulta do checkout).
  // Erro ou lista vazia: nada na tela.
  const { data: invoicesData } = useQuery({
    queryKey: ["billing-invoices", company?.id],
    queryFn: () => billingApi.invoices(company!.id),
    enabled: !!company?.id && !!token && !isDemo,
    retry: 1, staleTime: 60000,
  });
  const openInvoice = pickOpenInvoice(invoicesData?.invoices);
  const mostrarMensalidade = deveMostrarMensalidade(openInvoice, billingStatus?.billing_status);

  function pagarMensalidade() {
    if (!openInvoice?.invoice_url) return;
    abrirFatura(openInvoice.invoice_url)
      .then(() => toast.info("Assim que o pagamento cair, sua conta volta ao normal."))
      .catch(() => toast.error("Não conseguimos abrir a mensalidade. Tente de novo."));
  }

  // tq-43: a faixa do teste lê company.trial (primeira venda, dias que
  // restam). O store vem do login e não revalida sozinho (CLAUDE.md, plano
  // stale no JWT): revalida no mount.
  useEffect(() => {
    if (token && !isDemo) refreshMe().catch(() => {});
  }, [token, isDemo]);

  function handleChoosePlan(planKey: string) {
    if (planKey === currentPlan) return;
    if (isDemo) { toast.info("Crie uma conta para assinar"); return; }
    router.push(`/(tabs)/checkout?plan=${planKey}`);
  }

  function price(monthly: number) { return annual ? Math.round(monthly * (1 - discount) * 100) / 100 : monthly; }
  function annualTotal(monthly: number) { return Math.round(monthly * (1 - discount) * 12 * 100) / 100; }
  function savings(monthly: number) { return Math.round(monthly * discount * 12 * 100) / 100; }

  // F1-4: a loja do Essencial que passou das 150 notas vê o selo N8 no
  // Negócio. O servidor decide (limite null = Negócio, teste, equipe: nada).
  const limiteDeNotas = useLimiteDeNotas(company?.id, !!token && !isDemo && consolidatedView !== true);
  const seloNoNegocio = !!limiteDeNotas.dados && passouDoLimite(limiteDeNotas.dados.estado);

  const trialActive = billingStatus?.trial_active;
  const trialDays = billingStatus?.trial_days_left || 0;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: IS ? 32 : 20, paddingBottom: 48, maxWidth: 960, alignSelf: "center", width: "100%" }}>
      <Text style={s.title}>Planos da Aura.</Text>
      <Text style={s.subtitle}>Escolha o plano ideal para o seu negócio</Text>

      {trialActive && <FaixaDoTrial diasRestantes={trialDays} />}

      {billingStatus && !trialActive && billingStatus.billing_status !== "inactive" && (
        <View style={s.statusBanner}><Text style={s.statusText}>Plano {billingStatus.plan} - {billingStatus.billing_status === "active" ? "Ativo" : billingStatus.billing_status}</Text></View>
      )}

      {/* 08/12/2026: mensalidade em aberto, com ou sem desconto (o mesmo cartão do checkout). */}
      {mostrarMensalidade && (
        <MensalidadeEmAberto invoice={openInvoice} onPay={pagarMensalidade} />
      )}

      {/* E3: Pix gerado ou cartao em analise: o plano so muda quando o pagamento for confirmado. */}
      {billingStatus?.pending_change && (
        <View style={s.statusBanner} testID="planos-troca-pendente">
          <Text style={s.statusText}>
            A troca para o plano {billingStatus.pending_change.plan} espera o pagamento. Seu plano atual segue valendo até a confirmação.
          </Text>
        </View>
      )}

      {/* 11/09/2026: desconto de varios meses em andamento — trocar de plano o encerra (o checkout avisa de novo). */}
      {billingStatus?.discount && (
        <View style={s.statusBanner}>
          <Text style={s.statusText}>{discountInEffectText(billingStatus.discount)} Trocar de plano encerra o desconto.</Text>
        </View>
      )}

      <View style={s.toggleWrap}>
        <Pressable onPress={() => setAnnual(false)} style={[s.toggleBtn, !annual && s.toggleActive]}><Text style={[s.toggleText, !annual && s.toggleTextActive]}>Mensal</Text></Pressable>
        <Pressable onPress={() => setAnnual(true)} style={[s.toggleBtn, annual && s.toggleActive]}><Text style={[s.toggleText, annual && s.toggleTextActive]}>Anual</Text><View style={s.discountBadge}><Text style={s.discountText}>2 MESES GRÁTIS!</Text></View></Pressable>
      </View>

      {annual && <Text style={s.savingsHint}>Economize até {fmtR(savings(PRECO_MENSAL.negocio))} por ano no plano Negócio</Text>}

      <View style={s.plansRow} testID="planos-cards">
        {PLANOS_VISIVEIS.map(plan => {
          const isCurrent = plan.key === currentPlan;
          const mo = price(plan.monthly);
          const yr = annualTotal(plan.monthly);
          return (
            <View
              key={plan.key}
              testID={`plano-card-${plan.key}`}
              style={[s.planCard, (plan as any).popular && s.planPopular, isCurrent && s.planCurrent]}
            >
              {plan.key === "negocio" && seloNoNegocio ? (
                <View style={s.popularBadge} testID="plano-selo-volume"><Text style={s.popularText}>{SELO_DO_NEGOCIO}</Text></View>
              ) : (plan as any).popular && <View style={s.popularBadge}><Text style={s.popularText}>Mais popular</Text></View>}
              <Text style={s.planName}>{plan.name}</Text>
              <Text style={s.planSub}>{plan.subtitle}</Text>
              <View style={s.priceRow}>
                {annual && <Text style={s.priceOld}>R$ {plan.monthly.toFixed(2).replace(".", ",")}</Text>}
                <Text style={s.priceValue}>R$ {mo.toFixed(2).replace(".", ",")}</Text>
                <Text style={s.pricePeriod}>/mes</Text>
              </View>
              {annual && <Text style={s.yearlyTotal}>Total anual: {fmtR(yr)}</Text>}
              {annual && <Text style={s.yearlySave}>Economia de {fmtR(savings(plan.monthly))}/ano</Text>}
              <View style={s.featuresList}>
                {featuresDaVitrine(plan.features, waOficial, plan.key, respostasDaAura).map((f, idx) => {
                  // "Tudo do X, e mais:" vira heading destacado.
                  const isHeading = f.startsWith("Tudo do");
                  return (
                    <View key={f + idx} style={s.featureRow}>
                      {isHeading ? (
                        <Text style={s.featureHeading}>{f}</Text>
                      ) : (
                        <>
                          <Icon name="check" size={12} color={Colors.green} />
                          <Text style={s.featureText}>{f}</Text>
                        </>
                      )}
                    </View>
                  );
                })}
              </View>
              <Pressable style={[s.planBtn, isCurrent && s.planBtnCurrent]} onPress={() => handleChoosePlan(plan.key)}>
                <Text style={[s.planBtnText, isCurrent && s.planBtnTextCurrent]}>{isCurrent ? "Plano atual" : "Escolher plano"}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>


      <Text style={s.sectionTitle}>Add-ons</Text>
      <View style={s.addonsRow}>
        {addonsDaVitrine(waOficial).map(a => (
          <View key={a.name} style={s.addonCard}>
            <Text style={s.addonName}>{a.name}</Text>
            <Text style={[s.addonPrice, (a as any).cta && { color: Colors.ink }]}>{a.price}</Text>
            <Text style={s.addonDesc}>{a.desc}</Text>
            {(a as any).cta && (
              <Pressable onPress={() => Linking.openURL(AURA_WHATSAPP)} style={s.addonCta}>
                <Text style={s.addonCtaText}>Falar com a Aura</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>

      {isDemo && <View style={s.demo}><Text style={s.demoText}>Modo demonstrativo</Text></View>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 24, fontWeight: "800", color: Colors.ink, textAlign: "center", marginBottom: 4 },
  subtitle: { fontSize: 14, color: Colors.ink3, textAlign: "center", marginBottom: 24 },
  statusBanner: { backgroundColor: Colors.greenD, borderRadius: 12, padding: 12, marginBottom: 16, alignItems: "center", borderWidth: 1, borderColor: Colors.green + "44" },
  statusText: { fontSize: 13, color: Colors.green, fontWeight: "600" },
  toggleWrap: { flexDirection: "row", justifyContent: "center", gap: 4, backgroundColor: Colors.bg3, borderRadius: 12, padding: 4, alignSelf: "center", marginBottom: 12 },
  toggleBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  toggleActive: { backgroundColor: Colors.violet },
  toggleText: { fontSize: 13, color: Colors.ink3, fontWeight: "600" },
  toggleTextActive: { color: "#fff" },
  discountBadge: { backgroundColor: Colors.green, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  discountText: { fontSize: 9, color: "#fff", fontWeight: "700" },
  notaSaldos: { fontSize: 13, color: Colors.ink3, textAlign: "center", marginBottom: 24 },
  savingsHint: { fontSize: 12, color: Colors.green, textAlign: "center", marginBottom: 20, fontWeight: "500" },
  plansRow: { flexDirection: IS ? "row" : "column", gap: 12, marginBottom: 32, alignItems: "flex-start" },
  planCard: { flex: 1, backgroundColor: Colors.bg3, borderRadius: 20, padding: 24, borderWidth: 1.5, borderColor: Colors.border },
  planPopular: { borderColor: Colors.violet, borderWidth: 2 },
  planCurrent: { borderColor: Colors.green + "66" },
  popularBadge: { backgroundColor: Colors.violet, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start", marginBottom: 8 },
  popularText: { fontSize: 10, color: "#fff", fontWeight: "700" },
  planName: { fontSize: 20, fontWeight: "800", color: Colors.ink, marginBottom: 2 },
  planSub: { fontSize: 12, color: Colors.ink3, marginBottom: 16 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 4, marginBottom: 2 },
  priceOld: { fontSize: 14, color: Colors.ink3, textDecorationLine: "line-through" },
  priceValue: { fontSize: 28, fontWeight: "800", color: Colors.ink },
  pricePeriod: { fontSize: 12, color: Colors.ink3 },
  yearlyTotal: { fontSize: 13, color: Colors.ink, fontWeight: "600", marginBottom: 2 },
  yearlySave: { fontSize: 11, color: Colors.green, fontWeight: "500", marginBottom: 16 },
  featuresList: { gap: 7, marginBottom: 20, marginTop: 8 },
  featureRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  featureText: { fontSize: 12.5, color: Colors.ink, fontWeight: "500", flex: 1, lineHeight: 17 },
  featureHeading: { fontSize: 12, fontWeight: "800", color: Colors.violet3, textTransform: "uppercase", letterSpacing: 0.5, marginTop: 4, marginBottom: 2 },
  planBtn: { backgroundColor: Colors.violet, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  planBtnCurrent: { backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.green + "44" },
  planBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  planBtnTextCurrent: { color: Colors.green },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: Colors.ink, marginBottom: 12 },
  addonsRow: { flexDirection: IS ? "row" : "column", gap: 10, marginBottom: 32 },
  addonCard: { flex: 1, backgroundColor: Colors.bg3, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 4 },
  addonName: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  addonPrice: { fontSize: 18, fontWeight: "800", color: Colors.violet3 },
  addonDesc: { fontSize: 11, color: Colors.ink3, lineHeight: 16 },
  addonCta: { backgroundColor: Colors.violetD, borderRadius: 8, paddingVertical: 8, alignItems: "center", marginTop: 8, borderWidth: 1, borderColor: Colors.border2 },
  addonCtaText: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  demo: { alignSelf: "center", backgroundColor: Colors.violetD, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  demoText: { fontSize: 11, color: Colors.violet3, fontWeight: "500" },
});
