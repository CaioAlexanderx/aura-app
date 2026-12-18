// ============================================================
// AURA. — Mapa olfativo · peças de preenchimento (Perfumaria, fase 4)
//
// Botões prontos (decisão 4 do mockup perfumaria.html): a loja toca em vez
// de digitar. Usados no card "Acordes" do cadastro do produto e nas
// preferências do cliente (cadastro e Caixa).
//
//   EscolhaUnica  — uma opção de lista fixa; tocar na marcada desmarca.
//   EscolhaVarias — várias opções de lista fixa.
//   NotasDaCamada — as notas escolhidas (com ×) e "+ nota", que abre os
//                   botões prontos e o campo "Outra nota".
//
// Nada depende de hover: tudo é toque (touch e mouse iguais).
// ============================================================
import { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Chip, Entrada } from "@/components/screens/estoque/item-form/ui";
import { MAX_NOTA, NOTAS_SUGERIDAS, alternarNota, normalizarNota, temNota } from "@/utils/olfativo";

type Opcao = { id: string; rotulo: string };

export function EscolhaUnica({ opcoes, valor, onChange, testID }: {
  opcoes: Opcao[]; valor: string | null; onChange: (v: string | null) => void; testID?: string;
}) {
  return (
    <View style={st.linha} testID={testID}>
      {opcoes.map((o) => (
        <Chip key={o.id} label={o.rotulo} active={valor === o.id} onPress={() => onChange(valor === o.id ? null : o.id)} />
      ))}
    </View>
  );
}

export function EscolhaVarias({ opcoes, valores, onAlternar, testID }: {
  opcoes: Opcao[]; valores: readonly string[]; onAlternar: (id: string) => void; testID?: string;
}) {
  return (
    <View style={st.linha} testID={testID}>
      {opcoes.map((o) => (
        <Chip key={o.id} label={o.rotulo} active={valores.includes(o.id)} onPress={() => onAlternar(o.id)} />
      ))}
    </View>
  );
}

/**
 * As notas de uma camada (ou de uma lista do cliente). `onAlternar` recebe a
 * nota tocada ou digitada; quem chama decide (ex.: no cliente, gostar tira
 * do "não gosta"). `max` só desliga os botões quando a lista enche.
 */
export function NotasDaCamada({ notas, onAlternar, max, testID }: {
  notas: readonly string[]; onAlternar: (nota: string) => void; max: number; testID?: string;
}) {
  const [aberta, setAberta] = useState(false);
  const [outra, setOutra] = useState("");
  const cheia = notas.length >= max;
  const sugestoes = NOTAS_SUGERIDAS.filter((n) => !temNota(notas, n));

  function adicionarOutra() {
    const n = normalizarNota(outra);
    if (!n || cheia) return;
    onAlternar(n);
    setOutra("");
  }

  return (
    <View testID={testID}>
      <View style={st.linha}>
        {notas.map((n) => (
          <Chip key={n} label={n} active valor onRemove={() => onAlternar(n)} removeLabel={"Tirar " + n} />
        ))}
        <Chip
          label={aberta ? "Fechar" : "+ nota"}
          dashed
          onPress={() => setAberta((a) => !a)}
          accessibilityLabel={aberta ? "Fechar as notas" : "Escolher notas"}
        />
      </View>
      {aberta ? (
        <View style={st.painel}>
          {cheia ? <Text style={st.dica}>Chegou ao limite de {max} notas. Tire uma para pôr outra.</Text> : null}
          <View style={st.linha}>
            {sugestoes.map((n) => (
              <Chip key={n} label={n} onPress={cheia ? undefined : () => onAlternar(n)} />
            ))}
          </View>
          <View style={[st.linha, { marginTop: 8, alignItems: "center" }]}>
            <Entrada
              value={outra}
              onChangeText={(v: string) => setOutra(v.slice(0, MAX_NOTA))}
              placeholder="Outra nota"
              maxLength={MAX_NOTA}
              onSubmitEditing={adicionarOutra}
              style={{ flex: 1, minWidth: 140 }}
              testID={testID ? testID + "-outra" : undefined}
            />
            <Chip label="Pôr" dashed onPress={adicionarOutra} accessibilityLabel="Pôr a nota digitada" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Rótulo pequeno acima de cada grupo de botões. */
export function RotuloOlfativo({ children }: { children: string }) {
  return <Text style={st.rotulo}>{children}</Text>;
}

/** Usado por quem alterna nota numa lista simples (camadas do produto). */
export function alternarNaCamada(lista: readonly string[], nota: string, max: number): string[] {
  return alternarNota(lista, nota, max);
}

const st = StyleSheet.create({
  linha: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  painel: { marginTop: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg4 },
  dica: { fontSize: 12, color: Colors.amber, marginBottom: 6 },
  rotulo: { fontSize: 11, fontWeight: "700", color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.4, marginTop: 12, marginBottom: 6 },
});
