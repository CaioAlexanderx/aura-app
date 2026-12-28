// ============================================================
// AURA. — Nota com cores e tamanhos: "Qual cor e tamanho chegou?" (28/12/2026)
//
// O produto já tem cores e tamanhos e a nota não diz qual chegou. As opções
// são pílulas que quebram de linha (nunca uma fila que rola para o lado). Com
// mais de 8, as primeiras 8 e "Ver todas", que abre a grade para escolher lá.
// "Outra cor ou tamanho" abre "+ Cor" e "+ Tamanho"; "Chegou mais de um"
// abre a grade para dividir a quantidade.
// ============================================================
import { Text, View } from "react-native";
import { fmtQty } from "@/utils/matconUnits";
import { TM } from "./textosModelos";
import { C, MONO, t } from "./visualModelos";
import { Botao, Campo, Elo, Moldura, Opcao } from "./pecas";
import { variantesDaPergunta } from "./vistaModelos";
import { OPCAO_NOVA, OPCAO_VARIOS, type AcaoDoModelo, type Modelo, type Pergunta } from "./tipos";

export const PILULAS_A_VISTA = 8;
/** O lugar da grade que responde à pergunta, para a tela rolar até ele. */
export const lugarDaEscolha = (modeloId: string) => "modelo-" + modeloId + "-escolha";

const responder = (m: Modelo, q: Pergunta, resposta: string): AcaoDoModelo => ({ tipo: "responder", modeloId: m.id, perguntaId: q.id, resposta });

export function PerguntaQual({ m, q, estreito, aoMudar, aoEscolher }: {
  m: Modelo; q: Pergunta; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void; aoEscolher: (modeloId: string) => void;
}) {
  const h = estreito ? 44 : 40;
  const daLoja = variantesDaPergunta(q);
  const outros = q.opcoes.filter((o) => o.id === OPCAO_NOVA || o.id === OPCAO_VARIOS);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={t(14, C.amberT, "700", { lineHeight: 19 })}>{q.texto}</Text>
        {q.apoio ? <Text style={t(12.5, C.ink2, "400", { lineHeight: 18, overflowWrap: "anywhere" })}>{q.apoio}</Text> : null}
      </View>
      {daLoja.length ? <View {...({ role: "group" } as any)} accessibilityLabel={q.texto} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} testID={"modelo-" + m.id + "-qual"}>
        {daLoja.slice(0, PILULAS_A_VISTA).map((o) => (
          <Botao
            key={o.id} texto={o.rotulo} ao={() => aoMudar(responder(m, q, o.id))}
            altura={h} tipo="cheio" testID={"modelo-" + m.id + "-responde-" + o.id}
            estilo={{ minWidth: 44, maxWidth: "100%", paddingHorizontal: 14, borderWidth: 1.5, borderColor: C.amber, borderRadius: 99 }} estiloTexto={{ fontWeight: "700", fontSize: 13 }}
          />
        ))}
      </View> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 } as any}>
        {daLoja.length > PILULAS_A_VISTA ? <Elo texto={TM.verTodas(daLoja.length)} ao={() => aoEscolher(m.id)} altura={h} testID={"modelo-" + m.id + "-ver-todas"} /> : null}
        {outros.map((o) => (
          <Elo key={o.id} texto={o.rotulo} ao={() => { aoMudar(responder(m, q, o.id)); aoEscolher(m.id); }} altura={h} testID={"modelo-" + m.id + "-responde-" + o.id} />
        ))}
      </View>
    </>
  );
}

/** "Ver todas": a grade que a loja já tem, para tocar na que chegou. */
export function GradeDeEscolha({ m, q, estreito, aoMudar }: { m: Modelo; q: Pergunta; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const daLoja = new Map((m.grade || []).map((v) => [v.id, v]));
  const cores: Array<{ nome: string; opcoes: Array<{ id: string; rotulo: string; estoque: number | null }> }> = [];
  for (const o of variantesDaPergunta(q)) {
    const v = daLoja.get(o.id);
    const nome = (v && v.cor) || "";
    let linha = cores.find((x) => x.nome === nome);
    if (!linha) cores.push((linha = { nome, opcoes: [] }));
    linha.opcoes.push({ id: o.id, rotulo: v ? v.tamanho || v.cor || o.rotulo : o.rotulo, estoque: v ? Number(v.estoque) || 0 : null });
  }
  // Produto só com cor: cada linha teria uma pílula com o próprio nome.
  const soCor = cores.every((c) => c.opcoes.every((o) => o.rotulo === c.nome));
  const linhas = soCor ? [{ nome: "", opcoes: cores.flatMap((c) => c.opcoes) }] : cores;
  return (
    <View style={{ gap: 8 }} testID={"modelo-" + m.id + "-todas"}>
      <Text style={t(13, C.ink, "700")}>{TM.toqueNaQueChegou}</Text>
      {linhas.map((c) => (
        <View key={c.nome || "-"} style={{ borderRadius: estreito ? 14 : 12, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card, paddingVertical: 10, paddingHorizontal: 12, gap: 8 }}>
          {c.nome ? <Text style={t(estreito ? 14.5 : 13, C.ink, "700")}>{c.nome}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {c.opcoes.map((o) => (
              <Botao
                key={o.id} ao={() => aoMudar(responder(m, q, o.id))} altura={48} tipo="cheio" testID={"modelo-" + m.id + "-todas-" + o.id}
                rotulo={[c.nome, o.rotulo].filter(Boolean).join(" · ")}
                estilo={{ minWidth: 56, maxWidth: "100%", paddingHorizontal: 12, borderRadius: 10, flexDirection: "column", gap: 1 }}
              >
                <Text style={t(13, C.ink, "800")}>{o.rotulo}</Text>
                {o.estoque !== null ? <Text style={[t(10.5, C.ink3), MONO]}>{TM.temNaLoja(fmtQty(o.estoque))}</Text> : null}
              </Botao>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** "Outra cor ou tamanho": "+ Cor" e "+ Tamanho" abertos, com o que a loja já tem ao alcance do toque. */
export function OutraCorOuTamanho({ m, q, estreito, aoMudar }: { m: Modelo; q: Pergunta; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const eixos = q.eixos || { cor: true, tamanho: true };
  const grade = m.grade || [];
  const unicos = (xs: Array<string | null>) => Array.from(new Set(xs.filter((x): x is string => !!x)));
  const cor = m.cores.length ? m.cores[0].nome : null;
  const tamanho = m.tamanhos.length ? m.tamanhos[0] : null;
  const h = estreito ? 44 : 36;
  const parte = (qual: "cor" | "tamanho", titulo: string, daLoja: string[], atual: string | null) => {
    const escolher = (v: string) => aoMudar(qual === "cor" ? { tipo: "responderNova", modeloId: m.id, cor: v } : { tipo: "responderNova", modeloId: m.id, tamanho: v });
    const nova = atual !== null && !daLoja.includes(atual) ? atual : "";
    return (
      <View style={{ gap: 6 }}>
        <Text style={t(12.5, C.ink2, "700")}>{titulo}</Text>
        <View {...({ role: "group" } as any)} accessibilityLabel={titulo} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {daLoja.map((x) => <Opcao key={x} texto={x} ligada={atual === x} ao={() => escolher(x)} estilo={{ height: h, minWidth: 44, maxWidth: "100%" }} testID={"modelo-" + m.id + "-outra-" + qual + "-" + x} />)}
          <Moldura estilo={{ height: h, borderRadius: 9, borderColor: nova ? C.violet : C.line2 }}>
            <Campo
              valor={nova} obrigatorio rotulo={qual === "cor" ? TM.nomeDaCor : TM.nomeDoTamanho} placeholder={qual === "cor" ? TM.maisCor : TM.maisTamanho}
              estilo={{ width: 104, fontSize: 13, fontWeight: "700" }} ao={escolher} testID={"modelo-" + m.id + "-outra-" + qual}
            />
          </Moldura>
        </View>
      </View>
    );
  };
  return (
    <View style={{ gap: 12, padding: 12, borderRadius: 12, backgroundColor: C.bg4 }} testID={"modelo-" + m.id + "-outra"}>
      {eixos.cor ? parte("cor", TM.colCor, unicos(grade.map((v) => v.cor)), cor) : null}
      {eixos.tamanho ? parte("tamanho", TM.papelOpcao.tamanho, unicos(grade.map((v) => v.tamanho)), tamanho) : null}
    </View>
  );
}
