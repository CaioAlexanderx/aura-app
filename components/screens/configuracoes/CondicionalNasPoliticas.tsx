// ============================================================
// AURA. — Funções da loja · "Venda condicional" (29/11/2026)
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
//
// PR B (Configurações em grupos): vira um cartão da grade de Funções da loja,
// no desenho novo. A edição do texto é a de hoje (mesmos testIDs, mesmo save
// pela fila, mesmo aviso de erro); só o desenho mudou.
// ============================================================
import { useEffect, useState } from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator } from "react-native";
import { toast } from "@/components/Toast";
import type { PdvSettings } from "@/services/api";
import { lerCondicionalEnabled } from "@/utils/condicionalDoCaixa";
import { useCondicionalAcesso } from "@/hooks/useAbaCondicionais";
import { C, WEB, tx } from "./casca/cfgVisual";
import { CartaoDaFuncao, LinkSeta, Salvo, TextoMiudo, useSalvos } from "./casca/pecas";
import { ICONES_DAS_FUNCOES } from "./casca/iconesDasFuncoes";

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
  /** Sem uso desde que o interruptor não trava durante o save (a fila garante a ordem). Fica por compatibilidade. */
  saving?: boolean;
  /** Grava uma chave (a fila do useSalvarPdvSettings: nada é descartado). */
  salvar: (key: keyof PdvSettings, value: boolean | string | null) => Promise<boolean>;
};

export function CondicionalNasPoliticas({ display, salvar }: Props) {
  const { visivel } = useCondicionalAcesso();
  const ligado = lerCondicionalEnabled(display);
  const termos = typeof display.condicional_termos === "string" ? display.condicional_termos : "";
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(termos);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);
  const { marcar, salvo } = useSalvos();

  useEffect(() => { if (!editando) setRascunho(termos); }, [termos, editando]);
  useEffect(() => { if (!ligado) setEditando(false); }, [ligado]);

  if (!visivel) return null;

  async function salvarTexto() {
    if (salvando) return;
    setSalvando(true);
    setErro(false);
    const limpo = rascunho.trim();
    const ok = await marcar("condicional_termos", salvar("condicional_termos", limpo ? limpo : null));
    setSalvando(false);
    if (!ok) { setErro(true); toast.error(T.erroAoSalvar); return; }
    setEditando(false);
  }

  return (
    <View testID="politica-condicional" style={{ flexDirection: "column", minWidth: 0 }}>
      <CartaoDaFuncao
        ajuste="venda-condicional"
        idDoInterruptor="toggle-condicional"
        icone={ICONES_DAS_FUNCOES.condicional}
        titulo={T.titulo}
        texto={T.descricao}
        ligado={ligado}
        onValueChange={(v) => { marcar("condicional_enabled", salvar("condicional_enabled", v)); }}
        salvo={<Salvo visivel={salvo("condicional_enabled")} />}
        rodape={ligado ? undefined : <TextoMiudo>{T.desligarNaoApaga}</TextoMiudo>}
      >
        {ligado && (
          <View
            testID="politica-condicional-texto"
            style={{ marginTop: "auto", padding: 14, borderRadius: 16, gap: 10, borderWidth: 1, borderStyle: "dashed", borderColor: C.line2, backgroundColor: C.d2 }}
          >
            <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={tx(14, C.ink, "700")}>{T.termosTitulo}</Text>
                {!editando && <Text testID="politica-condicional-texto-atual" style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{termos ? termos : T.termosSem}</Text>}
                {editando && <Text style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{T.termosCom}</Text>}
              </View>
              {!editando && (
                <LinkSeta onPress={() => setEditando(true)} testID="politica-condicional-editar">{termos ? T.editar : T.escrever}</LinkSeta>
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
                  placeholderTextColor={C.ink3}
                  style={[{
                    minHeight: 110, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: C.fldb,
                    backgroundColor: C.fld, color: C.ink, fontSize: 15, textAlignVertical: "top",
                  } as any, WEB ? ({ fontFamily: tx(15).fontFamily, boxSizing: "border-box" } as any) : null]}
                />
                {erro && <Text style={tx(12.5, C.warn, "600")}>{T.erroAoSalvar}</Text>}
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Pressable
                    onPress={salvarTexto}
                    disabled={salvando}
                    accessibilityRole="button"
                    testID="politica-condicional-salvar"
                    style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: C.acc2, alignItems: "center", justifyContent: "center", opacity: salvando ? 0.6 : 1 }}
                  >
                    {salvando ? <ActivityIndicator size="small" color="#fff" /> : <Text style={tx(14, "#ffffff", "700")}>{T.salvar}</Text>}
                  </Pressable>
                  <Pressable
                    onPress={() => { setEditando(false); setRascunho(termos); setErro(false); }}
                    accessibilityRole="button"
                    testID="politica-condicional-cancelar"
                    style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: C.line2, alignItems: "center", justifyContent: "center" }}
                  >
                    <Text style={tx(14, C.ink, "600")}>{T.cancelar}</Text>
                  </Pressable>
                </View>
              </>
            )}
            <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{T.desligarNaoApaga}</Text>
          </View>
        )}
      </CartaoDaFuncao>
    </View>
  );
}
