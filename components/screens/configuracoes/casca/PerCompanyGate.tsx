// ============================================================
// MULTICNPJ Onda 2.6: gate explicativo das secoes per-company quando a pessoa
// esta em modo consolidado. Algumas configs sao especificas de uma empresa
// (identidade, dados registrais, vendas, equipe) e nao fazem sentido agregadas.
// Outras (perfil do dono, plano, empresas, aparencia, suporte) seguem visiveis.
//
// Movido sem mudança de texto de app/(tabs)/configuracoes.tsx (29/11/2026,
// Configurações em grupos, PR A). O "Escolha a loja" do desenho novo chega no PR C.
// ============================================================
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export function PerCompanyGate({ availableCompanies, switchToCompany, titulo, descricao }: {
  availableCompanies: any[];
  switchToCompany: (id: string) => void;
  // 24/10/2026 (tq-89): a seção E-mails reaproveita o aviso com o próprio texto.
  titulo?: string;
  descricao?: string;
}) {
  return (
    <View style={pcg.wrap}>
      <View style={pcg.row}>
        <Icon name="bag" size={16} color="#a78bfa" />
        <View style={{ flex: 1 }}>
          <Text style={pcg.title}>{titulo || "Configurações por empresa"}</Text>
          <Text style={pcg.desc}>
            {descricao || "Identidade, dados registrais, equipe e políticas de venda são específicas de cada CNPJ. Selecione uma empresa para configura-la."}
          </Text>
        </View>
      </View>
      <View style={pcg.list}>
        {availableCompanies.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => switchToCompany(c.id)}
            style={pcg.item}
          >
            <View style={pcg.itemIcon}>
              <Text style={pcg.itemIconText}>{(nomeDaLojaDe(c) || "E").charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={pcg.itemTitle} numberOfLines={1}>
                {nomeDaLojaDe(c) || "Empresa"}
              </Text>
              <Text style={pcg.itemDesc} numberOfLines={1}>
                {c.is_primary ? "Empresa principal" : "Empresa secundária"}
              </Text>
            </View>
            <Icon name="chevron_right" size={16} color={Colors.ink3} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const pcg = StyleSheet.create({
  wrap: {
    backgroundColor: "rgba(124,58,237,0.08)",
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.28)",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    gap: 14,
  },
  row: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  title: { fontSize: 13, fontWeight: "700", color: "#c4b5fd", letterSpacing: 0.2, marginBottom: 4 },
  desc: { fontSize: 11.5, color: Colors.ink3, lineHeight: 16 },
  list: { gap: 6 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.bg3,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  itemIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: Colors.violetD,
    borderWidth: 1, borderColor: Colors.border2,
    alignItems: "center", justifyContent: "center",
  },
  itemIconText: { fontSize: 14, fontWeight: "700", color: Colors.violet3 },
  itemTitle: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  itemDesc: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
});
