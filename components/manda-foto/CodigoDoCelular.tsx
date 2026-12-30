// O código que abre, no celular, a página que manda foto para este mesmo
// lote (30/12/2026). Mostra só no computador.
import { Text, View } from "react-native";
import { QrCode } from "@/components/QrCode";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useLinkDoCelular } from "./useMandaFoto";

const Canto = ({ em }: { em: "a" | "b" }) => (
  <View style={[{ position: "absolute", width: 22, height: 12, borderColor: C.acc }, em === "a"
    ? { left: -7, top: -7, borderTopWidth: 1.5, borderLeftWidth: 1.5 }
    : { right: -7, bottom: -7, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />
);

/** Sem resposta do servidor, não aparece: o botão da tela continua servindo. */
export function CodigoDoCelular({ companyId }: { companyId: string | null | undefined }) {
  const { data } = useLinkDoCelular(companyId, true);
  if (!data?.url) return null;
  return (
    <View testID="manda-foto-codigo" style={{ alignItems: "center", gap: 14, flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 }}>
      <View accessibilityLabel="Código para abrir no celular" style={{ position: "relative", padding: 14, borderRadius: 4, backgroundColor: "#fff" }}>
        <Canto em="a" />
        <Canto em="b" />
        <QrCode value={data.url} size={148} color="#17132b" />
      </View>
      <Text style={tx(14, C.ink2, "400", { lineHeight: 20, maxWidth: 230, textAlign: "center" })}>Se as fotos estão no celular, aponte a câmera e mande por lá.</Text>
    </View>
  );
}
