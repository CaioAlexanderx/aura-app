// ============================================================
// AURA. — Cadastro de item · CÓDIGOS QUE ACHAM A PEÇA (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Mockup index.html, tela 5, card "A peça": "Código original da montadora"
// e "Outros códigos que servem (similares)", em chips com "+ código". O
// "Código da marca" é o SKU de sempre (card Códigos), só com outro rótulo.
// Controlado: o estado mora no ItemFormModal, gravado no Salvar junto com
// os veículos (PUT /aplicacoes/produtos/:pid, depois do produto).
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Campo, Chip, Entrada, MiniBtn, Secao } from "./ui";
import { chaveDoCodigo } from "@/utils/aplicacoes";

export const RODAPE_DOS_CODIGOS = "Qualquer um desses códigos acha a peça no Caixa e no orçamento.";
const MAX_CODIGOS = 30;
const MAX_LETRAS = 40;

type Codigos = { original: string[]; similares: string[] };

function ListaDeCodigos({ rotulo, lista, onLista, soLeitura, todos, testID }: {
  rotulo: string; lista: string[]; onLista: (l: string[]) => void; soLeitura?: boolean; todos: string[]; testID: string;
}) {
  const [novo, setNovo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  function adicionar() {
    const v = novo.trim().slice(0, MAX_LETRAS);
    if (!v) return;
    if (todos.some((c) => chaveDoCodigo(c) === chaveDoCodigo(v))) { setAviso("Esse código já está na peça."); return; }
    if (todos.length >= MAX_CODIGOS) { setAviso(`No máximo ${MAX_CODIGOS} códigos por peça.`); return; }
    onLista([...lista, v]);
    setNovo("");
    setAviso(null);
  }
  return (
    <Campo label={rotulo}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }} testID={testID}>
        {lista.map((c) => (
          <Chip key={c} label={c} valor onRemove={soLeitura ? undefined : () => onLista(lista.filter((x) => x !== c))} removeLabel={"Tirar o código " + c} />
        ))}
        {soLeitura ? (lista.length === 0 ? <Text style={{ fontSize: 12, color: Colors.ink3 }}>—</Text> : null) : (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Entrada
              value={novo}
              onChangeText={(t: string) => { setNovo(t); setAviso(null); }}
              onSubmitEditing={adicionar}
              placeholder="Código"
              maxLength={MAX_LETRAS}
              autoCapitalize="characters"
              style={{ width: 140 }}
              testID={testID + "-entrada"}
            />
            <MiniBtn label="+ código" onPress={adicionar} disabled={!novo.trim()} />
          </View>
        )}
      </View>
      {aviso ? <Text style={{ fontSize: 12, color: Colors.amber, marginTop: 4 }}>{aviso}</Text> : null}
    </Campo>
  );
}

export function SecaoCodigosDaPeca({ codigos, onCodigos, soLeitura, carregando }: {
  codigos: Codigos; onCodigos: (c: Codigos) => void; soLeitura?: boolean; carregando?: boolean;
}) {
  const todos = [...codigos.original, ...codigos.similares];
  return (
    <Secao icon="tag" titulo="Códigos que acham a peça" selo={todos.length ? { tom: "ok", texto: String(todos.length) } : { tom: "", texto: "opcional" }}>
      {carregando ? (
        <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 6 }}>Carregando os códigos…</Text>
      ) : (
        <>
          <ListaDeCodigos rotulo="Código original da montadora" lista={codigos.original} onLista={(l) => onCodigos({ ...codigos, original: l })} soLeitura={soLeitura} todos={todos} testID="codigos-original" />
          <ListaDeCodigos rotulo="Outros códigos que servem (similares)" lista={codigos.similares} onLista={(l) => onCodigos({ ...codigos, similares: l })} soLeitura={soLeitura} todos={todos} testID="codigos-similares" />
          <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 8 }}>{RODAPE_DOS_CODIGOS}</Text>
        </>
      )}
    </Secao>
  );
}
