// ============================================================
// AURA. — Cadastro de item · PEÇA (Joias e semijoias, fase 0, 18/12/2026)
//
// Mockup joias.html, tela 1 (aprovado): Material, Banho, Pedra, Cor e
// acabamento, Peso, Dimensões, Modelo, Fecho e Coleção, mais o Tipo da peça
// (decisão do Caio: chips explícitos, vira a etiqueta do título). Só o perfil
// joias monta este card (ItemFormModal), e só para produto, fora da visão
// "Todas as lojas".
//
// Controlado: o estado mora no ItemFormModal. Material e Dimensões são
// products.material e products.medidas (vão com o produto); o resto é a
// ficha da peça, gravada no Salvar (PUT /joia/produtos/:pid, depois do
// produto, como os acordes da perfumaria).
//
// O Fecho fica desabilitado com a grade no aro ("Não se aplica a anel"); o
// que estiver gravado não é apagado.
//
// 29/12/2026: o card vem depois do preço e abre recolhido, com o resumo do que
// já está preenchido. A garantia só aparece quando a peça tem banho.
// ============================================================
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { Campo, Chip, Entrada, Secao, s } from "./ui";
import {
  BANHOS, LIMITES, MATERIAIS, SEM_BANHO, TEXTO_GARANTIA_EM_BRANCO, TEXTO_PECA_RECOLHIDA, TEXTO_NAO_SE_APLICA_A_ANEL, TEXTO_PECA_CARREGANDO, TEXTO_PECA_ERRO, TIPOS_DA_PECA,
  fichaDaPecaVazia, resumoDaPeca, temGarantiaDoBanho, type FichaDaPeca,
} from "./joia";

type Props = {
  ficha: FichaDaPeca;
  onFicha: (f: FichaDaPeca) => void;
  material: string; onMaterial: (v: string) => void;
  medidas: string; onMedidas: (v: string) => void;
  /** "carregando" e "erro": a ficha do servidor ainda não chegou. Os campos
   *  da ficha somem (o PUT troca a ficha inteira); Material e Dimensões, que
   *  são do produto, continuam. */
  estado?: "pronto" | "carregando" | "erro";
  onTentarDeNovo?: () => void;
  /** Quem só consulta o estoque vê e não mexe. */
  soLeitura?: boolean;
  narrow?: boolean;
  /** A grade é mesmo de aro (tem aros marcados): o fecho não se aplica. */
  ehAnel?: boolean;
};

/** Chips de uma lista + "Outro" com o campo de texto. O valor fora da lista
 *  aparece em "Outro", com o texto, sem perder nada. */
function ChipsComOutro({
  opcoes, valor, onValor, max, travado, testID,
}: {
  opcoes: readonly string[];
  valor: string;
  onValor: (v: string) => void;
  max: number;
  travado?: boolean;
  testID: string;
}) {
  const naLista = opcoes.includes(valor.trim());
  const [outroAberto, setOutroAberto] = useState(false);
  const outro = outroAberto || (!naLista && valor.trim() !== "");
  return (
    <View testID={testID}>
      <View style={s.chips}>
        {opcoes.map((o) => (
          <Chip
            key={o}
            label={o}
            active={!outro && valor.trim() === o}
            onPress={travado ? undefined : () => { setOutroAberto(false); onValor(valor.trim() === o ? "" : o); }}
          />
        ))}
        <Chip
          label="Outro"
          active={outro}
          onPress={travado ? undefined : () => {
            if (outro) { setOutroAberto(false); if (!naLista) onValor(""); return; }
            setOutroAberto(true);
            if (naLista) onValor("");
          }}
        />
      </View>
      {outro ? (
        <Entrada
          value={naLista ? "" : valor}
          onChangeText={(v: string) => onValor(v.slice(0, max))}
          placeholder="Qual?"
          editable={!travado}
          style={{ marginTop: 8 }}
          testID={testID + "-outro"}
        />
      ) : null}
    </View>
  );
}

export function SecaoPeca({ ficha, onFicha, material, onMaterial, medidas, onMedidas, estado = "pronto", onTentarDeNovo, soLeitura, narrow, ehAnel = ficha.eixo === "aro" }: Props) {
  const [abriu, setAbriu] = useState(false);
  // Com erro, o aviso e o "Tentar de novo" não podem ficar escondidos.
  const aberta = abriu || estado === "erro";
  const pronto = estado === "pronto";
  const muda = (parte: Partial<FichaDaPeca>) => { if (!soLeitura && pronto) onFicha({ ...ficha, ...parte }); };
  const cel = narrow ? null : st.cel;
  const texto = (campo: "pedra" | "acabamento" | "modelo" | "colecao", rotulo: string, placeholder: string) => (
    <Campo label={rotulo} style={cel}>
      <Entrada
        value={ficha[campo]}
        onChangeText={(v: string) => muda({ [campo]: v.slice(0, LIMITES[campo]) } as Partial<FichaDaPeca>)}
        placeholder={placeholder}
        editable={!soLeitura}
        testID={"peca-" + campo}
      />
    </Campo>
  );

  const doProduto = (
    <>
      <Campo label="Material">
        <ChipsComOutro opcoes={MATERIAIS} valor={material} onValor={onMaterial} max={200} travado={soLeitura} testID="peca-material" />
      </Campo>
    </>
  );
  const dimensoes = (
    <Campo label="Dimensões" style={cel}>
      <Entrada
        value={medidas}
        onChangeText={onMedidas}
        placeholder="Ex.: pedra de 6 mm, aro de 2 mm"
        editable={!soLeitura}
        testID="peca-dimensoes"
      />
    </Campo>
  );

  return (
    <Secao
      icon="sparkles"
      titulo="Peça"
      selo={!pronto || (fichaDaPecaVazia(ficha) && !material.trim() && !medidas.trim()) ? { tom: "", texto: "opcional" } : { tom: "ok", texto: "preenchido" }}
      acao={estado === "erro" ? undefined : (
        <Pressable
          onPress={() => setAbriu(!abriu)}
          style={st.abrir}
          accessibilityRole="button"
          accessibilityState={{ expanded: aberta }}
          accessibilityLabel={aberta ? "Fechar a ficha da peça" : "Abrir a ficha da peça"}
          testID="peca-abrir"
        >
          <Text style={st.abrirTxt}>{aberta ? "Fechar" : "Abrir"}</Text>
          <Icon name={aberta ? "chevron_down" : "chevron_right"} size={14} color={Colors.violet3} />
        </Pressable>
      )}
    >
      {!aberta ? (
        <Pressable onPress={() => setAbriu(true)} accessibilityRole="button" testID="peca-resumo">
          <Text style={st.resumo} numberOfLines={2}>
            {pronto ? resumoDaPeca(ficha, material, medidas) || TEXTO_PECA_RECOLHIDA : TEXTO_PECA_CARREGANDO}
          </Text>
        </Pressable>
      ) : <>
      {pronto ? (
        <Campo label="Tipo">
          <View style={s.chips} testID="peca-tipo">
            {TIPOS_DA_PECA.map((t) => (
              <Chip
                key={t.id}
                label={t.rotulo}
                active={ficha.tipo === t.id}
                onPress={soLeitura ? undefined : () => muda({ tipo: ficha.tipo === t.id ? null : t.id })}
              />
            ))}
          </View>
        </Campo>
      ) : null}

      {doProduto}

      {estado === "carregando" ? (
        <Text style={st.aviso} testID="peca-carregando">{TEXTO_PECA_CARREGANDO}</Text>
      ) : estado === "erro" ? (
        <>
          <Text style={st.aviso} testID="peca-erro">{TEXTO_PECA_ERRO}</Text>
          {onTentarDeNovo ? (
            <Pressable onPress={onTentarDeNovo} accessibilityRole="button" style={st.tentar} testID="peca-tentar-de-novo">
              <Text style={{ fontSize: 12, color: Colors.violet3, fontWeight: "600" }}>Tentar de novo</Text>
            </Pressable>
          ) : null}
          <View style={[st.grade, narrow && { flexDirection: "column" }]}>{dimensoes}</View>
        </>
      ) : (
        <>
          <Campo label="Banho">
            <ChipsComOutro opcoes={BANHOS} valor={ficha.banho} onValor={(v) => muda(v === SEM_BANHO ? { banho: v, garantia: "" } : { banho: v.slice(0, LIMITES.banho) })} max={LIMITES.banho} travado={soLeitura} testID="peca-banho" />
          </Campo>
          <View style={[st.grade, narrow && { flexDirection: "column" }]}>
            {texto("pedra", "Pedra", "Ex.: zircônia, sintética")}
            {texto("acabamento", "Cor e acabamento", "Ex.: dourado, polido")}
            <Campo label="Peso" style={cel}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Entrada
                  value={ficha.peso}
                  onChangeText={(v: string) => muda({ peso: v.replace(/[^\d,.]/g, "").slice(0, 9) })}
                  placeholder="Ex.: 3,2"
                  keyboardType="decimal-pad"
                  editable={!soLeitura}
                  style={{ flex: 1 }}
                  testID="peca-peso"
                />
                <Text style={st.sufixo}>g</Text>
              </View>
            </Campo>
            {dimensoes}
            {texto("modelo", "Modelo", "Ex.: solitário")}
            <Campo label="Fecho" style={cel}>
              {ehAnel ? (
                <View style={[s.input, st.desligado]} testID="peca-fecho-desligado" accessibilityState={{ disabled: true }}>
                  <Text style={st.desligadoTxt}>{TEXTO_NAO_SE_APLICA_A_ANEL}</Text>
                </View>
              ) : (
                <Entrada
                  value={ficha.fecho}
                  onChangeText={(v: string) => muda({ fecho: v.slice(0, LIMITES.fecho) })}
                  placeholder="Ex.: lagosta"
                  editable={!soLeitura}
                  testID="peca-fecho"
                />
              )}
            </Campo>
            {texto("colecao", "Coleção", "Ex.: Aurora, verão 26")}
          </View>
        </>
      )}
      </>}
    </Secao>
  );
}

/** "Garantia do banho · Prazo desta peça [12] meses" — abaixo da grade
 *  (mockup). Só com banho; em branco é em branco (sem número de exemplo). */
export function BlocoGarantiaDoBanho({ ficha, onFicha, estado = "pronto", soLeitura }: {
  ficha: FichaDaPeca;
  onFicha: (f: FichaDaPeca) => void;
  estado?: "pronto" | "carregando" | "erro";
  soLeitura?: boolean;
}) {
  if (estado !== "pronto" || !temGarantiaDoBanho(ficha)) return null;
  return (
    <Secao icon="shield" titulo="Garantia do banho">
      <View style={st.garantia} testID="peca-garantia">
        <Text style={st.garantiaTxt}>Prazo desta peça</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Entrada
            value={ficha.garantia}
            onChangeText={(v: string) => { if (!soLeitura) onFicha({ ...ficha, garantia: v.replace(/\D/g, "").slice(0, 3) }); }}
            keyboardType="number-pad"
            editable={!soLeitura}
            style={{ width: 72, textAlign: "right" }}
            accessibilityLabel="Prazo da garantia do banho, em meses"
            testID="peca-garantia-meses"
          />
          <Text style={st.sufixo}>meses</Text>
        </View>
      </View>
      {ficha.garantia.trim() ? null : <Text style={s.hint} testID="peca-garantia-em-branco">{TEXTO_GARANTIA_EM_BRANCO}</Text>}
    </Secao>
  );
}

const st = {
  grade: { flexDirection: "row" as const, flexWrap: "wrap" as const, columnGap: 10 },
  cel: { width: "48%" as any, flexGrow: 1 },
  aviso: { fontSize: 12, color: Colors.ink3, marginTop: 6, marginBottom: 6 },
  tentar: { alignSelf: "flex-start" as const, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: Colors.border },
  // 44 de toque sem engordar o cabeçalho (como o "Ver histórico" do Estoque).
  abrir: { marginLeft: "auto" as any, minHeight: 44, marginVertical: -10, paddingLeft: 6, flexDirection: "row" as const, alignItems: "center" as const, gap: 4 },
  abrirTxt: { fontSize: 12, color: Colors.violet3, fontWeight: "700" as const },
  resumo: { fontSize: 12.5, color: Colors.ink3, lineHeight: 18, paddingVertical: 4 },
  sufixo: { fontSize: 13, color: Colors.ink3, fontWeight: "600" as const },
  desligado: { opacity: 0.7, justifyContent: "center" as const },
  desligadoTxt: { fontSize: 13, color: Colors.ink3, fontStyle: "italic" as const },
  garantia: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, gap: 12 },
  garantiaTxt: { fontSize: 13, color: Colors.ink2 },
};

export default SecaoPeca;
