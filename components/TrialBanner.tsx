import { View, Text, Pressable, StyleSheet, Linking } from "react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { avisoDoTrial, diasLegado, lerTrial, rotuloDoPlano } from "@/utils/trialAviso";
import { temCaixaVivo } from "@/utils/muroDeAssinatura";
import { linkPedidoDeAjuda } from "@/utils/mensagensDoApp";
import { C } from "@/components/screens/configuracoes/casca/cfgVisual";
import { estiloDaLuz, marca } from "@/components/painel-vidro/movimento";

// 29/12/2026: a faixa chama pela luz (vidro neutro, contorno violeta que respira),
// sem âmbar nem vermelho. No fim do teste a luz é a mais forte. Só o Painel a usa,
// e é ele que traz o CSS do movimento.
export function TrialBanner({ celular = false }: { celular?: boolean } = {}) {
  const { trialActive, trialEndsAt, isDemo, isStaff, company } = useAuthStore();
  const router = useRouter();

  // Staff da Aura nao ve avisos de cobranca/trial — conta interna
  // nao precisa de assinatura e os banners poluem o painel.
  if (isStaff) return null;

  if (isDemo || !trialActive || !trialEndsAt) return null;

  const planLabel = rotuloDoPlano(company?.plan);

  // 14/10/2026 (card t2-05): o texto vem do bloco company.trial do backend
  // (modo, primeira venda, dias restantes). Sem o bloco, conta a partir de
  // trial_ends_at como sempre. Ver utils/trialAviso.ts.
  // 25/10/2026 (itens 8 e 9): "o Caixa continua com você" só no shell
  // Negócio/varejo; no fim do teto sem venda, o aviso oferece ajuda.
  const aviso = avisoDoTrial(lerTrial((company as any)?.trial), {
    plano: planLabel,
    legadoDias: diasLegado(trialEndsAt),
    caixaVivo: temCaixaVivo(company),
  });
  const urgent = aviso.urgente;

  return (
    <View style={[s.lugar, celular ? s.lugarCelular : null]}>
    <View {...marca(urgent ? "luz-forte" : "luz")} style={[estiloDaLuz, s.banner]}>
      <View style={s.left}>
        <Icon name="star" size={16} color={C.acc} />
        <View style={s.textWrap}>
          <Text testID="trial-banner-titulo" style={s.title}>
            {aviso.titulo}
          </Text>
          <Text testID="trial-banner-corpo" style={s.sub}>{aviso.corpo}</Text>
        </View>
      </View>
      <View style={s.btns}>
        {aviso.ajuda && (
          <Pressable
            testID="trial-banner-ajuda"
            onPress={() => { Linking.openURL(linkPedidoDeAjuda()).catch(() => {}); }}
            style={s.btnAjuda}
            accessibilityRole="link"
            accessibilityLabel="Falar com a gente: abre uma conversa com a Aura no WhatsApp"
          >
            <Text style={s.btnAjudaText}>Falar com a gente</Text>
          </Pressable>
        )}
        <Pressable onPress={() => router.push("/planos" as any)} style={s.btn}>
          <Text style={s.btnText}>Assinar agora</Text>
        </Pressable>
      </View>
    </View>
    </View>
  );
}

const s = StyleSheet.create({
  lugar: { width: "100%", maxWidth: 1160, alignSelf: "center", paddingHorizontal: 32, paddingTop: 12, zIndex: 1 },
  lugarCelular: { paddingHorizontal: 16 },
  banner: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingVertical: 12, paddingHorizontal: 16, flexWrap: "wrap", gap: 10,
  },
  left: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 200 },
  textWrap: { flex: 1 },
  title: { fontSize: 13, fontWeight: "700", color: C.ink },
  sub: { fontSize: 11, color: C.ink2, marginTop: 2 },
  btns: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  btnAjuda: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: C.db },
  btnAjudaText: { color: C.ink, fontSize: 12, fontWeight: "700" },
  btn: { backgroundColor: "#7c3aed", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
  btnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
});
