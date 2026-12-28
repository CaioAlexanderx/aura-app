// ============================================================
// AURA. — Nota com cores e tamanhos: "Qual cor e tamanho chegou?" (28/12/2026)
//
// O produto já tem cores e tamanhos e a nota não diz qual chegou. As opções
// são pílulas que quebram de linha (nunca uma fila que rola para o lado). Com
// mais de 8, as primeiras 8 e "Ver todas", que abre a grade para escolher lá.
// ============================================================
import { Text, View } from "react-native";
import { TM } from "./textosModelos";
import { C, t } from "./visualModelos";
import { Botao, Elo } from "./pecas";
import { pecasDe } from "./vistaModelos";
import type { AcaoDoModelo, Modelo, Pergunta } from "./tipos";

/** Por que a grade abriu: escolher uma, acrescentar outra ou dividir as peças. */
export type ModoDeEscolha = "todas" | "outra" | "varias";
export const PILULAS_A_VISTA = 8;

export function PerguntaQual({ m, q, estreito, aoMudar, aoEscolher }: {
  m: Modelo; q: Pergunta; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void; aoEscolher: (modeloId: string, modo: ModoDeEscolha) => void;
}) {
  const h = estreito ? 44 : 40;
  const aVista = q.opcoes.length > PILULAS_A_VISTA ? q.opcoes.slice(0, PILULAS_A_VISTA) : q.opcoes;
  const elo = (texto: string, modo: ModoDeEscolha) => (
    <Elo texto={texto} ao={() => aoEscolher(m.id, modo)} altura={h} tam={13} estilo={{ paddingHorizontal: 4 }} testID={"modelo-" + m.id + "-qual-" + modo} />
  );
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={t(14, C.amberT, "700", { lineHeight: 19 })}>{q.texto}</Text>
        {q.apoio ? <Text style={t(12.5, C.ink2, "400", { lineHeight: 18, overflowWrap: "anywhere" })}>{q.apoio}</Text> : null}
      </View>
      <View {...({ role: "group" } as any)} accessibilityLabel={q.texto} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} testID={"modelo-" + m.id + "-qual"}>
        {aVista.map((o) => (
          <Botao
            key={o.id} texto={o.rotulo} ao={() => aoMudar({ tipo: "responder", modeloId: m.id, perguntaId: q.id, resposta: o.id })}
            altura={h} tipo="cheio" testID={"modelo-" + m.id + "-responde-" + o.id}
            estilo={{ minWidth: 44, maxWidth: "100%", paddingHorizontal: 14, borderWidth: 1.5, borderColor: C.amber, borderRadius: 99 }} estiloTexto={{ fontWeight: "700", fontSize: 13 }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14 } as any}>
        {q.opcoes.length > PILULAS_A_VISTA ? elo(TM.verTodas(q.opcoes.length), "todas") : null}
        {elo(TM.outraCorOuTamanho, "outra")}
        {pecasDe(m.celulas) > 1 ? elo(TM.chegouMaisDeUm, "varias") : null}
      </View>
    </>
  );
}
