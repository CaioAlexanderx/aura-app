// ============================================================
// AURA. — Cadastro de item · GRADE DE APRESENTAÇÃO (perfumaria, fase 0)
//
// 17/12/2026 — mockup perfumaria.html, tela 1 (aprovado). Só o perfil
// perfumaria chega aqui (SecaoEstoque, com `apresentacao`). A tabela tem
// Apresentação, Estoque, Custo, Preço, Margem e "Não vende"; o botão
// "Nova apresentação" abre a escolha da concentração e o tamanho em ml, e
// o rótulo sai "Eau de Parfum · 100 ml".
//
// Preço da apresentação vazio usa o do produto (o placeholder mostra qual
// é, sem preencher nada). A Aura nunca preenche preço.
// Custo oculto (semCusto): sem as colunas Custo e Margem.
// Tudo é estado local: vai no PUT /variations do Salvar (ItemFormModal).
// ============================================================
import { useState, type ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { matrixKey } from "@/services/productsVariationsApi";
import { juntarTamanhos } from "@/utils/dividirTamanhos";
import { Chip, Entrada, s } from "./ui";
import { mascaraDeValor, valorDaMascara } from "./types";
import {
  CONCENTRACOES, faltaNaApresentacao, fmtMargem, margemDaApresentacao, mascaraDaApresentacao, rotuloDaApresentacao,
  type Concentracao,
} from "./apresentacao";

// RN Web transforma em data-enter-local="1" (ver SecaoEstoque): Enter aqui
// não salva o produto.
const ENTER_LOCAL = { enterLocal: "1" };

export type ApresentacaoDaGrade = {
  precos: Record<string, string>;
  custos: Record<string, string>;
  naoVende: Record<string, boolean>;
  precoDoProduto: number;
  custoDoProduto: number;
  semCusto: boolean;
  onPreco: (chave: string, v: string) => void;
  onCusto: (chave: string, v: string) => void;
  onNaoVende: (chave: string, v: boolean) => void;
  /** Revisão da Nina: true = grade de Apresentação; false = Cor e tamanho. */
  ativa: boolean;
  onModo: (apresentacao: boolean) => void;
};

// 29/12/2026: as colunas do cabeçalho e das linhas saem daqui. O cartão tem
// uns 530 px no computador: somadas às folgas, sobra o resto para o nome e o
// "Remover" fica dentro.
const COL = { estoque: 58, dinheiro: 78, margem: 52, naoVende: 46, remover: 24 };

type Props = {
  narrow: boolean;
  tamanhos: string[];
  onTamanhos: (v: string[]) => void;
  celulas: Record<string, string>;
  onCelula: (chave: string, v: string) => void;
  apresentacao: ApresentacaoDaGrade;
  botao: string;
  exemploDoMl: string;
};

export function GradeDeApresentacao(p: Props) {
  const a = p.apresentacao;
  const [aberto, setAberto] = useState(false);
  const [conc, setConc] = useState<Concentracao | null>(null);
  const [ml, setMl] = useState("");
  const [outro, setOutro] = useState("");
  const [tester, setTester] = useState(false);

  const novo = conc ? rotuloDaApresentacao({ concentracao: conc, ml, outro, tester }) : null;

  function adicionar() {
    if (!novo) return;
    setMl("");
    setTester(false);
    const ja = p.tamanhos.some((z) => z.trim().toLocaleUpperCase("pt-BR") === novo.toLocaleUpperCase("pt-BR"));
    if (ja) return;
    p.onTamanhos(juntarTamanhos(p.tamanhos, [novo]));
    if (tester) a.onNaoVende(matrixKey(null, novo), true);
  }

  const phPreco = a.precoDoProduto > 0 ? mascaraDeValor(a.precoDoProduto) : "0,00";
  const phCusto = a.custoDoProduto > 0 ? mascaraDeValor(a.custoDoProduto) : "0,00";

  // No celular cada campo leva o nome da coluna em cima (sem cabeçalho).
  function cel(rotulo: string, largura: number, node: ReactNode) {
    return (
      <View style={p.narrow ? st.celNarrow : { width: largura }}>
        {p.narrow ? <Text style={st.mini}>{rotulo}</Text> : null}
        {node}
      </View>
    );
  }

  return (
    <View testID="grade-apresentacao">
      {p.tamanhos.length > 0 ? (
        <View style={st.grade}>
          {!p.narrow && (
            <View style={[st.linha, st.linhaCab]}>
              <Text style={[st.cab, { flex: 1, minWidth: 0 }]}>Apresentação</Text>
              <Text style={[st.cab, st.r, { width: COL.estoque }]}>Estoque</Text>
              {a.semCusto ? null : <Text style={[st.cab, st.r, { width: COL.dinheiro }]}>Custo</Text>}
              <Text style={[st.cab, st.r, { width: COL.dinheiro }]}>Preço</Text>
              {a.semCusto ? null : <Text style={[st.cab, st.r, { width: COL.margem }]}>Margem</Text>}
              <Text style={[st.cab, { width: COL.naoVende, textAlign: "center" }]}>Não vende</Text>
              <View style={{ width: COL.remover }} />
            </View>
          )}
          {p.tamanhos.map((z) => {
            const k = matrixKey(null, z);
            const naoVende = a.naoVende[k] === true;
            const preco = (a.precos[k] || "").trim() ? valorDaMascara(a.precos[k]) : null;
            const custo = (a.custos[k] || "").trim() ? valorDaMascara(a.custos[k]) : null;
            const margem = naoVende ? null : margemDaApresentacao({
              preco, custo, precoDoProduto: a.precoDoProduto, custoDoProduto: a.custoDoProduto,
            });
            return (
              <View key={k} style={[st.linha, p.narrow && st.linhaNarrow]} testID={"apresentacao-" + z}>
                <Text style={p.narrow ? [st.nome, { flexBasis: "100%" as any }] : st.nome}>{z}</Text>
                {cel("Estoque", COL.estoque, (
                  <Entrada
                    value={p.celulas[k] ?? ""}
                    onChangeText={(v: string) => p.onCelula(k, v.replace(/\D/g, ""))}
                    placeholder="0"
                    keyboardType="number-pad"
                    selectTextOnFocus
                    accessibilityLabel={"Estoque de " + z}
                    dataSet={ENTER_LOCAL}
                    style={[st.celula, st.r]}
                  />
                ))}
                {a.semCusto ? null : cel("Custo", COL.dinheiro, (
                  <Entrada
                    value={a.custos[k] ?? ""}
                    onChangeText={(v: string) => a.onCusto(k, mascaraDaApresentacao(v))}
                    placeholder={phCusto}
                    keyboardType="number-pad"
                    accessibilityLabel={"Custo de " + z}
                    dataSet={ENTER_LOCAL}
                    style={[st.celula, st.r]}
                  />
                ))}
                {cel("Preço", COL.dinheiro, (
                  <Entrada
                    value={a.precos[k] ?? ""}
                    onChangeText={(v: string) => a.onPreco(k, mascaraDaApresentacao(v))}
                    placeholder={phPreco}
                    keyboardType="number-pad"
                    accessibilityLabel={"Preço de " + z}
                    dataSet={ENTER_LOCAL}
                    style={[st.celula, st.r]}
                  />
                ))}
                {a.semCusto ? null : cel("Margem", COL.margem, (
                  <Text style={[st.margem, !p.narrow && st.r]} testID={"margem-" + z}>{fmtMargem(margem)}</Text>
                ))}
                <View style={p.narrow ? st.celNarrow : { width: COL.naoVende, alignItems: "center" }}>
                  <Pressable
                    onPress={() => a.onNaoVende(k, !naoVende)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: naoVende }}
                    accessibilityLabel={"Não vende: " + z}
                    testID={"nao-vende-" + z}
                    style={st.marcaLinha}
                  >
                    <View style={[st.caixa, naoVende && st.caixaOn]}>
                      {naoVende ? <Icon name="check" size={11} color="#fff" /> : null}
                    </View>
                    {p.narrow ? <Text style={st.marcaTxt}>Não vende</Text> : null}
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => p.onTamanhos(p.tamanhos.filter((x) => x !== z))}
                  hitSlop={8}
                  style={st.rm}
                  accessibilityLabel={"Remover " + z}
                >
                  <Text style={s.chipRm}>×</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={[s.chips, { marginTop: 8 }]}>
        <Chip label={p.botao} icon="plus" dashed onPress={() => setAberto(!aberto)} />
      </View>

      {aberto ? (
        <View style={st.form} testID="apresentacao-nova">
          <Text style={st.mini}>Concentração</Text>
          <View style={s.chips}>
            {CONCENTRACOES.map((c) => (
              <Chip key={c} label={c} active={conc === c} onPress={() => setConc(c)} />
            ))}
          </View>
          {conc === "Outro" ? (
            <Entrada
              value={outro}
              onChangeText={setOutro}
              placeholder="Qual? Ex.: Óleo perfumado"
              accessibilityLabel="Nome da apresentação"
              dataSet={ENTER_LOCAL}
              style={{ marginTop: 8 }}
            />
          ) : null}
          <Text style={[st.mini, { marginTop: 10 }]}>Tamanho</Text>
          <View style={st.mlLinha}>
            <Entrada
              value={ml}
              onChangeText={(v: string) => setMl(v.replace(/[^0-9,]/g, ""))}
              onSubmitEditing={adicionar}
              blurOnSubmit={false}
              placeholder={p.exemploDoMl}
              keyboardType="decimal-pad"
              accessibilityLabel="Tamanho em ml"
              dataSet={ENTER_LOCAL}
              style={{ width: 96 }}
            />
            <Text style={st.ml}>ml</Text>
            <Chip label="Tester (não vende)" active={tester} onPress={() => setTester(!tester)} />
            <Pressable
              onPress={adicionar}
              disabled={!novo}
              style={[st.addBtn, !novo && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel="Adicionar apresentação"
              testID="apresentacao-adicionar"
            >
              <Icon name="plus" size={14} color="#fff" />
            </Pressable>
          </View>
          {novo ? <Text style={s.hint} testID="apresentacao-previa">{"Entra como " + novo}</Text>
            : <Text style={s.hint} testID="apresentacao-falta">{faltaNaApresentacao(conc, ml)}</Text>}
        </View>
      ) : null}
    </View>
  );
}

const st = {
  grade: {
    marginTop: 4, borderWidth: 1, borderColor: Colors.border, borderRadius: 9,
    backgroundColor: Colors.bg3, overflow: "hidden" as const,
  },
  linha: {
    flexDirection: "row" as const, alignItems: "center" as const, gap: 6,
    paddingHorizontal: 10, paddingVertical: 5,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  linhaNarrow: { flexWrap: "wrap" as const, paddingVertical: 8 },
  linhaCab: { backgroundColor: Colors.bg4 },
  cab: { fontSize: 10.5, letterSpacing: 0.3, textTransform: "uppercase" as const, color: Colors.ink3, fontWeight: "700" as const },
  r: { textAlign: "right" as const },
  nome: { flex: 1, minWidth: 0, fontSize: 12.5, color: Colors.ink, fontWeight: "700" as const },
  celula: { paddingHorizontal: 8, paddingVertical: 6, fontSize: 12.5 },
  celNarrow: { width: "30%" as any, flexGrow: 1 },
  mini: { fontSize: 10.5, color: Colors.ink3, fontWeight: "700" as const, marginBottom: 4 },
  margem: { fontSize: 12.5, color: Colors.ink2, paddingVertical: 6 },
  marcaLinha: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, minHeight: 32 },
  marcaTxt: { fontSize: 12, color: Colors.ink2 },
  caixa: {
    width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.border2,
    alignItems: "center" as const, justifyContent: "center" as const,
  },
  caixaOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  rm: { width: COL.remover, alignItems: "center" as const, justifyContent: "center" as const, minHeight: 32 },
  form: {
    marginTop: 8, padding: 12, borderRadius: 9, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.bg3,
  },
  mlLinha: { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 8 },
  ml: { fontSize: 13, color: Colors.ink2 },
  addBtn: {
    width: 40, height: 36, borderRadius: 9, backgroundColor: Colors.violet,
    alignItems: "center" as const, justifyContent: "center" as const,
  },
};

export default GradeDeApresentacao;
