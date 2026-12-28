// ============================================================
// AURA. — "Quer saber na hora em que faltar?" (28/12/2026)
//
// O convite do mockup para quem define um mínimo (importação, cadastro e
// aba Zerado). Só aparece quando este aparelho ainda pode ligar os avisos;
// "Agora não" e "Ligar avisos" escondem de vez neste aparelho.
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { toast } from "@/components/Toast";
import { useAvisosNoAparelho } from "@/hooks/useAvisosNoAparelho";
import { C, t } from "../chegou/modelos/visualModelos";
import { TR } from "./textosRepor";
import { BotaoLinha } from "./pecasRepor";

export const CHAVE_DO_CONVITE_DO_MINIMO = "aura.avisos.convite-minimo.dispensado";
function lerDispensado(): boolean {
  try { return typeof window !== "undefined" && window.localStorage.getItem(CHAVE_DO_CONVITE_DO_MINIMO) === "1"; } catch { return false; }
}
function guardarDispensado() {
  try { window.localStorage.setItem(CHAVE_DO_CONVITE_DO_MINIMO, "1"); } catch { /* sem armazenamento: volta na próxima */ }
}

export function ConviteDoMinimo({ companyId, visivel, texto = TR.primeiroTexto, estilo }: {
  companyId: string | null | undefined; visivel: boolean; texto?: string; estilo?: any;
}) {
  const [dispensado, setDispensado] = useState(lerDispensado);
  const { estado, ligando, ligar } = useAvisosNoAparelho(companyId, visivel && !dispensado);
  if (!visivel || dispensado || !companyId || estado !== "inativo") return null;

  function esconder() { guardarDispensado(); setDispensado(true); }
  async function aoLigar() {
    const novo = await ligar();
    if (novo === "ativo") { toast.success(TR.avisosLigados); esconder(); }
    else if (novo === "bloqueado") { toast.error(TR.avisosBloqueados); esconder(); }
    else if (novo === null) toast.error(TR.avisosNaoLigou);
  }
  return (
    <View
      testID="convite-do-minimo"
      style={[{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }, estilo] as any}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: 2 } as any}>
        <Text style={t(13.5, C.ink, "700")}>{TR.primeiroTitulo}</Text>
        <Text style={t(12.5, C.ink2, "400", { lineHeight: 17 })}>{texto}</Text>
      </View>
      <BotaoLinha texto={TR.agoraNao} ao={esconder} tam={13} testID="convite-do-minimo-nao" />
      <BotaoLinha texto={ligando ? TR.ligando : TR.ligarAvisos} ao={aoLigar} ocupado={ligando} tam={13} peso="700" fundo={C.bg3} borda={C.violet3} grossa testID="convite-do-minimo-ligar" />
    </View>
  );
}
