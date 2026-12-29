// "Buscar outro": acha qualquer produto da loja sem sair do lugar.
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { AlvoDoHistorico } from "@/services/historicoProdutoApi";
import { mini, sub } from "../pecas";
import type { ProdutoCurto } from "./tipos";
import { detalheDoAchado } from "./regrasDoPar";
import { useBuscaDeProduto } from "./useComparar";
import { apagado, web } from "./pecasDoComparar";

export function BuscarOutro({ alvo, onEscolher, onCancelar }: { alvo: AlvoDoHistorico; onEscolher: (p: ProdutoCurto) => void; onCancelar: () => void }) {
  const [texto, setTexto] = useState("");
  const busca = useBuscaDeProduto(alvo, texto);
  const achados = busca.data;
  return (
    <View testID="comparar-busca" accessibilityLabel="Buscar outro produto" style={[superficie("dry", 20), { padding: 14, gap: 8, maxWidth: 520 }, animaRise(0)]}
      {...web({ role: "group", onKeyDown: (e: any) => { if (e.key === "Escape") { e.stopPropagation?.(); onCancelar(); } } })}>
      <TextInput value={texto} onChangeText={setTexto} autoFocus inputMode="search" autoCorrect={false} testID="comparar-busca-campo"
        accessibilityLabel="Nome do produto" placeholder="Nome do produto" placeholderTextColor={C.ink3}
        style={[tx(14, C.ink), { minHeight: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 }]} />
      {busca.isLoading ? <ActivityIndicator color={C.acc} style={{ alignSelf: "flex-start" }} /> : null}
      {busca.isError ? <Text accessibilityRole="alert" style={sub()}>A busca não respondeu agora. Tente de novo daqui a pouco.</Text> : null}
      <View style={[{ gap: 8 }, apagado(busca.isPlaceholderData)]}>
        {(achados || []).map((a) => (
          <Pressable key={a.id} onPress={() => onEscolher({ id: a.id, nome: a.nome })} accessibilityRole="button" testID={"comparar-achado-" + a.id}
            style={{ minHeight: 52, justifyContent: "center", gap: 1, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: C.line }}>
            <Text style={tx(14, C.ink, "700", { lineHeight: 18 })}>{a.nome}</Text>
            <Text style={mini()}>{detalheDoAchado(a)}</Text>
          </Pressable>
        ))}
        {achados && !achados.length ? <Text accessibilityLiveRegion="polite" style={sub()}>Nenhum produto com esse nome.</Text> : null}
      </View>
      <Pressable onPress={onCancelar} accessibilityRole="button" testID="comparar-busca-cancelar" style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
        <Text style={tx(13.5, Colors.violet3, "600")}>Cancelar</Text>
      </Pressable>
    </View>
  );
}
