// ============================================================
// AvisoDeAtualizacaoDesktop — "Nova versão pronta" do app para PC (ap-26).
//
// Criado: 12/12/2026 (ap-26)
//
// Só aparece dentro do app para PC, quando a casca já baixou a versão nova
// e não há venda em andamento (lib/atualizacaoDesktop.ts). Não bloqueia
// nada: um cartão pequeno de vidro no canto de baixo. A versão entra
// sozinha quando o app fecha; "Reiniciar agora" instala na hora. Com
// venda aberta a casca recusa e o cartão diz para terminar a venda.
//
// Também avisa a casca que o painel subiu (avisarSaudavel): é o sinal de
// saúde que impede a volta automática para a versão anterior.
//
// Linguagem de vidro: tokens de configuracoes/casca/cfgVisual.
// ============================================================
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, alvo, animaRise, estiloMeta, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { avisarSaudavel, reiniciarAgora, useAtualizacaoDesktop } from "@/lib/atualizacaoDesktop";

export function AvisoDeAtualizacaoDesktop() {
  const vista = useAtualizacaoDesktop();
  const [depois, setDepois] = useState<string | null>(null);
  const [recusa, setRecusa] = useState(false);
  const [reiniciando, setReiniciando] = useState(false);

  useEffect(() => { avisarSaudavel(); }, []);
  useEffect(() => { setRecusa(false); }, [vista.fase]);

  const voltando = vista.fase === "voltando";
  if (vista.fase !== "pronta" && !voltando) return null;
  if (!voltando && depois === vista.versao) return null;

  async function reiniciar() {
    setReiniciando(true);
    const r = await reiniciarAgora();
    if (r !== "instalar") { setReiniciando(false); setRecusa(r === "ocupado"); }
  }

  const fixo: any = WEB ? { position: "fixed", left: 20, bottom: 20, zIndex: 9000 } : { position: "absolute", left: 16, bottom: 16 };
  return (
    <View
      accessibilityRole={"alert" as any}
      testID="aviso-atualizacao-desktop"
      style={[fixo, superficie("glass", 20), { width: 340, maxWidth: "92%", padding: 16, gap: 6 }, animaRise()]}
    >
      <Text style={estiloMeta(11)}>App para PC</Text>
      {voltando ? (
        <Text style={tx(14, C.ink2)}>A versão nova não abriu direito. Voltando para a anterior; o app reinicia sozinho.</Text>
      ) : (
        <>
          <Text style={tx(15, C.ink, "700")}>Nova versão pronta{vista.versao ? ` (${vista.versao})` : ""}.</Text>
          <Text style={tx(13.5, C.ink2)}>Entra quando você fechar o app. Se preferir, reinicie agora.</Text>
          {recusa && <Text style={tx(13, C.warn, "600")} testID="aviso-atualizacao-ocupado">Termine a venda aberta no Caixa antes.</Text>}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <Pressable
              onPress={reiniciar} disabled={reiniciando} accessibilityRole="button" testID="aviso-atualizacao-reiniciar"
              style={[{ minHeight: alvo(36), paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: C.acc2, opacity: reiniciando ? 0.6 : 1 } as any,
                WEB ? { backgroundImage: GRAD_BTN, boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 8px 20px rgba(76,29,149,.35)" } as any : null]}
            >
              <Text style={tx(14, "#fff", "700")}>{reiniciando ? "Reiniciando…" : "Reiniciar agora"}</Text>
            </Pressable>
            <Pressable
              onPress={() => setDepois(vista.versao)} accessibilityRole="button" testID="aviso-atualizacao-depois"
              style={[{ minHeight: alvo(36), paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line2 }]}
            >
              <Text style={tx(14, C.ink2, "600")}>Depois</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
