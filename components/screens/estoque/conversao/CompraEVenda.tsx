// ============================================================
// AURA. — "Compro por rolo, vendo por metro": o componente (28/12/2026)
//
// Um só, na nota do fornecedor e no cadastro de um produto. Só aparece em
// loja de material de construção. A Aura sugere e pergunta uma vez; nada
// vira conversão sem a resposta da pessoa.
//
// Mockup aprovado em 28/12: Matcon, Celular-Matcon e as duas do cadastro. A
// escolha do que o bipe vende não aparece: o Caixa ainda não sabe vender a
// embalagem pelo código (pedido ao servidor).
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { maskCurrency } from "@/utils/masks";
import { Elo, Traco } from "../chegou/modelos/pecas";
import { C, MARCA, MONO, t, useEstiloDosModelos } from "../chegou/modelos/visualModelos";
import { dinheiroDoTexto, dinheiroNoCampo, limparQuantidade, quantidadeDoTexto, quantidadeNoCampo } from "../chegou/modelos/vistaModelos";
import {
  contaDaCompra, medidaProvavel, mesmaUnidade, nomeDaMedida, palavraPara, proximaMedida, siglaDaCompra, sugerir, unidadeFechada, type Conversao, type Sugestao,
} from "./conversao";
import { TC } from "./textosConversao";

// ── Campo que conta na hora ──────────────────────────────────
type PropsDoCampoVivo = {
  valor: string;
  ao: (texto: string) => void;
  /** Só ao sair (ou no Enter): palavra que ainda está sendo escrita. */
  aoSair?: boolean;
  limpar?: (texto: string) => string;
  rotulo: string;
  estilo?: any;
  placeholder?: string;
  numerico?: boolean;
  focar?: boolean;
  /** Enter neste campo não salva o cadastro (data-enter-local). */
  enterLocal?: boolean;
  testID?: string;
};

export function CampoVivo({ valor, ao, aoSair, limpar, rotulo, estilo, placeholder, numerico, focar, enterLocal, testID }: PropsDoCampoVivo) {
  // Enquanto digita, mostra o que foi digitado ("2,"); ao sair, o valor.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const rasc = useRef<string | null>(null);
  const muda = (v: string | null) => { rasc.current = v; setRascunho(v); };
  const confirmar = () => {
    const v = rasc.current;
    if (v !== null && aoSair && v.trim() && v.trim() !== valor) ao(v.trim());
    muda(null);
  };
  return (
    <TextInput
      value={rascunho === null ? valor : rascunho}
      onChangeText={(x: string) => { const v = limpar ? limpar(x) : x; muda(v); if (!aoSair) ao(v); }}
      onBlur={confirmar}
      onSubmitEditing={confirmar}
      autoFocus={focar}
      placeholder={placeholder}
      placeholderTextColor={C.ink3}
      inputMode={numerico ? ("decimal" as any) : undefined}
      autoComplete="off"
      accessibilityLabel={rotulo}
      testID={testID}
      {...((enterLocal ? { dataSet: { enterLocal: "1" } } : {}) as any)}
      style={[{ height: 44, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, color: C.ink, minWidth: 0, paddingVertical: 0, paddingHorizontal: 8, fontSize: 14 }, estilo] as any}
    />
  );
}

export const limparDinheiro = (x: string) => {
  const d = x.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
  return d ? maskCurrency(d) : "";
};
const palavra = (x: string) => x.replace(/[^\p{L}\s]/gu, "").toLowerCase().slice(0, 12);

export type PropsDaCompra = {
  /** Muda quando é outro produto: zera o que está sendo digitado. */
  chave: string | number;
  /** xProd da nota ou o nome do produto: é de onde sai a sugestão. */
  descricao: string;
  compra: string;
  aoCompra: (v: string) => void;
  /** Sem `aoQuantidade`, a frase termina em "Compro por [rolo]" (produto já cadastrado). */
  quantidade?: number | null;
  aoQuantidade?: (v: number | null) => void;
  /** Sem `aoValor`, o valor não aparece (quem não vê custo). */
  valor?: number | null;
  aoValor?: (v: number | null) => void;
  /** O valor da linha na nota, enquanto ninguém mudou quantidade nem valor. */
  total?: number | null;
  conv: Conversao;
  aoConv: (c: Conversao) => void;
  sugestao?: Sugestao | null;
  /** Produto que já está na loja: a medida é a do cadastro e o estoque aparece. */
  medidaDoProduto?: string | null;
  estoqueAtual?: number | null;
  /** No cadastro: o Enter não salva o produto e o texto não fala em nota. */
  noCadastro?: boolean;
  testID?: string;
};

/** "Compro por [rolo] · chegaram [3] · R$ [189,00] cada" numa linha só. */
const LARGURA_DA_FRASE = 510;

export function CompraEVenda(p: PropsDaCompra) {
  useEstiloDosModelos();
  const { conv, aoConv, compra } = p;
  // Quem acabou de pedir "É outro número" já cai no campo.
  const [focar, setFocar] = useState(false);
  // Sem largura para a frase inteira, ela quebra onde faz sentido: "Compro por
  // rolo" e, embaixo, "Chegaram 3 · R$ 189,00 cada".
  const [larg, setLarg] = useState(0);
  const duasLinhas = larg > 0 && larg < LARGURA_DA_FRASE;
  useEffect(() => { setFocar(false); }, [p.chave]);
  const ir = useCallback((c: Conversao) => { setFocar(c.modo === "convertida" && !c.fator); aoConv(c); }, [aoConv]);

  const temQuantidade = !!p.aoQuantidade;
  const quantidade = p.quantidade && p.quantidade > 0 ? p.quantidade : null;
  const conta = contaDaCompra({ quantidade, custo: p.valor, fator: conv.modo === "convertida" ? conv.fator : 1, total: p.total });
  const custo = p.aoValor ? conta.custo : null;
  const fixa = p.medidaDoProduto || null;
  const estoque = fixa && p.estoqueAtual !== undefined ? p.estoqueAtual : null;
  const compraIgualVenda = !!fixa && mesmaUnidade(siglaDaCompra(compra), fixa);
  // Produto vendido por metro não recebe "1 rolo" fechado no estoque.
  const podeFechar = !fixa || ["m", "m²", "m³", "kg", "g", "L", "ml", "ton"].indexOf(fixa) < 0;
  const fechar = () => ir({ modo: "fechada", fator: null, medida: conv.medida });
  const id = (x: string) => (p.testID ? p.testID + "-" + x : undefined);
  const el = p.noCadastro;

  function abrir() {
    const s = sugerir({ descricao: p.descricao, compra, quantidade: quantidade || 1 });
    if (fixa) return ir({ modo: "convertida", fator: s && s.medida === fixa ? s.fator : null, medida: fixa });
    ir({ modo: "convertida", fator: s ? s.fator : null, medida: s ? s.medida : medidaProvavel(compra) });
  }

  const s = conv.modo === "pergunta" ? p.sugestao || null : null;
  const opcoes: Array<[string, () => void, string]> = !s ? [] : s.fechado
    ? [
      [quantidade ? TC.simFechado(quantidade, compra) : TC.simFechadoSemQuantidade(compra), fechar, "sim"],
      [TC.naoPorMedida(s.medida), () => ir({ modo: "convertida", fator: s.fator, medida: s.medida }), "nao"],
    ]
    : [
      [quantidade ? TC.simEntram(Math.round(quantidade * s.fator * 1000) / 1000, s.medida) : TC.simSemQuantidade(s.fator, s.medida), () => ir({ modo: "convertida", fator: s.fator, medida: s.medida }), "sim"],
      ...(podeFechar ? [[TC.naoFechada, fechar, "nao"] as [string, () => void, string]] : []),
      [TC.outroNumero, () => ir({ modo: "convertida", fator: null, medida: s.medida }), "outro"],
    ];

  // Nota que já chega em metro ou em quilo: "Entram 30 m ... o metro".
  const emMedida = conv.modo === "fechada" && ["m", "m²", "m³", "kg", "g", "L", "ml", "ton"].indexOf(unidadeFechada(compra)) >= 0;
  const textoFechada = !temQuantidade ? TC.fechadaSemQuantidade
    : !quantidade ? ""
      : emMedida ? TC.resultado({ entram: quantidade, sigla: unidadeFechada(compra), custo, estoque }) + "."
        : TC.fechada({ quantidade, compra, custo, estoque, unidadeDoEstoque: fixa || unidadeFechada(compra) });
  const textoConversao = !conv.fator ? TC.digaQuanto(compra)
    : temQuantidade && conta.entram !== null ? TC.resultado({ entram: conta.entram, sigla: conv.medida, custo, estoque })
      : TC.resultadoSemQuantidade(compra, conv.fator, conv.medida);

  return (
    <View {...MARCA} style={{ gap: 10 }} testID={p.testID} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0) setLarg(w); }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
        <Text style={t(13, C.ink2, "600")}>{TC.comproPor}</Text>
        <CampoVivo
          key={"un" + p.chave} aoSair valor={compra} ao={p.aoCompra} limpar={palavra} rotulo={TC.campoCompra} enterLocal={el}
          estilo={{ width: 96, paddingHorizontal: 10, fontWeight: "600" }} testID={id("compra")}
        />
        {temQuantidade || p.aoValor ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, flexBasis: duasLinhas ? "100%" : "auto" }}>
        {temQuantidade ? (
          <>
            <Text style={t(13, C.ink2, "600")}>{duasLinhas ? TC.chegaramAbaixo : TC.chegaram}</Text>
            <CampoVivo
              key={"q" + p.chave} valor={quantidadeNoCampo(p.quantidade)} ao={(x) => p.aoQuantidade?.(quantidadeDoTexto(x) || null)} limpar={limparQuantidade}
              rotulo={TC.campoQuantidade} numerico placeholder="0" enterLocal={el}
              estilo={[MONO, { width: 64, textAlign: "center" }]} testID={id("quantidade")}
            />
          </>
        ) : null}
        {p.aoValor ? (
          <>
            <Text style={t(13, C.ink2, "600")}>{TC.rs}</Text>
            <CampoVivo
              key={"v" + p.chave} valor={dinheiroNoCampo(p.valor)} ao={(x) => p.aoValor?.(dinheiroDoTexto(x))} limpar={limparDinheiro}
              rotulo={TC.campoValor} numerico placeholder="0,00" enterLocal={el}
              estilo={[MONO, { width: 92, paddingHorizontal: 10, textAlign: "right" }]} testID={id("valor")}
            />
            <Text style={t(13, C.ink2)}>{TC.cada}</Text>
          </>
        ) : null}
        </View>
        ) : null}
      </View>

      {s ? (
        <View testID={id("pergunta")} style={{ padding: 12, borderRadius: 12, backgroundColor: C.amberD, borderWidth: 1, borderColor: C.amber, gap: 8 }}>
          <Text style={t(14, C.amberT, "700", { lineHeight: 19 })}>{TC.perguntaTitulo(s, compra)}</Text>
          <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{TC.perguntaTexto(s, compra, quantidade || 1, p.noCadastro)}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {opcoes.map(([texto, ao, qual]) => (
              <Pressable
                key={qual} onPress={ao} accessibilityRole="button" testID={id(qual)}
                style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minHeight: 44, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1.5, borderColor: C.amber, backgroundColor: C.bg3, alignItems: "center", justifyContent: "center" }}
              >
                <Text style={t(13.5, C.ink, "700", { textAlign: "center" })}>{texto}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {conv.modo === "convertida" ? (
        <View testID={id("conversao")} style={{ padding: 12, borderRadius: 12, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
            <Text style={t(13.5, C.ink, "600")}>{TC.cadaTem(compra)}</Text>
            <CampoVivo
              key={"f" + p.chave + (focar ? "!" : "")} valor={quantidadeNoCampo(conv.fator)} limpar={limparQuantidade} rotulo={TC.campoFator} numerico placeholder="0" focar={focar} enterLocal={el}
              ao={(x) => aoConv({ modo: "convertida", fator: quantidadeDoTexto(x) || null, medida: conv.medida })}
              estilo={[MONO, { width: 80, borderWidth: 1.5, borderColor: C.violet3, fontSize: 15, textAlign: "center" }]} testID={id("fator")}
            />
            {fixa ? (
              <Text style={t(14, C.ink, "700")} testID={id("medida")}>{palavraPara(conv.fator || 0, nomeDaMedida(conv.medida))}</Text>
            ) : (
              <Pressable
                onPress={() => aoConv({ modo: "convertida", fator: conv.fator, medida: proximaMedida(compra, conv.medida) })}
                accessibilityRole="button" accessibilityLabel={TC.trocarMedida(conv.medida)} testID={id("medida")}
                style={{ height: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: C.violet3, backgroundColor: C.bg3, flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Text style={t(14, C.ink, "700")}>{TC.medida(conv.medida)}</Text>
                <Traco nome="chevron_down" tam={13} cor={C.ink} grosso={2.4} />
              </Pressable>
            )}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: conv.fator ? C.greenD : C.amberD }}>
            <Traco nome={conv.fator ? "check" : "alert_circle"} tam={15} cor={conv.fator ? C.greenT : C.amberT} grosso={2.6} />
            <Text testID={id("resultado")} style={t(13.5, conv.fator ? C.greenT : C.amberT, "700", { lineHeight: 19, flex: 1, minWidth: 0 })}>{textoConversao}</Text>
          </View>
          {conv.guardada ? <Text style={t(12, C.ink3)}>{TC.jaGuardada}</Text> : null}
          {podeFechar ? <Elo texto={TC.venderFechada} ao={fechar} altura={44} estilo={{ alignSelf: "flex-start" }} testID={id("fechar")} /> : null}
        </View>
      ) : null}

      {conv.modo === "fechada" ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <Text testID={id("resultado")} style={t(13, C.ink2, "600", { lineHeight: 18, flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 })}>{textoFechada}</Text>
          {compraIgualVenda ? null : <Elo texto={TC.abrirConversao} ao={abrir} altura={44} testID={id("abrir")} />}
        </View>
      ) : null}
    </View>
  );
}
