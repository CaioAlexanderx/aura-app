// ============================================================
// Decants: o aceite (Perfumaria, fase 3, 18/12/2026)
//
// O texto vem do servidor (GET /decants → texto_aceite, versão "2026-12"):
// o app não guarda cópia, para a versão aceita ser sempre a que foi lida.
// A caixa "Entendi..." precisa estar marcada para o botão gravar. Só a dona
// aceita; para as outras pessoas o texto aparece sem a caixa.
// ============================================================
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { EstadoDecants } from "@/utils/decants";
import { C, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Botao } from "@/components/screens/kits/pecas";

export function TextoDaRegra({ estado }: { estado: EstadoDecants }) {
  const t = estado.texto_aceite;
  if (!t) return null;
  return (
    <View style={{ gap: 10 }} testID="decants-texto-da-regra">
      <Text accessibilityRole="header" style={tx(18, C.ink, "700")}>{t.titulo}</Text>
      {t.blocos.map((b, i) => <Text key={i} style={tx(14, C.ink2, "400", { lineHeight: 21 })}>{b}</Text>)}
    </View>
  );
}

export function AceiteDosDecants({ estado, gravando, erro, aoAceitar }: {
  estado: EstadoDecants; gravando: boolean; erro: string | null; aoAceitar: (versao: string) => void;
}) {
  const [marcado, setMarcado] = useState(false);
  const t = estado.texto_aceite;
  if (!t) return null;
  return (
    <View testID="decants-aceite" style={[superficie("solid", 20), { padding: 18, gap: 14 }]}>
      <TextoDaRegra estado={estado} />
      {estado.sou_dono ? (
        <>
          <Pressable
            testID="decants-aceite-caixa"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: marcado }}
            onPress={() => setMarcado(!marcado)}
            style={{ minHeight: alvo(44), flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: marcado ? C.acc : C.line2, backgroundColor: marcado ? C.acc : "transparent", alignItems: "center", justifyContent: "center" }}>
              {marcado ? <Text style={tx(14, "#fff", "800")}>✓</Text> : null}
            </View>
            <Text style={tx(14, C.ink, "600", { flex: 1 })}>{t.caixa}</Text>
          </Pressable>
          {erro ? <Text testID="decants-aceite-erro" style={tx(13, C.erro, "600")}>{erro}</Text> : null}
          <View style={{ flexDirection: "row" }}>
            <Botao primario desligado={!marcado || gravando} onPress={() => aoAceitar(t.versao)} testID="decants-aceite-comecar">{t.botao}</Botao>
          </View>
        </>
      ) : (
        <Text testID="decants-aceite-so-dona" style={tx(13, C.ink3, "400")}>Só a dona da loja pode aceitar.</Text>
      )}
    </View>
  );
}
