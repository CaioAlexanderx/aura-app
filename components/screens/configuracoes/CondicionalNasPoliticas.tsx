// ============================================================
// AURA. — Políticas do Caixa · "Venda condicional" (29/11/2026)
//
// Canvas "Condicional no Caixa" (Nina, pedido do Caio): o interruptor
// pdv_settings.condicional_enabled, desligado por padrão. Ligado, abre o
// "Texto da loja no comprovante" (condicional_termos, o mesmo que a Nova
// condicional lê e salva no passo 3). Desligar não apaga nada: as condicionais
// em aberto seguem em Vendas › Condicionais.
//
// Só aparece para a loja que PODE usar a condicional (trava liberada + módulo,
// useCondicionalAcesso): o interruptor é a escolha da loja, depois que a Aura
// liberar. Nenhum cadeado nem aviso para quem não pode.
// ============================================================
import { useEffect, useState } from "react";
import { View, Text, Switch, Pressable, TextInput, StyleSheet, ActivityIndicator } from "react-native";
import { Colors, CondicionalCores as CC } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import type { PdvSettings } from "@/services/api";
import { lerCondicionalEnabled } from "@/utils/condicionalDoCaixa";
import { useCondicionalAcesso } from "@/hooks/useAbaCondicionais";

export const TEXTOS_DA_POLITICA_CONDICIONAL = {
  titulo: "Venda condicional",
  novo: "novo",
  descricao: "A cliente leva as peças para experimentar e decide depois. Nada é cobrado agora. No Caixa, fica em Opções › Condicional; a lista fica em Vendas › Condicionais.",
  termosTitulo: "Texto da loja no comprovante",
  termosSem: "Aparece no comprovante que a cliente assina. Ainda não escrito: o comprovante sai só com as peças, o prazo e a assinatura.",
  termosCom: "Aparece no comprovante que a cliente assina.",
  escrever: "Escrever o texto",
  editar: "Editar",
  salvar: "Salvar texto",
  cancelar: "Cancelar",
  desligarNaoApaga: "Desligar não apaga nada: as condicionais em aberto continuam em Vendas › Condicionais até serem resolvidas.",
  erroAoSalvar: "Não deu para salvar o texto. Tente de novo.",
} as const;
const T = TEXTOS_DA_POLITICA_CONDICIONAL;

type Props = {
  display: PdvSettings;
  saving: boolean;
  /** Grava uma chave (a fila do useSalvarPdvSettings: nada é descartado). */
  salvar: (key: keyof PdvSettings, value: boolean | string | null) => Promise<boolean>;
};

export function CondicionalNasPoliticas({ display, saving, salvar }: Props) {
  const { visivel } = useCondicionalAcesso();
  const ligado = lerCondicionalEnabled(display);
  const termos = typeof display.condicional_termos === "string" ? display.condicional_termos : "";
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(termos);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);

  useEffect(() => { if (!editando) setRascunho(termos); }, [termos, editando]);
  useEffect(() => { if (!ligado) setEditando(false); }, [ligado]);

  if (!visivel) return null;

  async function salvarTexto() {
    if (salvando) return;
    setSalvando(true);
    setErro(false);
    const limpo = rascunho.trim();
    const ok = await salvar("condicional_termos", limpo ? limpo : null);
    setSalvando(false);
    if (!ok) { setErro(true); toast.error(T.erroAoSalvar); return; }
    setEditando(false);
  }

  return (
    <View testID="politica-condicional">
      <View style={s.divider} />
      <View style={s.row}>
        <Icon name="hanger" size={20} color={CC.cdInk} />
        <View style={{ flex: 1 }}>
          <View style={s.tituloLinha}>
            <Text style={s.rowLabel}>{T.titulo}</Text>
            <View style={s.novo}><Text style={s.novoTxt}>{T.novo}</Text></View>
          </View>
          <Text style={s.rowDesc}>{T.descricao}</Text>
        </View>
        <Switch
          testID="toggle-condicional"
          value={ligado}
          onValueChange={(v) => { salvar("condicional_enabled", v); }}
          trackColor={{ false: Colors.bg4, true: Colors.violet + "66" }}
          thumbColor={ligado ? Colors.violet : Colors.ink3}
          disabled={saving}
          accessibilityLabel={T.titulo}
        />
      </View>

      {ligado && (
        <View style={s.sub} testID="politica-condicional-texto">
          <View style={s.subTopo}>
            <View style={{ flex: 1 }}>
              <Text style={s.subTitulo}>{T.termosTitulo}</Text>
              {!editando && <Text style={s.rowDesc} testID="politica-condicional-texto-atual">{termos ? termos : T.termosSem}</Text>}
              {editando && <Text style={s.rowDesc}>{T.termosCom}</Text>}
            </View>
            {!editando && (
              <Pressable onPress={() => setEditando(true)} accessibilityRole="button" style={s.link} testID="politica-condicional-editar">
                <Text style={s.linkTxt}>{termos ? T.editar : T.escrever}</Text>
              </Pressable>
            )}
          </View>
          {editando && (
            <>
              <TextInput
                testID="politica-condicional-campo"
                value={rascunho}
                onChangeText={(v) => setRascunho(v.slice(0, 3000))}
                multiline
                maxLength={3000}
                accessibilityLabel={T.termosTitulo}
                style={s.campo}
                placeholderTextColor={Colors.ink3}
              />
              {erro && <Text style={s.erro}>{T.erroAoSalvar}</Text>}
              <View style={s.acoes}>
                <Pressable onPress={salvarTexto} disabled={salvando} accessibilityRole="button" style={[s.btnPri, salvando && { opacity: 0.6 }]} testID="politica-condicional-salvar">
                  {salvando ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPriTxt}>{T.salvar}</Text>}
                </Pressable>
                <Pressable onPress={() => { setEditando(false); setRascunho(termos); setErro(false); }} accessibilityRole="button" style={s.btnSec} testID="politica-condicional-cancelar">
                  <Text style={s.btnSecTxt}>{T.cancelar}</Text>
                </Pressable>
              </View>
            </>
          )}
          <Text style={s.rowDesc}>{T.desligarNaoApaga}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  tituloLinha: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowLabel: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  rowDesc: { fontSize: 12, color: Colors.ink3, marginTop: 2, lineHeight: 17 },
  novo: { height: 20, paddingHorizontal: 8, borderRadius: 99, backgroundColor: "rgba(124,58,237,0.22)", justifyContent: "center" },
  novoTxt: { fontSize: 11, fontWeight: "700", color: Colors.violet3 },
  sub: { marginBottom: 12, padding: 14, borderRadius: 14, gap: 10, borderWidth: 1, borderStyle: "dashed", borderColor: CC.cdLine, backgroundColor: CC.cdBg },
  subTopo: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  subTitulo: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  linkTxt: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
  campo: {
    minHeight: 110, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg3, color: Colors.ink, fontSize: 14, textAlignVertical: "top",
  },
  erro: { color: Colors.red, fontSize: 12, fontWeight: "600" },
  acoes: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  btnPri: { minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  btnPriTxt: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  btnSec: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  btnSecTxt: { color: Colors.ink, fontSize: 13, fontWeight: "500" },
});
