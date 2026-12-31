// Peças do caderno de fiado: a folha pautada e a foto da página (30/12/2026).
// Medidas do mockup F5-Conferir-caderno. A folha é papel nos dois temas.
import { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

const PAPEL: any = {
  borderTopLeftRadius: 6, borderTopRightRadius: 14, borderBottomRightRadius: 14, borderBottomLeftRadius: 6, overflow: "hidden", backgroundColor: "#fbf6ea",
  ...(WEB ? { backgroundImage: "linear-gradient(90deg,#efe6d2 0,#fbf6ea 18px)", boxShadow: "0 16px 36px -14px rgba(0,0,0,.45)" } : {}),
};

/** O exemplo escrito à mão. */
export function FolhaDoCaderno({ linhas }: { linhas: string[] }) {
  return (
    <View accessible accessibilityLabel={"Exemplo de caderno: " + linhas.join("; ")} style={[PAPEL, { paddingTop: 12, paddingRight: 16, paddingBottom: 16, paddingLeft: 30 }]}>
      {linhas.map((l) => (
        <View key={l} style={{ borderBottomWidth: 1, borderBottomColor: "rgba(70,110,170,.28)", minHeight: 34, justifyContent: "flex-end" }}>
          <Text style={{ fontFamily: WEB ? "Georgia, 'Times New Roman', serif" : "serif", fontStyle: "italic", fontSize: 19, lineHeight: 28, color: "#2b2a4a", transform: [{ rotate: "-1.2deg" }] }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

export const RiscoLeve = () => <View style={{ height: 1, backgroundColor: C.line }} />;

/**
 * A foto que ela mandou. Tocar abre do tamanho da coluna, com a página inteira.
 * O endereço vence em 15 minutos: quando não abre, pede outro uma vez.
 */
export function PaginasDoCaderno({ paginas, altura, onVenceu }: { paginas: string[]; altura: number; onVenceu: () => void }) {
  const [atual, setAtual] = useState(0);
  const [inteira, setInteira] = useState(false);
  const [proporcao, setProporcao] = useState(1.3);
  const [largura, setLargura] = useState(0);
  const [quebrou, setQuebrou] = useState<string | null>(null);
  const i = Math.min(atual, Math.max(0, paginas.length - 1));
  const url = paginas[i];
  useEffect(() => { setInteira(false); }, [i]);
  if (!paginas.length) return <Text testID="caderno-sem-foto" style={tx(13.5, C.ink3, "400", { lineHeight: 19 })}>A foto deste caderno já foi apagada.</Text>;
  const tudo = largura ? Math.round(largura * proporcao) : altura;
  const mostra = inteira ? tudo : Math.min(altura, tudo);
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={() => setInteira((v) => !v)} accessibilityRole="button" accessibilityLabel={(inteira ? "Diminuir" : "Ver inteira") + " a página " + (i + 1)} testID="caderno-pagina"
        onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[PAPEL, { height: mostra }]}>
        {quebrou === url ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}><Text style={tx(14, "#2b2a4a", "600", { textAlign: "center" })}>A foto não abriu. Toque em Ver a foto de novo.</Text></View>
        ) : (
          <Image source={{ uri: url }} accessibilityLabel={"Página " + (i + 1) + " do seu caderno"} resizeMode="cover" style={{ width: "100%", height: tudo }}
            onLoad={(e: any) => { const s = e?.nativeEvent?.source || e?.nativeEvent?.target; const l = s?.width || s?.naturalWidth; const a = s?.height || s?.naturalHeight; if (l && a) setProporcao(a / l); }}
            onError={() => setQuebrou(url)} />
        )}
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16 }}>
        {quebrou === url
          ? <LinkDaPagina onPress={onVenceu} testID="caderno-foto-de-novo">Ver a foto de novo</LinkDaPagina>
          : tudo > altura ? <LinkDaPagina onPress={() => setInteira((v) => !v)} testID="caderno-inteira">{inteira ? "Ver menor" : "Ver a página inteira"}</LinkDaPagina> : null}
        {paginas.length > 1 ? (
          <>
            <View style={{ flex: 1 }} />
            {i > 0 ? <LinkDaPagina onPress={() => setAtual(i - 1)} testID="caderno-pagina-antes">Anterior</LinkDaPagina> : null}
            <Text style={tx(13, C.ink3, "600")}>{(i + 1) + " de " + paginas.length}</Text>
            {i < paginas.length - 1 ? <LinkDaPagina onPress={() => setAtual(i + 1)} testID="caderno-pagina-depois">Próxima</LinkDaPagina> : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

function LinkDaPagina({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}
