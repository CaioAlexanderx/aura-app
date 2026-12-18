// ============================================================
// AURA. — Do que o cliente gosta (Perfumaria, fase 4, 18/12/2026)
//
// O editor das preferências olfativas, controlado. Mora em dois lugares:
//   · no cadastro do cliente (Editar cliente), bloco "Perfume que gosta";
//   · no Caixa, no modal "Editar" da caixa "Do que {nome} gosta".
//
// Gostar e não gostar da mesma família (ou nota) não combina: marcar um
// lado tira do outro (utils/olfativo.marcarFamilia / marcarNota). Tudo é
// toque; nada depende de hover.
// ============================================================
import { View, StyleSheet, Text } from "react-native";
import { Colors } from "@/constants/colors";
import { Chip, Entrada } from "@/components/screens/estoque/item-form/ui";
import { EscolhaVarias, NotasDaCamada, RotuloOlfativo } from "./CamposOlfativos";
import {
  FAMILIAS, MAX_NOTAS_DO_CLIENTE, MAX_OBSERVACAO, TAMANHOS_SUGERIDOS,
  marcarFamilia, marcarNota, type Familia, type PreferenciasOlfativas,
} from "@/utils/olfativo";

type Props = {
  value: PreferenciasOlfativas;
  onChange: (p: PreferenciasOlfativas) => void;
  testID?: string;
};

/** A observação não é lugar de dado de saúde (LGPD: dado sensível). */
export const DICA_SEM_SAUDE = "Não anote dados de saúde, como alergias ou remédios.";

export function PreferenciasOlfativasEditor({ value, onChange, testID }: Props) {
  const p = value;
  // Tamanho gravado fora dos botões (ex.: 125 ml) também aparece, marcado.
  const tamanhos = p.tamanho_ml != null && !TAMANHOS_SUGERIDOS.includes(p.tamanho_ml)
    ? [...TAMANHOS_SUGERIDOS, p.tamanho_ml].sort((a, b) => a - b)
    : [...TAMANHOS_SUGERIDOS];

  return (
    <View testID={testID}>
      <RotuloOlfativo>Gosta de</RotuloOlfativo>
      <EscolhaVarias
        opcoes={FAMILIAS}
        valores={p.gosta_familias}
        onAlternar={(id) => onChange(marcarFamilia(p, "gosta", id as Familia))}
        testID={testID ? testID + "-gosta" : undefined}
      />

      <RotuloOlfativo>Não gosta de</RotuloOlfativo>
      <EscolhaVarias
        opcoes={FAMILIAS}
        valores={p.evita_familias}
        onAlternar={(id) => onChange(marcarFamilia(p, "evita", id as Familia))}
        testID={testID ? testID + "-evita" : undefined}
      />

      <RotuloOlfativo>Notas que gosta</RotuloOlfativo>
      <NotasDaCamada
        notas={p.gosta_notas}
        onAlternar={(n) => onChange(marcarNota(p, "gosta", n))}
        max={MAX_NOTAS_DO_CLIENTE}
        testID={testID ? testID + "-notas-gosta" : undefined}
      />

      <RotuloOlfativo>Notas que não gosta</RotuloOlfativo>
      <NotasDaCamada
        notas={p.evita_notas}
        onAlternar={(n) => onChange(marcarNota(p, "evita", n))}
        max={MAX_NOTAS_DO_CLIENTE}
        testID={testID ? testID + "-notas-evita" : undefined}
      />

      <RotuloOlfativo>Tamanho preferido</RotuloOlfativo>
      <View style={st.linha} testID={testID ? testID + "-tamanho" : undefined}>
        {tamanhos.map((ml) => (
          <Chip
            key={ml}
            label={ml + " ml"}
            active={p.tamanho_ml === ml}
            onPress={() => onChange({ ...p, tamanho_ml: p.tamanho_ml === ml ? null : ml })}
          />
        ))}
      </View>

      <RotuloOlfativo>Observação</RotuloOlfativo>
      <Entrada
        value={p.observacao || ""}
        onChangeText={(v: string) => onChange({ ...p, observacao: v.slice(0, MAX_OBSERVACAO) })}
        placeholder="Ex.: compra para presentear o marido"
        maxLength={MAX_OBSERVACAO}
        testID={testID ? testID + "-observacao" : undefined}
      />
      <Text style={st.dica} testID={testID ? testID + "-dica-saude" : undefined}>{DICA_SEM_SAUDE}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  linha: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dica: { fontSize: 11, color: Colors.ink3, marginTop: 4 },
});

export default PreferenciasOlfativasEditor;
