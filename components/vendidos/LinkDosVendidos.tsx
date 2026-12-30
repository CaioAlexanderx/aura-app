// "6 vendas sem cadastro · Guardar" no Estoque (30/12/2026). Só pergunta ao
// servidor com a venda sem cadastro ligada, e só aparece quando há alguma.
import { Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { C, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SETA, Traco } from "@/components/painel-vidro/pecas";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { semCadastroApi } from "@/services/semCadastroApi";
import { useAuthStore } from "@/stores/auth";
import { vendaSemCadastroLigada } from "@/utils/vendaSemCadastro";
import { ROTA_VENDIDOS, TEXTOS_VENDIDOS as T } from "@/utils/vendidosSemCadastro";
import { chaveDosVendidos, usePodeGuardar } from "./useGuardarVendido";

/** `solto`: quem espaça é a tela (o Estoque vazio). */
export function LinkDosVendidos({ solto }: { solto?: boolean }) {
  const { consolidatedView } = useAuthStore();
  const { settings } = usePdvSettings();
  return !consolidatedView && vendaSemCadastroLigada(settings) ? <Link solto={solto} /> : null;
}

function Link({ solto }: { solto?: boolean }) {
  const router = useRouter();
  const { company } = useAuthStore();
  const pode = usePodeGuardar();
  const { data } = useQuery({
    queryKey: chaveDosVendidos(company?.id), queryFn: () => semCadastroApi.listar(company!.id), enabled: pode && !!company?.id, staleTime: 60_000, retry: false,
  });
  const n = data?.total_vendas || 0;
  if (!pode || !n) return null;
  return (
    <Pressable onPress={() => router.push(ROTA_VENDIDOS as any)} accessibilityRole="link" testID="estoque-vendidos"
      style={[superficie("dry", 16), { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, marginBottom: solto ? 0 : 12 }]}>
      <Text style={tx(14, C.ink, "700", { flex: 1, minWidth: 0 })}>{T.titulo(n)}</Text>
      <Text style={tx(13.5, C.acc, "600")}>{T.guardarNoEstoque}</Text>
      <Traco d={SETA} tam={15} cor={C.ink3} />
    </Pressable>
  );
}
